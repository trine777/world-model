// ============================================================
// Phase 5 Tests: INF-003 SQLite Persistence
// ============================================================

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { SqliteStore } from "../../src/persistence/sqlite_store.js";
import type { StructureNode, FlowNode, ArtifactNode } from "../../src/object_layer/nodes.js";
import type { WorldEdge } from "../../src/object_layer/edges.js";
import { createTestStructureNode } from "../helpers/test_nodes.js";

const now = Date.now();

let store: SqliteStore;

beforeEach(() => { store = new SqliteStore(); });
afterEach(() => { store.close(); });

function makeNode(id: string): StructureNode {
  return createTestStructureNode({
    id,
    domain: "test",
    structure_type: "schema",
    schema: { field: "string" },
  });
}

function makeEdge(id: string, from: string, to: string): WorldEdge {
  return { id, from_node_id: from, to_node_id: to, relation: "depends_on", domain: "test", created_at: now };
}

// --- Nodes ---

describe("INF-003: Node persistence", () => {
  it("saves and retrieves a node", () => {
    store.saveNode(makeNode("n1"));
    const node = store.getNode("n1");
    expect(node).toBeDefined();
    expect(node!.id).toBe("n1");
    expect((node as StructureNode).schema.field).toBe("string");
  });

  it("lists nodes by domain", () => {
    store.saveNode(makeNode("n1"));
    store.saveNode(makeNode("n2"));
    expect(store.getNodesByDomain("test")).toHaveLength(2);
    expect(store.getNodesByDomain("other")).toHaveLength(0);
  });

  it("upserts on duplicate id", () => {
    store.saveNode(makeNode("n1"));
    const updated = { ...makeNode("n1"), version: "2.0" };
    store.saveNode(updated);
    expect(store.getNode("n1")!.version).toBe("2.0");
  });

  it("deletes a node", () => {
    store.saveNode(makeNode("n1"));
    expect(store.deleteNode("n1")).toBe(true);
    expect(store.getNode("n1")).toBeUndefined();
  });
});

// --- Edges ---

describe("INF-003: Edge persistence", () => {
  it("saves and retrieves edges", () => {
    store.saveEdge(makeEdge("e1", "n1", "n2"));
    const edges = store.getEdgesByDomain("test");
    expect(edges).toHaveLength(1);
    expect(edges[0].from_node_id).toBe("n1");
  });

  it("deletes an edge", () => {
    store.saveEdge(makeEdge("e1", "n1", "n2"));
    expect(store.deleteEdge("e1")).toBe(true);
    expect(store.getEdgesByDomain("test")).toHaveLength(0);
  });
});

// --- Events ---

describe("INF-003: Event persistence", () => {
  it("saves and retrieves events", () => {
    store.saveEvent({
      id: "evt-1", domain: "test", type: "flow_started",
      source: { kind: "agent", id: "a1" },
      payload: { data: true }, timestamp: now,
    });
    const events = store.getEventsByDomain("test");
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("flow_started");
    expect((events[0].payload as any).data).toBe(true);
  });

  it("ignores duplicate event id", () => {
    const evt = {
      id: "evt-dup", domain: "test", type: "flow_started",
      source: { kind: "agent" as const, id: "a1" },
      payload: {}, timestamp: now,
    };
    store.saveEvent(evt);
    store.saveEvent(evt);
    expect(store.getEventsByDomain("test")).toHaveLength(1);
  });
});

// --- Injected Intents ---

describe("INF-003: Injected intent persistence", () => {
  it("saves and retrieves intents", () => {
    store.saveInjectedIntent({
      id: "inj-1", domain: "test",
      overrides: { exploration: 0.9 },
      mode: "override", reason: "test",
      ttl: 3600, created_at: now, expires_at: now + 3600000,
      status: "active",
    });
    const intents = store.getInjectedIntentsByDomain("test");
    expect(intents).toHaveLength(1);
    expect(intents[0].overrides.exploration).toBe(0.9);
  });
});

// --- Escalations ---

describe("INF-003: Escalation persistence", () => {
  it("saves and retrieves escalations", () => {
    store.saveEscalation({
      id: "esc-1", domain: "test", type: "ambiguity",
      context: { reason: "unclear" },
      options: [{ id: "a", label: "Approve", action: "intent_update" }],
      status: "pending", deadline: now + 86400000, created_at: now,
    });
    const escs = store.getEscalationsByDomain("test");
    expect(escs).toHaveLength(1);
    expect(escs[0].type).toBe("ambiguity");
    expect(escs[0].options).toHaveLength(1);
  });
});

// --- Graph Export/Import ---

describe("INF-003: Graph snapshot", () => {
  it("exports and imports full graph", () => {
    store.saveNode(makeNode("n1"));
    store.saveNode(makeNode("n2"));
    store.saveEdge(makeEdge("e1", "n1", "n2"));

    const exported = store.exportGraph("test");
    expect(exported.nodes).toHaveLength(2);
    expect(exported.edges).toHaveLength(1);

    // Import into fresh store
    const store2 = new SqliteStore();
    store2.importGraph(exported.nodes, exported.edges);
    expect(store2.getNodesByDomain("test")).toHaveLength(2);
    expect(store2.getEdgesByDomain("test")).toHaveLength(1);
    store2.close();
  });

  it("clear removes all data", () => {
    store.saveNode(makeNode("n1"));
    store.saveEdge(makeEdge("e1", "n1", "n2"));
    store.clear();
    expect(store.getNodesByDomain("test")).toHaveLength(0);
    expect(store.getEdgesByDomain("test")).toHaveLength(0);
  });
});
