import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  MemoryClient,
  BehaviorDispatcher,
  type DispatcherOptions,
  type DispatchResult,
} from "../../src/runtime/behavior_dispatcher.js";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { WorkflowRegistry } from "../../src/runtime/workflow_registry.js";
import { WorkflowInterpreter } from "../../src/runtime/workflow_interpreter.js";
import { createTestLogger } from "../../src/shared/logger.js";
import type { LogEntry } from "../../src/shared/logger.js";
import type {
  ActionExecutor,
  ActionResult,
  WorkflowContext,
  WorkflowExecutionResult,
} from "../../src/runtime/workflow_types.js";
import type {
  BehaviorRecord,
  ExecutionEvent,
} from "../../src/behavior_layer/types.js";
import type {
  FlowNode,
  ArtifactNode,
  StructureNode,
} from "../../src/object_layer/nodes.js";

// ── Helpers ──

function makeRecord(overrides: Partial<BehaviorRecord> = {}): BehaviorRecord {
  return {
    id: overrides.id ?? `rec_${Date.now()}`,
    event_id: overrides.event_id ?? `evt_${Date.now()}`,
    domain: overrides.domain ?? "test",
    behavior_type: overrides.behavior_type ?? "interpret",
    target_objects: overrides.target_objects ?? [],
    payload: overrides.payload ?? {},
    interpretation_path: overrides.interpretation_path ?? "rule",
    timestamp: overrides.timestamp ?? Date.now(),
    confidence: overrides.confidence,
    degraded: overrides.degraded,
  };
}

function makeStructureNode(id: string, domain = "test"): StructureNode {
  return {
    id,
    type: "structure",
    version: "1.0.0",
    domain,
    structure_type: "schema",
    schema: { fields: [] },
    meta: {},
    created_at: Date.now(),
    updated_at: Date.now(),
  };
}

function makeFlowNode(id: string, domain = "test"): FlowNode {
  return {
    id,
    type: "flow",
    version: "1.0.0",
    domain,
    inputs: [],
    outputs: [],
    steps: [
      { step_id: "s1", name: "step1", inputs: [], outputs: [] },
    ],
    status: "active",
    meta: { organ_id: "test_organ" },
    created_at: Date.now(),
    updated_at: Date.now(),
  };
}

function makeArtifactNode(id: string, domain = "test"): ArtifactNode {
  return {
    id,
    type: "artifact",
    version: "1.0.0",
    domain,
    artifact_type: "report",
    content_ref: "ref:test",
    eval_metrics: { quality: 0.8 },
    meta: {},
    created_at: Date.now(),
    updated_at: Date.now(),
  };
}

class MockActionExecutor implements ActionExecutor {
  public calls: Array<{ stepId: string; action: string }> = [];
  private result: ActionResult;

  constructor(result?: ActionResult) {
    this.result = result ?? { status: "pass" };
  }

  async execute(
    stepId: string,
    action: string,
    _context: WorkflowContext,
  ): Promise<ActionResult> {
    this.calls.push({ stepId, action });
    return this.result;
  }
}

// ── MemoryClient Tests ──

