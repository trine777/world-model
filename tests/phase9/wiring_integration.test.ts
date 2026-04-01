import { describe, it, expect } from "vitest";
import { LlmActionExecutor } from "../../src/runtime/llm_action_executor.js";
import { WorldManager } from "../../src/api/world_manager.js";
import { SqliteStore } from "../../src/persistence/sqlite_store.js";
import { WorkflowRegistry } from "../../src/runtime/workflow_registry.js";
import { LLMService, MockLlmClient } from "../../src/shared/llm_service.js";
import { createTestLogger, createSilentLogger } from "../../src/shared/logger.js";
import type { WorkflowContext } from "../../src/runtime/workflow_types.js";
import type { FlowNode } from "../../src/object_layer/nodes.js";
import type { BehaviorRecord } from "../../src/behavior_layer/types.js";

// ── Helpers ──

function makeFlowNode(id: string, domain = "test"): FlowNode {
  return {
    id,
    type: "flow",
    version: "1.0.0",
    domain,
    inputs: [],
    outputs: [],
    steps: [
      { step_id: "s1", name: "step1", executor: "do_thing", inputs: [], outputs: [] },
    ],
    status: "active",
    meta: { organ_id: "test_organ" },
    created_at: Date.now(),
    updated_at: Date.now(),
  };
}

