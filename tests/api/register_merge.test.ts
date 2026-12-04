// ============================================================
// RSN-024: register mode=merge（图谱演进）
// ============================================================

import { describe, it, expect } from "vitest";
import { createApp } from "../../src/api/server.js";

const BASE = "http://localhost";

function post(app: ReturnType<typeof createApp>["app"], body: unknown) {
  return app.request(`${BASE}/api/v1/world/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("register merge", () => {
  it("upserts changed/new nodes and skips unchanged ones", async () => {
    const { app } = createApp();

    const base = await post(app, {
      domain: "merge_probe",
      items: [
        { id: "a", name: "A", type_hint: "structure" },
        { id: "b", name: "B", type_hint: "structure", depends_on: ["a"] },
      ],
    });
    expect(base.status).toBe(201);

    const merged = await post(app, {
      domain: "merge_probe",
      mode: "merge",
      items: [
        { id: "a", name: "A", type_hint: "structure" },          // 不变
        { id: "b", name: "B2", type_hint: "structure", depends_on: ["a"] }, // 改名
        { id: "c", name: "C", type_hint: "structure" },          // 新增
      ],
    });
    expect(merged.status).toBe(200);

    const body = (await merged.json()) as any;
    expect(body.mode).toBe("merge");
    expect(body.nodes_added).toBe(1);
    expect(body.nodes_updated).toBe(1);
    expect(body.nodes_unchanged).toBe(1);
    expect(body.edges_unchanged).toBe(1);
    expect(body.errors).toEqual([]);

    const graph = (await (await app.request(`${BASE}/api/v1/world/merge_probe/graph`)).json()) as any;
    const ids = graph.nodes.map((n: any) => n.id).sort();
    expect(ids).toEqual(["a", "b", "c"]);
    expect(graph.nodes.find((n: any) => n.id === "b").name).toBe("B2");
  });

  it("still 409s without mode=merge", async () => {
    const { app } = createApp();
    await post(app, {
      domain: "merge_conflict",
      items: [{ id: "a", name: "A", type_hint: "structure" }],
    });

    const res = await post(app, {
      domain: "merge_conflict",
      items: [{ id: "a", name: "changed", type_hint: "structure" }],
    });
    expect(res.status).toBe(409);
  });

  it("creates the world when mode=merge targets a missing domain", async () => {
    const { app } = createApp();
    const res = await post(app, {
      domain: "merge_new",
      mode: "merge",
      items: [{ id: "a", name: "A", type_hint: "structure" }],
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as any;
    expect(body.nodes_created).toBe(1);
  });
});
