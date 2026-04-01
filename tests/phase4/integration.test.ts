// ============================================================
// Phase 4 Tests: INF-002 Main Loop Integration + Performance
// End-to-end: event → behavior → law → state → intent recompute
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { StatisticsCollector } from "../../src/object_layer/statistics.js";
import { BehaviorRuleEngine } from "../../src/behavior_layer/rule_engine.js";
import { BehaviorLlmReducer } from "../../src/behavior_layer/llm_reducer.js";
import { EventGateway } from "../../src/event_system/event_gateway.js";
import { InMemoryIdempotencyStore } from "../../src/event_system/idempotency_store.js";
import { EventLoop } from "../../src/runtime/event_loop.js";
import { ReasoningEngine } from "../../src/reasoning_layer/reasoning_engine.js";
import { IntentEngine } from "../../src/intent/intent_engine.js";
import { PerformanceMonitor } from "../../src/runtime/performance_monitor.js";
import { LLMService, MockLlmClient } from "../../src/shared/llm_service.js";
import type { ExecutionEvent } from "../../src/behavior_layer/types.js";

const DOMAIN = "integration_world";

function makeEvent(type: string, id: string): ExecutionEvent {
  return {
    id, domain: DOMAIN, type,
    source: { kind: "execution_os", id: "os-1" },
    payload: { target_objects: ["node-1"] },
    timestamp: Date.now(),
  };
}

function buildFullStack(opts: { withLlm?: boolean } = {}) {
  const graph = new WorldGraph();
  const stats = new StatisticsCollector();
  const reasoningEngine = new ReasoningEngine({ graph, stats });
  const intentEngine = new IntentEngine({ graph, stats, reasoningEngine });
  const monitor = new PerformanceMonitor();

  const gateway = new EventGateway({
    isKnownDomain: (d) => d === DOMAIN,
    idempotencyStore: new InMemoryIdempotencyStore(),
  });

  const llmReducer = opts.withLlm
    ? new BehaviorLlmReducer(new LLMService(
        new MockLlmClient(() =>
          JSON.stringify([{ behavior_type: "interpret", confidence: 0.9 }])
        )
      ))
    : undefined;

  let intentUpdated = false;
  const eventLoop = new EventLoop({
    gateway,
    ruleEngine: new BehaviorRuleEngine(),
    llmReducer,
    hooks: {
      onIntentRecompute: () => {
        intentEngine.recompute(DOMAIN);
        intentUpdated = true;
        return true;
      },
    },
    callback: {
      onResult: (result) => {
        monitor.record({
          event_id: result.event_id,
          status: result.status,
          route: result.route,
          duration_ms: result.processing_duration_ms,
          timestamp: Date.now(),
        });
      },
    },
  });

  return { graph, stats, reasoningEngine, intentEngine, eventLoop, monitor, isIntentUpdated: () => intentUpdated };
}

// --- End-to-end Integration ---

describe("INF-002: Full Pipeline Integration", () => {
  it("processes event through rule path with intent recompute", async () => {
    const stack = buildFullStack();
    const result = await stack.eventLoop.process(makeEvent("flow_started", "e2e-1"));

    expect(result.status).toBe("processed");
    expect(result.route).toBe("rule");
    expect(result.intent_updated).toBe(true);
    expect(stack.isIntentUpdated()).toBe(true);

    const intent = stack.intentEngine.getCurrentIntent(DOMAIN);
    expect(intent.domain).toBe(DOMAIN);
    expect(intent.computed_at).toBeGreaterThan(0);
  });

  it("processes event through LLM path with intent recompute", async () => {
    const stack = buildFullStack({ withLlm: true });
    const result = await stack.eventLoop.process(makeEvent("unknown_type", "e2e-2"));

    expect(result.status).toBe("processed");
    expect(result.route).toBe("llm");
    expect(result.intent_updated).toBe(true);
  });

  it("dead-letters unknown event without LLM reducer", async () => {
    const stack = buildFullStack({ withLlm: false });
    const result = await stack.eventLoop.process(makeEvent("unknown_type", "e2e-3"));

    expect(result.status).toBe("dead_lettered");
    expect(stack.eventLoop.getDeadLetterQueue().list()).toHaveLength(1);
  });

  it("handles multiple sequential events", async () => {
    const stack = buildFullStack();
    const types = ["flow_started", "structure_defined", "flow_completed", "evaluation_reported"];
    for (let i = 0; i < types.length; i++) {
      const result = await stack.eventLoop.process(makeEvent(types[i], `seq-${i}`));
      expect(result.status).toBe("processed");
    }

    const metrics = stack.monitor.getMetrics();
    expect(metrics.total_events).toBe(4);
    expect(metrics.processed).toBe(4);
    expect(metrics.rule_count).toBe(4);
  });
});

// --- Performance Monitor ---

describe("INF-002: Performance Monitor", () => {
  it("collects metrics from event processing", async () => {
    const stack = buildFullStack();
    await stack.eventLoop.process(makeEvent("flow_started", "perf-1"));
    await stack.eventLoop.process(makeEvent("structure_defined", "perf-2"));
    await stack.eventLoop.process(makeEvent("flow_started", "perf-1")); // duplicate

    const metrics = stack.monitor.getMetrics();
    expect(metrics.total_events).toBe(3);
    expect(metrics.processed).toBe(2);
    expect(metrics.duplicates).toBe(1);
    expect(metrics.avg_duration_ms).toBeGreaterThanOrEqual(0);
    expect(metrics.max_duration_ms).toBeGreaterThanOrEqual(0);
  });

  it("rule path meets SLA (< 50ms)", async () => {
    const stack = buildFullStack();
    await stack.eventLoop.process(makeEvent("flow_started", "sla-1"));

    const metrics = stack.monitor.getMetrics();
    expect(metrics.rule_count).toBe(1);
    expect(metrics.avg_rule_duration_ms).toBeLessThan(50);
    expect(metrics.sla_violations).toBe(0);
  });

  it("tracks LLM route separately", async () => {
    const stack = buildFullStack({ withLlm: true });
    await stack.eventLoop.process(makeEvent("flow_started", "mix-1"));
    await stack.eventLoop.process(makeEvent("custom_unknown", "mix-2"));

    const metrics = stack.monitor.getMetrics();
    expect(metrics.rule_count).toBe(1);
    expect(metrics.llm_count).toBe(1);
  });

  it("respects maxEntries limit", () => {
    const monitor = new PerformanceMonitor(3);
    for (let i = 0; i < 5; i++) {
      monitor.record({
        event_id: `e-${i}`, status: "processed",
        route: "rule", duration_ms: i, timestamp: Date.now(),
      });
    }
    expect(monitor.getEntries()).toHaveLength(3);
    expect(monitor.getEntries()[0].event_id).toBe("e-2");
  });

  it("clear resets all entries", () => {
    const monitor = new PerformanceMonitor();
    monitor.record({
      event_id: "e-1", status: "processed",
      route: "rule", duration_ms: 1, timestamp: Date.now(),
    });
    monitor.clear();
    expect(monitor.getMetrics().total_events).toBe(0);
  });
});
