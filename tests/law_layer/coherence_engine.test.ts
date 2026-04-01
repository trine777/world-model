import { describe, expect, it } from "vitest";
import { CoherenceEngine } from "../../src/law_layer/coherence_engine.js";
import type { WorldEdge } from "../../src/object_layer/edges.js";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { createTestStructureNode, createTestArtifactNode } from "../helpers/test_nodes.js";

function now(): number {
  return Date.now();
}

describe("CoherenceEngine LAW-002", () => {
  it("passes when edge endpoints exist and domains match", () => {
    const graph = new WorldGraph();
    graph.addNode(createTestStructureNode({
      id: "n1",
      version: "1.0.0",
      domain: "world-a",
      structure_type: "schema",
    }));
    graph.addNode(createTestArtifactNode({
      id: "n2",
      version: "1.0.0",
      domain: "world-a",
      artifact_type: "report",
      content_ref: "memory://n2",
    }));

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

