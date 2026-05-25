// ============================================================
// decision_executor 补全：intent_update / task_directive / rollback / unknown
// 把覆盖率从 54% 拉到 85%+
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { DecisionExecutor } from "../../src/human/decision_executor.js";
import { EscalationStore } from "../../src/human/escalation_store.js";
import { IntentEngine } from "../../src/intent/intent_engine.js";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { StatisticsCollector } from "../../src/object_layer/statistics.js";
import { ReasoningEngine } from "../../src/reasoning_layer/reasoning_engine.js";

const NOW = () => Date.now();

function buildIntentEngine(domain: string): IntentEngine {
  const graph = new WorldGraph();
  const stats = new StatisticsCollector();
  const reasoning = new ReasoningEngine({ graph, stats });
  return new IntentEngine({ graph, stats, reasoningEngine: reasoning });
}

describe("DecisionExecutor · intent_update 分支", () => {
  let store: EscalationStore;
  let engine: IntentEngine;
  let executor: DecisionExecutor;

  beforeEach(() => {
    store = new EscalationStore();
    engine = buildIntentEngine("d1");
    executor = new DecisionExecutor({ escalationStore: store, intentEngine: engine });
  });

  it("intent_update 缺 intentEngine → success=false", () => {
    const noEngineExec = new DecisionExecutor({ escalationStore: store });
    const esc = store.create({
      domain: "d1", type: "ambiguity", context: {},
      options: [{ id: "u", label: "U", action: "intent_update" }],
    });
    const r = noEngineExec.execute(esc.id, {
      option_id: "u", action: "intent_update", decided_by: "h", decided_at: NOW(),
      payload: { stability: 0.7 },
    });
    expect(r.success).toBe(false);
    expect(r.message).toContain("Intent engine not available");
  });

  it("intent_update 缺 payload → success=false", () => {
    const esc = store.create({
      domain: "d1", type: "ambiguity", context: {},
      options: [{ id: "u", label: "U", action: "intent_update" }],
    });
    const r = executor.execute(esc.id, {
      option_id: "u", action: "intent_update", decided_by: "h", decided_at: NOW(),
    });
    expect(r.success).toBe(false);
    expect(r.message).toContain("No overrides provided");
  });

  it("intent_update 空 payload object → success=false", () => {
    const esc = store.create({
      domain: "d1", type: "ambiguity", context: {},
      options: [{ id: "u", label: "U", action: "intent_update" }],
    });
    const r = executor.execute(esc.id, {
      option_id: "u", action: "intent_update", decided_by: "h", decided_at: NOW(),
      payload: {},
    });
    expect(r.success).toBe(false);
  });

  it("intent_update 成功 → 注入 override + escalation resolved", () => {
    const esc = store.create({
      domain: "d1", type: "ambiguity", context: {},
      options: [{ id: "u", label: "U", action: "intent_update" }],
    });
    const r = executor.execute(esc.id, {
      option_id: "u", action: "intent_update", decided_by: "h", decided_at: NOW(),
      payload: { stability: 0.9, exploration: 0.2 },
    });
    expect(r.success).toBe(true);
    expect(r.message).toContain("Intent updated via injection");

    // escalation 应被 resolve
    const after = store.get(esc.id);
    expect(after?.status).toBe("resolved");

    // intent 应有 injection
    const list = engine.getInjectedStore().getActiveByDomain("d1");
    expect(list.length).toBeGreaterThan(0);
    expect(list[0].overrides.stability).toBe(0.9);
    expect(list[0].mode).toBe("override");
  });
});

describe("DecisionExecutor · 边界 / 错误分支", () => {
  let store: EscalationStore;
  let executor: DecisionExecutor;

  beforeEach(() => {
    store = new EscalationStore();
    executor = new DecisionExecutor({ escalationStore: store });
  });

  it("escalation 不存在 → success=false + 'Escalation not found'", () => {
    const r = executor.execute("missing", {
      option_id: "x", action: "defer", decided_by: "h", decided_at: NOW(),
    });
    expect(r.success).toBe(false);
    expect(r.message).toBe("Escalation not found");
  });

  it("已 resolved 的 escalation 不能再 execute", () => {
    const esc = store.create({
      domain: "d1", type: "ambiguity", context: {},
      options: [{ id: "a", label: "A", action: "defer" }],
    });
    store.resolve(esc.id, {
      option_id: "a", action: "defer", decided_by: "h", decided_at: NOW(),
    });
    const r = executor.execute(esc.id, {
      option_id: "a", action: "defer", decided_by: "h", decided_at: NOW(),
    });
    expect(r.success).toBe(false);
    expect(r.message).toContain("resolved");
  });

  it("invalid option_id → success=false + 'Invalid option'", () => {
    const esc = store.create({
      domain: "d1", type: "ambiguity", context: {},
      options: [{ id: "a", label: "A", action: "defer" }],
    });
    const r = executor.execute(esc.id, {
      option_id: "bogus", action: "defer", decided_by: "h", decided_at: NOW(),
    });
    expect(r.success).toBe(false);
    expect(r.message).toContain("Invalid option");
  });

  it("rollback action → 返回 rollback message + resolved", () => {
    const esc = store.create({
      domain: "d_rb", type: "value_conflict", context: {},
      options: [{ id: "rb", label: "Rollback", action: "rollback" }],
    });
    const r = executor.execute(esc.id, {
      option_id: "rb", action: "rollback", decided_by: "h", decided_at: NOW(),
    });
    expect(r.success).toBe(true);
    expect(r.message).toContain("Rollback");
    expect(r.message).toContain("d_rb");
  });

  it("task_directive action → 返回 recorded", () => {
    const esc = store.create({
      domain: "d_td", type: "ambiguity", context: {},
      options: [{ id: "t", label: "T", action: "task_directive" }],
    });
    const r = executor.execute(esc.id, {
      option_id: "t", action: "task_directive", decided_by: "h", decided_at: NOW(),
      payload: { task: "do_x" },
    });
    expect(r.success).toBe(true);
    expect(r.message).toContain("Task directive recorded");
  });

  it("未知 action（强 cast）→ success=false + 'Unknown action'", () => {
    const esc = store.create({
      domain: "d1", type: "ambiguity", context: {},
      options: [{ id: "a", label: "A", action: "defer" }],
    });
    const r = executor.execute(esc.id, {
      option_id: "a",
      action: "frobnicate" as any,
      decided_by: "h",
      decided_at: NOW(),
    });
    expect(r.success).toBe(false);
    expect(r.message).toContain("Unknown action");
  });
});
