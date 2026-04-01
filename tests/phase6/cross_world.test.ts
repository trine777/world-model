// ============================================================
// Phase 6 Tests: MUL-003/004 Cross-World Edge Management
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { CrossWorldEdgeStore, CrossWorldConsistencyScanner } from "../../src/multi_world/cross_world.js";
import { WorldManager } from "../../src/api/world_manager.js";
import type { StructureNode } from "../../src/object_layer/nodes.js";

const now = Date.now();

function makeNode(id: string, domain: string): StructureNode {
  return {
    id, type: "structure", version: "1.0", domain,
    created_at: now, updated_at: now, meta: {},
    structure_type: "schema", schema: {},
  };
}

// --- MUL-003: CrossWorldEdge Store ---

describe("MUL-003: CrossWorldEdgeStore", () => {
  let store: CrossWorldEdgeStore;

  beforeEach(() => { store = new CrossWorldEdgeStore(); });

  it("adds and retrieves cross-world edge", () => {
    const edge = store.add({
      from_domain: "w1", from_node_id: "n1",
      to_domain: "w2", to_node_id: "n2",
      relation: "cross_ref",
    });
    expect(edge.id).toBeDefined();
    expect(store.get(edge.id)?.from_domain).toBe("w1");
  });

  it("lists by domain", () => {
    store.add({ from_domain: "w1", from_node_id: "n1", to_domain: "w2", to_node_id: "n2", relation: "cross_ref" });
    store.add({ from_domain: "w3", from_node_id: "n3", to_domain: "w4", to_node_id: "n4", relation: "cross_ref" });
    expect(store.listByDomain("w1")).toHaveLength(1);
    expect(store.listByDomain("w2")).toHaveLength(1);
    expect(store.listByDomain("w5")).toHaveLength(0);
  });

  it("marks edge as stale", () => {
    const edge = store.add({ from_domain: "w1", from_node_id: "n1", to_domain: "w2", to_node_id: "n2", relation: "cross_ref" });
    expect(store.markStale(edge.id)).toBe(true);
    expect(store.get(edge.id)?.stale).toBe(true);
  });

  it("removes edge", () => {
    const edge = store.add({ from_domain: "w1", from_node_id: "n1", to_domain: "w2", to_node_id: "n2", relation: "cross_ref" });
    expect(store.remove(edge.id)).toBe(true);
    expect(store.get(edge.id)).toBeUndefined();
  });
});

// --- MUL-004: Consistency Scanner ---

describe("MUL-004: CrossWorldConsistencyScanner", () => {
  let edgeStore: CrossWorldEdgeStore;
  let manager: WorldManager;
  let scanner: CrossWorldConsistencyScanner;

  beforeEach(() => {
    edgeStore = new CrossWorldEdgeStore();
    manager = new WorldManager();
    scanner = new CrossWorldConsistencyScanner(edgeStore, manager);
  });

  it("returns no alerts for valid cross-world edges", () => {
    const w1 = manager.create("w1");
    const w2 = manager.create("w2");
    w1.graph.addNode(makeNode("n1", "w1"));
    w2.graph.addNode(makeNode("n2", "w2"));
    edgeStore.add({ from_domain: "w1", from_node_id: "n1", to_domain: "w2", to_node_id: "n2", relation: "cross_ref" });

    const alerts = scanner.scan();
    expect(alerts).toHaveLength(0);
  });

  it("detects missing target world", () => {
    manager.create("w1");
    const w1 = manager.get("w1")!;
    w1.graph.addNode(makeNode("n1", "w1"));
    edgeStore.add({ from_domain: "w1", from_node_id: "n1", to_domain: "gone", to_node_id: "n2", relation: "cross_ref" });

    const alerts = scanner.scan();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].type).toBe("missing_target_world");
  });

  it("detects stale target node (archived)", () => {
    const w1 = manager.create("w1");
    const w2 = manager.create("w2");
    w1.graph.addNode(makeNode("n1", "w1"));
    w2.graph.addNode(makeNode("n2", "w2"));
    w2.graph.removeNode("n2"); // soft delete

    edgeStore.add({ from_domain: "w1", from_node_id: "n1", to_domain: "w2", to_node_id: "n2", relation: "cross_ref" });

    const alerts = scanner.scan();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].type).toBe("stale_target");
    expect(edgeStore.list()[0].stale).toBe(true);
  });

  it("handles multiple edges with mixed validity", () => {
    const w1 = manager.create("w1");
    const w2 = manager.create("w2");
    w1.graph.addNode(makeNode("n1", "w1"));
    w2.graph.addNode(makeNode("n2", "w2"));

    edgeStore.add({ from_domain: "w1", from_node_id: "n1", to_domain: "w2", to_node_id: "n2", relation: "cross_ref" }); // valid
    edgeStore.add({ from_domain: "w1", from_node_id: "n1", to_domain: "w2", to_node_id: "missing", relation: "cross_ref" }); // stale

    const alerts = scanner.scan();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].type).toBe("stale_target");
  });
});
