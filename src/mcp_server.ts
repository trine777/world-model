#!/usr/bin/env node
// ============================================================
// WindborneOS World Model MCP Server · stdio transport entry
// 工具注册在 mcp_tools.ts（与 streamable HTTP transport 共用）
// ============================================================

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createWorldModelMcpServer } from "./mcp_tools.js";

const BASE = process.env.WORLD_MODEL_URL ?? "http://localhost:3001";
const API_KEY = process.env.API_KEY ?? "";

const server = createWorldModelMcpServer({ baseUrl: BASE, apiKey: API_KEY });

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("MCP server error:", err);
  process.exit(1);
});