describe("MemoryClient", () => {
  it("store success returns memory_id", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result: { memory_id: "mem_123" } }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const client = new MemoryClient({ baseUrl: "http://localhost:8182" });
    const result = await client.store("test content", {
      tags: ["tag1"],
      sector: "episodic",
    });

    expect(result.success).toBe(true);
    expect(result.memory_id).toBe("mem_123");
    expect(client.isAvailable()).toBe(true);

    // Verify JSON-RPC format
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.jsonrpc).toBe("2.0");
    expect(body.method).toBe("tools/call");
    expect(body.params.name).toBe("memory_store");
    expect(body.params.arguments.content).toBe("test content");

    vi.unstubAllGlobals();
  });

  it("store network error marks unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));

    const client = new MemoryClient({ baseUrl: "http://localhost:8182" });
    const result = await client.store("test");

    expect(result.success).toBe(false);
    expect(result.memory_id).toBeUndefined();
    expect(client.isAvailable()).toBe(false);

    vi.unstubAllGlobals();
  });

  it("match success returns results", async () => {
    const matches = [
      { memory_id: "m1", summary: "test", sector: "episodic", score: 0.95 },
      { memory_id: "m2", summary: "test2", sector: "semantic", score: 0.8 },
    ];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result: matches }),
    }));

    const client = new MemoryClient({ baseUrl: "http://localhost:8182" });
    const result = await client.match("query", 5);

    expect(result).toHaveLength(2);
    expect(result[0].memory_id).toBe("m1");
    expect(result[0].score).toBe(0.95);
    expect(client.isAvailable()).toBe(true);

    vi.unstubAllGlobals();
  });

  it("match failure returns empty array and marks unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
    }));

    const client = new MemoryClient({ baseUrl: "http://localhost:8182" });
    const result = await client.match("query");

    expect(result).toEqual([]);
    expect(client.isAvailable()).toBe(false);

    vi.unstubAllGlobals();
  });
});

// ── Dispatcher Tests ──

