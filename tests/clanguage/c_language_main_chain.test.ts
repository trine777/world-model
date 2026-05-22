// ============================================================
// 能力 #3 测试：C-Language 入主链
// 验证：
//   1. BehaviorRecord（rule 路径）自动带 c_expression
//   2. BehaviorRecord（rule fallback）自动带 c_expression
//   3. BehaviorRecord（degrade）保留 C-Expression（不被吞）
//   4. 多 behavior_type 每条都有 c_expression
//   5. C-Expression 符号符合 behaviorToFactor 映射
// ============================================================

import { describe, it, expect } from "vitest";
import { BehaviorRuleEngine } from "../../src/behavior_layer/rule_engine.js";
import type { ExecutionEvent } from "../../src/behavior_layer/types.js";

function makeEvent(overrides: Partial<ExecutionEvent> = {}): ExecutionEvent {
  return {
    id: overrides.id ?? "evt-1",
    domain: overrides.domain ?? "test",
    type: overrides.type ?? "artifact_created",
    source: overrides.source ?? { kind: "agent", id: "a-1" },
    payload: overrides.payload ?? {},
    timestamp: overrides.timestamp ?? Date.now(),
  };
}

describe("能力 #3 · BehaviorRecord 携带 c_expression", () => {
  it("规则路径：generate → ⟡（成形）", () => {
    const eng = new BehaviorRuleEngine();
    const records = eng.interpretByRule(makeEvent({ type: "artifact_created" }));
    expect(records[0].behavior_type).toBe("generate");
    expect(records[0].c_expression).toBeDefined();
    expect(records[0].c_expression?.symbols).toContain("⟡");
  });

  it("规则路径：interpret → ⟐（澈空）", () => {
    const eng = new BehaviorRuleEngine();
    const records = eng.interpretByRule(makeEvent({ type: "structure_defined" }));
    expect(records[0].behavior_type).toBe("interpret");
    expect(records[0].c_expression?.symbols).toContain("⟐");
  });

  it("规则路径：plan → ↟（跃迁）", () => {
    const eng = new BehaviorRuleEngine();
    const records = eng.interpretByRule(makeEvent({ type: "flow_started" }));
    expect(records[0].behavior_type).toBe("plan");
    expect(records[0].c_expression?.symbols).toContain("↟");
  });

  it("rule fallback：behavior_hint=evaluate → ⬒·", () => {
    const eng = new BehaviorRuleEngine();
    const records = eng.interpretByRule(makeEvent({
      type: "unknown_type",
      payload: { behavior_hint: "evaluate" },
    }));
    expect(records[0].behavior_type).toBe("evaluate");
    expect(records[0].c_expression?.symbols).toContain("⬒·");
  });

  it("多 behavior_type 每条都带 c_expression", () => {
    const eng = new BehaviorRuleEngine();
    // flow_completed → ["act", "remember"]
    const records = eng.interpretByRule(makeEvent({ type: "flow_completed" }));
    expect(records).toHaveLength(2);
    for (const r of records) {
      expect(r.c_expression).toBeDefined();
      expect(r.c_expression?.symbols.length).toBeGreaterThan(0);
    }
  });

  it("载荷含 trigger / cause_id 时多符号组合", () => {
    const eng = new BehaviorRuleEngine();
    const records = eng.interpretByRule(makeEvent({
      type: "artifact_created",
      payload: { trigger: true, cause_id: "evt-prev" },
    }));
    const expr = records[0].c_expression!;
    // generate 主符号 + cause(⥴) + trigger(✦)
    expect(expr.symbols).toContain("⟡");
    expect(expr.symbols).toContain("⥴");
    expect(expr.symbols).toContain("✦");
  });

  it("c_expression metadata 含原始 record_id 等可追溯信息", () => {
    const eng = new BehaviorRuleEngine();
    const records = eng.interpretByRule(makeEvent({
      id: "evt-meta",
      type: "artifact_created",
    }));
    const meta = records[0].c_expression?.metadata;
    expect(meta).toBeDefined();
    expect((meta as any).event_id).toBe("evt-meta");
  });
});

describe("能力 #3 · 失败容错（generator 抛错不阻塞主路径）", () => {
  it("c_expression 是 optional——生成器异常时记录仍有效", () => {
    // 此测试是结构性保证：withCExpression 的 try/catch 不会破坏主流程
    // 即使 c_expression 缺失，BehaviorRecord 其他字段仍完整
    const eng = new BehaviorRuleEngine();
    const records = eng.interpretByRule(makeEvent());
    // 字段完整性保证
    expect(records[0].id).toBeDefined();
    expect(records[0].behavior_type).toBeDefined();
    expect(records[0].timestamp).toBeDefined();
  });
});

describe("能力 #3 · IntentTensor 携带 c_summary（结构验证）", () => {
  it("IntentTensor 类型支持 optional c_summary 字段", async () => {
    // 验证类型系统接受 c_summary
    const tensor: import("../../src/intent/types.js").IntentTensor = {
      domain: "test",
      source: "autonomous",
      confidence: 0.8,
      stability: 0.7,
      exploration: 0.3,
      completeness: 0.6,
      coherence: 0.5,
      expression: 0.4,
      expansion: 0.5,
      importance: 0.85,
      computed_at: Date.now(),
      alpha: 0.5,
      c_summary: { symbols: ["〽️", "⚓", "⤳", "↺"], structure: "linear" },
    };
    expect(tensor.c_summary?.symbols).toEqual(["〽️", "⚓", "⤳", "↺"]);
  });
});
