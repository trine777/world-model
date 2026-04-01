// ============================================================
// Phase 7: Performance Baseline
// p99 延迟 + SLA 验证 + 背压 + 批量吞吐 + 内存稳定性
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { buildFullStack, processWithFullStack, type FullStackInstance } from "../../src/runtime/full_stack.js";
import { BackpressureGuard } from "../../src/runtime/backpressure.js";
import { PerformanceMonitor } from "../../src/runtime/performance_monitor.js";
import { createSilentLogger } from "../../src/shared/logger.js";
import type { StructureNode } from "../../src/object_layer/nodes.js";
import type { ExecutionEvent } from "../../src/behavior_layer/types.js";
import { createTestStructureNode } from "../helpers/test_nodes.js";

const DOMAIN = "perf_baseline";
const now = Date.now();

function makeNode(id: string): StructureNode {
  return createTestStructureNode({
    id,
    domain: DOMAIN,
    structure_type: "schema",
    schema: {},
  });
}

function makeEvent(id: string, type = "flow_started"): ExecutionEvent {
  return {
    id, domain: DOMAIN, type,
    source: { kind: "execution_os", id: "perf_os" },
    payload: {}, timestamp: Date.now(),
  };
}

describe("Phase 7: Performance Baseline", () => {
  let stack: FullStackInstance;

  beforeEach(() => {
    stack = buildFullStack({
      domain: DOMAIN,
      logger: createSilentLogger(),
      backpressure: new BackpressureGuard({ maxQueueDepth: 100 }),
    });
    stack.graph.addNode(makeNode("perf-anchor"));
  });

  it("rule path p99 < 50ms", async () => {
    const count = 50;
    for (let i = 0; i < count; i++) {
      await processWithFullStack(stack, makeEvent(`rp-${i}`, "flow_started"));
    }

    const metrics = stack.performanceMonitor.getMetrics();
    expect(metrics.rule_count).toBe(count);
    expect(metrics.p99_duration_ms).toBeLessThan(50);
    expect(metrics.sla_violations).toBe(0);
  });

  it("LLM path p99 < 3s (MockLlmClient)", async () => {
    // Build a stack with mock LLM to exercise the llm path
    const { MockLlmClient, LLMService } = await import("../../src/shared/llm_service.js");
    const mockClient = new MockLlmClient(async () => {
      // Simulate ~10ms LLM latency
      await new Promise((r) => setTimeout(r, 10));
      return JSON.stringify({
        records: [{
          behavior_type: "interpret",
          target_objects: [],
          confidence: 0.8,
          reasoning: "mock llm",
        }],
      });
    });
    const llmService = new LLMService(mockClient);

    const llmStack = buildFullStack({
      domain: "perf_llm",
      logger: createSilentLogger(),
      llmService,
    });
    llmStack.graph.addNode(createTestStructureNode({
      id: "llm-anchor",
      domain: "perf_llm",
      structure_type: "schema",
      schema: {},
    }));

    const count = 10;
    for (let i = 0; i < count; i++) {
      await processWithFullStack(llmStack, {
        id: `llm-evt-${i}`, domain: "perf_llm", type: "unknown_custom_event",
        source: { kind: "external", id: "ext" },
        payload: {}, timestamp: Date.now(),
      });
    }

    const metrics = llmStack.performanceMonitor.getMetrics();
    // LLM events may be dead_lettered or processed depending on routing
    expect(metrics.total_events).toBe(count);
    expect(metrics.p99_duration_ms).toBeLessThan(3000);
  });

  it("背压 429: canAccept = false when queue full", async () => {
    const tightStack = buildFullStack({
      domain: "perf_bp",
      logger: createSilentLogger(),
      backpressure: new BackpressureGuard({ maxQueueDepth: 2 }),
    });
    tightStack.graph.addNode(createTestStructureNode({
      id: "bp-anchor",
      domain: "perf_bp",
      structure_type: "schema",
      schema: {},
    }));

    // Fill up backpressure manually
    tightStack.backpressure!.acquire();
    tightStack.backpressure!.acquire();
    expect(tightStack.backpressure!.canAccept()).toBe(false);

    const result = await processWithFullStack(tightStack, {
      id: "bp-rejected", domain: "perf_bp", type: "flow_started",
      source: { kind: "execution_os", id: "os" },
      payload: {}, timestamp: Date.now(),
    });

    expect(result.status).toBe("rejected");
    expect(result.error).toBe("BACKPRESSURE_REJECTED");
  });

  it("批量吞吐: 100 个事件顺序处理无 SLA 违规", async () => {
    const count = 100;
    for (let i = 0; i < count; i++) {
      await processWithFullStack(stack, makeEvent(`batch-${i}`, "flow_started"));
    }

    const metrics = stack.performanceMonitor.getMetrics();
    expect(metrics.total_events).toBe(count);
    expect(metrics.processed).toBe(count);
    expect(metrics.sla_violations).toBe(0);
  });

  it("内存稳定性: maxEntries 限制下不会无限增长", () => {
    const monitor = new PerformanceMonitor(50);
    for (let i = 0; i < 200; i++) {
      monitor.record({
        event_id: `mem-${i}`,
        status: "processed",
        route: "rule",
        duration_ms: 1,
        timestamp: Date.now(),
      });
    }
    // Should be capped at maxEntries
    const entries = monitor.getEntries();
    expect(entries.length).toBeLessThanOrEqual(50);

    const metrics = monitor.getMetrics();
    expect(metrics.total_events).toBeLessThanOrEqual(50);
  });
});
