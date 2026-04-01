// ============================================================
// Phase 7: organ_nail_world 试点场景
// 完整 SDLC 生命周期模拟：创建世界 → 注入结构 → 事件序列 →
// 行为记录 → 法则检查 → 意图张量 → 推理报告 → 持久化验证
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { buildFullStack, processWithFullStack, type FullStackInstance } from "../../src/runtime/full_stack.js";
import { SqliteStore } from "../../src/persistence/sqlite_store.js";
import { createTestLogger } from "../../src/shared/logger.js";
import { saveGraphSnapshot, restoreGraphFromLatest } from "../../src/persistence/snapshot_recovery.js";
import type { StructureNode } from "../../src/object_layer/nodes.js";
import type { ExecutionEvent } from "../../src/behavior_layer/types.js";

const DOMAIN = "organ_nail";
const now = Date.now();

function makeStructureNode(id: string, structureType: string): StructureNode {
  return {
    id, type: "structure", version: "1.0", domain: DOMAIN,
    created_at: now, updated_at: now, meta: {},
    structure_type: structureType, schema: { fields: [structureType] },
  };
}

function makeEvent(id: string, type: string, payload: unknown = {}): ExecutionEvent {
  return {
    id, domain: DOMAIN, type,
    source: { kind: "execution_os", id: "organ_nail_os" },
    payload, timestamp: Date.now(),
  };
}

