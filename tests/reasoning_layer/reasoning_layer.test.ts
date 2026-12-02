// ============================================================
// Phase 3 Tests: Reasoning Layer + Intent Layer
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import type { StructureNode, FlowNode, ArtifactNode } from "../../src/object_layer/nodes.js";
import type { WorldEdge } from "../../src/object_layer/edges.js";
import { createTestStructureNode, createTestFlowNode, createTestArtifactNode, createTestIntentSnapshotNode } from "../helpers/test_nodes.js";
import { StatisticsCollector } from "../../src/object_layer/statistics.js";
import { GapDetection } from "../../src/reasoning_layer/gap_detection.js";
import { CompositionInference } from "../../src/reasoning_layer/composition_inference.js";
import { EvolutionPrediction } from "../../src/reasoning_layer/evolution_prediction.js";
import { EmergenceSuggestion } from "../../src/reasoning_layer/emergence_suggestion.js";
import { ReasoningEngine } from "../../src/reasoning_layer/reasoning_engine.js";

const DOMAIN = "test_world";
const now = Date.now();

function makeStructure(id: string, schema: Record<string, any> = {}): StructureNode {
  return createTestStructureNode({
    id, domain: DOMAIN, created_at: now - 86400000, updated_at: now - 3600000,
    structure_type: "schema", schema,
  });
}

function makeFlow(id: string, inputs: string[], outputs: string[], steps: any[] = []): FlowNode {
  return createTestFlowNode({
    id, domain: DOMAIN, created_at: now - 86400000, updated_at: now - 3600000,
    inputs, outputs, steps, status: "active",
  });
}

function makeArtifact(id: string, metrics: Record<string, number> = {}): ArtifactNode {
  return createTestArtifactNode({
    id, domain: DOMAIN, created_at: now - 86400000, updated_at: now - 3600000,
    artifact_type: "report", content_ref: "/tmp/test", eval_metrics: metrics,
  });
}

function makeEdge(id: string, from: string, to: string, relation: WorldEdge["relation"] = "depends_on"): WorldEdge {
  return { id, from_node_id: from, to_node_id: to, relation, domain: DOMAIN, created_at: now };
}

// --- Gap Detection Tests ---

describe("GapDetection", () => {
  let graph: WorldGraph;
  let detector: GapDetection;

  beforeEach(() => {
    graph = new WorldGraph();
    detector = new GapDetection();
  });

  it("RSN-004: detects isolated nodes", () => {
    graph.addNode(makeStructure("s1"));
    graph.addNode(makeStructure("s2"));
    graph.addNode(makeArtifact("a1"));
    // s1 and s2 connected, a1 isolated
    graph.addEdge(makeEdge("e1", "s1", "s2", "depends_on"));

    const gaps = detector.detect(graph, DOMAIN);
    const isolated = gaps.filter((g) => g.type === "isolated_node");
    expect(isolated.length).toBe(1);
    expect(isolated[0].node_id).toBe("a1");
  });

  it("RSN-003: detects domain blanks (missing node types)", () => {
    // Only structures, no flows or artifacts
    graph.addNode(makeStructure("s1"));

    const gaps = detector.detect(graph, DOMAIN);
    const blanks = gaps.filter((g) => g.type === "domain_blank");
    expect(blanks.length).toBe(2); // missing flow and artifact
  });

  it("returns no gaps for well-connected graph", () => {
    graph.addNode(makeStructure("s1"));
    graph.addNode(makeFlow("f1", [], [], []));
    graph.addNode(makeArtifact("a1"));
    graph.addEdge(makeEdge("e1", "s1", "f1", "depends_on"));
    graph.addEdge(makeEdge("e2", "f1", "a1", "produces"));

    const gaps = detector.detect(graph, DOMAIN);
    const blanks = gaps.filter((g) => g.type === "domain_blank");
    const isolated = gaps.filter((g) => g.type === "isolated_node");
    expect(blanks.length).toBe(0);
    expect(isolated.length).toBe(0);
  });

  it("RSN-005: detects explicit gap_candidate markers even when wired into graph", () => {
    // g1 已接入图（非孤立），仅靠拓扑无法发现——靠 meta.gap_candidate 显式信号
    graph.addNode(makeStructure("s1"));
    graph.addNode(createTestStructureNode({
      id: "g1", domain: DOMAIN, structure_type: "schema",
      meta: { gap_candidate: true },
    }));
    graph.addEdge(makeEdge("e1", "s1", "g1", "depends_on"));

    const gaps = detector.detect(graph, DOMAIN);
    const candidates = gaps.filter((g) => g.type === "gap_candidate");
    expect(candidates.length).toBe(1);
    expect(candidates[0].node_id).toBe("g1");
    expect(candidates[0].severity).toBe("medium"); // 默认
  });

  it("RSN-005: honors gap_severity and gap_reason from meta", () => {
    graph.addNode(createTestStructureNode({
      id: "g1", domain: DOMAIN, structure_type: "schema",
      meta: { gap_candidate: true, gap_severity: "high", gap_reason: "缺少鉴权层" },
    }));

    const c = detector.detect(graph, DOMAIN).find((g) => g.type === "gap_candidate");
    expect(c).toBeDefined();
    expect(c!.severity).toBe("high");
    expect(c!.description).toBe("缺少鉴权层");
  });

  it("RSN-005: ignores deprecated nodes marked as gap_candidate", () => {
    graph.addNode(createTestStructureNode({
      id: "g1", domain: DOMAIN, structure_type: "schema", status: "deprecated",
      meta: { gap_candidate: true },
    }));

    const candidates = detector.detect(graph, DOMAIN).filter((g) => g.type === "gap_candidate");
    expect(candidates.length).toBe(0);
  });
});

