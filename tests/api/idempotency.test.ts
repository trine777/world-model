// ============================================================
// RSN-021: 幂等性 — register / node / edge / batch
// ============================================================

import { describe, it, expect } from "vitest";
import { createApp } from "../../src/api/server.js";

const BASE = "http://localhost";

function json(body: unknown, method: "POST" = "POST") {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

async function post(app: ReturnType<typeof createApp>["app"], path: string, body: unknown) {
  const res = await app.request(`${BASE}${path}`, json(body));
  return { status: res.status, body: (await res.json()) as any };
}

describe("register idempotency", () => {
  it("returns 200 duplicate for the same payload", async () => {
    const { app } = createApp();
    const payload = {
      domain: "idem_register",
      items: [{ id: "n1", name: "节点一", type_hint: "structure" }],
    };

    const first = await post(app, "/api/v1/world/register", payload);
    expect(first.status).toBe(201);

    const second = await post(app, "/api/v1/world/register", payload);
    expect(second.status).toBe(200);
    expect(second.body.duplicate).toBe(true);
    expect(second.body.nodes_created).toBe(0);
  });

  it("rejects a different payload for an existing domain with a hash hint", async () => {
    const { app } = createApp();
    await post(app, "/api/v1/world/register", {
      domain: "idem_register_conflict",
      items: [{ id: "n1", name: "版本 A", type_hint: "structure" }],
    });

    const res = await post(app, "/api/v1/world/register", {
      domain: "idem_register_conflict",
      items: [{ id: "n1", name: "版本 B", type_hint: "structure" }],
    });

    expect(res.status).toBe(409);
    expect(res.body.message).toContain("different registration");
    expect(res.body.message).toMatch(/[0-9a-f]{8}/);
  });
});

describe("node idempotency", () => {
  it("returns 200 unchanged when the node is identical", async () => {
    const { app } = createApp();
    await post(app, "/api/v1/world/register", {
      domain: "idem_node",
      items: [{ id: "seed", name: "seed", type_hint: "structure" }],
    });

    const node = { id: "n1", type: "structure", structure_type: "component", name: "节点一", description: "d" };
    const first = await post(app, "/api/v1/world/idem_node/graph/node", node);
    expect(first.status).toBe(201);

    const second = await post(app, "/api/v1/world/idem_node/graph/node", node);
    expect(second.status).toBe(200);
    expect(second.body.unchanged).toBe(true);
    expect(second.body.node.id).toBe("n1");
  });

  it("409s on changed payload without upsert, 200s with upsert", async () => {
    const { app } = createApp();
    await post(app, "/api/v1/world/register", {
      domain: "idem_node_up",
      items: [{ id: "seed", name: "seed", type_hint: "structure" }],
    });

    await post(app, "/api/v1/world/idem_node_up/graph/node", {
      id: "n1", type: "structure", structure_type: "component", name: "旧名字",
    });

    const conflict = await post(app, "/api/v1/world/idem_node_up/graph/node", {
      id: "n1", type: "structure", structure_type: "component", name: "新名字",
    });
    expect(conflict.status).toBe(409);
    expect(conflict.body.message).toContain("upsert");

    const upserted = await post(app, "/api/v1/world/idem_node_up/graph/node", {
      id: "n1", type: "structure", structure_type: "component", name: "新名字", upsert: true,
    });
    expect(upserted.status).toBe(200);
    expect(upserted.body.updated).toBe(true);
    expect(upserted.body.node.name).toBe("新名字");
  });
});

describe("edge idempotency", () => {
  async function seeded() {
    const { app } = createApp();
    await post(app, "/api/v1/world/register", {
      domain: "idem_edge",
      items: [
        { id: "a", name: "A", type_hint: "structure" },
        { id: "b", name: "B", type_hint: "structure" },
      ],
    });
    return app;
  }

  it("returns 200 unchanged for the same edge", async () => {
    const app = await seeded();
    const edge = { id: "e1", from_node_id: "a", to_node_id: "b", relation: "depends_on" };

    const first = await post(app, "/api/v1/world/idem_edge/graph/edge", edge);
    expect(first.status).toBe(201);

    const second = await post(app, "/api/v1/world/idem_edge/graph/edge", edge);
    expect(second.status).toBe(200);
    expect(second.body.unchanged).toBe(true);
  });

  it("409s when the same edge id points elsewhere", async () => {
    const app = await seeded();
    await post(app, "/api/v1/world/idem_edge/graph/edge", {
      id: "e1", from_node_id: "a", to_node_id: "b", relation: "depends_on",
    });

    const conflict = await post(app, "/api/v1/world/idem_edge/graph/edge", {
      id: "e1", from_node_id: "b", to_node_id: "a", relation: "depends_on",
    });
    expect(conflict.status).toBe(409);
    expect(conflict.body.message).toContain("upsert");
  });
});

describe("batch idempotency", () => {
  it("skips identical nodes/edges on a second run", async () => {
    const { app } = createApp();
    await post(app, "/api/v1/world/register", {
      domain: "idem_batch",
      items: [{ id: "seed", name: "seed", type_hint: "structure" }],
    });

    const payload = {
      nodes: [
        { id: "n1", type: "structure", structure_type: "component", name: "N1" },
        { id: "n2", type: "structure", structure_type: "component", name: "N2" },
      ],
      edges: [{ id: "e1", from_node_id: "n1", to_node_id: "n2", relation: "depends_on" }],
    };

    const first = await post(app, "/api/v1/world/idem_batch/graph/batch", payload);
    expect(first.status).toBe(201);
    expect(first.body.added_nodes).toBe(2);

    const second = await post(app, "/api/v1/world/idem_batch/graph/batch", payload);
    expect(second.status).toBe(201);
    expect(second.body.added_nodes).toBe(0);
    expect(second.body.skipped_nodes).toBe(2);
    expect(second.body.skipped_edges).toBe(1);
  });
});