describe("BehaviorDispatcher", () => {
  let graph: WorldGraph;
  let registry: WorkflowRegistry;
  let emittedEvents: ExecutionEvent[];
  let onEvent: (event: ExecutionEvent) => void;

  beforeEach(() => {
    graph = new WorldGraph();
    registry = new WorkflowRegistry();
    emittedEvents = [];
    onEvent = (event) => emittedEvents.push(event);
  });

  function makeDispatcher(
    overrides: Partial<DispatcherOptions> = {},
  ): BehaviorDispatcher {
    return new BehaviorDispatcher({
      domain: "test",
      graph,
      registry,
      onEvent,
      ...overrides,
    });
  }

  // ── Basic handler tests ──

  describe("interpret handler", () => {
    it("updates target node meta with interpretation", async () => {
      const node = makeStructureNode("s1");
      graph.addNode(node);

      const dispatcher = makeDispatcher();
      const record = makeRecord({
        behavior_type: "interpret",
        target_objects: ["s1"],
        payload: { meaning: "user schema" },
      });

      const result = await dispatcher.dispatch(record);

      expect(result.success).toBe(true);
      expect(result.behavior_type).toBe("interpret");
      expect(result.events_emitted).toEqual([]);

      const updated = graph.getNode("s1")!;
      expect(updated.meta.last_interpreted).toBe(record.timestamp);
      expect(updated.meta.interpretation).toEqual({ meaning: "user schema" });
    });
  });

  describe("plan handler", () => {
    it("finds FlowNode by organ and updates meta", async () => {
      const flow = makeFlowNode("flow_test_organ");
      registry.add(flow);

      const dispatcher = makeDispatcher();
      const record = makeRecord({
        behavior_type: "plan",
        payload: { organ_id: "test_organ" },
      });

      const result = await dispatcher.dispatch(record);

      expect(result.success).toBe(true);
      expect(result.behavior_type).toBe("plan");
      expect(result.events_emitted).toEqual([]);

      const updated = registry.get("flow_test_organ")!;
      expect(updated.meta.planned_at).toBe(record.timestamp);
      expect(updated.meta.plan_context).toEqual({ organ_id: "test_organ" });
    });
  });

  describe("generate handler", () => {
    it("creates ArtifactNode in graph", async () => {
      const dispatcher = makeDispatcher();
      const record = makeRecord({
        behavior_type: "generate",
        payload: { artifact_type: "report", content_ref: "s3://bucket/report.pdf" },
      });

      const result = await dispatcher.dispatch(record);

      expect(result.success).toBe(true);
      expect(result.behavior_type).toBe("generate");
      expect(result.events_emitted).toEqual(["artifact_created"]);

      // Verify artifact was added to graph
      const artifacts = graph.queryNodes({ type: "artifact" });
      expect(artifacts).toHaveLength(1);
      expect((artifacts[0] as ArtifactNode).artifact_type).toBe("report");
      expect((artifacts[0] as ArtifactNode).content_ref).toBe("s3://bucket/report.pdf");
    });
  });

  describe("act handler", () => {
    it("executes workflow and emits flow_completed", async () => {
      const flow = makeFlowNode("flow_test_organ");
      registry.add(flow);

      const executor = new MockActionExecutor({ status: "pass" });
      const interpreter = new WorkflowInterpreter(executor);
      const dispatcher = makeDispatcher({ interpreter });

      const record = makeRecord({
        behavior_type: "act",
        payload: { flow_id: "flow_test_organ" },
      });

      const result = await dispatcher.dispatch(record);

      expect(result.success).toBe(true);
      expect(result.behavior_type).toBe("act");
      expect(result.events_emitted).toEqual(["flow_completed"]);
      expect(executor.calls).toHaveLength(1);

      // Flow status updated in registry
      const updated = registry.get("flow_test_organ")!;
      expect(updated.status).toBe("completed");
    });
  });

  describe("evaluate handler", () => {
    it("updates artifact eval_metrics", async () => {
      const artifact = makeArtifactNode("art1");
      graph.addNode(artifact);

      const dispatcher = makeDispatcher();
      const record = makeRecord({
        behavior_type: "evaluate",
        target_objects: ["art1"],
        payload: { metrics: { accuracy: 0.95 }, status: "passed" },
      });

      const result = await dispatcher.dispatch(record);

      expect(result.success).toBe(true);
      expect(result.behavior_type).toBe("evaluate");
      expect(result.events_emitted).toEqual(["evaluation_reported"]);

      const updated = graph.getNode("art1")! as ArtifactNode;
      expect(updated.eval_metrics.accuracy).toBe(0.95);
      expect(updated.eval_metrics.quality).toBe(0.8); // preserved
      expect(updated.meta.last_evaluation).toBe(record.timestamp);
    });
  });

  describe("remember handler", () => {
    it("calls memoryClient.store with correct params", async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ result: { memory_id: "mem_abc" } }),
      });
      vi.stubGlobal("fetch", mockFetch);

      const memoryClient = new MemoryClient({ baseUrl: "http://localhost:8182" });
      const dispatcher = makeDispatcher({ memoryClient });

      const record = makeRecord({
        behavior_type: "remember",
        payload: { event_type: "flow_completed", detail: "ok" },
      });

      const result = await dispatcher.dispatch(record);

      expect(result.success).toBe(true);
      expect(result.behavior_type).toBe("remember");
      expect(result.events_emitted).toEqual([]);
      expect(result.degraded).toBe(false);

      vi.unstubAllGlobals();
    });
  });

  // ── Event emission tests ──

  describe("event emission", () => {
    it("act success emits flow_completed", async () => {
      const flow = makeFlowNode("flow_test_organ");
      registry.add(flow);

      const executor = new MockActionExecutor({ status: "pass" });
      const interpreter = new WorkflowInterpreter(executor);
      const dispatcher = makeDispatcher({ interpreter });

      await dispatcher.dispatch(
        makeRecord({
          id: "rec_act_1",
          behavior_type: "act",
          payload: { flow_id: "flow_test_organ" },
        }),
      );

      expect(emittedEvents).toHaveLength(1);
      expect(emittedEvents[0].type).toBe("flow_completed");
      expect(emittedEvents[0].source.kind).toBe("execution_os");
      expect(emittedEvents[0].source.id).toBe("behavior_dispatcher");
    });

    it("act failure emits flow_failed", async () => {
      const flow = makeFlowNode("flow_test_organ");
      registry.add(flow);

      const executor = new MockActionExecutor({ status: "error", error: "boom" });
      const interpreter = new WorkflowInterpreter(executor);
      const dispatcher = makeDispatcher({ interpreter });

      await dispatcher.dispatch(
        makeRecord({
          behavior_type: "act",
          payload: { flow_id: "flow_test_organ" },
        }),
      );

      expect(emittedEvents).toHaveLength(1);
      expect(emittedEvents[0].type).toBe("flow_failed");
    });

    it("generate emits artifact_created with _source_behavior_id", async () => {
      const dispatcher = makeDispatcher();

      await dispatcher.dispatch(
        makeRecord({
          id: "rec_gen_1",
          behavior_type: "generate",
          payload: { artifact_type: "doc", content_ref: "ref:x" },
        }),
      );

      expect(emittedEvents).toHaveLength(1);
      expect(emittedEvents[0].type).toBe("artifact_created");
      const payload = emittedEvents[0].payload as Record<string, unknown>;
      expect(payload._source_behavior_id).toBe("rec_gen_1");
    });

    it("evaluate emits evaluation_reported", async () => {
      const node = makeStructureNode("s1");
      graph.addNode(node);

      const dispatcher = makeDispatcher();

      await dispatcher.dispatch(
        makeRecord({
          behavior_type: "evaluate",
          target_objects: ["s1"],
          payload: { metrics: {}, status: "ok" },
        }),
      );

      expect(emittedEvents).toHaveLength(1);
      expect(emittedEvents[0].type).toBe("evaluation_reported");
    });
  });

  // ── Circuit breaker tests ──

  describe("circuit breaker", () => {
    it("blocks dispatch after 3 times for same event_id", async () => {
      const node = makeStructureNode("s1");
      graph.addNode(node);
      const dispatcher = makeDispatcher();

      const eventId = "evt_repeat";
      for (let i = 0; i < 3; i++) {
        const r = await dispatcher.dispatch(
          makeRecord({
            id: `rec_${i}`,
            event_id: eventId,
            behavior_type: "interpret",
            target_objects: ["s1"],
          }),
        );
        expect(r.success).toBe(true);
      }

      // 4th dispatch should be blocked
      const blocked = await dispatcher.dispatch(
        makeRecord({
          id: "rec_blocked",
          event_id: eventId,
          behavior_type: "interpret",
          target_objects: ["s1"],
        }),
      );

      expect(blocked.success).toBe(false);
      expect(blocked.error).toContain("Circuit breaker");
    });

    it("different event_ids have independent counters", async () => {
      const node = makeStructureNode("s1");
      graph.addNode(node);
      const dispatcher = makeDispatcher();

      for (let i = 0; i < 3; i++) {
        await dispatcher.dispatch(
          makeRecord({
            id: `rec_a_${i}`,
            event_id: "evt_a",
            behavior_type: "interpret",
            target_objects: ["s1"],
          }),
        );
      }

      // Different event_id should still work
      const result = await dispatcher.dispatch(
        makeRecord({
          id: "rec_b_0",
          event_id: "evt_b",
          behavior_type: "interpret",
          target_objects: ["s1"],
        }),
      );

      expect(result.success).toBe(true);
    });

    it("emitted events carry _source_behavior_id marker", async () => {
      const dispatcher = makeDispatcher();

      await dispatcher.dispatch(
        makeRecord({
          id: "rec_marker",
          behavior_type: "generate",
          payload: { artifact_type: "test", content_ref: "ref:y" },
        }),
      );

      expect(emittedEvents).toHaveLength(1);
      const payload = emittedEvents[0].payload as Record<string, unknown>;
      expect(payload._source_behavior_id).toBe("rec_marker");
    });
  });

  // ── Degradation tests ──

  describe("degradation", () => {
    it("remember without memoryClient returns success + degraded", async () => {
      const dispatcher = makeDispatcher({ memoryClient: undefined });

      const result = await dispatcher.dispatch(
        makeRecord({ behavior_type: "remember" }),
      );

      expect(result.success).toBe(true);
      expect(result.degraded).toBe(true);
      expect(result.events_emitted).toEqual([]);
    });

    it("remember with unavailable memoryClient returns success + degraded", async () => {
      // Force unavailable by triggering a failed store first
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
      const memoryClient = new MemoryClient({ baseUrl: "http://localhost:8182" });
      await memoryClient.store("trigger failure");
      expect(memoryClient.isAvailable()).toBe(false);

      const dispatcher = makeDispatcher({ memoryClient });

      const result = await dispatcher.dispatch(
        makeRecord({ behavior_type: "remember" }),
      );

      expect(result.success).toBe(true);
      expect(result.degraded).toBe(true);

      vi.unstubAllGlobals();
    });

    it("act without interpreter returns error without crashing", async () => {
      const flow = makeFlowNode("flow_test_organ");
      registry.add(flow);

      const dispatcher = makeDispatcher({ interpreter: undefined });

      const result = await dispatcher.dispatch(
        makeRecord({
          behavior_type: "act",
          payload: { flow_id: "flow_test_organ" },
        }),
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain("No workflow interpreter");
    });
  });

  // ── End-to-end tests ──

  describe("end-to-end", () => {
    it("flow_completed event produces [act, remember] records that dispatcher handles", async () => {
      const flow = makeFlowNode("flow_test_organ");
      registry.add(flow);

      const executor = new MockActionExecutor({ status: "pass" });
      const interpreter = new WorkflowInterpreter(executor);
      const dispatcher = makeDispatcher({ interpreter });

      const actRecord = makeRecord({
        id: "rec_act",
        event_id: "evt_fc",
        behavior_type: "act",
        payload: { flow_id: "flow_test_organ" },
      });

      const rememberRecord = makeRecord({
        id: "rec_rem",
        event_id: "evt_fc",
        behavior_type: "remember",
        payload: { event_type: "flow_completed" },
      });

      const actResult = await dispatcher.dispatch(actRecord);
      const remResult = await dispatcher.dispatch(rememberRecord);

      expect(actResult.success).toBe(true);
      expect(actResult.events_emitted).toEqual(["flow_completed"]);
      expect(remResult.success).toBe(true);
      expect(remResult.degraded).toBe(true);
    });

    it("full loop: act executes → emits flow_completed → remember stores → terminates", async () => {
      const flow = makeFlowNode("flow_test_organ");
      registry.add(flow);

      const executor = new MockActionExecutor({ status: "pass" });
      const interpreter = new WorkflowInterpreter(executor);

      const chain: string[] = [];

      const dispatcher = new BehaviorDispatcher({
        domain: "test",
        graph,
        registry,
        interpreter,
        onEvent: (event) => {
          chain.push(`event:${event.type}`);
          if (event.type === "flow_completed") {
            const remRecord = makeRecord({
              id: "rec_auto_rem",
              event_id: event.id,
              behavior_type: "remember",
              payload: { event_type: "flow_completed" },
            });
            dispatcher.dispatch(remRecord).then((r) => {
              chain.push(`remember:degraded=${r.degraded}`);
            });
          }
        },
      });

      const actRecord = makeRecord({
        id: "rec_chain_act",
        event_id: "evt_chain",
        behavior_type: "act",
        payload: { flow_id: "flow_test_organ" },
      });

      const actResult = await dispatcher.dispatch(actRecord);
      await new Promise((r) => setTimeout(r, 50));

      expect(actResult.success).toBe(true);
      expect(chain).toContain("event:flow_completed");
      expect(chain).toContain("remember:degraded=true");
    });
  });

  // ── Logging tests ──

  describe("structured logging", () => {
    it("logs dispatch_start and dispatch_ok on successful interpret", async () => {
      const { logger, entries } = createTestLogger();
      const node = makeStructureNode("s1");
      graph.addNode(node);

      const dispatcher = makeDispatcher({ logger });
      const record = makeRecord({
        id: "rec_log_1",
        behavior_type: "interpret",
        target_objects: ["s1"],
        payload: { meaning: "test" },
      });

      await dispatcher.dispatch(record);

      const messages = entries.map((e: LogEntry) => e.message);
      expect(messages).toContain("dispatch_start");
      expect(messages).toContain("dispatch_ok");

      const startEntry = entries.find((e: LogEntry) => e.message === "dispatch_start")!;
      expect(startEntry.level).toBe("info");
      expect(startEntry.context?.record_id).toBe("rec_log_1");
      expect(startEntry.context?.behavior_type).toBe("interpret");

      const okEntry = entries.find((e: LogEntry) => e.message === "dispatch_ok")!;
      expect(okEntry.level).toBe("info");
      expect(okEntry.context?.duration_ms).toBeTypeOf("number");
    });

    it("logs dispatch_fail when act has no interpreter", async () => {
      const { logger, entries } = createTestLogger();
      const dispatcher = makeDispatcher({ logger, interpreter: undefined });

      await dispatcher.dispatch(
        makeRecord({
          id: "rec_log_2",
          behavior_type: "act",
          payload: { flow_id: "nonexistent" },
        }),
      );

      const failEntry = entries.find((e: LogEntry) => e.message === "dispatch_fail");
      expect(failEntry).toBeDefined();
      expect(failEntry!.level).toBe("warn");
      expect(failEntry!.context?.error).toContain("No workflow interpreter");
    });

    it("logs dispatch_circuit_breaker on repeated event_id", async () => {
      const { logger, entries } = createTestLogger();
      const node = makeStructureNode("s1");
      graph.addNode(node);
      const dispatcher = makeDispatcher({ logger });

      for (let i = 0; i < 3; i++) {
        await dispatcher.dispatch(
          makeRecord({ id: `rec_cb_${i}`, event_id: "evt_cb", behavior_type: "interpret", target_objects: ["s1"] }),
        );
      }
      await dispatcher.dispatch(
        makeRecord({ id: "rec_cb_blocked", event_id: "evt_cb", behavior_type: "interpret", target_objects: ["s1"] }),
      );

      const cbEntry = entries.find((e: LogEntry) => e.message === "dispatch_circuit_breaker");
      expect(cbEntry).toBeDefined();
      expect(cbEntry!.level).toBe("warn");
      expect(cbEntry!.context?.dispatch_count).toBe(3);
    });

    it("logs act flow execution details at debug level", async () => {
      const { logger, entries } = createTestLogger();
      const flow = makeFlowNode("flow_test_organ");
      registry.add(flow);

      const executor = new MockActionExecutor({ status: "pass" });
      const interpreter = new WorkflowInterpreter(executor);
      const dispatcher = makeDispatcher({ logger, interpreter });

      await dispatcher.dispatch(
        makeRecord({ id: "rec_log_act", behavior_type: "act", payload: { flow_id: "flow_test_organ" } }),
      );

      const execEntry = entries.find((e: LogEntry) => e.message === "act_executing_flow");
      expect(execEntry).toBeDefined();
      expect(execEntry!.level).toBe("debug");
      expect(execEntry!.context?.flow_id).toBe("flow_test_organ");

      const finishEntry = entries.find((e: LogEntry) => e.message === "act_flow_finished");
      expect(finishEntry).toBeDefined();
      expect(finishEntry!.context?.flow_status).toBe("completed");
      expect(finishEntry!.context?.total_duration_ms).toBeTypeOf("number");
    });

    it("logs remember degradation reason", async () => {
      const { logger, entries } = createTestLogger();
      const dispatcher = makeDispatcher({ logger, memoryClient: undefined });

      await dispatcher.dispatch(
        makeRecord({ id: "rec_log_rem", behavior_type: "remember" }),
      );

      const degradedEntry = entries.find((e: LogEntry) => e.message === "remember_degraded");
      expect(degradedEntry).toBeDefined();
      expect(degradedEntry!.context?.reason).toBe("no_client");
    });

    it("logs event_emitted when dispatcher fires events", async () => {
      const { logger, entries } = createTestLogger();
      const dispatcher = makeDispatcher({ logger });

      await dispatcher.dispatch(
        makeRecord({ id: "rec_log_gen", behavior_type: "generate", payload: { artifact_type: "doc", content_ref: "ref:z" } }),
      );

      const emitEntry = entries.find((e: LogEntry) => e.message === "event_emitted");
      expect(emitEntry).toBeDefined();
      expect(emitEntry!.context?.event_type).toBe("artifact_created");
    });
  });
});