// --- Composition Inference Tests ---

describe("CompositionInference", () => {
  let graph: WorldGraph;
  let inference: CompositionInference;

  beforeEach(() => {
    graph = new WorldGraph();
    inference = new CompositionInference();
  });

  it("RSN-005: finds compatible IO pairs", () => {
    graph.addNode(makeStructure("producer", {
      output: { user_id: "string", name: "string", email: "string" },
    }));
    graph.addNode(makeStructure("consumer", {
      input: { user_id: "string", name: "string", email: "string" },
    }));

    const candidates = inference.infer(graph, DOMAIN);
    expect(candidates.length).toBeGreaterThanOrEqual(1);
    expect(candidates[0].producer_node_id).toBe("producer");
    expect(candidates[0].consumer_node_id).toBe("consumer");
    expect(candidates[0].match_score).toBeGreaterThan(0);
  });

  it("skips already-connected pairs", () => {
    graph.addNode(makeStructure("p1", { output: { x: "string" } }));
    graph.addNode(makeStructure("c1", { input: { x: "string" } }));
    graph.addEdge(makeEdge("e1", "p1", "c1", "depends_on"));

    const candidates = inference.infer(graph, DOMAIN);
    expect(candidates.length).toBe(0);
  });

  it("RSN-006: estimates value with usage bonus", () => {
    graph.addNode(makeStructure("p1", { output: { data: "string" } }));
    graph.addNode(makeStructure("c1", { input: { data: "string" } }));

    const stats = new StatisticsCollector();
    stats.recordAccess("p1", now - 86400000);
    for (let i = 0; i < 50; i++) stats.recordAccess("p1", now - 86400000);

    const candidates = inference.infer(graph, DOMAIN, stats);
    expect(candidates.length).toBe(1);
    expect(candidates[0].estimated_value).toBeGreaterThan(0);
  });
});

// --- Evolution Prediction Tests ---

describe("EvolutionPrediction", () => {
  let graph: WorldGraph;
  let stats: StatisticsCollector;
  let predictor: EvolutionPrediction;

  beforeEach(() => {
    graph = new WorldGraph();
    stats = new StatisticsCollector();
    predictor = new EvolutionPrediction();
  });

  it("RSN-007: scores high-usage low-quality stale nodes", () => {
    const oldNode = makeArtifact("old_report", { quality: 0.1 });
    oldNode.created_at = now - 120 * 86400000; // 120 days old
    oldNode.updated_at = now - 100 * 86400000; // not updated in 100 days
    graph.addNode(oldNode);

    // Simulate high usage
    for (let i = 0; i < 60; i++) stats.recordAccess("old_report", oldNode.created_at);

    const candidates = predictor.predict(graph, DOMAIN, stats);
    expect(candidates.length).toBeGreaterThanOrEqual(1);
    expect(candidates[0].node_id).toBe("old_report");
    expect(candidates[0].score).toBeGreaterThan(0.01);
  });

  it("RSN-008: classifies urgency levels", () => {
    const node = makeStructure("s1");
    node.created_at = now - 200 * 86400000;
    node.updated_at = now - 180 * 86400000;
    graph.addNode(node);
    for (let i = 0; i < 80; i++) stats.recordAccess("s1", node.created_at);

    const candidates = predictor.predict(graph, DOMAIN, stats);
    expect(candidates.length).toBeGreaterThanOrEqual(1);
    const urgencies = ["critical", "high", "medium", "low"];
    expect(urgencies).toContain(candidates[0].urgency);
  });

  it("ignores intent_snapshot nodes", () => {
    graph.addNode(createTestIntentSnapshotNode({
      id: "snap1", domain: DOMAIN,
      created_at: now - 86400000, updated_at: now,
      source: "autonomous", confidence: 0.8, computed_at: now,
    }));
    stats.recordAccess("snap1", now - 86400000);

    const candidates = predictor.predict(graph, DOMAIN, stats);
    expect(candidates.find((c) => c.node_id === "snap1")).toBeUndefined();
  });
});

