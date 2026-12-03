// ============================================================
// RSN-014~016 (A1/A2/A3): 终端节点豁免 / completeness 归一 / 目标解析
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { StatisticsCollector } from "../../src/object_layer/statistics.js";
import type { StructureNode } from "../../src/object_layer/nodes.js";
import type { WorldEdge } from "../../src/object_layer/edges.js";
import { GapDetection } from "../../src/reasoning_layer/gap_detection.js";
import { ReasoningEngine } from "../../src/reasoning_layer/reasoning_engine.js";
import { resolveGapTarget } from "../../src/reasoning_layer/target_resolution.js";
import { GuidanceTranslator } from "../../src/api/guidance.js";
import type { ReasoningReport, SummarySignals } from "../../src/reasoning_layer/types.js";
import { createTestStructureNode } from "../helpers/test_nodes.js";

const DOMAIN = "gap_rules_world";
const now = Date.now();

function node(overrides: Partial<StructureNode> = {}): StructureNode {
  return createTestStructureNode({
    domain: DOMAIN,
    created_at: now - 86400000,
    updated_at: now - 3600000,
    ...overrides,
  });
}

function edge(id: string, from: string, to: string, relation: WorldEdge["relation"] = "produces"): WorldEdge {
  return { id, from_node_id: from, to_node_id: to, relation, domain: DOMAIN, created_at: now };
}

function emptySignals(): SummarySignals {
  return {
    completeness_signal: 1,
    exploration_space: 0,
    expansion_potential: 0,
    evolution_pressure: 0,
  };
}

function reportWith(gaps: ReasoningReport["gaps"]): ReasoningReport {
  return {
    domain: DOMAIN,
    computed_at: now,
    gaps,
    composition_candidates: [],
    evolution_candidates: [],
    emergent_skills: [],
    summary_signals: emptySignals(),
  };
}

// --- A1: terminal exemption + per-type severity ---

describe("A1 terminal nodes are not broken chains", () => {
  let graph: WorldGraph;
  let detector: GapDetection;

  beforeEach(() => {
    graph = new WorldGraph();
    detector = new GapDetection();
  });

  it("does not flag action_nail outputs as output_no_consumer", () => {
    graph.addNode(node({ id: "organ_req", structure_type: "organ" }));
    graph.addNode(node({ id: "nail_harvest", structure_type: "action_nail" }));
    graph.addEdge(edge("e1", "organ_req", "nail_harvest"));

    const gaps = detector.detect(graph, DOMAIN).filter((g) => g.type === "output_no_consumer");
    expect(gaps.find((g) => g.node_id === "nail_harvest")).toBeUndefined();
  });

  it("meta.terminal=false re-enables the check for a terminal type", () => {
    graph.addNode(node({ id: "organ_req", structure_type: "organ" }));
    graph.addNode(node({
      id: "nail_harvest", structure_type: "action_nail",
      meta: { terminal: false },
    }));
    graph.addEdge(edge("e1", "organ_req", "nail_harvest"));

    const gaps = detector.detect(graph, DOMAIN).filter((g) => g.type === "output_no_consumer");
    const hit = gaps.find((g) => g.node_id === "nail_harvest");
    expect(hit).toBeDefined();
  });

  it("severity depends on whether outputs were declared", () => {
    graph.addNode(node({ id: "organ_req", structure_type: "organ" }));
    // 未声明输出 → low（只是线索）
    graph.addNode(node({ id: "undeclared", structure_type: "component" }));
    // 声明了输出 → medium（明确承诺了产出）
    graph.addNode(node({
      id: "declared", structure_type: "component",
      schema: { outputs: { report: "json" } },
    }));
    graph.addEdge(edge("e1", "organ_req", "undeclared"));
    graph.addEdge(edge("e2", "organ_req", "declared"));

    const gaps = detector.detect(graph, DOMAIN).filter((g) => g.type === "output_no_consumer");
    expect(gaps.find((g) => g.node_id === "undeclared")?.severity).toBe("low");
    expect(gaps.find((g) => g.node_id === "declared")?.severity).toBe("medium");
  });
});

// --- A2: completeness normalized by node count ---

