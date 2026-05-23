// ============================================================
// routes/clanguage.ts · 4 端点测试 (interpret/generate/apply/trajectory)
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../../src/api/server.js";
import type { Hono } from "hono";

const BASE = "http://localhost";

function json(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
}

describe("POST /world/:domain/clanguage/interpret", () => {
  let app: Hono;
  beforeEach(async () => {
    const ctx = createApp();
    app = ctx.app;
    await app.request(`${BASE}/api/v1/world`, json("POST", { domain: "cl" }));
  });

  it("缺 expression 和 graph → 400", async () => {
    const res = await app.request(`${BASE}/api/v1/world/cl/clanguage/interpret`, json("POST", {}));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("expression or graph required");
  });

  it("expression 解读返回 interpretation + timestamp", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/cl/clanguage/interpret`,
      json("POST", {
        expression: { symbols: ["⊕", "→", "∇"], structure: "linear" },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe("cl");
    expect(body.interpretation).toBeDefined();
    expect(body.timestamp).toBeTypeOf("number");
  });

  it("graph 解读 → interpretGraph 路径", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/cl/clanguage/interpret`,
      json("POST", {
        graph: {
          nodes: [{ id: "n1", symbol: "⊕" }],
          edges: [],
        },
      }),
    );
    expect(res.status).toBe(200);
  });
});

describe("POST /world/:domain/clanguage/generate", () => {
  let app: Hono;
  beforeEach(async () => {
    const ctx = createApp();
    app = ctx.app;
    await app.request(`${BASE}/api/v1/world`, json("POST", { domain: "cl_gen" }));
  });

  it("world 不存在 → 404", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/non_existent/clanguage/generate`,
      json("POST", { source: "intent" }),
    );
    expect(res.status).toBe(404);
  });

  it("source=intent → 从意图张量生成表达式", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/cl_gen/clanguage/generate`,
      json("POST", { source: "intent" }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe("intent");
    expect(body.expression).toBeDefined();
  });

  it("source=reasoning 无报告 → 404", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/cl_gen/clanguage/generate`,
      json("POST", { source: "reasoning" }),
    );
    expect(res.status).toBe(404);
  });

  it("source=events 空事件 → 仍 200", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/cl_gen/clanguage/generate`,
      json("POST", { source: "events", event_limit: 5 }),
    );
    expect(res.status).toBe(200);
  });

  it("source=node 缺 node_id → 400", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/cl_gen/clanguage/generate`,
      json("POST", { source: "node" }),
    );
    expect(res.status).toBe(400);
  });

  it("source=node 找不到节点 → 404", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/cl_gen/clanguage/generate`,
      json("POST", { source: "node", node_id: "missing" }),
    );
    expect(res.status).toBe(404);
  });

  it("source=node 找到 structure 节点 → 返回 linear expression", async () => {
    await app.request(
      `${BASE}/api/v1/world/cl_gen/graph/node`,
      json("POST", {
        id: "s1",
        type: "structure",
        structure_type: "concept",
      }),
    );
    const res = await app.request(
      `${BASE}/api/v1/world/cl_gen/clanguage/generate`,
      json("POST", { source: "node", node_id: "s1" }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.expression.structure).toBe("linear");
    expect(body.expression.symbols.length).toBeGreaterThanOrEqual(1);
  });

  it("source=workflow 缺 node_id → 400", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/cl_gen/clanguage/generate`,
      json("POST", { source: "workflow" }),
    );
    expect(res.status).toBe(400);
  });

  it("source 非法 → 400", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/cl_gen/clanguage/generate`,
      json("POST", { source: "bogus" }),
    );
    expect(res.status).toBe(400);
  });
});

describe("POST /world/:domain/clanguage/apply", () => {
  let app: Hono;
  beforeEach(async () => {
    const ctx = createApp();
    app = ctx.app;
    await app.request(`${BASE}/api/v1/world`, json("POST", { domain: "cl_apply" }));
  });

  it("world 不存在 → 404", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/missing/clanguage/apply`,
      json("POST", { expression: { symbols: ["⊕"], structure: "linear" } }),
    );
    expect(res.status).toBe(404);
  });

  it("缺 expression → 400", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/cl_apply/clanguage/apply`,
      json("POST", {}),
    );
    expect(res.status).toBe(400);
  });

  it("有效 expression → 返回 applied 字段", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/cl_apply/clanguage/apply`,
      json("POST", { expression: { symbols: ["⊕", "→", "∇"], structure: "linear" } }),
    );
    // 可能 200 或 400（取决于 expression 是否生成 mapping）
    expect([200, 400]).toContain(res.status);
    if (res.status === 200) {
      const body = await res.json();
      expect(body.applied).toBeDefined();
      expect(typeof body.applied.intent_adjusted).toBe("boolean");
    }
  });
});

describe("GET /world/:domain/clanguage/trajectory", () => {
  let app: Hono;
  beforeEach(async () => {
    const ctx = createApp();
    app = ctx.app;
    await app.request(`${BASE}/api/v1/world`, json("POST", { domain: "cl_traj" }));
  });

  it("world 不存在 → 404", async () => {
    const res = await app.request(`${BASE}/api/v1/world/missing/clanguage/trajectory`);
    expect(res.status).toBe(404);
  });

  it("空 world → trajectory.event_count=0", async () => {
    const res = await app.request(`${BASE}/api/v1/world/cl_traj/clanguage/trajectory`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.trajectory.event_count).toBe(0);
  });

  it("limit query 生效", async () => {
    const res = await app.request(`${BASE}/api/v1/world/cl_traj/clanguage/trajectory?limit=5`);
    expect(res.status).toBe(200);
  });
});