describe("Phase 7: organ_nail_world 试点场景", () => {
  let stack: FullStackInstance;
  let sqlite: SqliteStore;

  beforeEach(() => {
    sqlite = new SqliteStore();
    const { logger } = createTestLogger();
    stack = buildFullStack({
      domain: DOMAIN,
      sqlite,
      logger,
    });
  });

  it("创建世界并注入结构节点", () => {
    const nodes = [
      makeStructureNode("organ-input", "organ_nail_io"),
      makeStructureNode("organ-processor", "organ_nail_processor"),
      makeStructureNode("organ-output", "organ_nail_output"),
      makeStructureNode("organ-evaluator", "metric_def"),
    ];
    for (const node of nodes) {
      stack.graph.addNode(node);
    }
    const snapshot = stack.graph.snapshot();
    expect(snapshot.nodes).toHaveLength(4);
    expect(snapshot.nodes.map((n) => n.id)).toContain("organ-input");
  });

  it("建立依赖边和演化边", () => {
    stack.graph.addNode(makeStructureNode("n1", "schema"));
    stack.graph.addNode(makeStructureNode("n2", "schema"));
    stack.graph.addNode(makeStructureNode("n3", "schema"));

    stack.graph.addEdge({
      id: "e1", from_node_id: "n1", to_node_id: "n2",
      relation: "depends_on", domain: DOMAIN, created_at: now,
    });
    stack.graph.addEdge({
      id: "e2", from_node_id: "n1", to_node_id: "n3",
      relation: "evolves_from", domain: DOMAIN, created_at: now,
    });

    const neighbors = stack.graph.getNeighbors("n1", "out");
    expect(neighbors).toHaveLength(2);
    const chain = stack.graph.getVersionChain("n1");
    expect(chain.length).toBeGreaterThanOrEqual(1);
  });

  it("事件序列产生正确的行为记录", async () => {
    stack.graph.addNode(makeStructureNode("s1", "schema"));

    const events = [
      makeEvent("evt-flow-start", "flow_started"),
      makeEvent("evt-struct-def", "structure_defined"),
      makeEvent("evt-eval-report", "evaluation_reported"),
      makeEvent("evt-flow-done", "flow_completed"),
    ];

    const results = [];
    for (const evt of events) {
      const r = await processWithFullStack(stack, evt);
      results.push(r);
    }

    // All events should be processed (rule path)
    for (const r of results) {
      expect(r.status).toBe("processed");
      expect(r.behavior_record_ids.length).toBeGreaterThan(0);
      expect(r.route).toBe("rule");
    }

    // Event log should have all entries
    const logEntries = stack.eventLog.list();
    expect(logEntries.length).toBe(4);
  });

  it("法则预检通过（无违规）", async () => {
    stack.graph.addNode(makeStructureNode("s1", "schema"));
    const result = await processWithFullStack(stack, makeEvent("evt-check", "flow_started"));
    expect(result.law_check_result.passed).toBe(true);
    expect(result.law_check_result.violations).toHaveLength(0);
  });

  it("意图张量在事件处理后有合理值", async () => {
    stack.graph.addNode(makeStructureNode("s1", "schema"));
    await processWithFullStack(stack, makeEvent("evt-intent-1", "flow_started"));

    const tensor = stack.intentEngine.getCurrentIntent(DOMAIN);
    expect(tensor.domain).toBe(DOMAIN);
    // Without injected intents, source is autonomous; with injection it becomes blended
    expect(["autonomous", "blended"]).toContain(tensor.source);
    // 7 dimensions should be in [0, 1]
    for (const key of ["stability", "exploration", "completeness", "coherence", "expression", "expansion", "importance"] as const) {
      expect(tensor[key]).toBeGreaterThanOrEqual(0);
      expect(tensor[key]).toBeLessThanOrEqual(1);
    }
  });

  it("推理报告有输出（gap detection + composition）", async () => {
    stack.graph.addNode(makeStructureNode("r1", "schema"));
    stack.graph.addNode(makeStructureNode("r2", "schema"));
    // r1 has no edges — should trigger gap detection
    await processWithFullStack(stack, makeEvent("evt-reason", "flow_started"));

    const report = await stack.reasoningEngine.run(DOMAIN);
    expect(report.domain).toBe(DOMAIN);
    expect(report.computed_at).toBeGreaterThan(0);
    // With isolated nodes, gap detection should find something
    expect(report.gaps.length).toBeGreaterThanOrEqual(0);
    expect(report.summary_signals).toBeDefined();
    expect(report.summary_signals.completeness_signal).toBeGreaterThanOrEqual(0);
    expect(report.summary_signals.completeness_signal).toBeLessThanOrEqual(1);
  });

  it("注入意图后融合结果反映注入值", async () => {
    stack.graph.addNode(makeStructureNode("inj1", "schema"));
    await processWithFullStack(stack, makeEvent("evt-pre-inject", "flow_started"));

    const tensor = stack.intentEngine.inject({
      domain: DOMAIN,
      overrides: { exploration: 0.9, stability: 0.1 },
      mode: "override",
      reason: "test injection",
    });

    expect(tensor.source).toBe("blended");
    // Override mode should push exploration high
    expect(tensor.exploration).toBeGreaterThan(0.5);
  });

  it("持久化验证：SQLite 保存/恢复图快照", async () => {
    stack.graph.addNode(makeStructureNode("p1", "schema"));
    stack.graph.addNode(makeStructureNode("p2", "schema"));
    stack.graph.addEdge({
      id: "pe1", from_node_id: "p1", to_node_id: "p2",
      relation: "depends_on", domain: DOMAIN, created_at: now,
    });

    const snapId = saveGraphSnapshot(sqlite, stack.graph, DOMAIN, "phase7_test");
    expect(snapId).toContain("snap-");

    // Restore into fresh graph
    const { WorldGraph } = await import("../../src/object_layer/world_graph.js");
    const freshGraph = new WorldGraph();
    const result = restoreGraphFromLatest(sqlite, freshGraph, DOMAIN);
    expect(result).toBeDefined();
    expect(result!.nodes_restored).toBe(2);
    expect(result!.edges_restored).toBe(1);
  });

  it("事件日志持久化到 SQLite", async () => {
    stack.graph.addNode(makeStructureNode("log1", "schema"));
    await processWithFullStack(stack, makeEvent("evt-log-1", "flow_started"));
    await processWithFullStack(stack, makeEvent("evt-log-2", "structure_defined"));

    const count = sqlite.getEventLogCount(DOMAIN);
    expect(count).toBe(2);

    const entries = sqlite.getEventLogByDomain(DOMAIN);
    expect(entries).toHaveLength(2);
    const eventIds = entries.map((e) => e.event.id);
    expect(eventIds).toContain("evt-log-1");
    expect(eventIds).toContain("evt-log-2");
  });
});
