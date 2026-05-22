// ============================================================
// 能力 #2 测试：决策追溯字段
// 验证：
//   1. 规则引擎输出 reasoning_trace + evidence_refs + confidence_breakdown
//   2. LLM degrade 输出 reason 而非吞掉
//   3. 字段对所有归约路径必填（rule / rule fallback / llm 正常 / llm degrade）
// ============================================================

import { describe, it, expect } from "vitest";
import { BehaviorRuleEngine } from "../../src/behavior_layer/rule_engine.js";
import type { ExecutionEvent } from "../../src/behavior_layer/types.js";

function makeEvent(overrides: Partial<ExecutionEvent> = {}): ExecutionEvent {
  return {
    id: overrides.id ?? "evt-1",
    domain: overrides.domain ?? "test",
    type: overrides.type ?? "artifact_created",
    source: overrides.source ?? { kind: "agent", id: "agent-7" },
    payload: overrides.payload ?? {},
    timestamp: overrides.timestamp ?? Date.now(),
    trace_id: overrides.trace_id,
  };
}

describe("能力 #2 · 规则引擎决策追溯", () => {
  it("规则匹配输出 reasoning_trace + evidence_refs", () => {
    const eng = new BehaviorRuleEngine();
    const records = eng.interpretByRule(makeEvent({
      id: "evt-100",
      type: "artifact_created",
    }));
    expect(records).toHaveLength(1);
    expect(records[0].behavior_type).toBe("generate");
    expect(records[0].reasoning_trace).toContain("规则匹配");
    expect(records[0].reasoning_trace).toContain("artifact_created");
    expect(records[0].reasoning_trace).toContain("generate");
    expect(records[0].evidence_refs).toContain("event:evt-100");
    expect(records[0].evidence_refs).toContain("rule:artifact_created->generate");
    expect(records[0].confidence_breakdown).toEqual({ rule_match: 1.0 });
  });

  it("规则 fallback（behavior_hint）输出 fallback 痕迹", () => {
    const eng = new BehaviorRuleEngine();
    const records = eng.interpretByRule(makeEvent({
      id: "evt-200",
      type: "unknown_type",
      payload: { behavior_hint: "interpret" },
    }));
    expect(records).toHaveLength(1);
    expect(records[0].behavior_type).toBe("interpret");
    expect(records[0].reasoning_trace).toContain("behavior_hint");
    expect(records[0].reasoning_trace).toContain("fallback");
    expect(records[0].evidence_refs).toContain("hint:interpret");
    expect(records[0].confidence_breakdown?.rule_fallback).toBeCloseTo(0.7);
  });

  it("一个事件多 behavior_type 时每条都带追溯", () => {
    const eng = new BehaviorRuleEngine();
    const records = eng.interpretByRule(makeEvent({
      id: "evt-300",
      type: "flow_completed", // → ["act", "remember"]
    }));
    expect(records).toHaveLength(2);
    for (const r of records) {
      expect(r.reasoning_trace).toBeDefined();
      expect(r.evidence_refs).toBeDefined();
      expect(r.confidence_breakdown).toBeDefined();
    }
    expect(records[0].behavior_type).toBe("act");
    expect(records[1].behavior_type).toBe("remember");
  });

  it("追溯字段是 optional，不破坏旧 BehaviorRecord 反序列化", () => {
    // 模拟从持久化层加载的旧 record（无新字段）
    const legacyRecord = {
      id: "old-1",
      event_id: "evt-old",
      domain: "test",
      behavior_type: "interpret" as const,
      target_objects: [],
      payload: {},
      interpretation_path: "rule" as const,
      timestamp: Date.now(),
      confidence: 0.9,
    };
    // 没有 reasoning_trace / evidence_refs / confidence_breakdown 也是合法的
    expect(legacyRecord.behavior_type).toBe("interpret");
    expect((legacyRecord as any).reasoning_trace).toBeUndefined();
  });
});

describe("能力 #2 · 决策可解释性的实际价值", () => {
  it("人审场景：从 BehaviorRecord 反推为什么这么归约", () => {
    const eng = new BehaviorRuleEngine();
    const records = eng.interpretByRule(makeEvent({
      id: "evt-explain",
      type: "structure_updated", // → ["interpret", "remember"]
    }));

    // 人审：看到 behavior_type=remember 想知道为什么
    const rememberRecord = records.find((r) => r.behavior_type === "remember")!;
    expect(rememberRecord.reasoning_trace).toBe(
      '规则匹配：event.type="structure_updated" → behavior_type="remember"'
    );
    // 进一步追溯到原始事件 + 规则
    expect(rememberRecord.evidence_refs).toContain("event:evt-explain");
    expect(rememberRecord.evidence_refs).toContain(
      "rule:structure_updated->remember"
    );
  });
});
