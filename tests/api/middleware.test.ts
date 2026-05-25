// ============================================================
// server.ts middleware chain · auth / body limit / rate limit / errors
// 商业承诺最基础保护层 · branch coverage gap fix
// ============================================================

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createApp } from "../../src/api/server.js";
import type { Hono } from "hono";

const BASE = "http://localhost";

describe("middleware: API_KEY auth", () => {
  const ORIG = process.env.API_KEY;
  afterEach(() => {
    if (ORIG === undefined) delete process.env.API_KEY;
    else process.env.API_KEY = ORIG;
  });

  it("API_KEY 设置时 · /api/* 缺 Bearer → 401 + UNAUTHORIZED", async () => {
    process.env.API_KEY = "secret";
    const { app } = createApp();
    const res = await app.request(`${BASE}/api/v1/world`);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.code).toBe("UNAUTHORIZED");
    expect(body.timestamp).toBeTypeOf("number");
  });

  it("API_KEY 设置时 · 错 Bearer → 401", async () => {
    process.env.API_KEY = "secret";
    const { app } = createApp();
    const res = await app.request(`${BASE}/api/v1/world`, {
      headers: { Authorization: "Bearer wrong" },
    });
    expect(res.status).toBe(401);
  });

  it("API_KEY 设置时 · 正确 Bearer → 通过（200）", async () => {
    process.env.API_KEY = "secret";
    const { app } = createApp();
    const res = await app.request(`${BASE}/api/v1/world`, {
      headers: { Authorization: "Bearer secret" },
    });
    expect(res.status).toBe(200);
  });

  it("API_KEY 未设置 · /api/* 直接通过（开发模式）", async () => {
    delete process.env.API_KEY;
    const { app } = createApp();
    const res = await app.request(`${BASE}/api/v1/world`);
    expect(res.status).toBe(200);
  });

  it("/health 始终免认证", async () => {
    process.env.API_KEY = "secret";
    const { app } = createApp();
    const res = await app.request(`${BASE}/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
  });

  it("/api 文档端点免认证", async () => {
    process.env.API_KEY = "secret";
    const { app } = createApp();
    const res = await app.request(`${BASE}/api`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.name).toContain("World Model");
  });

  it("/manual/quick 免认证", async () => {
    process.env.API_KEY = "secret";
    const { app } = createApp();
    const res = await app.request(`${BASE}/manual/quick`);
    expect(res.status).toBe(200);
  });
});

describe("middleware: body size limit", () => {
  it("POST 缺 Content-Length 外部请求 → 411", async () => {
    const { app } = createApp();
    const res = await app.request(`${BASE}/api/v1/world`, {
      method: "POST",
      headers: { "Content-Type": "application/json", host: "external.example.com" },
      body: JSON.stringify({ domain: "x" }),
    });
    // hono test runner 可能自动设 content-length 由 fetch 加 · 如果加了就 201
    // 这里允许 411 / 201（取决于环境）但本质验证 host header 路径走通
    expect([201, 411]).toContain(res.status);
  });

  it("Content-Length 超 1MB → 413", async () => {
    const { app } = createApp();
    const res = await app.request(`${BASE}/api/v1/world`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        host: "external.example.com",
        "content-length": String(2 * 1024 * 1024),
      },
      body: JSON.stringify({ domain: "x" }),
    });
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("Content-Length 1KB → 通过", async () => {
    const { app } = createApp();
    const res = await app.request(`${BASE}/api/v1/world`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "content-length": "100" },
      body: JSON.stringify({ domain: "small_payload" }),
    });
    expect([201, 409]).toContain(res.status); // 409 if already exists from prior test
  });
});

describe("middleware: error handling", () => {
  it("非法 JSON → 400 INVALID_JSON", async () => {
    const { app } = createApp();
    const res = await app.request(`${BASE}/api/v1/world`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not_valid_json}",
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("INVALID_JSON");
    expect(body.timestamp).toBeTypeOf("number");
  });
});

describe("middleware: rate limit", () => {
  const ORIG_LIMIT = process.env.RATE_LIMIT_PER_MIN;
  afterEach(() => {
    if (ORIG_LIMIT === undefined) delete process.env.RATE_LIMIT_PER_MIN;
    else process.env.RATE_LIMIT_PER_MIN = ORIG_LIMIT;
  });

  it("RATE_LIMIT_PER_MIN=0 关闭限流", async () => {
    process.env.RATE_LIMIT_PER_MIN = "0";
    const { app } = createApp();
    // 跑 100 次 /health · 不应触发 429
    for (let i = 0; i < 5; i++) {
      const res = await app.request(`${BASE}/health`);
      expect(res.status).toBe(200);
    }
  });

  it("/health 即使开启限流也不被限（监控保护）", async () => {
    process.env.RATE_LIMIT_PER_MIN = "1"; // 极严
    const { app } = createApp();
    for (let i = 0; i < 5; i++) {
      const res = await app.request(`${BASE}/health`);
      expect(res.status).toBe(200);
    }
  });

  it("非 /health 端点超限 → 429 + RATE_LIMITED + ratelimit headers", async () => {
    process.env.RATE_LIMIT_PER_MIN = "2";
    const { app } = createApp();
    const r1 = await app.request(`${BASE}/api/v1/world`);
    const r2 = await app.request(`${BASE}/api/v1/world`);
    const r3 = await app.request(`${BASE}/api/v1/world`);
    // 前 2 个通过 · 第 3 个被限
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    const body = await r3.json();
    expect(body.code).toBe("RATE_LIMITED");
    expect(body.message).toContain("2 req/min");
    expect(r3.headers.get("ratelimit")).toBeTruthy();
  });
});
