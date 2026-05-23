// ============================================================
// CLanguageInterpreter · 13% → 80%+
// 覆盖：linear / nested / graph 三种 structure + 19 符号 mapping
// ============================================================

import { describe, it, expect } from "vitest";
import { CLanguageInterpreter } from "../../src/clanguage/interpreter.js";

describe("CLanguageInterpreter.interpret · linear", () => {
  const it_ = new CLanguageInterpreter();

  it("空符号 → structural 空 · meaning '。'", () => {
    const r = it_.interpret({ symbols: [] });
    expect(r.structural_reading).toBe("");
    expect(r.emergent_meaning).toBe("。");
  });

  it("6 generation factor 符号都有 structural_reading", () => {
    const symbols = ["⟐", "⟡", "≈◇", "⬒·", "↟", "⊶⊷"] as const;
    const r = it_.interpret({ symbols: [...symbols], structure: "linear" });
    expect(r.structural_reading).toContain("⟐");
    expect(r.structural_reading).toContain("⟡");
    expect(r.structural_reading).toContain("≈◇");
    expect(r.structural_reading).toContain("⬒·");
    expect(r.structural_reading).toContain("↟");
    expect(r.structural_reading).toContain("⊶⊷");
  });

  it("directive 符号也有语义映射", () => {
    const r = it_.interpret({
      symbols: ["〽️", "◎", "⚓", "⤳", "⥴", "⥵", "✦", "⤱", "⟲", "⋄", "↺"] as any,
    });
    expect(r.structural_reading).toContain("〽️");
    expect(r.structural_reading).toContain("◎");
    expect(r.structural_reading).toContain("↺");
  });

  it("⟐ 产生 stability 下降 + exploration 上升", () => {
    const r = it_.interpret({ symbols: ["⟐"] as any });
    const iv = r.world_model_mapping?.intent_vector;
    expect(iv?.stability).toBeLessThan(0.5);
    expect(iv?.exploration).toBeGreaterThan(0.5);
    expect(r.world_model_mapping?.behavior_types).toContain("interpret");
  });

  it("⟡ 产生 expression 上升 · 节点类型 artifact", () => {
    const r = it_.interpret({ symbols: ["⟡"] as any });
    expect(r.world_model_mapping?.behavior_types).toContain("generate");
    expect(r.world_model_mapping?.node_types).toContain("artifact");
    expect(r.world_model_mapping?.intent_vector?.expression).toBeGreaterThan(0.5);
  });

  it("⊶⊷ 触发 expansion + structure 节点 + remember 行为", () => {
    const r = it_.interpret({ symbols: ["⊶⊷"] as any });
    expect(r.world_model_mapping?.behavior_types).toContain("remember");
    expect(r.world_model_mapping?.node_types).toContain("structure");
    expect(r.world_model_mapping?.intent_vector?.expansion).toBeGreaterThan(0.5);
  });

  it("⟲ 触发 completeness + flow 节点", () => {
    const r = it_.interpret({ symbols: ["⟲"] as any });
    expect(r.world_model_mapping?.node_types).toContain("flow");
    expect(r.world_model_mapping?.intent_vector?.completeness).toBeGreaterThan(0.5);
  });

  it("intent vector 始终 clamp 在 [0,1]", () => {
    // 给一堆都推 exploration 的符号 → 不超过 1
    const r = it_.interpret({ symbols: ["⟐", "≈◇", "↟", "↟", "↟"] as any });
    for (const v of Object.values(r.world_model_mapping?.intent_vector || {})) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("applied_interpretation 反映组合（generation + depth + leap）", () => {
    const r = it_.interpret({ symbols: ["⟐", "⬒·", "↟"] as any });
    expect(r.applied_interpretation).toContain("创造性思维");
    expect(r.applied_interpretation).toContain("深度分析");
    expect(r.applied_interpretation).toContain("突破性创新");
  });

  it("applied 含 hasLink / hasLoop / hasBranch 分支", () => {
    const r = it_.interpret({ symbols: ["⊶⊷", "⟲", "⤱"] as any });
    expect(r.applied_interpretation).toContain("网络化协同");
    expect(r.applied_interpretation).toContain("迭代优化");
    expect(r.applied_interpretation).toContain("并行探索");
  });

  it("emergent_meaning 拼装动态过程描述", () => {
    const r = it_.interpret({ symbols: ["⟐", "⟡", "↺"] as any });
    expect(r.emergent_meaning).toContain("脱离既有框架");
    expect(r.emergent_meaning).toContain("新形态");
    expect(r.emergent_meaning).toContain("回归闭环");
  });

  it("graph structure → throws (要求用 interpretGraph)", () => {
    expect(() => it_.interpret({ symbols: ["⟐"] as any, structure: "graph" })).toThrow(
      "Graph structure interpretation requires CGraph input",
    );
  });
});

describe("CLanguageInterpreter.interpret · nested", () => {
  const it_ = new CLanguageInterpreter();

  it("〔〕 分隔多层 · 各自解读后合并", () => {
    const r = it_.interpret({
      symbols: ["⟐", "⟡", "〔〕", "⟲", "↺"] as any,
      structure: "nested",
    });
    // structural_reading 用 ' | ' 连接多层
    expect(r.structural_reading).toContain(" | ");
    // emergent 用 ' 同时，' 连接
    expect(r.emergent_meaning).toContain("同时");
  });

  it("无分隔符 nested · 单层等价 linear", () => {
    const r = it_.interpret({ symbols: ["⟐", "⟡"] as any, structure: "nested" });
    // 单层不应有 ' | '
    expect(r.structural_reading).not.toContain(" | ");
  });
});

describe("CLanguageInterpreter.interpretGraph", () => {
  const it_ = new CLanguageInterpreter();

  it("空 graph 无 center → throw 'No center'", () => {
    expect(() => it_.interpretGraph({ nodes: [], edges: [] })).toThrow("No center node found");
  });

  it("指定 center 不存在 → throw", () => {
    expect(() =>
      it_.interpretGraph({
        nodes: [{ id: "n1", symbol: "⟐" as any }],
        edges: [],
        center: "missing",
      }),
    ).toThrow("No center node found");
  });

  it("单节点图 → linear 解读", () => {
    const r = it_.interpretGraph({
      nodes: [{ id: "n1", symbol: "⟐" as any }],
      edges: [],
    });
    expect(r.structural_reading).toContain("⟐");
  });

  it("链式图（n1→n2→n3）→ 沿路径解读", () => {
    const r = it_.interpretGraph({
      nodes: [
        { id: "n1", symbol: "⟐" as any },
        { id: "n2", symbol: "⟡" as any },
        { id: "n3", symbol: "↺" as any },
      ],
      edges: [
        { from: "n1", to: "n2" },
        { from: "n2", to: "n3" },
      ],
      center: "n1",
    });
    expect(r.structural_reading).toContain("⟐");
    expect(r.structural_reading).toContain("⟡");
    expect(r.structural_reading).toContain("↺");
  });

  it("分叉图（n1→n2, n1→n3）→ 多路径合并", () => {
    const r = it_.interpretGraph({
      nodes: [
        { id: "n1", symbol: "⟐" as any },
        { id: "n2", symbol: "⟡" as any },
        { id: "n3", symbol: "⟲" as any },
      ],
      edges: [
        { from: "n1", to: "n2" },
        { from: "n1", to: "n3" },
      ],
      center: "n1",
    });
    // 合并：world_model_mapping 应包含三条路径产生的行为/节点类型
    const beh = r.world_model_mapping?.behavior_types ?? [];
    expect(beh).toContain("interpret");
    expect(beh).toContain("generate");
  });

  it("环路（n1→n2→n1）DFS 不死锁", () => {
    const r = it_.interpretGraph({
      nodes: [
        { id: "n1", symbol: "⟐" as any },
        { id: "n2", symbol: "⟡" as any },
      ],
      edges: [
        { from: "n1", to: "n2" },
        { from: "n2", to: "n1" },
      ],
      center: "n1",
    });
    expect(r.structural_reading).toBeDefined();
  });
});
