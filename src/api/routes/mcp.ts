// ============================================================
// MCP Streamable HTTP transport · 远程 agent 入口
//   POST /mcp           · 新 session 初始化 / 调工具 / 客户端发送
//   GET  /mcp           · SSE 长连接，服务端推送
//   DELETE /mcp         · 关闭 session
// 认证：复用 API_KEY Bearer（不另起 OAuth · 单租户够用）
// session 模型：stateful · 每 session 一个 transport + 一个 McpServer 实例
// ============================================================

import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createWorldModelMcpServer } from "../../mcp_tools.js";

export interface McpRouteOptions {
  /** 自调本进程 API 的 baseUrl，例如 http://localhost:${PORT} */
  selfBaseUrl: string;
  /** 复用的 Bearer，传给 mcp_tools 让其有权调本机 API */
  apiKey?: string;
}

interface SessionEntry {
  transport: WebStandardStreamableHTTPServerTransport;
  server: McpServer;
  lastActiveAt: number;
}

// stateful · 进程级 session 表（单租户 · 不分用户）
const sessions = new Map<string, SessionEntry>();

// 闲置 session GC（24 小时未活动则关闭 · 单租户长连接友好）
// 可通过 MCP_SESSION_IDLE_MS env 调整
const SESSION_IDLE_MS = parseInt(
  process.env.MCP_SESSION_IDLE_MS ?? String(24 * 60 * 60 * 1000),
  10,
);
setInterval(() => {
  const now = Date.now();
  for (const [sid, entry] of sessions) {
    if (now - entry.lastActiveAt > SESSION_IDLE_MS) {
      entry.transport.close().catch(() => {});
      sessions.delete(sid);
    }
  }
}, 5 * 60 * 1000).unref?.();

export function mcpRoutes(opts: McpRouteOptions): Hono {
  const app = new Hono();

  // Bearer 校验（由父 app 已统一加在 /mcp 之外，这里再做一次防御 — 因为 /mcp 在 createApp 外挂载）
  app.use("*", async (c, next) => {
    const apiKey = process.env.API_KEY;
    if (apiKey) {
      const auth = c.req.header("Authorization");
      if (auth !== `Bearer ${apiKey}`) {
        return c.json(
          { jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized" }, id: null },
          401,
        );
      }
    }
    await next();
  });

  const handle = async (c: any) => {
    const sid = c.req.header("mcp-session-id");

    // Case 1：client 带 sid 但 server 找不到（过期 / 服务重启 / GC 掉）
    //   → 必须明确 404 + -32001 · 客户端 SDK 收到会自动重 init
    //   旧实现是偷偷新建空 transport · 然后 transport 内部拒回 "Server not initialized" 400 · agent 无从修复
    if (sid) {
      const entry = sessions.get(sid);
      if (!entry) {
        return c.json(
          {
            jsonrpc: "2.0",
            error: {
              code: -32001,
              message: "Session expired or unknown · please reinitialize",
              data: { session_id: sid, hint: "Send a new initialize request to obtain a fresh session id" },
            },
            id: null,
          },
          404,
        );
      }
      entry.lastActiveAt = Date.now();
      return entry.transport.handleRequest(c.req.raw);
    }

    // Case 2：无 sid · 这必须是 initialize 请求 → 新建 transport + server pair
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (newSid) => {
        sessions.set(newSid, { transport, server, lastActiveAt: Date.now() });
      },
      onsessionclosed: (closedSid) => {
        sessions.delete(closedSid);
      },
    });
    const server = createWorldModelMcpServer({
      baseUrl: opts.selfBaseUrl,
      apiKey: opts.apiKey,
    });
    await server.connect(transport);
    return transport.handleRequest(c.req.raw);
  };

  app.post("/", handle);
  app.get("/", handle);
  app.delete("/", handle);

  return app;
}

/** 公开供 health / debug 用 */
export function mcpSessionStats(): { active_sessions: number; idle_ms: number } {
  return { active_sessions: sessions.size, idle_ms: SESSION_IDLE_MS };
}
