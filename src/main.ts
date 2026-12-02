// ============================================================
// Server 启动入口
// ============================================================

import { serve } from "@hono/node-server";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createApp } from "./api/server.js";
import { mcpRoutes } from "./api/routes/mcp.js";
import { Logger } from "./shared/logger.js";
import { loadConfig } from "./shared/config.js";
import { AnthropicClient } from "./shared/anthropic_client.js";
import { OpenAICompatibleClient } from "./shared/openai_compatible_client.js";
import { LLMService } from "./shared/llm_service.js";
import type { LlmClient } from "./shared/llm_service.js";
import { SqliteStore } from "./persistence/sqlite_store.js";

const config = loadConfig();
const logger = new Logger({ level: "debug" });

// LLM — 根据 LLM_PROVIDER 选择客户端
let llmService: LLMService | undefined;
const { llm } = config;

if (llm.provider !== "none" && (llm.provider === "anthropic" ? config.anthropic.apiKey : llm.apiKey)) {
  let client: LlmClient;
  if (llm.provider === "anthropic") {
    client = new AnthropicClient(config.anthropic);
  } else {
    // kimi / openai / dashscope 均走 OpenAI 兼容 Chat Completions
    client = new OpenAICompatibleClient({
      apiKey: llm.apiKey,
      baseUrl: llm.baseUrl,
      model: llm.model,
    });
  }
  llmService = new LLMService(client);
  logger.info("llm_service_enabled", { provider: llm.provider, model: llm.model });
} else {
  logger.info("llm_service_disabled", { reason: llm.provider === "none" ? "provider_none" : "no_api_key" });
}

// SQLite — 文件持久化
const dbPath = resolve(process.cwd(), "data/windborne.db");
mkdirSync(dirname(dbPath), { recursive: true });
const sqlite = new SqliteStore({ path: dbPath });
logger.info("sqlite_store_enabled", { path: dbPath });

const { app, manager } = createApp({ logger, llmService, sqlite });
const port = parseInt(process.env.PORT ?? "3001", 10);

// ── MCP Streamable HTTP（远程 agent 入口） ──
// 路径不放在 /api/v1/* 下，避开 createApp 的 1MB body 中间件
// 自调本机 API 用 loopback + 同一 API_KEY
const selfBaseUrl = `http://127.0.0.1:${port}`;
app.route("/mcp", mcpRoutes({ selfBaseUrl, apiKey: process.env.API_KEY }));

// ── Restore worlds from database ──
async function restoreWorlds() {
  const result = await manager.restoreAllWorlds();
  if (result.restored > 0) {
    console.log(`🔄 Restored ${result.restored} world(s) from database`);
  }
  if (result.errors.length > 0) {
    console.error(`⚠️  ${result.errors.length} error(s) during restore:`, result.errors);
  }
}

// ── Auto-seed skill data if available ──

