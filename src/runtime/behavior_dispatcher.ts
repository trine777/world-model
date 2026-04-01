// ============================================================
// Phase 9: BehaviorDispatcher — 六动作闭环
// ============================================================
// 为每种 BehaviorType 实现具体处理器，接入记忆系统作为
// remember 的存储后端，通过事件发射闭合循环。
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { ArtifactNode, FlowNode } from "../object_layer/nodes.js";
import type { BehaviorRecord, BehaviorType, ExecutionEvent } from "../behavior_layer/types.js";
import type { WorkflowRegistry } from "./workflow_registry.js";
import type { WorkflowInterpreter } from "./workflow_interpreter.js";
import { Logger, createSilentLogger } from "../shared/logger.js";

// ── MemoryClient ──

export interface MemoryClientOptions {
  baseUrl: string;
  timeout?: number;
}

export class MemoryClient {
  private available = true;
  private readonly timeout: number;

  constructor(private readonly options: MemoryClientOptions) {
    this.timeout = options.timeout ?? 5000;
  }

  async store(
    content: string,
    opts?: {
      tags?: string[];
      sector?: "episodic" | "semantic" | "procedural";
      metadata?: Record<string, unknown>;
    },
  ): Promise<{ success: boolean; memory_id?: string }> {
    try {
      const result = (await this.rpc("tools/call", {
        name: "memory_store",
        arguments: {
          content,
          tags: opts?.tags ?? [],
          sector: opts?.sector ?? "episodic",
          ...(opts?.metadata ? { metadata: opts.metadata } : {}),
        },
      })) as { memory_id?: string };
      return { success: true, memory_id: result?.memory_id };
    } catch {
      this.available = false;
      return { success: false };
    }
  }

  async match(
    query: string,
    limit?: number,
  ): Promise<
    Array<{ memory_id: string; summary: string; sector: string; score: number }>
  > {
    try {
      const result = (await this.rpc("tools/call", {
        name: "memory_match",
        arguments: { query, limit: limit ?? 10 },
      })) as Array<{
        memory_id: string;
        summary: string;
        sector: string;
        score: number;
      }>;
      return Array.isArray(result) ? result : [];
    } catch {
      this.available = false;
      return [];
    }
  }

  isAvailable(): boolean {
    return this.available;
  }

  private async rpc(
    method: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);

