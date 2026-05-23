// ============================================================
// routes/feedback.ts + routes/context.ts 测试
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { rmSync, mkdirSync } from "node:fs";
import { createApp } from "../../src/api/server.js";
import { SqliteStore } from "../../src/persistence/sqlite_store.js";
import type { Hono } from "hono";

const BASE = "http://localhost";

function json(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
}

describe("POST /api/v1/feedback + GET /api/v1/feedback/:domain", () => {
  let app: Hono;
  const DB_DIR = "/tmp/wm_test_feedback";

  beforeEach(async () => {
    try {
      rmSync(DB_DIR, { recursive: true, force: true });
    } catch {}
    mkdirSync(DB_DIR, { recursive: true });
    const sqlite = new SqliteStore({ path: `${DB_DIR}/test.db` });
    const ctx = createApp({ sqlite });
    app = ctx.app;
    await app.request(`${BASE}/api/v1/world`, json("POST", { domain: "fb_test" }));
  });

  it("POST /feedback 校验失败 → 400 + validation_error", async () => {
    const res = await app.request(`${BASE}/api/v1/feedback`, json("POST", { domain: "x", content: "" }));
    expect(res.status).toBe(400);
  });

  it("POST /feedback world 不存在 → 404", async () => {
    const res = await app.request(
      `${BASE}/api/v1/feedback`,
      json("POST", { domain: "non_existent", content: "hello" }),
    );
    expect(res.status).toBe(404);
  });

  it("POST /feedback 成功 → 201 + 含 id/timestamp", async () => {
    const res = await app.request(
      `${BASE}/api/v1/feedback`,
      json("POST", { domain: "fb_test", content: "great tool", rating: 5 }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toMatch(/^fb-fb_test-/);
    expect(body.domain).toBe("fb_test");
    expect(body.content).toBe("great tool");
    expect(body.rating).toBe(5);
    expect(body.created_at).toBeTypeOf("number");
  });

  it("POST /feedback 无 rating → rating=null", async () => {
    const res = await app.request(
      `${BASE}/api/v1/feedback`,
      json("POST", { domain: "fb_test", content: "no rating" }),
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.rating).toBeNull();
  });

  it("GET /feedback/:domain world 不存在 → 404", async () => {
    const res = await app.request(`${BASE}/api/v1/feedback/non_existent`);
    expect(res.status).toBe(404);
  });

  it("GET /feedback/:domain 列出已提交 + 默认分页", async () => {
    await app.request(
      `${BASE}/api/v1/feedback`,
      json("POST", { domain: "fb_test", content: "fb1", rating: 4 }),
    );
    await app.request(
      `${BASE}/api/v1/feedback`,
      json("POST", { domain: "fb_test", content: "fb2", rating: 3 }),
    );
    const res = await app.request(`${BASE}/api/v1/feedback/fb_test`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe("fb_test");
    expect(body.feedbacks.length).toBeGreaterThanOrEqual(2);
    expect(body.limit).toBe(100);
    expect(body.offset).toBe(0);
  });

  it("GET /feedback/:domain 支持 limit/offset 查询参数", async () => {
    for (let i = 0; i < 5; i++) {
      await app.request(
        `${BASE}/api/v1/feedback`,
        json("POST", { domain: "fb_test", content: `fb${i}` }),
      );
    }
    const res = await app.request(`${BASE}/api/v1/feedback/fb_test?limit=2&offset=1`);
    const body = await res.json();
    expect(body.limit).toBe(2);
    expect(body.offset).toBe(1);
    expect(body.feedbacks.length).toBeLessThanOrEqual(2);
  });

  it("没有 sqlite 时 POST → 500 internal", async () => {
    const ctx = createApp(); // 无 sqlite
    const localApp = ctx.app;
    await localApp.request(`${BASE}/api/v1/world`, json("POST", { domain: "no_db" }));
    const res = await localApp.request(
      `${BASE}/api/v1/feedback`,
      json("POST", { domain: "no_db", content: "x" }),
    );
    expect(res.status).toBe(500);
  });
});

describe("GET /api/v1/context", () => {
  it("返回内核自描述 · core_concepts 4 项 · available_apis 列表", async () => {
    const { app } = createApp();
    const res = await app.request(`${BASE}/api/v1/context`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.what_is_world_model).toContain("世界模型");
    expect(body.core_concepts.world).toBeTruthy();
    expect(body.core_concepts.node).toBeTruthy();
    expect(body.core_concepts.edge).toBeTruthy();
    expect(body.core_concepts.intent).toBeTruthy();
    expect(body.core_concepts.reasoning).toBeTruthy();
    expect(Array.isArray(body.available_apis)).toBe(true);
    expect(body.available_apis.length).toBeGreaterThan(5);
  });

  it("worlds_summary 反映当前世界列表", async () => {
    const { app } = createApp();
    await app.request(`${BASE}/api/v1/world`, json("POST", { domain: "w1" }));
    await app.request(`${BASE}/api/v1/world`, json("POST", { domain: "w2" }));
    const res = await app.request(`${BASE}/api/v1/context`);
    const body = await res.json();
    const domains = body.worlds_summary.map((w: any) => w.domain).sort();
    expect(domains).toEqual(["w1", "w2"]);
    for (const w of body.worlds_summary) {
      expect(w.node_count).toBeTypeOf("number");
      expect(w.edge_count).toBeTypeOf("number");
      expect(w.created_at).toBeTypeOf("number");
    }
  });
});
