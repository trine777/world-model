// ============================================================
// WorldManager: 多世界实例管理
// 每个 domain 拥有独立的 Graph + Stats + EventLoop + Intent + Reasoning
// ============================================================

import { WorldGraph } from "../object_layer/world_graph.js";
import { GraphOpLog } from "../object_layer/graph_op_log.js";
import { StatisticsCollector } from "../object_layer/statistics.js";
import { BehaviorRuleEngine } from "../behavior_layer/rule_engine.js";
import { BehaviorLlmReducer } from "../behavior_layer/llm_reducer.js";
import { EventGateway } from "../event_system/event_gateway.js";
import { InMemoryIdempotencyStore } from "../event_system/idempotency_store.js";
import { InMemoryEventLog } from "../event_system/event_log.js";
import { InMemoryDeadLetterQueue } from "../event_system/dead_letter_queue.js";
import { EventLoop } from "../runtime/event_loop.js";
import { ReasoningEngine } from "../reasoning_layer/reasoning_engine.js";
import { repairWorld, verifyWorld } from "./reconcile.js";
import { IntentEngine } from "../intent/intent_engine.js";
import { PerformanceMonitor } from "../runtime/performance_monitor.js";
import { BehaviorDispatcher } from "../runtime/behavior_dispatcher.js";
import { WorkflowRegistry } from "../runtime/workflow_registry.js";
import { WorkflowInterpreter } from "../runtime/workflow_interpreter.js";
import { LlmActionExecutor } from "../runtime/llm_action_executor.js";
import { Logger } from "../shared/logger.js";
import type { LLMService } from "../shared/llm_service.js";
import type { SqliteStore } from "../persistence/sqlite_store.js";
import type { AnyWorldNode } from "../object_layer/nodes.js";

export interface WorldInstance {
  domain: string;
  graph: WorldGraph;
  graphOpLog: GraphOpLog;
  stats: StatisticsCollector;
  eventLoop: EventLoop;
  ruleEngine: BehaviorRuleEngine;
  reasoningEngine: ReasoningEngine;
  intentEngine: IntentEngine;
  eventLog: InMemoryEventLog;
  deadLetterQueue: InMemoryDeadLetterQueue;
  performanceMonitor: PerformanceMonitor;
  dispatcher: BehaviorDispatcher;
  registry: WorkflowRegistry;
  sqlite?: SqliteStore;
  created_at: number;
  meta: Record<string, unknown>;
}

export interface WorldManagerOptions {
  llmService?: LLMService;
  logger?: Logger;
  sqlite?: SqliteStore;
}

export class WorldManager {
  private readonly worlds = new Map<string, WorldInstance>();
  private readonly llmService?: LLMService;
  private readonly logger?: Logger;
  private readonly sqlite?: SqliteStore;

  constructor(options: WorldManagerOptions = {}) {
    this.llmService = options.llmService;
    this.logger = options.logger;
    this.sqlite = options.sqlite;
  }

