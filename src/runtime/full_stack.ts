// ============================================================
// Phase 7: Full Stack Builder
// 将 WorldManager 的 create 逻辑扩展为可选接入：
// SqliteStore / BackpressureGuard / Logger / PerformanceMonitor
// LawPreCheckPipeline / ValueJudgmentDetector / EscalationStore
// ============================================================

import { WorldGraph } from "../object_layer/world_graph.js";
import { StatisticsCollector } from "../object_layer/statistics.js";
import { BehaviorRuleEngine } from "../behavior_layer/rule_engine.js";
import { BehaviorLlmReducer } from "../behavior_layer/llm_reducer.js";
import { EventGateway } from "../event_system/event_gateway.js";
import { InMemoryIdempotencyStore } from "../event_system/idempotency_store.js";
import { InMemoryEventLog } from "../event_system/event_log.js";
import { InMemoryDeadLetterQueue } from "../event_system/dead_letter_queue.js";
import { EventLoop } from "./event_loop.js";
import { PerformanceMonitor } from "./performance_monitor.js";
import { BackpressureGuard } from "./backpressure.js";
import { ReasoningEngine } from "../reasoning_layer/reasoning_engine.js";
import { IntentEngine } from "../intent/intent_engine.js";
import { LawPreCheckPipeline } from "../law_layer/precheck_pipeline.js";
import { EscalationStore } from "../human/escalation_store.js";
import { ValueJudgmentDetector } from "../human/value_judgment_detector.js";
import { SqliteStore } from "../persistence/sqlite_store.js";
import { Logger, createSilentLogger } from "../shared/logger.js";
import type { LLMService } from "../shared/llm_service.js";
import type { ExecutionEvent } from "../behavior_layer/types.js";
import type { EventProcessResult } from "./event_loop.js";

export interface FullStackOptions {
  domain: string;
  sqlite?: SqliteStore;
  logger?: Logger;
  backpressure?: BackpressureGuard;
  llmService?: LLMService;
  preCheckPipeline?: LawPreCheckPipeline;
}

export interface FullStackInstance {
  domain: string;
  graph: WorldGraph;
  stats: StatisticsCollector;
  eventLoop: EventLoop;
  reasoningEngine: ReasoningEngine;
  intentEngine: IntentEngine;
  eventLog: InMemoryEventLog;
  deadLetterQueue: InMemoryDeadLetterQueue;
  performanceMonitor: PerformanceMonitor;
  backpressure?: BackpressureGuard;
  sqlite?: SqliteStore;
  logger: Logger;
  escalationStore: EscalationStore;
  valueJudgmentDetector: ValueJudgmentDetector;
  created_at: number;
}

export function buildFullStack(options: FullStackOptions): FullStackInstance {
  const {
    domain,
    sqlite,
    backpressure,
    llmService,
    preCheckPipeline,
  } = options;
  const logger = options.logger ?? createSilentLogger();

  const graph = new WorldGraph();
  const stats = new StatisticsCollector();
  const eventLog = new InMemoryEventLog();
  const deadLetterQueue = new InMemoryDeadLetterQueue();
  const performanceMonitor = new PerformanceMonitor();
  const escalationStore = new EscalationStore();
  const valueJudgmentDetector = new ValueJudgmentDetector();
  const ruleEngine = new BehaviorRuleEngine();
  const reasoningEngine = new ReasoningEngine({ graph, stats, llmService });
  const intentEngine = new IntentEngine({ graph, stats, reasoningEngine });

  const gateway = new EventGateway({
    isKnownDomain: (d) => d === domain,
    idempotencyStore: new InMemoryIdempotencyStore(),
  });

  const llmReducer = llmService
    ? new BehaviorLlmReducer(llmService)
    : undefined;

  const eventLoop = new EventLoop({
    gateway,
    ruleEngine,
    llmReducer,
    preCheckPipeline,
    eventLog,
    deadLetterQueue,
    hooks: {
      onIntentRecompute: () => {
        intentEngine.recompute(domain);
        return true;
      },
    },
  });

  logger.info("full_stack_created", { domain });

  return {
    domain,
    graph,
    stats,
    eventLoop,
    reasoningEngine,
    intentEngine,
    eventLog,
    deadLetterQueue,
    performanceMonitor,
    backpressure,
    sqlite,
    logger,
    escalationStore,
    valueJudgmentDetector,
    created_at: Date.now(),
  };
}

/**
 * Process an event through the full stack with backpressure + perf monitoring.
 * Optionally persists event log entries to SQLite.
 */
export async function processWithFullStack(
  stack: FullStackInstance,
  event: ExecutionEvent,
): Promise<EventProcessResult> {
  if (stack.backpressure && !stack.backpressure.canAccept()) {
    return {
      event_id: event.id,
      status: "rejected",
      behavior_record_ids: [],
      law_check_result: { passed: false, violations: ["backpressure:queue_full"] },
      intent_updated: false,
      processing_duration_ms: 0,
      error: "BACKPRESSURE_REJECTED",
    };
  }

  stack.backpressure?.acquire();
  const t0 = Date.now();

  try {
    const result = await stack.eventLoop.process(event);

    stack.performanceMonitor.record({
      event_id: event.id,
      status: result.status,
      route: result.route,
      duration_ms: result.processing_duration_ms,
      timestamp: Date.now(),
    });

    // Persist event log entry to SQLite if available
    if (stack.sqlite) {
      const entries = stack.eventLog.list();
      const latest = entries[entries.length - 1];
      if (latest && latest.event.id === event.id) {
        stack.sqlite.saveEventLogEntry(latest);
      }
      stack.sqlite.saveEvent(event);
    }

    stack.logger.info("event_processed", {
      event_id: event.id,
      status: result.status,
      duration_ms: result.processing_duration_ms,
    });

    return result;
  } finally {
    stack.backpressure?.release();
  }
}
