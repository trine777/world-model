import { describe, expect, it } from "vitest";
import { CoherenceEngine } from "../../src/law_layer/coherence_engine.js";
import type { WorldEdge } from "../../src/object_layer/edges.js";
import { WorldGraph } from "../../src/object_layer/world_graph.js";

function now(): number {
  return Date.now();
}

describe("CoherenceEngine LAW-002", () => {
  it("passes when edge endpoints exist and domains match", () => {
    const graph = new WorldGraph();
    graph.addNode({
      id: "n1",
      type: "structure",
      version: "1.0.0",
      domain: "world-a",
      created_at: now(),
      updated_at: now(),
      meta: {},
      structure_type: "schema",
      schema: {}
    });
    graph.addNode({
      id: "n2",
      type: "artifact",
      version: "1.0.0",
      domain: "world-a",
      created_at: now(),
      updated_at: now(),
      meta: {},
      artifact_type: "report",
      content_ref: "memory://n2",
      eval_metrics: {}
    });

    const engine = new CoherenceEngine({ getNode: (id) => graph.getNode(id) });
    const edge: WorldEdge = {
      id: "e1",
      from_node_id: "n1",
      to_node_id: "n2",
      relation: "produces",
      domain: "world-a",
      created_at: now()
    };
    const r = engine.checkReferenceIntegrity([edge]);
    expect(r.passed).toBe(true);
    expect(r.violations).toHaveLength(0);
  });

  it("fails when endpoint is missing", () => {
    const graph = new WorldGraph();
    const engine = new CoherenceEngine({ getNode: (id) => graph.getNode(id) });
    const edge: WorldEdge = {
      id: "e1",
      from_node_id: "n1",
      to_node_id: "n2",
      relation: "references",
      domain: "world-a",
      created_at: now()
    };
    const r = engine.checkReferenceIntegrity([edge]);
    expect(r.passed).toBe(false);
    expect(r.violations[0]).toMatch(/missing endpoint/);
  });
});