  create(domain: string, meta: Record<string, unknown> = {}): WorldInstance {
    if (this.worlds.has(domain)) {
      throw new Error(`World '${domain}' already exists`);
    }

    const sqlite = this.sqlite;
    const graphOpLog = new GraphOpLog();

    // GraphOpLog 持久化：有 SQLite 时每条 append 同步写入 graph_ops
    if (sqlite) {
      const sqlRef = sqlite;
      const origAppend = graphOpLog.append.bind(graphOpLog);
      graphOpLog.append = (entry) => {
        const full = origAppend(entry);
        if (!graphOpLog.isSuspended()) {
          try {
            sqlRef.saveGraphOp(full);
          } catch (err) {
            this.logger?.warn("graph_op_persist_error", {
              domain,
              op_id: full.id,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        }
        return full;
      };
    }

    const graph = new WorldGraph({ graphOpLog });
    const stats = new StatisticsCollector();
    const eventLog = new InMemoryEventLog();
    const deadLetterQueue = new InMemoryDeadLetterQueue();

    // DLQ 持久化：拦截 enqueue 同步到 SQLite
    const ruleEngine = new BehaviorRuleEngine();
    const reasoningEngine = new ReasoningEngine({ graph, stats, llmService: this.llmService });
    const intentEngine = new IntentEngine({
      graph, stats, reasoningEngine,
    });

    // 幂等性存储：有 SQLite 时持久化，否则纯内存
    const idempotencyStore = new InMemoryIdempotencyStore();
    if (this.sqlite) {
      const sqlRef = this.sqlite;
      const origSave = idempotencyStore.save.bind(idempotencyStore);
      const origRemove = idempotencyStore.remove.bind(idempotencyStore);
      const origHas = idempotencyStore.has.bind(idempotencyStore);
      idempotencyStore.save = (record) => {
        origSave(record);
        sqlRef.saveIdempotencyRecord(record.event_id, record.event_hash, record.processed_at);
      };
      idempotencyStore.remove = (eventId, eventHash) => {
        origRemove(eventId, eventHash);
        sqlRef.removeIdempotencyRecord(eventId, eventHash);
      };
      idempotencyStore.has = (eventId, eventHash) => {
        return origHas(eventId, eventHash) || sqlRef.hasIdempotencyRecord(eventId, eventHash);
      };
    }

    const gateway = new EventGateway({
      isKnownDomain: (d) => d === domain,
      idempotencyStore,
    });

    const llmReducer = this.llmService
      ? new BehaviorLlmReducer(this.llmService)
      : undefined;

    const performanceMonitor = new PerformanceMonitor();
    const log = this.logger;

    // DLQ 持久化：拦截 enqueue 同步到 SQLite
    if (sqlite) {
      const origEnqueue = deadLetterQueue.enqueue.bind(deadLetterQueue);
      deadLetterQueue.enqueue = (record) => {
        origEnqueue(record);
        try {
          sqlite.saveDLQRecord({
            id: record.id,
            event_id: record.event.id,
            domain: record.event.domain,
            stage: record.failure_reason.stage,
            error_code: record.failure_reason.error_code,
            message: record.failure_reason.message,
            details: record.failure_reason.details,
            retry_count: record.retry_count,
            max_retries: record.max_retries,
            status: record.status,
            created_at: record.created_at,
          });
        } catch (err) {
          log?.warn("dlq_persist_error", {
            dlq_id: record.id,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      };
    }

    // Registry + Interpreter + Executor 接线
    const registry = new WorkflowRegistry();
    const executor = new LlmActionExecutor({ llmService: this.llmService, logger: this.logger });
    const interpreter = new WorkflowInterpreter(executor);

    const dispatcher = new BehaviorDispatcher({
      domain,
      graph,
      registry,
      interpreter,
      logger: this.logger,
      onEvent: (event) => {
        // 记录 dispatcher 发射的事件，不自动回灌 EventLoop（防止无限循环）
        // 上层可通过 WorldInstance.dispatcher 手动决定是否回灌
        log?.info("dispatcher_event_emitted", {
          event_id: event.id,
          event_type: event.type,
          domain: event.domain,
          source_behavior_id: (event.payload as Record<string, unknown>)?._source_behavior_id,
        });
      },
    });

    const eventLoop = new EventLoop({
      gateway,
      ruleEngine,
      llmReducer,
      eventLog,
      deadLetterQueue,
      callback: {
        onResult(result) {
          performanceMonitor.record({
            event_id: result.event_id,
            status: result.status,
            route: result.route,
            duration_ms: result.processing_duration_ms,
            timestamp: Date.now(),
          });
        },
      },
      hooks: {
        applyBehaviorRecord: async (record) => {
          await dispatcher.dispatch(record);

          // SQLite 持久化：事务包裹，失败抛异常触发 EventLoop 回滚
          if (sqlite) {
            sqlite.transaction(() => {
              for (const nodeId of record.target_objects) {
                const node = graph.getNode(nodeId);
                if (node) sqlite.saveNode(node as AnyWorldNode);
              }
              if (record.behavior_type === "generate") {
                const artifacts = graph.queryNodes({ type: "artifact" });
                const latest = artifacts[artifacts.length - 1];
                if (latest) sqlite.saveNode(latest as AnyWorldNode);
              }
              sqlite.saveEvent({
                id: `evt_${record.id}_${Date.now()}`,
                domain: record.domain,
                type: `behavior_${record.behavior_type}`,
                source: { kind: "execution_os", id: "world_manager" },
                payload: record.payload,
                timestamp: record.timestamp,
              });
            });
          }
        },
        onIntentRecompute: () => {
          intentEngine.recompute(domain);
          return true;
        },
      },
    });

    const instance: WorldInstance = {
      domain, graph, graphOpLog, stats, eventLoop, ruleEngine,
      reasoningEngine, intentEngine,
      eventLog, deadLetterQueue, performanceMonitor,
      dispatcher, registry,
      sqlite,
      created_at: Date.now(), meta,
    };

    this.worlds.set(domain, instance);
    if (sqlite) {
      try {
        sqlite.saveWorldMeta(domain, meta);
      } catch (err) {
        log?.warn("world_meta_persist_error", {
          domain,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    // SQLite 启动恢复：如果有该 domain 的快照数据，恢复到 graph
    if (sqlite) {
      // 恢复过程不产生/不持久化新的 graph_ops，否则每次重启都会翻倍
      graphOpLog.suspend();
      try {
        const nodes = sqlite.getNodesByDomain(domain);
        if (nodes.length > 0) {
          for (const node of nodes) {
            try { graph.addNode(node); } catch { /* skip duplicates */ }
          }
          const edges = sqlite.getEdgesByDomain(domain);
          for (const edge of edges) {
            try { graph.addEdge(edge); } catch { /* skip invalid */ }
          }
          log?.info("sqlite_restore_ok", { domain, nodes: nodes.length, edges: edges.length });
        }
      } catch (err) {
        log?.warn("sqlite_restore_error", {
          domain,
          error: err instanceof Error ? err.message : String(err),
        });
      } finally {
        graphOpLog.resume();
      }

      // 恢复历史 GraphOpLog（append-only 审计）
      try {
        const ops = sqlite.getGraphOpsByDomain(domain, 10_000);
        if (ops.length > 0) graphOpLog.load(ops);
        log?.info("graph_op_restore_ok", { domain, ops: ops.length });
      } catch (err) {
        log?.warn("graph_op_restore_error", {
          domain,
          error: err instanceof Error ? err.message : String(err),
        });
      }

      // 恢复意图注入
      try {
        const injections = sqlite.getInjectedIntentsByDomain(domain);
        for (const inj of injections) {
          if (inj.status === "active" && (inj.expires_at === 0 || inj.expires_at > Date.now())) {
            try {
              intentEngine.inject({
                domain: inj.domain,
                overrides: inj.overrides,
                mode: inj.mode,
                reason: `restored:${inj.reason}`,
                ttl: inj.ttl,
              });
            } catch { /* skip expired/invalid */ }
          }
        }
      } catch (err) {
        log?.warn("intent_restore_error", {
          domain,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return instance;
  }

  get(domain: string): WorldInstance | undefined {
    return this.worlds.get(domain);
  }

  list(includeArchived = false): WorldInstance[] {
    const all = Array.from(this.worlds.values());
    if (includeArchived) return all;
    // RSN-023: meta.status === "archived" 的世界默认不出现在列表里
    return all.filter((w) => (w.meta as Record<string, unknown>)?.status !== "archived");
  }

  delete(domain: string): boolean {
    return this.worlds.delete(domain);
  }

  has(domain: string): boolean {
    return this.worlds.has(domain);
  }

  /**
   * 从数据库恢复所有世界
   * 在服务启动时调用，自动恢复所有已持久化的世界
   */
  async restoreAllWorlds(): Promise<{ restored: number; errors: string[] }> {
    if (!this.sqlite) {
      return { restored: 0, errors: ["No SQLite store available"] };
    }

    const errors: string[] = [];
    let restored = 0;

    try {
      const domains = this.sqlite.getAllDomains();
      this.logger?.info("restoring_worlds", { count: domains.length, domains });

      for (const domain of domains) {
        try {
          // 跳过已经存在的世界
          if (this.has(domain)) {
            this.logger?.debug("world_already_exists", { domain });
            continue;
          }

          // 创建世界实例（create 会自动恢复 meta + 节点 + 边 + graph_ops）
          const meta = this.sqlite.getWorldMeta(domain) ?? {};
          this.create(domain, meta);
          // RSN-023/026: 启动时对账，自动修复 graph_ops 有记录但节点丢失的漂移
          const inst = this.get(domain);
          if (inst) {
            const check = verifyWorld(inst);
            if (!check.ok) {
              const fixed = repairWorld(inst);
              this.logger?.warn("startup_reconcile", {
                domain,
                missing_nodes: check.missing_nodes.length,
                missing_edges: check.missing_edges.length,
                repaired_nodes: fixed.repaired_nodes,
                repaired_edges: fixed.repaired_edges,
                still_broken: !fixed.ok,
              });
            }
          }
          restored++;
          this.logger?.info("world_restored", { domain });
        } catch (err) {
          const error = `Failed to restore ${domain}: ${err instanceof Error ? err.message : String(err)}`;
          errors.push(error);
          this.logger?.error("world_restore_failed", { domain, error });
        }
      }

      this.logger?.info("restore_complete", { restored, errors: errors.length });
    } catch (err) {
      const error = `Failed to get domains: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(error);
      this.logger?.error("restore_failed", { error });
    }

    return { restored, errors };
  }
}