async function seedSkills() {
  const yamlPath = resolve(process.cwd(), "skills/skill_index.yaml");
  if (!existsSync(yamlPath)) return;

  const BASE = "http://localhost";
  const authHeaders: Record<string, string> = {};
  if (process.env.API_KEY) {
    authHeaders["Authorization"] = `Bearer ${process.env.API_KEY}`;
  }
  const json = (body: unknown) => ({
    method: "POST" as const,
    headers: { "Content-Type": "application/json", ...authHeaders },
    body: JSON.stringify(body),
  });

  // Check if world already exists
  const listRes = await app.request(`${BASE}/api/v1/world`, { headers: authHeaders });
  const listBody = await listRes.json() as any;
  if (listBody.worlds?.some((w: any) => w.domain === "digital_infrastructure")) {
    console.log("📋 digital_infrastructure world already exists, skipping seed");
    return;
  }

  const yamlText = readFileSync(yamlPath, "utf-8");

  // Parse pipeline
  const pipeline: { stage: string; organs: string[] }[] = [];
  const pipelineMatch = yamlText.match(/^pipeline:\n([\s\S]*?)(?=\n[a-z])/m);
  if (pipelineMatch) {
    let current: { stage: string; organs: string[] } | null = null;
    for (const line of pipelineMatch[1].split("\n")) {
      const sm = line.match(/- stage:\s*(\S+)/);
      if (sm) { current = { stage: sm[1], organs: [] }; pipeline.push(current); }
      const om = line.match(/organs:\s*\[([^\]]+)\]/);
      if (om && current) current.organs = om[1].split(",").map(s => s.trim());
    }
  }

  // Parse organs
  interface OrganDef { name: string; english: string; stage: string; description: string; upstream: string[]; downstream: string[]; trigger_keywords: string[]; nails: Record<string, { atom: string; impl: string; description: string }>; }
  const organs: Record<string, OrganDef> = {};
  const organMatch = yamlText.match(/^organs:\n([\s\S]*?)(?=\n# ─+\n# 快速查找|\nlookup:)/m);
  if (organMatch) {
    for (const block of organMatch[1].split(/\n  (?=[a-z_]+:\n)/)) {
      const idM = block.match(/^([a-z_]+):/m);
      if (!idM) continue;
      const id = idM[1];
      const stM = block.match(/stage:\s*(\S+)/);
      if (!stM) continue;
      const upM = block.match(/upstream:\s*\[([^\]]*)\]/);
      const downM = block.match(/downstream:\s*\[([^\]]*)\]/);
      const tkM = block.match(/trigger_keywords:\s*\[([^\]]*)\]/);
      const nails: Record<string, { atom: string; impl: string; description: string }> = {};
      const nailSec = block.split("action_nails:")[1]?.split(/\n    organ_file:/)[0] ?? "";
      for (const nb of nailSec.split(/\n      (?=[a-z_]+:\n)/)) {
        const nM = nb.match(/^([a-z_]+):/m);
        if (!nM || ["atom","impl","description","file"].includes(nM[1])) continue;
        const aM = nb.match(/atom:\s*(.+)/);
        const iM = nb.match(/impl:\s*(\S+)/);
        const dM = nb.match(/description:\s*(.+)/);
        if (aM && iM) nails[nM[1]] = { atom: aM[1].trim(), impl: iM[1].trim(), description: dM?.[1]?.trim() ?? nM[1] };
      }
      organs[id] = {
        name: block.match(/name:\s*(.+)/)?.[1]?.trim() ?? id,
        english: block.match(/english:\s*(.+)/)?.[1]?.trim() ?? id,
        stage: stM[1], description: block.match(/description:\s*(.+)/)?.[1]?.trim() ?? "",
        upstream: upM ? upM[1].split(",").map(s => s.trim()).filter(Boolean) : [],
        downstream: downM ? downM[1].split(",").map(s => s.trim()).filter(Boolean) : [],
        trigger_keywords: tkM ? tkM[1].split(",").map(s => s.trim()).filter(Boolean) : [],
        nails,
      };
    }
  }

  // Build batch
  const nodes: any[] = [];
  const edges: any[] = [];
  let ei = 0;

  for (const s of pipeline) {
    const idx = pipeline.indexOf(s);
    nodes.push({
      id: `stage_${s.stage}`,
      type: "structure",
      structure_type: "pipeline_stage",
      name: `Stage ${idx + 1}: ${s.stage}`,
      short_label: s.stage,
      description: `软件开发生命周期第 ${idx + 1} 阶段 · 包含 ${s.organs.length} 个 organ：${s.organs.join(", ")}`,
      status: "active",
      source: "imported",
      schema: { organs: s.organs, order: idx },
      meta: { stage: s.stage },
    });
  }
  for (let i = 1; i < pipeline.length; i++) {
    edges.push({ id: `ep_${ei++}`, from_node_id: `stage_${pipeline[i-1].stage}`, to_node_id: `stage_${pipeline[i].stage}`, relation: "depends_on" });
  }

  const organIds = new Set(Object.keys(organs));
  for (const [oid, org] of Object.entries(organs)) {
    nodes.push({
      id: `organ_${oid}`,
      type: "structure",
      structure_type: "organ",
      name: org.name || oid,
      short_label: oid,
      description: org.description || `${org.english || oid} · 隶属 stage_${org.stage} · ${Object.keys(org.nails).length} 个 action_nail`,
      status: "active",
      source: "imported",
      schema: { stage: org.stage, nail_count: Object.keys(org.nails).length },
      meta: { english: org.english, trigger_keywords: org.trigger_keywords },
    });
    edges.push({ id: `er_${ei++}`, from_node_id: `stage_${org.stage}`, to_node_id: `organ_${oid}`, relation: "references" });
    for (const [nid, nail] of Object.entries(org.nails)) {
      nodes.push({
        id: `nail_${nid}`,
        type: "structure",
        structure_type: "action_nail",
        name: nail.description || nid,
        short_label: nid,
        description: `${nail.atom} · impl=${nail.impl} · 隶属 organ_${oid}`,
        status: "active",
        source: "imported",
        schema: { atom: nail.atom, impl: nail.impl },
        meta: { organ: oid },
      });
      edges.push({ id: `en_${ei++}`, from_node_id: `organ_${oid}`, to_node_id: `nail_${nid}`, relation: "produces" });
    }
    for (const d of org.downstream) {
      if (organIds.has(d)) edges.push({ id: `ed_${ei++}`, from_node_id: `organ_${oid}`, to_node_id: `organ_${d}`, relation: "depends_on" });
    }
  }

  // Execute · world.meta 必须自包含自描述（A · agent 接入即懂）
  await app.request(`${BASE}/api/v1/world`, json({
    domain: "digital_infrastructure",
    meta: {
      name: "数字基础设施器官系统",
      description: `NailForge 软件开发全生命周期图谱：${pipeline.length} stage × ${Object.keys(organs).length} organ × ${Object.values(organs).reduce((s, o) => s + Object.keys(o.nails).length, 0)} action_nail 的有向流水线`,
      purpose: "agent 可按 stage → organ → nail 三层定位任何能力点 · 也可按 depends_on 边追溯执行顺序",
      entry_points: pipeline[0] ? [`stage_${pipeline[0].stage}`] : [],
      key_concepts: ["pipeline_stage（开发阶段）", "organ（能力器官 · 一组 nail 集合）", "action_nail（最小执行单元 · 含 atom + impl）"],
      key_relations: ["depends_on（拓扑序）", "references（stage→organ 归属）", "produces（organ→nail 产出）"],
      source: "NailForge warehouse · seedSkills() from skills/skill_index.yaml",
      agent_hint: "新接入 agent：先 get_state 看节点统计 · 再 get_graph 翻 stage_* 系列了解 pipeline · 沿 depends_on 走拓扑",
    },
  }));
  const res = await app.request(`${BASE}/api/v1/world/digital_infrastructure/graph/batch`, json({ nodes, edges }));
  const body = await res.json() as any;
  console.log(`📋 Seeded: ${body.added_nodes} nodes, ${body.added_edges} edges${body.errors?.length ? ` (${body.errors.length} errors)` : ""}`);
}

// 先恢复数据再开始监听，避免早期请求看到空状态
await restoreWorlds();
await seedSkills();

const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`🌍 WindborneOS World Model running on http://localhost:${info.port}`);
  console.log(`📊 Dashboard: http://localhost:${info.port}/dashboard`);
});

// ── Graceful shutdown ──
function shutdown(signal: string) {
  logger.info("shutdown_initiated", { signal });
  server.close(() => {
    logger.info("http_server_closed");
    sqlite.close();
    logger.info("sqlite_closed");
    process.exit(0);
  });
  // Force exit after 10s if graceful shutdown hangs
  setTimeout(() => {
    logger.warn("shutdown_forced", { reason: "timeout_10s" });
    process.exit(1);
  }, 10000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
  logger.error("unhandled_rejection", { error: String(reason) });
});
process.on("uncaughtException", (err) => {
  logger.error("uncaught_exception", { error: err.message, stack: err.stack });
  shutdown("uncaughtException");
});
