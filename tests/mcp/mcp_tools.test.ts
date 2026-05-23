// ============================================================
// mcp_tools.ts · 18 工具注册 + api caller 错误透传 回归测试
// 回归 PR#6 修复：MCP api 错误明细透传（observation 400 案例）
// ============================================================

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createWorldModelMcpServer } from "../../src/mcp_tools.js";

describe("createWorldModelMcpServer", () => {
  it("注册了 19 个 MCP 工具（含 get_world_intro）", () => {
    const server = createWorldModelMcpServer({ baseUrl: "http://localhost:9999" });
    // McpServer 内部有 _registeredTools map · 反射访问
    const tools = (server as any)._registeredTools as Record<string, unknown>;
    const names = Object.keys(tools).sort();
    expect(names).toContain("list_worlds");
    expect(names).toContain("create_world");
    expect(names).toContain("get_state");
    expect(names).toContain("get_world_intro");
    expect(names).toContain("get_graph");
    expect(names).toContain("add_node");
    expect(names).toContain("add_edge");
    expect(names).toContain("batch_graph");
    expect(names).toContain("send_event");
    expect(names).toContain("run_reasoning");
    expect(names).toContain("get_guidance");
    expect(names).toContain("get_intent");
    expect(names).toContain("inject_intent");
    expect(names).toContain("list_rules");
    expect(names).toContain("register_rule");
    expect(names).toContain("register_world");
    expect(names).toContain("query_graph_ops");
    expect(names).toContain("get_node_history");
    expect(names).toContain("get_manual");
    expect(names.length).toBeGreaterThanOrEqual(19);
  });
});

describe("api caller · 错误透传（PR#6 回归）", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    // 重置 fetch
    (global as any).fetch = originalFetch;
  });

  afterEach(() => {
    (global as any).fetch = originalFetch;
  });

  // 辅助：mock fetch · 调一次工具
  async function callListWorldsWithMockedFetch(
    response: { status: number; body: unknown },
  ): Promise<{ ok: boolean; error?: string; result?: unknown }> {
    (global as any).fetch = async () =>
      new Response(JSON.stringify(response.body), {
        status: response.status,
        headers: { "Content-Type": "application/json" },
      });

    const server = createWorldModelMcpServer({ baseUrl: "http://test" });
    const tool = (server as any)._registeredTools["list_worlds"] as any;

    try {
      const result = await tool.handler({}, {});
      return { ok: true, result };
    } catch (e: any) {
      return { ok: false, error: e.message };
    }
  }

  it("成功响应 · 返回 content 文本", async () => {
    const r = await callListWorldsWithMockedFetch({
      status: 200,
      body: { worlds: [{ domain: "test" }] },
    });
    expect(r.ok).toBe(true);
    expect((r.result as any).content[0].text).toContain("test");
  });

  it("★ zod 校验错误 · 透传 error + details（不再丢成 HTTP 400）", async () => {
    const r = await callListWorldsWithMockedFetch({
      status: 400,
      body: {
        error: "validation_error",
        details: [{ path: ["observation_type"], message: "missing" }],
      },
    });
    expect(r.ok).toBe(false);
    expect(r.error).toContain("error=validation_error");
    expect(r.error).toContain("details=");
    expect(r.error).toContain("observation_type");
  });

  it("业务错误（code + message 形态）· 同样透传", async () => {
    const r = await callListWorldsWithMockedFetch({
      status: 401,
      body: { code: "UNAUTHORIZED", message: "Invalid API key" },
    });
    expect(r.ok).toBe(false);
    expect(r.error).toContain("code=UNAUTHORIZED");
    expect(r.error).toContain("message=Invalid API key");
  });

  it("空 body fallback 到 HTTP {status}", async () => {
    (global as any).fetch = async () =>
      new Response("{}", {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    const server = createWorldModelMcpServer({ baseUrl: "http://test" });
    const tool = (server as any)._registeredTools["list_worlds"] as any;
    try {
      await tool.handler({}, {});
      expect.fail("should throw");
    } catch (e: any) {
      expect(e.message).toContain("API error 500");
      expect(e.message).toContain("HTTP 500");
    }
  });

  it("Bearer 当 apiKey 提供时附加到 Authorization 头", async () => {
    let capturedHeaders: Record<string, string> | undefined;
    (global as any).fetch = async (_url: string, init: any) => {
      capturedHeaders = init.headers;
      return new Response(JSON.stringify({ worlds: [] }), { status: 200 });
    };
    const server = createWorldModelMcpServer({
      baseUrl: "http://test",
      apiKey: "secret-key-123",
    });
    const tool = (server as any)._registeredTools["list_worlds"] as any;
    await tool.handler({}, {});
    expect(capturedHeaders?.["Authorization"]).toBe("Bearer secret-key-123");
  });

  it("无 apiKey 时不发 Authorization 头", async () => {
    let capturedHeaders: Record<string, string> | undefined;
    (global as any).fetch = async (_url: string, init: any) => {
      capturedHeaders = init.headers;
      return new Response(JSON.stringify({ worlds: [] }), { status: 200 });
    };
    const server = createWorldModelMcpServer({ baseUrl: "http://test" });
    const tool = (server as any)._registeredTools["list_worlds"] as any;
    await tool.handler({}, {});
    expect(capturedHeaders?.["Authorization"]).toBeUndefined();
  });
});
