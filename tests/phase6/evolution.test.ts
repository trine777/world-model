// ============================================================
// Phase 6 Tests: OBJ-008 Version Chain + LAW-008/009 Evolution
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import type { StructureNode } from "../../src/object_layer/nodes.js";
import type { WorldEdge } from "../../src/object_layer/edges.js";
import { EvolutionIntegrityEngine, EvolutionAssessmentEngine } from "../../src/law_layer/evolution_engine.js";

const DOMAIN = "evo_world";
const now = Date.now();

function makeNode(id: string, createdDaysAgo = 0, updatedDaysAgo = 0): StructureNode {
  return {
    id, type: "structure", version: "1.0", domain: DOMAIN,
    created_at: now - createdDaysAgo * 86400000,
    updated_at: now - updatedDaysAgo * 86400000,
    meta: {}, structure_type: "schema", schema: {},
  };
}

function makeEdge(id: string, from: string, to: string, relation: WorldEdge["relation"] = "evolves_from"): WorldEdge {
  return { id, from_node_id: from, to_node_id: to, relation, domain: DOMAIN, created_at: now };
}

// --- OBJ-008: Version Chain ---

describe("OBJ-008: Version Chain Tracing", () => {
  let graph: WorldGraph;

  beforeEach(() => { graph = new WorldGraph(); });

  it("traces linear version chain", () => {
    graph.addNode(makeNode("v1", 30, 30));
    graph.addNode(makeNode("v2", 20, 20));
    graph.addNode(makeNode("v3", 10, 10));
    graph.addEdge(makeEdge("e1", "v1", "v2", "evolves_from"));
    graph.addEdge(makeEdge("e2", "v2", "v3", "evolves_from"));

    const chain = graph.getVersionChain("v2");
    expect(chain.map((n) => n.id)).toEqual(["v1", "v2", "v3"]);
  });

  it("returns single node when no chain", () => {
    graph.addNode(makeNode("solo"));
    const chain = graph.getVersionChain("solo");
    expect(chain).toHaveLength(1);
    expect(chain[0].id).toBe("solo");
  });

  it("handles branching (returns reachable nodes)", () => {
    graph.addNode(makeNode("root"));
    graph.addNode(makeNode("b1"));
    graph.addNode(makeNode("b2"));
    graph.addEdge(makeEdge("e1", "root", "b1", "evolves_from"));
    graph.addEdge(makeEdge("e2", "root", "b2", "evolves_from"));

    const chain = graph.getVersionChain("root");
    expect(chain.length).toBeGreaterThanOrEqual(2);
  });
});

// --- LAW-008: Version Tree Integrity ---

describe("LAW-008: Evolution Integrity", () => {
  let graph: WorldGraph;
  let engine: EvolutionIntegrityEngine;

  beforeEach(() => {
    graph = new WorldGraph();
    engine = new EvolutionIntegrityEngine();
  });

  it("passes for valid version tree", () => {
    graph.addNode(makeNode("v1"));
    graph.addNode(makeNode("v2"));
    graph.addEdge(makeEdge("e1", "v1", "v2", "evolves_from"));

    const result = engine.check(graph, DOMAIN);
    expect(result.passed).toBe(true);
  });

  it("detects broken chain (node removed after edge created)", () => {
    graph.addNode(makeNode("v1"));
    graph.addNode(makeNode("v2"));
    graph.addEdge(makeEdge("e1", "v1", "v2", "evolves_from"));
    // Simulate data inconsistency: remove node but edge remains
    graph.removeNode("v1");

    const result = engine.check(graph, DOMAIN);
    expect(result.passed).toBe(false);
    expect(result.violations[0]).toContain("broken chain");
  });

  it("detects cycle in evolves_from", () => {
    graph.addNode(makeNode("a"));
    graph.addNode(makeNode("b"));
    graph.addNode(makeNode("c"));
    graph.addEdge(makeEdge("e1", "a", "b", "evolves_from"));
    graph.addEdge(makeEdge("e2", "b", "c", "evolves_from"));
    graph.addEdge(makeEdge("e3", "c", "a", "evolves_from"));

    const result = engine.check(graph, DOMAIN);
    expect(result.passed).toBe(false);
    expect(result.violations.some((v) => v.includes("cycle"))).toBe(true);
  });
});

// --- LAW-009: Evolution Assessment ---

describe("LAW-009: Evolution Assessment", () => {
  let graph: WorldGraph;

  beforeEach(() => { graph = new WorldGraph(); });

  it("passes when no version chain exists", () => {
    graph.addNode(makeNode("n1"));
    const engine = new EvolutionAssessmentEngine();
    const result = engine.assess(graph, DOMAIN, ["n1"]);
    expect(result.passed).toBe(true);
    expect(result.stale_nodes).toHaveLength(0);
  });

  it("marks downstream as stale when delta exceeds stale_threshold", () => {
    // Create rapid version chain (high density = high delta)
    graph.addNode(makeNode("v1", 1, 1));
    graph.addNode(makeNode("v2", 0, 0));
    graph.addNode(makeNode("dep1"));
    graph.addEdge(makeEdge("ev1", "v1", "v2", "evolves_from"));
    graph.addEdge(makeEdge("d1", "v2", "dep1", "depends_on"));

    const engine = new EvolutionAssessmentEngine({ stale_threshold: 0.05 });
    const result = engine.assess(graph, DOMAIN, ["v2"]);
    // With 2 versions in 1 day, density = 2, delta = 0.2
    expect(result.stale_nodes).toContain("dep1");
  });

  it("triggers rollback when delta exceeds coherence_delta_max", () => {
    // Very dense version chain
    for (let i = 0; i < 5; i++) {
      graph.addNode(makeNode(`v${i}`, 1, 0));
    }
    for (let i = 0; i < 4; i++) {
      graph.addEdge(makeEdge(`ev${i}`, `v${i}`, `v${i + 1}`, "evolves_from"));
    }

    const engine = new EvolutionAssessmentEngine({ coherence_delta_max: 0.1 });
    const result = engine.assess(graph, DOMAIN, ["v4"]);
    expect(result.rollback_required).toBe(true);
    expect(result.passed).toBe(false);
  });

  it("passes with low version density", () => {
    graph.addNode(makeNode("old", 90, 90));
    graph.addNode(makeNode("new", 0, 0));
    graph.addEdge(makeEdge("ev1", "old", "new", "evolves_from"));

    const engine = new EvolutionAssessmentEngine();
    const result = engine.assess(graph, DOMAIN, ["new"]);
    // 2 versions over 90 days = density 0.022, delta = 0.002
    expect(result.passed).toBe(true);
    expect(result.rollback_required).toBe(false);
  });

  it("uses configurable thresholds", () => {
    graph.addNode(makeNode("v1", 2, 2));
    graph.addNode(makeNode("v2", 0, 0));
    graph.addEdge(makeEdge("ev1", "v1", "v2", "evolves_from"));

    const strict = new EvolutionAssessmentEngine({ coherence_delta_max: 0.01 });
    const lenient = new EvolutionAssessmentEngine({ coherence_delta_max: 0.9 });

    const strictResult = strict.assess(graph, DOMAIN, ["v2"]);
    const lenientResult = lenient.assess(graph, DOMAIN, ["v2"]);

    // Same data, different thresholds
    expect(strictResult.coherence_delta).toBe(lenientResult.coherence_delta);
    expect(lenientResult.passed).toBe(true);
  });
});
