// ============================================================
// /mcp Streamable HTTP endpoint · Bearer / session / tool call
// ============================================================

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Hono } from "hono";
import { createApp } from "../../src/api/server.js";
import { mcpRoutes } from "../../src/api/routes/mcp.js";

const BASE = "http://localhost";

describe("/mcp Streamable HTTP endpoint", () => {
  let app: Hono;
  const ORIG_KEY = process.env.API_KEY;

  beforeEach(() => {
    process.env.API_KEY = "test-mcp-key";
    const ctx = createApp();
    app = ctx.app;
    app.route("/mcp", mcpRoutes({ selfBaseUrl: BASE, apiKey: process.env.API_KEY }));
  });

  afterEach(() => {
    if (ORIG_KEY === undefined) delete process.env.API_KEY;
    else process.env.API_KEY = ORIG_KEY;
  });

  it("无 Bearer → 401（JSON-RPC error 形态）", async () => {
    const res = await app.request(`${BASE}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json, text/event-stream" },
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "initialize",
        params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1.0" } },
      }),
    });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.jsonrpc).toBe("2.0");
    expect(body.error.code).toBe(-32001);
    expect(body.error.message).toBe("Unauthorized");
  });

  it("错误 Bearer → 401", async () => {
    const res = await app.request(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "Authorization": "Bearer wrong-key",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
    });
    expect(res.status).toBe(401);
  });

  it("正确 Bearer + initialize → 200 + mcp-session-id header", async () => {
    const res = await app.request(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "Authorization": "Bearer test-mcp-key",
      },
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "initialize",
        params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1.0" } },
      }),
    });
    expect(res.status).toBe(200);
    const sid = res.headers.get("mcp-session-id");
    expect(sid).toBeTruthy();
    expect(sid).toMatch(/^[0-9a-f-]{36}$/); // UUID
  });

  it("非 initialize 请求无 session id → 400 (server-side)", async () => {
    const res = await app.request(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "Authorization": "Bearer test-mcp-key",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    });
    // 没有 session id 的非 initialize 请求会被 transport 拒绝
    expect([400, 404]).toContain(res.status);
  });

  it("API_KEY 未设置时不强制 Bearer（开发模式）", async () => {
    delete process.env.API_KEY;
    const ctx = createApp();
    const localApp = ctx.app;
    localApp.route("/mcp", mcpRoutes({ selfBaseUrl: BASE })); // 不传 apiKey

    const res = await localApp.request(`${BASE}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json, text/event-stream" },
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "initialize",
        params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1.0" } },
      }),
    });
    // 应该成功（无认证）· 不应 401
    expect(res.status).not.toBe(401);
  });

  it("★ 失效 session id → 404 + -32001 'Session expired'（让 client 重 init · 不再吞为 'Server not initialized' 400）", async () => {
    const res = await app.request(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "Authorization": "Bearer test-mcp-key",
        "mcp-session-id": "11111111-1111-1111-1111-111111111111", // 不存在的 UUID
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 99, method: "tools/list", params: {} }),
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.jsonrpc).toBe("2.0");
    expect(body.error.code).toBe(-32001);
    expect(body.error.message).toContain("Session expired");
    expect(body.error.data.session_id).toBe("11111111-1111-1111-1111-111111111111");
    expect(body.error.data.hint).toContain("initialize");
  });

  it("失效 session id 后 · 重新 initialize（无 sid）能拿新 session", async () => {
    // step1 · 用失效 id 调 → 404
    const fail = await app.request(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "Authorization": "Bearer test-mcp-key",
        "mcp-session-id": "deadbeef-dead-beef-dead-beefdeadbeef",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    expect(fail.status).toBe(404);

    // step2 · 无 sid 重 init → 200 + 新 sessionId
    const ok = await app.request(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "Authorization": "Bearer test-mcp-key",
      },
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "initialize",
        params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1.0" } },
      }),
    });
    expect(ok.status).toBe(200);
    const newSid = ok.headers.get("mcp-session-id");
    expect(newSid).toBeTruthy();
    expect(newSid).not.toBe("deadbeef-dead-beef-dead-beefdeadbeef");
  });

  it("DELETE 在有 session 的情况下能关闭", async () => {
    // 先 initialize 拿 session
    const init = await app.request(`${BASE}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "Authorization": "Bearer test-mcp-key",
      },
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "initialize",
        params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1.0" } },
      }),
    });
    const sid = init.headers.get("mcp-session-id")!;
    expect(sid).toBeTruthy();

    const del = await app.request(`${BASE}/mcp`, {
      method: "DELETE",
      headers: {
        "Authorization": "Bearer test-mcp-key",
        "mcp-session-id": sid,
      },
    });
    // 实现成功关闭返回 200/204；不存在的 session 返回 404
    expect([200, 204, 404]).toContain(del.status);
  });
});
