// ============================================================
// RSN-023: 世界软删除 / 恢复 / 对账 / 修复
// ============================================================

import { describe, it, expect } from "vitest";
import { createApp } from "../../src/api/server.js";
import { createTestStructureNode } from "../helpers/test_nodes.js";

const BASE = "http://localhost";

function json(body: unknown) {
  return {
    method: "POST" as const,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

async function register(app: ReturnType<typeof createApp>["app"], domain: string) {
  const res = await app.request(`${BASE}/api/v1/world/register`, json({
    domain,
    items: [{ id: "n1", name: "N1", type_hint: "structure" }],
  }));
  expect(res.status).toBe(201);
}

describe("world soft delete", () => {
  it("archives, hides, then restores", async () => {
    const { app } = createApp();
    await register(app, "soft_del");

    const del = await app.request(`${BASE}/api/v1/world/soft_del`, { method: "DELETE" });
    expect(del.status).toBe(200);
    expect(((await del.json()) as any).archived).toBe(true);

    const hidden = (await (await app.request(`${BASE}/api/v1/world`)).json()) as any;
    expect(hidden.worlds.find((w: any) => w.domain === "soft_del")).toBeUndefined();

    const withArchived = (await (await app.request(`${BASE}/api/v1/world?include_archived=1`)).json()) as any;
    const archived = withArchived.worlds.find((w: any) => w.domain === "soft_del");
    expect(archived).toBeDefined();
    expect(archived.meta.status).toBe("archived");

    const restore = await app.request(`${BASE}/api/v1/world/soft_del/restore`, { method: "POST" });
    expect(restore.status).toBe(200);

    const visible = (await (await app.request(`${BASE}/api/v1/world`)).json()) as any;
    expect(visible.worlds.find((w: any) => w.domain === "soft_del")).toBeDefined();
  });

  it("404s on deleting an unknown world", async () => {
    const { app } = createApp();
    const res = await app.request(`${BASE}/api/v1/world/nope`, { method: "DELETE" });
    expect(res.status).toBe(404);
  });
});

describe("world reconcile", () => {
  it("reports ok for a consistent world", async () => {
    const { app } = createApp();
    await register(app, "recon_ok");

    const res = await app.request(`${BASE}/api/v1/world/recon_ok/verify`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.ok).toBe(true);
    expect(body.missing_nodes).toEqual([]);
    expect(body.expected_nodes).toBe(1);
    expect(body.actual_nodes).toBe(1);
  });

  it("detects drift from graph_ops and repairs it", async () => {
    const { app, manager } = createApp();
    await register(app, "recon_drift");

    // 制造漂移：记录里有一条 add_node，但图里没有这个节点
    const world = manager.get("recon_drift")!;
    world.graphOpLog.append({
      domain: "recon_drift",
      operation: "add_node",
      target_id: "ghost",
      after: createTestStructureNode({ id: "ghost", domain: "recon_drift" }),
    });

    const verify = (await (await app.request(`${BASE}/api/v1/world/recon_drift/verify`)).json()) as any;
    expect(verify.ok).toBe(false);
    expect(verify.missing_nodes).toContain("ghost");

    const repair = await app.request(`${BASE}/api/v1/world/recon_drift/repair`, { method: "POST" });
    expect(repair.status).toBe(200);
    const repaired = (await repair.json()) as any;
    expect(repaired.repaired_nodes).toBe(1);
    expect(repaired.ok).toBe(true);

    const graph = (await (await app.request(`${BASE}/api/v1/world/recon_drift/graph`)).json()) as any;
    expect(graph.nodes.find((n: any) => n.id === "ghost")).toBeDefined();
  });
});
