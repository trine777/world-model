// ============================================================
// MCP Tools 注册（transport-agnostic）
// 同一份工具表可被 stdio 和 Streamable HTTP 两种 transport 共用
// ============================================================

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

const API_TIMEOUT_MS = 30000;

export interface McpToolsOptions {
  baseUrl: string;     // 例如 http://localhost:3001
  apiKey?: string;     // 可选 Bearer key
}

function makeApiCaller(opts: McpToolsOptions) {
  const { baseUrl, apiKey } = opts;
  return async function api(method: string, path: string, body?: unknown): Promise<unknown> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

    try {
      const res = await fetch(`${baseUrl}/api/v1${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        // 透传完整错误信息 · agent 才能自修
        // server 返回形态 ① { code, message }（业务错误） ② { error, details: [zod issues] }（校验错误）
        const d = data as any;
        const parts: string[] = [];
        if (d?.code) parts.push(`code=${d.code}`);
        if (d?.error) parts.push(`error=${d.error}`);
        if (d?.message) parts.push(`message=${d.message}`);
        if (d?.details) parts.push(`details=${JSON.stringify(d.details)}`);
        const msg = parts.length ? parts.join(" · ") : `HTTP ${res.status}`;
        throw new Error(`API error ${res.status}: ${msg}`);
      }
      return data;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new Error(`API timeout after ${API_TIMEOUT_MS}ms`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };
}

function d(domain: string): string {
  return encodeURIComponent(domain);
}

/**
 * 创建一个已注册全部工具的 McpServer 实例。
 * 适用于：stdio entry / streamable HTTP per-connection / 测试。
 */
export function createWorldModelMcpServer(opts: McpToolsOptions): McpServer {
  const server = new McpServer({ name: "world-model", version: "1.0.0" });
  const api = makeApiCaller(opts);

  // ── 世界管理 ──

  server.tool("list_worlds", "列出所有世界实例", {}, async () => {
    const data = await api("GET", "/world");
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  server.tool("create_world", "创建世界实例", {
    domain: z.string(),
    meta: z.record(z.string(), z.any()).optional(),
  }, async ({ domain, meta }) => {
    const data = await api("POST", "/world", { domain, meta });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  // ── 图谱操作 ──

  server.tool("get_state", "获取世界状态快照", {
    domain: z.string(),
  }, async ({ domain }) => {
    const data = await api("GET", `/world/${d(domain)}/state`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  server.tool(
    "get_world_intro",
    "★ 获取世界自描述简介（meta + 拓扑摘要 + key nodes + agent_hint）— agent 接入新 world 第一调用",
    { domain: z.string() },
    async ({ domain }) => {
      const data = await api("GET", `/world/${d(domain)}/intro`);
      return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
    },
  );

  server.tool("get_graph", "查询世界图谱（节点+边）", {
    domain: z.string(),
    limit: z.number().int().min(1).max(1000).optional(),
    offset: z.number().int().min(0).optional(),
  }, async ({ domain, limit, offset }) => {
    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    if (offset) params.set("offset", String(offset));
    const qs = params.toString();
    const data = await api("GET", `/world/${d(domain)}/graph${qs ? `?${qs}` : ""}`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  server.tool("add_node", "向图谱添加节点（支持 9 类：structure/flow/artifact/intent_snapshot/concept/symbol/observation/signal/incident）", {
    domain: z.string(),
    id: z.string(),
    type: z.enum([
      "structure", "flow", "artifact", "intent_snapshot",
      "concept", "symbol", "observation", "signal", "incident",
    ]),
    structure_type: z.string().optional(),
    schema: z.record(z.string(), z.any()).optional(),
    version: z.string().optional(),
    meta: z.record(z.string(), z.any()).optional(),
    name: z.string().optional(),
    short_label: z.string().optional(),
    description: z.string().optional(),
    status: z.string().optional(),
    source: z.string().optional(),
    concept_id: z.string().optional(),
    definition: z.string().optional(),
    related_concepts: z.array(z.string()).optional(),
    symbol_form: z.string().optional(),
    surface: z.string().optional(),
    paradigmatic_class: z.string().optional(),
    stipulated_semantics: z.string().optional(),
    human_readable_name: z.string().optional(),
    observation_type: z.string().optional(),
    observer_id: z.string().optional(),
    observation_frame: z.string().optional(),
    event_time: z.number().optional(),
    ingest_time: z.number().optional(),
    payload: z.record(z.string(), z.any()).optional(),
    trace_id: z.string().optional(),
    span_id: z.string().optional(),
    signal_type: z.string().optional(),
    severity: z.string().optional(),
    confidence: z.number().optional(),
    subject_node_ids: z.array(z.string()).optional(),
    source_event_ids: z.array(z.string()).optional(),
    incident_status: z.string().optional(),
    category: z.string().optional(),
    triggering_signal_ids: z.array(z.string()).optional(),
    opened_at: z.number().optional(),
    closed_at: z.number().optional(),
  }, async ({ domain, ...nodeData }) => {
    const data = await api("POST", `/world/${d(domain)}/graph/node`, nodeData);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  server.tool("add_edge", "向图谱添加边", {
    domain: z.string(),
    id: z.string(),
    from_node_id: z.string(),
    to_node_id: z.string(),
    relation: z.string(),
  }, async ({ domain, ...edgeData }) => {
    const data = await api("POST", `/world/${d(domain)}/graph/edge`, edgeData);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  server.tool("batch_graph", "批量添加节点和边", {
    domain: z.string(),
    nodes: z.array(z.record(z.string(), z.any())),
    edges: z.array(z.record(z.string(), z.any())),
  }, async ({ domain, nodes, edges }) => {
    const data = await api("POST", `/world/${d(domain)}/graph/batch`, { nodes, edges });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  // ── 事件处理 ──

  server.tool("send_event", "发送事件（触发行为层处理）", {
    id: z.string(),
    domain: z.string(),
    type: z.string(),
    source_kind: z.string(),
    source_id: z.string(),
    payload: z.record(z.string(), z.any()).optional(),
  }, async ({ id, domain, type, source_kind, source_id, payload }) => {
    const data = await api("POST", "/event", {
      id, domain, type,
      source: { kind: source_kind, id: source_id },
      payload: payload ?? {},
      timestamp: Date.now(),
    });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  // ── 推理层 ──

  server.tool("run_reasoning", "触发推理引擎分析", {
    domain: z.string(),
  }, async ({ domain }) => {
    const data = await api("POST", `/world/${d(domain)}/reasoning/run`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  server.tool("get_guidance", "获取操作指导（健康评分+建议）", {
    domain: z.string(),
  }, async ({ domain }) => {
    const data = await api("GET", `/world/${d(domain)}/guidance`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  // ── 意图层 ──

  server.tool("get_intent", "获取当前意图张量", {
    domain: z.string(),
  }, async ({ domain }) => {
    const data = await api("GET", `/world/${d(domain)}/intent`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  server.tool("inject_intent", "注入意图覆盖", {
    domain: z.string(),
    overrides: z.record(z.string(), z.number()),
    mode: z.enum(["override", "nudge", "lock"]),
    reason: z.string(),
    ttl: z.number().optional(),
  }, async ({ domain, overrides, mode, reason, ttl }) => {
    const data = await api("POST", `/world/${d(domain)}/intent/inject`, { overrides, mode, reason, ttl });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  // ── 规则管理 ──

  server.tool("list_rules", "列出事件→行为映射规则", {
    domain: z.string(),
  }, async ({ domain }) => {
    const data = await api("GET", `/world/${d(domain)}/rules`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  server.tool("register_rule", "注册事件→行为映射规则", {
    domain: z.string(),
    event_type: z.string(),
    behaviors: z.array(z.string()),
  }, async ({ domain, event_type, behaviors }) => {
    const data = await api("POST", `/world/${d(domain)}/rules`, { event_type, behaviors });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  // ── 智能注册 ──

  server.tool("register_world", "智能注册（推理节点类型+自动生成边；mode=merge 演进已有世界）", {
    domain: z.string(),
    items: z.array(z.record(z.string(), z.any())),
    meta: z.record(z.string(), z.any()).optional(),
    mode: z.enum(["create", "merge"]).optional(),
  }, async ({ domain, items, meta, mode }) => {
    const data = await api("POST", "/world/register", { domain, items, meta, mode });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  });

  // ── 时间维度（GraphOpLog）──

  server.tool(
    "query_graph_ops",
    "查询图操作历史（时间维度 · 解锁'昨天发生了什么'）",
    {
      domain: z.string(),
      operation: z.enum([
        "add_node", "update_node", "remove_node", "add_edge", "remove_edge",
      ]).optional(),
      target_id: z.string().optional(),
      caller_id: z.string().optional(),
      since: z.number().optional(),
      until: z.number().optional(),
      limit: z.number().int().min(1).max(1000).optional(),
    },
    async ({ domain, operation, target_id, caller_id, since, until, limit }) => {
      const params = new URLSearchParams();
      if (operation) params.set("operation", operation);
      if (target_id) params.set("target_id", target_id);
      if (caller_id) params.set("caller_id", caller_id);
      if (since !== undefined) params.set("since", String(since));
      if (until !== undefined) params.set("until", String(until));
      if (limit !== undefined) params.set("limit", String(limit));
      const qs = params.toString();
      const data = await api("GET", `/world/${d(domain)}/events${qs ? `?${qs}` : ""}`);
      return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
    }
  );

  server.tool(
    "get_node_history",
    "获取单一节点的全部变更历史（before/after 双快照）",
    {
      domain: z.string(),
      node_id: z.string(),
    },
    async ({ domain, node_id }) => {
      const data = await api("GET", `/world/${d(domain)}/node/${encodeURIComponent(node_id)}/history`);
      return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
    }
  );

  // ── 操作手册（agent 自助导航）──

  server.tool(
    "get_manual",
    "★ 获取完整操作手册：枚举/字段/工作流/示例/当前状态——agent 一来该问的全部",
    {},
    async () => {
      const data = await api("GET", "/manual");
      return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
    }
  );

  return server;
}
