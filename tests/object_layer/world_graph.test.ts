import { describe, expect, it } from "vitest";
import type { ArtifactNode, StructureNode } from "../../src/object_layer/nodes.js";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { createTestStructureNode, createTestArtifactNode } from "../helpers/test_nodes.js";

function now(): number {
  return Date.now();
}

function makeStructure(id: string, domain = "world-a"): StructureNode {
  return createTestStructureNode({
    id,
    domain,
    structure_type: "schema",
    schema: { fields: [{ name: "x", type: "string" }] }
  });
}

function makeArtifact(id: string, domain = "world-a"): ArtifactNode {
  return createTestArtifactNode({
    id,
    domain,
    artifact_type: "report",
    content_ref: `memory://${id}`,
  });
}

describe("WorldGraph", () => {
  it("supports node CRUD and soft delete", () => {
    const graph = new WorldGraph();
    graph.addNode(makeStructure("n1"));

    const updated = graph.updateNode("n1", { version: "1.0.1" });
    expect(updated.version).toBe("1.0.1");

    const removed = graph.removeNode("n1");
    expect(removed.meta.archived).toBe(true);

    const visible = graph.queryNodes();
    expect(visible).toHaveLength(0);

    const withArchived = graph.queryNodes({ includeArchived: true });
    expect(withArchived).toHaveLength(1);
  });

  it("validates edge endpoints and domain", () => {
    const graph = new WorldGraph();
    graph.addNode(makeStructure("s1", "world-a"));
    graph.addNode(makeArtifact("a1", "world-a"));

    graph.addEdge({
      id: "e1",
      from_node_id: "s1",
      to_node_id: "a1",
      relation: "produces",
      domain: "world-a",
      created_at: now()
    });

    expect(() =>
      graph.addEdge({
        id: "e2",
        from_node_id: "s1",
        to_node_id: "a1",
        relation: "references",
        domain: "world-b",
        created_at: now()
      })
    ).toThrow(/domain/i);
  });

  it("supports neighbors and subgraph extraction", () => {
    const graph = new WorldGraph();
    graph.addNode(makeStructure("s1"));
    graph.addNode(makeStructure("s2"));
    graph.addNode(makeArtifact("a1"));
    graph.addEdge({
      id: "e1",
      from_node_id: "s1",
      to_node_id: "a1",
      relation: "produces",
      domain: "world-a",
      created_at: now()
    });
    graph.addEdge({
      id: "e2",
      from_node_id: "s2",
      to_node_id: "s1",
      relation: "depends_on",
      domain: "world-a",
      created_at: now()
    });

    const out = graph.getNeighbors("s1", "out");
    expect(out.map((n) => n.id)).toEqual(["a1"]);

    const inNodes = graph.getNeighbors("s1", "in");
    expect(inNodes.map((n) => n.id)).toEqual(["s2"]);

    const byRelation = graph.getNeighbors("s1", "in", "depends_on");
    expect(byRelation.map((n) => n.id)).toEqual(["s2"]);

    const sub = graph.getSubgraph(["s1", "a1"]);
    expect(sub.nodes).toHaveLength(2);
    expect(sub.edges).toHaveLength(1);
    expect(sub.edges[0].id).toBe("e1");
  });

  it("rejects node type mutation on update", () => {
    const graph = new WorldGraph();
    graph.addNode(makeStructure("s1"));
    expect(() =>
      graph.updateNode("s1", {
        type: "artifact"
      })
    ).toThrow(/immutable/i);
  });

  it("filters query by type, domain and meta", () => {
    const graph = new WorldGraph();
    graph.addNode(makeStructure("s1", "world-a"));
    graph.addNode(makeStructure("s2", "world-b"));
    graph.addNode(makeArtifact("a1", "world-a"));
    graph.updateNode("a1", { meta: { tier: "gold" } });

    expect(graph.queryNodes({ type: "structure" })).toHaveLength(2);
    expect(graph.queryNodes({ domain: "world-a" })).toHaveLength(2);
    expect(graph.queryNodes({ meta: { tier: "gold" } }).map((n) => n.id)).toEqual(["a1"]);
  });
});