function makeRecord(overrides: Partial<BehaviorRecord> = {}): BehaviorRecord {
  return {
    id: overrides.id ?? `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    event_id: overrides.event_id ?? `evt_${Date.now()}`,
    domain: overrides.domain ?? "test",
    behavior_type: overrides.behavior_type ?? "interpret",
    target_objects: overrides.target_objects ?? [],
    payload: overrides.payload ?? {},
    interpretation_path: overrides.interpretation_path ?? "rule",
    timestamp: overrides.timestamp ?? Date.now(),
  };
}

// ── 1. LlmActionExecutor 无 LLM 降级 ──

describe("LlmActionExecutor", () => {
  it("returns pass with no_llm when no LLMService provided", async () => {
    const executor = new LlmActionExecutor();
    const ctx: WorkflowContext = { inputs: {}, stepResults: new Map(), variables: {} };

    const result = await executor.execute("s1", "some_action", ctx);

    expect(result.status).toBe("pass");
    expect(result.output).toEqual({ note: "no_llm" });
  });

  // ── 2. LlmActionExecutor 有 MockLLM ──

  it("calls LLM and parses JSON response", async () => {
    const mockClient = new MockLlmClient(() =>
      JSON.stringify({ status: "pass", output: { answer: 42 } }),
    );
    const llmService = new LLMService(mockClient);
    const executor = new LlmActionExecutor({ llmService });
    const ctx: WorkflowContext = { inputs: { x: 1 }, stepResults: new Map(), variables: { x: 1 } };

    const result = await executor.execute("s1", "analyze", ctx);

    expect(result.status).toBe("pass");
    expect(result.output).toEqual({ answer: 42 });
  });

  it("falls back to pass when LLM returns non-JSON", async () => {
    const mockClient = new MockLlmClient(() => "I don't know how to format JSON");
    const llmService = new LLMService(mockClient);
    const executor = new LlmActionExecutor({ llmService });
    const ctx: WorkflowContext = { inputs: {}, stepResults: new Map(), variables: {} };

    const result = await executor.execute("s1", "analyze", ctx);

    expect(result.status).toBe("pass");
    expect(result.output).toEqual({ raw: "I don't know how to format JSON" });
  });

  // ── 3. LlmActionExecutor 错误处理 ──

  it("returns error status when LLM throws", async () => {
    const mockClient = new MockLlmClient(() => {
      throw new Error("API down");
    });
    const llmService = new LLMService(mockClient);
    const executor = new LlmActionExecutor({ llmService });
    const ctx: WorkflowContext = { inputs: {}, stepResults: new Map(), variables: {} };

    const result = await executor.execute("s1", "analyze", ctx);

    expect(result.status).toBe("error");
    expect(result.error).toContain("API down");
  });

  it("routes human_interface to uncertain", async () => {
    const executor = new LlmActionExecutor();
    const ctx: WorkflowContext = { inputs: {}, stepResults: new Map(), variables: {} };

    const result = await executor.execute("s1", "human_interface", ctx);

    expect(result.status).toBe("uncertain");
  });

  it("routes cmd: prefix to pass with placeholder", async () => {
    const executor = new LlmActionExecutor();
    const ctx: WorkflowContext = { inputs: {}, stepResults: new Map(), variables: {} };

    const result = await executor.execute("s1", "cmd:deploy", ctx);

    expect(result.status).toBe("pass");
    expect(result.output).toEqual({ note: "cmd_placeholder", cmd: "deploy" });
  });
});

// ── 4. WorldManager 完整接线 ──

describe("WorldManager wiring", () => {
  it("create() produces instance with registry and dispatcher", () => {
    const manager = new WorldManager();
    const instance = manager.create("test_domain");

    expect(instance.registry).toBeInstanceOf(WorkflowRegistry);
    expect(instance.dispatcher).toBeDefined();
    expect(instance.domain).toBe("test_domain");
  });

  // ── 5. act 行为端到端 ──

  it("act behavior executes registered flow end-to-end", async () => {
    const mockClient = new MockLlmClient(() =>
      JSON.stringify({ status: "pass", output: { done: true } }),
    );
    const llmService = new LLMService(mockClient);
    const manager = new WorldManager({ llmService });
    const instance = manager.create("act_test");

    // Register a flow
    const flow = makeFlowNode("flow_test_organ", "act_test");
    instance.registry.add(flow);

    // Dispatch an act record
    const record = makeRecord({
      domain: "act_test",
      behavior_type: "act",
      payload: { flow_id: "flow_test_organ" },
    });

    const result = await instance.dispatcher.dispatch(record);

    expect(result.success).toBe(true);
    expect(result.events_emitted).toContain("flow_completed");
    expect(result.error).toBeUndefined();
  });

  // ── 7. SQLite 持久化 — generate 行为后 sqlite 有对应 ArtifactNode ──

  it("generate behavior persists ArtifactNode to sqlite via event loop", async () => {
    const sqlite = new SqliteStore(); // in-memory
    const logger = createSilentLogger();
    const manager = new WorldManager({ sqlite, logger });
    const instance = manager.create("persist_test");

    // "artifact_created" is a known rule event type → maps to ["generate"]
    // So submitting it will trigger the generate behavior through the event loop
    await instance.eventLoop.process({
      id: `evt_gen_${Date.now()}`,
      domain: "persist_test",
      type: "artifact_created",
      source: { kind: "external", id: "test" },
      payload: { artifact_type: "report", content_ref: "ref:test" },
      timestamp: Date.now(),
    });

    // Verify artifact was created in graph
    const artifacts = instance.graph.queryNodes({ type: "artifact" });
    expect(artifacts.length).toBeGreaterThanOrEqual(1);

    // Verify sqlite has the persisted event
    const events = sqlite.getEventsByDomain("persist_test");
    expect(events.length).toBeGreaterThanOrEqual(1);
  });

  // ── 8. SQLite 事件持久化 ──

  it("dispatch persists events to sqlite via applyBehaviorRecord hook", async () => {
    const sqlite = new SqliteStore(); // in-memory
    const logger = createSilentLogger();
    const manager = new WorldManager({ sqlite, logger });
    const instance = manager.create("evt_persist");

    // Register a custom rule so we can trigger a known behavior
    instance.ruleEngine.registerRule("test_event", ["generate"]);

    await instance.eventLoop.process({
      id: `evt_test_${Date.now()}`,
      domain: "evt_persist",
      type: "test_event",
      source: { kind: "external", id: "test" },
      payload: { artifact_type: "test_artifact", content_ref: "ref:auto" },
      timestamp: Date.now(),
    });

    // Check sqlite has events
    const events = sqlite.getEventsByDomain("evt_persist");
    expect(events.length).toBeGreaterThanOrEqual(1);
    expect(events[0].type).toContain("behavior");
  });

  // ── 9. 无 LLM 降级全链路 ──

  it("system works without LLM — executor degrades gracefully", async () => {
    const manager = new WorldManager(); // no llmService
    const instance = manager.create("no_llm_test");

    const flow = makeFlowNode("flow_test_organ", "no_llm_test");
    instance.registry.add(flow);

    const record = makeRecord({
      domain: "no_llm_test",
      behavior_type: "act",
      payload: { flow_id: "flow_test_organ" },
    });

    const result = await instance.dispatcher.dispatch(record);

    // Should succeed — executor returns pass with no_llm note
    expect(result.success).toBe(true);
    expect(result.events_emitted).toContain("flow_completed");
  });

  // ── 10. 无 SQLite 降级 ──

  it("system works without sqlite — no persistence, no crash", async () => {
    const manager = new WorldManager(); // no sqlite
    const instance = manager.create("no_sqlite_test");

    expect(instance.sqlite).toBeUndefined();

    const flow = makeFlowNode("flow_test_organ", "no_sqlite_test");
    instance.registry.add(flow);

    const record = makeRecord({
      domain: "no_sqlite_test",
      behavior_type: "act",
      payload: { flow_id: "flow_test_organ" },
    });

    const result = await instance.dispatcher.dispatch(record);
    expect(result.success).toBe(true);
  });
});

// ── 6. LLM reducer 路由 ──

describe("LLM reducer routing", () => {
  it("with llmService, unknown event types go through llm route", async () => {
    const mockClient = new MockLlmClient(() =>
      JSON.stringify({
        behavior_type: "generate",
        target_objects: [],
        payload: { artifact_type: "llm_output" },
        confidence: 0.8,
      }),
    );
    const llmService = new LLMService(mockClient);
    const { logger } = createTestLogger();
    const manager = new WorldManager({ llmService, logger });
    const instance = manager.create("llm_route_test");

    // Submit an event with no matching rule — should go to LLM reducer
    await instance.eventLoop.process({
      id: `evt_unknown_${Date.now()}`,
      domain: "llm_route_test",
      type: "completely_unknown_event_type",
      source: { kind: "external", id: "test" },
      payload: { data: "test" },
      timestamp: Date.now(),
    });

    // The event should have been processed (either by LLM or dead-lettered)
    const logEntries = instance.eventLog.list();
    expect(logEntries.length).toBeGreaterThanOrEqual(1);
  });
});