// --- Emergence Suggestion Tests ---

describe("EmergenceSuggestion", () => {
  it("RSN-009: builds world summary", () => {
    const graph = new WorldGraph();
    graph.addNode(makeStructure("s1"));
    graph.addNode(makeFlow("f1", [], [], []));
    graph.addEdge(makeEdge("e1", "s1", "f1", "depends_on"));

    const emergence = new EmergenceSuggestion();
    const summary = emergence.buildSummary(graph, DOMAIN, [], [], []);

    expect(summary.domain).toBe(DOMAIN);
    expect(summary.node_count).toBe(2);
    expect(summary.edge_count).toBe(1);
    expect(summary.node_types["structure"]).toBe(1);
    expect(summary.node_types["flow"]).toBe(1);
  });

  it("RSN-010: returns empty without LLM service", async () => {
    const emergence = new EmergenceSuggestion();
    const result = await emergence.suggest({
      domain: DOMAIN, node_count: 0, node_types: {},
      edge_count: 0, top_gaps: [], top_composition_candidates: [],
      top_evolution_candidates: [], nodes: [],
    });
    expect(result).toEqual([]);
  });
});

// --- Reasoning Engine Tests ---

describe("ReasoningEngine", () => {
  let graph: WorldGraph;
  let stats: StatisticsCollector;
  let engine: ReasoningEngine;

  beforeEach(() => {
    graph = new WorldGraph();
    stats = new StatisticsCollector();
    engine = new ReasoningEngine({ graph, stats });
  });

  it("RSN-012: computes summary_signals", async () => {
    graph.addNode(makeStructure("s1"));
    graph.addNode(makeFlow("f1", [], [], []));
    graph.addNode(makeArtifact("a1"));
    graph.addEdge(makeEdge("e1", "s1", "f1", "depends_on"));
    graph.addEdge(makeEdge("e2", "f1", "a1", "produces"));

    const report = await engine.run(DOMAIN);
    expect(report.domain).toBe(DOMAIN);
    expect(report.summary_signals).toBeDefined();
    expect(report.summary_signals.completeness_signal).toBeGreaterThanOrEqual(0);
    expect(report.summary_signals.completeness_signal).toBeLessThanOrEqual(1);
    expect(report.summary_signals.evolution_pressure).toBeGreaterThanOrEqual(0);
  });

  it("RSN-013: runs incremental without LLM", () => {
    graph.addNode(makeStructure("s1"));
    const report = engine.runIncremental(DOMAIN);
    expect(report.domain).toBe(DOMAIN);
    expect(report.emergent_skills).toEqual([]);
  });

  it("RSN-013: caches reports", async () => {
    graph.addNode(makeStructure("s1"));
    await engine.run(DOMAIN);
    const cached = engine.getCachedReport(DOMAIN);
    expect(cached).toBeDefined();
    expect(cached!.domain).toBe(DOMAIN);
  });

  it("RSN-013: invalidates cache when graph revision changes", async () => {
    graph.addNode(makeStructure("s1"));
    await engine.run(DOMAIN);
    expect(engine.getCachedReport(DOMAIN)).toBeDefined();

    graph.addNode(makeStructure("s2"));
    expect(engine.getCachedReport(DOMAIN)).toBeUndefined();
  });

  it("runs with module filter", async () => {
    graph.addNode(makeStructure("s1"));
    const report = await engine.run(DOMAIN, ["gap"]);
    expect(report.gaps).toBeDefined();
    expect(report.composition_candidates).toEqual([]);
    expect(report.evolution_candidates).toEqual([]);
  });
});
