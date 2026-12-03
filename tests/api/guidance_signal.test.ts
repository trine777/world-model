// ============================================================
// Signal-aware guidance: business risks must affect health
// ============================================================

import { describe, it, expect } from "vitest";
import { createApp } from "../../src/api/server.js";
import { WorldManager } from "../../src/api/world_manager.js";
import { GuidanceTranslator } from "../../src/api/guidance.js";
import type { ReasoningReport } from "../../src/reasoning_layer/types.js";
import { createTestStructureNode, createTestSignalNode } from "../helpers/test_nodes.js";

function emptyReport(domain: string): ReasoningReport {
  return {
    domain,
    computed_at: Date.now(),
    gaps: [],
    composition_candidates: [],
    evolution_candidates: [],
    emergent_skills: [],
    summary_signals: {
      completeness_signal: 1,
      exploration_space: 0,
      expansion_potential: 0,
      evolution_pressure: 0,
    },
  };
}

function worldWithSignals(domain: string) {
  const manager = new WorldManager();
  const world = manager.create(domain);
  world.graph.addNode(
    createTestStructureNode({ id: "n1", domain, name: "核心节点" }),
  );

  const add = (id: string, severity: "critical" | "warn" | "info") =>
    world.graph.addNode(
      createTestSignalNode({
        id,
        domain,
        name: `风险 ${id}`,
        description: `风险描述 ${id}`,
        severity,
        subject_node_ids: ["n1"],
      }),
    );

  add("s1", "critical");
  add("s2", "critical");
  add("s3", "critical");
  add("s4", "warn");
  add("s5", "info");
  return { manager, world };
}

describe("signal-aware guidance", () => {
  it("critical/warn/info signals 扣健康分并生成 review action", () => {
    const { world } = worldWithSignals("sig_translate");
    const guidance = new GuidanceTranslator().translate(
      emptyReport("sig_translate"),
      world.graph,
      "sig_translate",
    );

    // base 100 - (3*10 + 4 + 1) = 65；3 条 critical 强制“有风险”
    expect(guidance.health.score).toBe(65);
    expect(guidance.health.label).toBe("有风险");
    expect(guidance.health.summary).toContain("3 条严重业务风险");
    expect(guidance.health.summary).toContain("1 条警告");

    const signalActions = guidance.actions.filter((a) => a.source === "signal");
    expect(signalActions).toHaveLength(5);
    expect(signalActions.every((a) => a.action.type === "review")).toBe(true);

    const critical = signalActions.filter((a) => a.priority === "critical");
    expect(critical).toHaveLength(3);
    expect(critical[0].title).toContain("处理风险");
    expect(critical[0].action.payload.signal_id).toBeTruthy();
    expect(critical[0].action.payload.subject_node_ids).toEqual(["n1"]);

    expect(guidance.insights.some((i) => i.includes("critical signal"))).toBe(true);
    expect(guidance.next_iteration).toContain("3 条严重业务风险");
  });

  it("没有 signal 时健康分保持原逻辑", () => {
    const manager = new WorldManager();
    const world = manager.create("no_signal");
    world.graph.addNode(
      createTestStructureNode({ id: "n1", domain: "no_signal", name: "节点" }),
    );

    const guidance = new GuidanceTranslator().translate(
      emptyReport("no_signal"),
      world.graph,
      "no_signal",
    );

    expect(guidance.health.score).toBe(100);
    expect(guidance.health.label).toBe("健康");
    expect(guidance.actions.filter((a) => a.source === "signal")).toHaveLength(0);
  });

  it("单条 critical 不允许显示“健康”", () => {
    const manager = new WorldManager();
    const world = manager.create("one_signal");
    world.graph.addNode(
      createTestStructureNode({ id: "n1", domain: "one_signal", name: "节点" }),
    );
    world.graph.addNode(
      createTestSignalNode({
        id: "s1",
        domain: "one_signal",
        name: "唯一风险",
        description: "唯一风险",
        severity: "critical",
        subject_node_ids: ["n1"],
      }),
    );

    const guidance = new GuidanceTranslator().translate(
      emptyReport("one_signal"),
      world.graph,
      "one_signal",
    );

    expect(guidance.health.score).toBe(90);
    expect(guidance.health.label).toBe("需关注");
  });

  it("GET /guidance 端到端返回 signal 风险", async () => {
    const { app, manager } = createApp();
    const world = manager.create("sig_api");
    world.graph.addNode(
      createTestStructureNode({ id: "n1", domain: "sig_api", name: "节点" }),
    );
    world.graph.addNode(
      createTestSignalNode({
        id: "s1",
        domain: "sig_api",
        name: "缺少判定文档",
        description: "缺少判定文档",
        severity: "critical",
        subject_node_ids: ["n1"],
      }),
    );

    const res = await app.request("http://localhost/api/v1/world/sig_api/guidance");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.health.label).not.toBe("健康");
    expect(body.actions.some((a: any) => a.source === "signal")).toBe(true);
    expect(body.health.summary).toContain("严重业务风险");
  });

  it("guidance/apply 跳过 review action，不报错", async () => {
    const { app, manager } = createApp();
    const world = manager.create("sig_apply");
    world.graph.addNode(
      createTestStructureNode({ id: "n1", domain: "sig_apply", name: "节点" }),
    );
    world.graph.addNode(
      createTestSignalNode({
        id: "s1",
        domain: "sig_apply",
        name: "风险",
        description: "风险",
        severity: "critical",
        subject_node_ids: ["n1"],
      }),
    );

    const res = await app.request("http://localhost/api/v1/world/sig_apply/guidance/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dry_run: true, max_iterations: 1 }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.iterations[0].errors).toEqual([]);
    expect(body.iterations[0].skipped).toBeGreaterThanOrEqual(1);
    expect(body.iterations[0].actions_applied.every((a: any) => a.type !== "review")).toBe(true);
  });
});
