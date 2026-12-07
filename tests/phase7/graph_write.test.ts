// ============================================================
// Graph Write API 测试
// POST /world/:domain/graph/node, /graph/edge, /graph/batch
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../../src/api/server.js";
import type { Hono } from "hono";

const BASE = "http://localhost";

function json(body: unknown) {
  return {
    method: "POST" as const,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

describe("Graph Write API", () => {
  let app: Hono;

  beforeEach(async () => {
    const ctx = createApp();
    app = ctx.app;
    // Create a test world
    await app.request(`${BASE}/api/v1/world`, json({ domain: "gw_test" }));
  });

  // ── POST /graph/node ──────────────────────────────────────

  it("adds a structure node", async () => {
    const res = await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json({
      id: "organ_code_forge",
      type: "structure",
      structure_type: "organ",
      schema: { stage: "development", nails: 12 },
      meta: { english: "Code Forge" },
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.node.id).toBe("organ_code_forge");
    expect(body.node.type).toBe("structure");
    expect(body.node.domain).toBe("gw_test");
    expect(body.node.structure_type).toBe("organ");
  });

  it("adds a flow node", async () => {
    const res = await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json({
      id: "flow_build",
      type: "flow",
      inputs: ["src"],
      outputs: ["dist"],
      steps: [{ step_id: "s1", name: "compile", inputs: ["src"], outputs: ["dist"] }],
      status: "active",
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.node.type).toBe("flow");
    expect(body.node.status).toBe("active");
  });

  it("adds an artifact node", async () => {
    const res = await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json({
      id: "art_readme",
      type: "artifact",
      artifact_type: "document",
      content_ref: "docs/README.md",
      eval_metrics: { quality: 0.9 },
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.node.type).toBe("artifact");
  });

  it("treats an identical duplicate as unchanged (RSN-021)", async () => {
    const node = { id: "dup1", type: "structure", structure_type: "test", schema: {} };
    await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json(node));
    const res = await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json(node));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.unchanged).toBe(true);
    expect(body.node.id).toBe("dup1");
  });

  it("rejects a same-id node with different content", async () => {
    await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json({
      id: "dup2", type: "structure", structure_type: "test", schema: {},
    }));
    const res = await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json({
      id: "dup2", type: "structure", structure_type: "different", schema: {},
    }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("conflict");
  });

  it("rejects invalid node type", async () => {
    const res = await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json({
      id: "bad1", type: "unknown_type",
    }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("validation_error");
  });

  it("returns 404 for non-existent world", async () => {
    const res = await app.request(`${BASE}/api/v1/world/nope/graph/node`, json({
      id: "n1", type: "structure", structure_type: "test", schema: {},
    }));
    expect(res.status).toBe(404);
  });

  // ── POST /graph/edge ──────────────────────────────────────

  it("adds an edge between nodes", async () => {
    // Create two nodes first
    await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json({
      id: "n1", type: "structure", structure_type: "organ", schema: {},
    }));
    await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json({
      id: "n2", type: "structure", structure_type: "organ", schema: {},
    }));

    const res = await app.request(`${BASE}/api/v1/world/gw_test/graph/edge`, json({
      id: "e1", from_node_id: "n1", to_node_id: "n2", relation: "depends_on",
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.edge.from_node_id).toBe("n1");
    expect(body.edge.to_node_id).toBe("n2");
    expect(body.edge.relation).toBe("depends_on");
    expect(body.edge.domain).toBe("gw_test");
  });

  it("rejects edge with non-existent node", async () => {
    await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json({
      id: "exists", type: "structure", structure_type: "test", schema: {},
    }));
    const res = await app.request(`${BASE}/api/v1/world/gw_test/graph/edge`, json({
      id: "e_bad", from_node_id: "exists", to_node_id: "ghost", relation: "depends_on",
    }));
    expect(res.status).toBe(409);
  });

  it("rejects invalid edge relation", async () => {
    const res = await app.request(`${BASE}/api/v1/world/gw_test/graph/edge`, json({
      id: "e_bad2", from_node_id: "a", to_node_id: "b", relation: "invalid_rel",
    }));
    expect(res.status).toBe(400);
  });

  // ── POST /graph/batch ─────────────────────────────────────

  it("batch adds nodes and edges", async () => {
    const res = await app.request(`${BASE}/api/v1/world/gw_test/graph/batch`, json({
      nodes: [
        { id: "b1", type: "structure", structure_type: "organ", schema: {} },
        { id: "b2", type: "structure", structure_type: "organ", schema: {} },
        { id: "b3", type: "structure", structure_type: "nail", schema: {} },
      ],
      edges: [
        { id: "be1", from_node_id: "b1", to_node_id: "b2", relation: "depends_on" },
        { id: "be2", from_node_id: "b1", to_node_id: "b3", relation: "produces" },
      ],
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.added_nodes).toBe(3);
    expect(body.added_edges).toBe(2);
    expect(body.errors).toEqual([]);
  });

  it("batch reports partial errors (207)", async () => {
    // Add a node first so we get a conflicting duplicate (different content)
    await app.request(`${BASE}/api/v1/world/gw_test/graph/node`, json({
      id: "pre_existing", type: "structure", structure_type: "test", schema: {},
    }));

    const res = await app.request(`${BASE}/api/v1/world/gw_test/graph/batch`, json({
      nodes: [
        { id: "pre_existing", type: "structure", structure_type: "conflict", schema: {} }, // conflict
        { id: "new_one", type: "structure", structure_type: "test", schema: {} },
      ],
      edges: [],
    }));
    expect(res.status).toBe(207);
    const body = await res.json();
    expect(body.added_nodes).toBe(1);
    expect(body.errors.length).toBe(1);
    expect(body.errors[0].kind).toBe("node");
  });

  // ── End-to-end: write → read via viz/graph ────────────────

  it("written nodes appear in viz/graph", async () => {
    await app.request(`${BASE}/api/v1/world/gw_test/graph/batch`, json({
      nodes: [
        { id: "v1", type: "structure", structure_type: "organ", schema: {}, meta: { name: "Harvester" } },
        { id: "v2", type: "structure", structure_type: "organ", schema: {}, meta: { name: "Forge" } },
      ],
      edges: [
        { id: "ve1", from_node_id: "v1", to_node_id: "v2", relation: "depends_on" },
      ],
    }));

    const res = await app.request(`${BASE}/api/v1/world/gw_test/viz/graph`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.nodes.length).toBe(2);
    expect(body.links.length).toBe(1);
    expect(body.links[0].source).toBe("v1");
    expect(body.links[0].target).toBe("v2");
  });
});
