// ============================================================
// 操作手册 API 测试
// ============================================================

import { describe, it, expect } from "vitest";
import { buildManual, buildQuickManual } from "../../src/api/manual.js";
import { WorldManager } from "../../src/api/world_manager.js";

describe("操作手册结构", () => {
  it("buildManual 无 manager 时不含 current_state", () => {
    const m = buildManual();
    expect(m.current_state).toBeUndefined();
    // 静态字段都齐
    expect(m.meta.name).toContain("World Model");
    expect(m.architecture.layers).toHaveLength(5);
    expect(m.enums.NodeType).toHaveLength(9);
    expect(m.c_language.symbols).toHaveLength(19);
  });

  it("buildManual 有 manager 时含 current_state", () => {
    const manager = new WorldManager();
    manager.create("world-a");
    manager.create("world-b");
    const m = buildManual(manager);
    expect(m.current_state).toBeDefined();
    expect(m.current_state?.total_worlds).toBe(2);
    expect(m.current_state?.worlds.map((w) => w.domain).sort()).toEqual(["world-a", "world-b"]);
  });

  it("9 类 NodeType 全部齐（含 A1 新增 5 类）", () => {
    const m = buildManual();
    const types = m.enums.NodeType.map((n) => n.value);
    expect(types).toEqual([
      "structure", "flow", "artifact", "intent_snapshot",
      "concept", "symbol", "observation", "signal", "incident",
    ]);
  });

  it("19 个 C-Language 符号 + 类别正确", () => {
    const m = buildManual();
    const byClass: Record<string, number> = {};
    for (const s of m.c_language.symbols) {
      byClass[s.class] = (byClass[s.class] ?? 0) + 1;
    }
    expect(byClass.generation_factor).toBe(6);
    expect(byClass.directive_base).toBe(6);
    expect(byClass.directive_plus).toBe(7);
  });

  it("BehaviorType ↔ C-symbol 映射齐全（6 对）", () => {
    const m = buildManual();
    expect(m.enums.BehaviorType).toHaveLength(6);
    for (const b of m.enums.BehaviorType) {
      expect(b.c_symbol.length).toBeGreaterThan(0);
      expect(b.semantic).toBeTruthy();
    }
  });

  it("HTTP endpoint 列表覆盖所有主要分组", () => {
    const m = buildManual();
    const groups = m.http_endpoints.map((g) => g.group);
    expect(groups).toContain("世界管理");
    expect(groups).toContain("图谱（含 9 类节点）");
    expect(groups).toContain("事件");
    expect(groups).toContain("意图（含 c_summary）");
    expect(groups).toContain("C-Language（澄界语言）");
  });

  it("MCP 工具列表含 get_manual 自身", () => {
    const m = buildManual();
    const names = m.mcp_tools.map((t) => t.name);
    expect(names).toContain("get_manual");
    expect(names).toContain("add_node");
    expect(names).toContain("get_intent");
    expect(names.length).toBeGreaterThanOrEqual(15);
  });

  it("add_node MCP 工具的 optional_params 含 9 类节点的字段", () => {
    const m = buildManual();
    const addNode = m.mcp_tools.find((t) => t.name === "add_node")!;
    const optional = addNode.optional_params!;
    // 5 类新节点的关键字段
    expect(optional).toContain("concept_id");
    expect(optional).toContain("definition");
    expect(optional).toContain("symbol_form");
    expect(optional).toContain("surface");
    expect(optional).toContain("observation_type");
    expect(optional).toContain("signal_type");
    expect(optional).toContain("incident_status");
  });

  it("能力 capabilities_landed 列出已 ship 的能力", () => {
    const m = buildManual();
    const ids = m.architecture.capabilities_landed.map((c) => c.id);
    expect(ids).toContain("A1");
    expect(ids).toContain("#1");
    expect(ids).toContain("#2");
    expect(ids).toContain("#3");
  });

  it("hard_constraints 含价值判断升级约束", () => {
    const m = buildManual();
    const hasEscalate = m.hard_constraints.some((c) => c.includes("escalate"));
    expect(hasEscalate).toBe(true);
  });

  it("workflows 含典型示例（创建世界 / 读 c_expression / 解释符号）", () => {
    const m = buildManual();
    expect(m.workflows.length).toBeGreaterThanOrEqual(3);
    const ids = m.workflows.map((w) => w.id);
    expect(ids).toContain("create-world-and-seed-concepts");
    expect(ids).toContain("send-event-and-read-c-expression");
    expect(ids).toContain("interpret-symbols");
  });
});

describe("buildQuickManual（精简版）", () => {
  it("仅含静态参考字段", () => {
    const q = buildQuickManual();
    // 含
    expect(q.meta).toBeDefined();
    expect(q.architecture).toBeDefined();
    expect(q.enums).toBeDefined();
    expect(q.c_language).toBeDefined();
    expect(q.hard_constraints).toBeDefined();
    // 不含
    expect((q as any).current_state).toBeUndefined();
    expect((q as any).http_endpoints).toBeUndefined();
    expect((q as any).mcp_tools).toBeUndefined();
    expect((q as any).workflows).toBeUndefined();
    expect((q as any).errors).toBeUndefined();
  });
});