describe("A2 completeness is normalized by node count", () => {
  function worldWithProducers(extraNodes: number): WorldGraph {
    const graph = new WorldGraph();
    graph.addNode(node({ id: "organ_src", structure_type: "organ" }));
    for (let i = 0; i < 10; i++) {
      const id = `out_${i}`;
      graph.addNode(node({ id, structure_type: "component", schema: { outputs: { v: "json" } } }));
      graph.addEdge(edge(`e_${i}`, "organ_src", id));
    }
    for (let i = 0; i < extraNodes; i++) {
      graph.addNode(node({ id: `filler_${i}`, structure_type: "component" }));
      graph.addEdge(edge(`f_${i}`, "organ_src", `filler_${i}`));
    }
    return graph;
  }

  it("the same gap count hurts a small world more than a large one", async () => {
    const small = worldWithProducers(0);
    const big = worldWithProducers(180);

    const smallReport = await new ReasoningEngine({
      graph: small, stats: new StatisticsCollector(),
    }).run(DOMAIN, ["gap"]);
    const bigReport = await new ReasoningEngine({
      graph: big, stats: new StatisticsCollector(),
    }).run(DOMAIN, ["gap"]);

    expect(bigReport.summary_signals.completeness_signal)
      .toBeGreaterThan(smallReport.summary_signals.completeness_signal);
  });

  it("stays within [0, 1]", async () => {
    const graph = new WorldGraph();
    graph.addNode(node({ id: "solo" }));
    const report = await new ReasoningEngine({
      graph, stats: new StatisticsCollector(),
    }).run(DOMAIN, ["gap"]);

    expect(report.summary_signals.completeness_signal).toBeGreaterThanOrEqual(0);
    expect(report.summary_signals.completeness_signal).toBeLessThanOrEqual(1);
  });
});

// --- A3: target resolution ---

describe("A3 gap targets are resolved instead of placeholder", () => {
  function pipelineGraph(): WorldGraph {
    const graph = new WorldGraph();
    graph.addNode(node({
      id: "stage_1", structure_type: "pipeline_stage",
      meta: { stage: "requirement" }, schema: { organs: ["harvester"], order: 0 },
    }));
    graph.addNode(node({
      id: "stage_2", structure_type: "pipeline_stage",
      meta: { stage: "design" }, schema: { organs: ["designer"], order: 1 },
    }));
    graph.addNode(node({
      id: "organ_harvester", structure_type: "organ", schema: { stage: "requirement" },
    }));
    graph.addNode(node({
      id: "organ_designer", structure_type: "organ", schema: { stage: "design" },
    }));
    graph.addNode(node({ id: "nail_harvest", structure_type: "action_nail" }));
    graph.addEdge(edge("e1", "organ_harvester", "nail_harvest"));
    return graph;
  }

  it("resolves the next pipeline stage as the consumer", () => {
    const graph = pipelineGraph();
    const resolution = resolveGapTarget(graph, DOMAIN, {
      type: "output_no_consumer",
      node_id: "nail_harvest",
      domain: DOMAIN,
      severity: "medium",
      description: "produced but no consumer",
    });

    expect(resolution.target).toBe("organ_designer");
    expect(resolution.candidates[0].reason).toContain("design");
  });

  it("prefers IO-matched targets with the highest score", () => {
    const graph = pipelineGraph();
    const resolution = resolveGapTarget(graph, DOMAIN, {
      type: "output_no_consumer",
      node_id: "nail_harvest",
      domain: DOMAIN,
      severity: "medium",
      description: "x",
      suggested_targets: ["organ_designer"],
    });

    expect(resolution.target).toBe("organ_designer");
    expect(resolution.candidates[0].score).toBe(0.9);
  });

  it("never emits a placeholder edge; unresolved gaps become review actions", () => {
    const graph = new WorldGraph();
    graph.addNode(node({ id: "lonely", structure_type: "component" }));
    graph.addNode(node({ id: "organ_x", structure_type: "organ" }));
    graph.addEdge(edge("e1", "organ_x", "lonely"));

    const report = reportWith([{
      type: "output_no_consumer",
      node_id: "lonely",
      domain: DOMAIN,
      severity: "medium",
      description: 'Node "lonely" is produced but has no consumer',
    }]);

    const guidance = new GuidanceTranslator().translate(report, graph, DOMAIN);
    const serialized = JSON.stringify(guidance.actions);

    expect(serialized).not.toContain("__TARGET_NODE__");
    expect(serialized).not.toContain("__SOURCE_NODE__");
    const review = guidance.actions.find((a) => a.action.type === "review");
    expect(review).toBeDefined();
    expect(review!.priority).toBe("recommended");
  });

  it("emits a concrete add_edge when a target resolves", () => {
    const graph = pipelineGraph();
    const report = reportWith([{
      type: "output_no_consumer",
      node_id: "nail_harvest",
      domain: DOMAIN,
      severity: "medium",
      description: 'Node "nail_harvest" is produced but has no consumer',
    }]);

    const guidance = new GuidanceTranslator().translate(report, graph, DOMAIN);
    const edgeAction = guidance.actions.find((a) => a.action.type === "add_edge");
    expect(edgeAction).toBeDefined();
    const created = edgeAction!.action.payload.edges[0];
    expect(created.to_node_id).toBe("organ_designer");
    expect(created.to_node_id).not.toContain("__");
  });
});