    try {
      const body = JSON.stringify({
        jsonrpc: "2.0",
        id: `mc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        method,
        params: args,
      });

      const response = await fetch(this.options.baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const json = (await response.json()) as {
        result?: unknown;
        error?: { message: string };
      };
      if (json.error) {
        throw new Error(json.error.message);
      }
      return json.result;
    } finally {
      clearTimeout(timer);
    }
  }
}

// ── BehaviorDispatcher ──

export interface DispatcherOptions {
  domain: string;
  graph: WorldGraph;
  registry?: WorkflowRegistry;
  interpreter?: WorkflowInterpreter;
  memoryClient?: MemoryClient;
  logger?: Logger;
  onEvent?: (event: ExecutionEvent) => void;
}

export interface DispatchResult {
  record_id: string;
  behavior_type: BehaviorType;
  success: boolean;
  events_emitted: string[];
  error?: string;
  degraded?: boolean;
}

const MAX_DISPATCH_PER_EVENT = 3;

export class BehaviorDispatcher {
  private readonly dispatchCount = new Map<string, number>();
  private readonly log: Logger;

  constructor(private readonly opts: DispatcherOptions) {
    this.log = (opts.logger ?? createSilentLogger()).child({ component: "behavior_dispatcher", domain: opts.domain });
  }

  async dispatch(record: BehaviorRecord): Promise<DispatchResult> {
    const t0 = Date.now();
    // ── 循环防护：计数器 ──
    const count = this.dispatchCount.get(record.event_id) ?? 0;
    if (count >= MAX_DISPATCH_PER_EVENT) {
      this.log.warn("dispatch_circuit_breaker", {
        record_id: record.id,
        event_id: record.event_id,
        behavior_type: record.behavior_type,
        dispatch_count: count,
      });
      return {
        record_id: record.id,
        behavior_type: record.behavior_type,
        success: false,
        events_emitted: [],
        error: `Circuit breaker: event ${record.event_id} dispatched ${count} times`,
      };
    }
    this.dispatchCount.set(record.event_id, count + 1);

    this.log.info("dispatch_start", {
      record_id: record.id,
      event_id: record.event_id,
      behavior_type: record.behavior_type,
      target_objects: record.target_objects,
      interpretation_path: record.interpretation_path,
    });

    try {
      let result: DispatchResult;
      switch (record.behavior_type) {
        case "interpret":
          result = this.handleInterpret(record);
          break;
        case "plan":
          result = this.handlePlan(record);
          break;
        case "generate":
          result = this.handleGenerate(record);
          break;
        case "act":
          result = await this.handleAct(record);
          break;
        case "evaluate":
          result = this.handleEvaluate(record);
          break;
        case "remember":
          result = await this.handleRemember(record);
          break;
        default:
          result = {
            record_id: record.id,
            behavior_type: record.behavior_type,
            success: false,
            events_emitted: [],
            error: `Unknown behavior type: ${record.behavior_type}`,
          };
      }

      const duration_ms = Date.now() - t0;
      if (result.success) {
        this.log.info("dispatch_ok", {
          record_id: record.id,
          behavior_type: record.behavior_type,
          events_emitted: result.events_emitted,
          degraded: result.degraded,
          duration_ms,
        });
      } else {
        this.log.warn("dispatch_fail", {
          record_id: record.id,
          behavior_type: record.behavior_type,
          error: result.error,
          duration_ms,
        });
      }
      return result;
    } catch (err) {
      const duration_ms = Date.now() - t0;
      const error = err instanceof Error ? err.message : String(err);
      this.log.error("dispatch_error", {
        record_id: record.id,
        behavior_type: record.behavior_type,
        error,
        duration_ms,
      });
      return {
        record_id: record.id,
        behavior_type: record.behavior_type,
        success: false,
        events_emitted: [],
        error,
      };
    }
  }

  // ── interpret: 更新节点 meta 中的解释信息 ──
  private handleInterpret(record: BehaviorRecord): DispatchResult {
    for (const nodeId of record.target_objects) {
      const node = this.opts.graph.getNode(nodeId);
      if (!node) {
        this.log.debug("interpret_node_missing", { record_id: record.id, node_id: nodeId });
        continue;
      }
      this.opts.graph.updateNode(nodeId, {
        meta: {
          ...node.meta,
          last_interpreted: record.timestamp,
          interpretation: record.payload,
        },
      });
      this.log.debug("interpret_node_updated", { record_id: record.id, node_id: nodeId });
    }
    return {
      record_id: record.id,
      behavior_type: "interpret",
      success: true,
      events_emitted: [],
    };
  }

  // ── plan: 在 meta 中记录执行计划 ──
  private handlePlan(record: BehaviorRecord): DispatchResult {
    if (!this.opts.registry) {
      this.log.debug("plan_no_registry", { record_id: record.id });
      return {
        record_id: record.id,
        behavior_type: "plan",
        success: true,
        events_emitted: [],
      };
    }

    const payload = record.payload as Record<string, unknown> | null;
    const organId =
      (payload?.organ_id as string) ?? (payload?.workflow_id as string);
    if (!organId) {
      this.log.debug("plan_no_organ_id", { record_id: record.id });
      return {
        record_id: record.id,
        behavior_type: "plan",
        success: true,
        events_emitted: [],
      };
    }

    const flow = this.opts.registry.getByOrgan(organId);
    if (flow) {
      this.opts.registry.update(flow.id, {
        meta: {
          ...flow.meta,
          planned_at: record.timestamp,
          plan_context: payload,
        },
      });
      this.log.debug("plan_flow_updated", { record_id: record.id, flow_id: flow.id, organ_id: organId });
    } else {
      this.log.debug("plan_flow_not_found", { record_id: record.id, organ_id: organId });
    }

    return {
      record_id: record.id,
      behavior_type: "plan",
      success: true,
      events_emitted: [],
    };
  }

  // ── generate: 创建 ArtifactNode ──
  private handleGenerate(record: BehaviorRecord): DispatchResult {
    const payload = record.payload as Record<string, unknown> | null;
    const artifactType =
      (payload?.artifact_type as string) ?? "generated";
    const contentRef =
      (payload?.content_ref as string) ?? `ref:${record.id}`;

    const artifactId = `artifact_${record.id}_${Date.now()}`;
    const artifactNode: ArtifactNode = {
      id: artifactId,
      type: "artifact",
      name: `Artifact from ${record.behavior_type}`,
      short_label: artifactId.slice(0, 20),
      description: `Generated by behavior ${record.id}`,
      status: "active",
      source: "ai",
      version: "1.0.0",
      domain: record.domain,
      artifact_type: artifactType,
      content_ref: contentRef,
      eval_metrics: {},
      meta: { source_behavior_id: record.id },
      created_at: Date.now(),
      updated_at: Date.now(),
    };

    this.opts.graph.addNode(artifactNode);

    const eventType = "artifact_created";
    this.emitEvent(record, eventType, {
      artifact_id: artifactNode.id,
      artifact_type: artifactType,
    });
    this.log.debug("generate_artifact_created", { record_id: record.id, artifact_id: artifactNode.id, artifact_type: artifactType });

    return {
      record_id: record.id,
      behavior_type: "generate",
      success: true,
      events_emitted: [eventType],
    };
  }

  // ── act: 执行工作流 ──
  private async handleAct(record: BehaviorRecord): Promise<DispatchResult> {
    if (!this.opts.interpreter) {
      return {
        record_id: record.id,
        behavior_type: "act",
        success: false,
        events_emitted: [],
        error: "No workflow interpreter configured",
      };
    }

    const payload = record.payload as Record<string, unknown> | null;
    const flowId =
      (payload?.flow_id as string) ?? (payload?.workflow_id as string);

    let flow: FlowNode | undefined;
    if (flowId && this.opts.registry) {
      flow = this.opts.registry.get(flowId);
      if (!flow) {
        // Try by organ
        flow = this.opts.registry.getByOrgan(flowId);
      }
    }

    if (!flow) {
      return {
        record_id: record.id,
        behavior_type: "act",
        success: false,
        events_emitted: [],
        error: `Flow not found: ${flowId ?? "no flow_id in payload"}`,
      };
    }

    const inputs = (payload?.inputs as Record<string, unknown>) ?? {};
    this.log.debug("act_executing_flow", { record_id: record.id, flow_id: flow.id, steps_count: flow.steps.length });
    const result = await this.opts.interpreter.execute(flow, inputs);

    // Update flow status in registry
    if (this.opts.registry) {
      const newStatus =
        result.status === "completed" ? "completed" : "failed";
      this.opts.registry.update(flow.id, { status: newStatus });
    }

    const eventType =
      result.status === "completed" ? "flow_completed" : "flow_failed";
    this.emitEvent(record, eventType, {
      flow_id: flow.id,
      status: result.status,
      total_duration_ms: result.total_duration_ms,
      steps_count: result.steps.length,
    });
    this.log.debug("act_flow_finished", {
      record_id: record.id,
      flow_id: flow.id,
      flow_status: result.status,
      total_duration_ms: result.total_duration_ms,
      steps_executed: result.steps.length,
    });

    return {
      record_id: record.id,
      behavior_type: "act",
      success: result.status === "completed",
      events_emitted: [eventType],
      error:
        result.status !== "completed"
          ? `Flow ${result.status}: ${flow.id}`
          : undefined,
    };
  }

  // ── evaluate: 更新节点评价信息 ──
  private handleEvaluate(record: BehaviorRecord): DispatchResult {
    const payload = record.payload as Record<string, unknown> | null;
    const metrics = (payload?.metrics as Record<string, number>) ?? {};
    const status = payload?.status as string | undefined;
    for (const nodeId of record.target_objects) {
      const node = this.opts.graph.getNode(nodeId);
      if (!node) continue;

      if (node.type === "artifact") {
        const artifact = node as ArtifactNode;
        this.opts.graph.updateNode(nodeId, {
          eval_metrics: { ...artifact.eval_metrics, ...metrics },
          meta: {
            ...artifact.meta,
            last_evaluation: record.timestamp,
            evaluation_status: status,
          },
        } as Partial<ArtifactNode>);
      } else if (node.type === "flow") {
        this.opts.graph.updateNode(nodeId, {
          meta: {
            ...node.meta,
            last_evaluation: record.timestamp,
            evaluation_status: status,
            evaluation_metrics: metrics,
          },
        });
      } else {
        this.opts.graph.updateNode(nodeId, {
          meta: {
            ...node.meta,
            last_evaluation: record.timestamp,
          },
        });
      }
    }

    const eventType = "evaluation_reported";
    this.emitEvent(record, eventType, {
      target_objects: record.target_objects,
      metrics,
      status,
    });

    return {
      record_id: record.id,
      behavior_type: "evaluate",
      success: true,
      events_emitted: [eventType],
    };
  }

  // ── remember: 写入记忆系统 ──
  private async handleRemember(
    record: BehaviorRecord,
  ): Promise<DispatchResult> {
    if (!this.opts.memoryClient || !this.opts.memoryClient.isAvailable()) {
      this.log.debug("remember_degraded", { record_id: record.id, reason: !this.opts.memoryClient ? "no_client" : "unavailable" });
      return {
        record_id: record.id,
        behavior_type: "remember",
        success: true,
        events_emitted: [],
        degraded: true,
      };
    }

    const payload = record.payload as Record<string, unknown> | null;
    const content = JSON.stringify({
      event_id: record.event_id,
      behavior_type: record.behavior_type,
      domain: record.domain,
      payload_summary: payload
        ? Object.keys(payload).join(",")
        : "empty",
      timestamp: record.timestamp,
    });

    // Sector selection based on event context
    const sector = this.selectSector(payload);
    const tags = [
      record.domain,
      record.behavior_type,
      `event:${record.event_id}`,
    ];

    const storeResult = await this.opts.memoryClient.store(content, {
      tags,
      sector,
      metadata: { record_id: record.id, domain: record.domain },
    });
    this.log.debug("remember_store_result", { record_id: record.id, sector, success: storeResult.success, memory_id: storeResult.memory_id });

    return {
      record_id: record.id,
      behavior_type: "remember",
      success: storeResult.success,
      events_emitted: [],
      degraded: !storeResult.success,
    };
  }

  // ── Helpers ──

  private selectSector(
    payload: Record<string, unknown> | null,
  ): "episodic" | "semantic" | "procedural" {
    const eventType = (payload?.event_type as string) ?? "";
    if (
      eventType.includes("flow_completed") ||
      eventType.includes("flow_failed")
    ) {
      return "episodic";
    }
    if (
      eventType.includes("structure") ||
      eventType.includes("schema")
    ) {
      return "semantic";
    }
    return "procedural";
  }

  private emitEvent(
    record: BehaviorRecord,
    type: string,
    payload: Record<string, unknown>,
  ): void {
    if (!this.opts.onEvent) return;

    const event: ExecutionEvent = {
      id: `dispatch_${record.id}_${Date.now()}`,
      domain: record.domain,
      type,
      source: { kind: "execution_os", id: "behavior_dispatcher" },
      payload: { ...payload, _source_behavior_id: record.id },
      timestamp: Date.now(),
    };

    this.log.debug("event_emitted", { record_id: record.id, event_type: type, event_id: event.id });
    this.opts.onEvent(event);
  }
}
