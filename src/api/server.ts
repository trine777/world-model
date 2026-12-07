// ============================================================
// API-001: Hono Server 搭建 + Middleware Pipeline
// 组装所有路由，统一错误处理
// ============================================================

import { Hono } from "hono";
import { rateLimiter } from "hono-rate-limiter";
import { WorldManager, type WorldManagerOptions } from "./world_manager.js";
import { errorHandler } from "./errors.js";
import { worldRoutes } from "./routes/world.js";
import { stateRoutes } from "./routes/state.js";
import { eventRoutes, ruleRoutes } from "./routes/event.js";
import { intentRoutes } from "./routes/intent.js";
import { reasoningRoutes } from "./routes/reasoning.js";
import { validateRoutes } from "./routes/validate.js";
import { humanRoutes } from "./routes/human.js";
import { dashboardRoutes, dashboardPage } from "./routes/dashboard.js";
import { clanguageRoutes } from "./routes/clanguage.js";
import { contextRoutes } from "./routes/context.js";
import { feedbackRoutes } from "./routes/feedback.js";
import { registerRoutes } from "./routes/register.js";
import { BoxSink } from "./box_sink.js";
import { BoxTrace } from "./box_trace.js";
import { manualRoutes } from "./routes/manual.js";
import { graphOpLogRoutes } from "./routes/graph_op_log.js";
import { buildQuickManual } from "./manual.js";
import { EscalationStore } from "../human/escalation_store.js";
import { DecisionExecutor } from "../human/decision_executor.js";
import type { Logger } from "../shared/logger.js";
import { withPrincipal } from "../shared/principal.js";
import { metrics } from "../shared/metrics.js";
import { metricsRoutes } from "./routes/metrics.js";

export interface ServerOptions extends WorldManagerOptions {
  /** RSN-019: register → box 自动落盘；测试可注入 fake，$BOX_SINK=0 可禁用 */
  boxSink?: BoxSink;
  /** RSN-020: 推理过程 → box 程辙；$BOX_TRACE=0 可禁用 */
  boxTrace?: BoxTrace;
}

export function createApp(options: ServerOptions = {}): {
  app: Hono;
  manager: WorldManager;
  escalationStore: EscalationStore;
  decisionExecutor: DecisionExecutor;
} {
  const manager = new WorldManager(options);
  const escalationStore = new EscalationStore();
  const decisionExecutor = new DecisionExecutor({ escalationStore });
  const app = new Hono();
  const log = options.logger;

  // ── Rate limit（按 IP · 60 req/min · /health 免，避免拒服务）──
  // 单租户场景：不分用户，按对端 IP 限流；可被反代 X-Forwarded-For 覆盖
  // ★ limiter 必须在中间件外只实例化一次 · 否则每请求都重置计数器（之前的 bug）
  const RATE_WINDOW_MS = 60 * 1000;
  const RATE_MAX = parseInt(process.env.RATE_LIMIT_PER_MIN ?? "60", 10);
  if (RATE_MAX > 0) {
    const limiter = rateLimiter({
      windowMs: RATE_WINDOW_MS,
      limit: RATE_MAX,
      standardHeaders: "draft-7",
      keyGenerator: (ctx) =>
        ctx.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
        ctx.req.header("x-real-ip") ??
        "unknown",
      handler: (ctx) =>
        ctx.json(
          { code: "RATE_LIMITED", message: `Exceeded ${RATE_MAX} req/min`, timestamp: Date.now() },
          429,
        ),
    });
    app.use("*", async (c, next) => {
      // 放过 health（监控/healthcheck 不该被限流）
      if (c.req.path === "/health") return next();
      return limiter(c, next);
    });
  }

  // ── Request body size limit (1MB) ──
  const MAX_BODY_BYTES = 1024 * 1024;
  app.use("/api/*", async (c, next) => {
    const method = c.req.method;
    if (method === "POST" || method === "PUT" || method === "PATCH") {
      const contentLength = c.req.header("content-length");
      // 外部请求（有 host header）必须带 Content-Length
      const isExternal = !!c.req.header("host");
      if (isExternal && !contentLength) {
        return c.json({ code: "LENGTH_REQUIRED", message: "Content-Length header is required", timestamp: Date.now() }, 411);
      }
      if (contentLength && parseInt(contentLength, 10) > MAX_BODY_BYTES) {
        return c.json({ code: "PAYLOAD_TOO_LARGE", message: `Body exceeds ${MAX_BODY_BYTES} bytes`, timestamp: Date.now() }, 413);
      }
    }
    await next();
  });

  // ── Principal middleware (RSN-022): 统一身份 + trace_id ──
  app.use("*", async (c, next) => {
    await withPrincipal(
      { get: (name) => c.req.header(name) },
      (traceId) => c.header("X-Trace-ID", traceId),
      next
    );
  });

  // ── Request logging middleware ──
  app.use("*", async (c, next) => {
    const t0 = Date.now();
    await next();
    const duration = Date.now() - t0;
    // RSN-026: 指标（不含 path 标签，避免高基数）
    metrics.inc("wm_http_requests_total", {
      method: c.req.method,
      status: String(c.res.status),
    });
    metrics.observe("wm_http_request_duration_ms", { method: c.req.method }, duration);
    log?.info("http_request", {
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      duration_ms: duration,
    });
  });

  // ── API Key auth middleware (skip /health and /dashboard) ──
  const apiKey = process.env.API_KEY;
  if (apiKey) {
    app.use("/api/*", async (c, next) => {
      // /api 文档端点无需认证
      if (c.req.path === "/api" || c.req.path === "/api/") return next();
      const auth = c.req.header("Authorization");
      if (auth !== `Bearer ${apiKey}`) {
        return c.json({ code: "UNAUTHORIZED", message: "Invalid or missing API key", timestamp: Date.now() }, 401);
      }
      await next();
    });
  }

  // ── Global error handler (with logging) ──
  app.onError((err, c) => {
    // JSON 解析失败 → 400
    if (err instanceof SyntaxError && err.message.includes("JSON")) {
      return c.json({ code: "INVALID_JSON", message: "Malformed JSON in request body", timestamp: Date.now() }, 400);
    }
    log?.error("unhandled_error", {
      method: c.req.method,
      path: c.req.path,
      error: err.message,
    });
    return errorHandler(err, c);
  });

  // ── Health check (deep: checks SQLite) ──
  app.get("/health", (c) => {
    const worlds = manager.list();
    return c.json({
      status: "ok",
      timestamp: Date.now(),
      worlds: worlds.length,
      llm: options.llmService ? "enabled" : "disabled",
      sqlite: options.sqlite ? "enabled" : "disabled",
    });
  });

  // ── API docs endpoint ──
  app.get("/api", (c) => c.json(API_DOCS));

  // ── Quick manual (免认证 · 仅静态参考) ──
  app.get("/manual/quick", (c) => c.json(buildQuickManual()));

  // Mount routes
  const api = new Hono();
  api.route("/world", worldRoutes(manager));
  api.route("/world", stateRoutes(manager));
  api.route("/event", eventRoutes(manager));
  api.route("/world", intentRoutes(manager));
  api.route("/world", reasoningRoutes(manager, options.boxTrace ?? new BoxTrace()));
  api.route("/world", validateRoutes(manager));
  api.route("/human", humanRoutes(escalationStore, decisionExecutor));
  api.route("/world", dashboardRoutes(manager));
  api.route("/world", ruleRoutes(manager));
  api.route("/world", clanguageRoutes(manager));
  api.route("", contextRoutes(manager));
  api.route("/feedback", feedbackRoutes(manager));
  api.route("/world", registerRoutes(manager, options.boxSink ?? new BoxSink()));

  // RSN-026: 指标端点（无鉴权，同 /health）
  app.route("/", metricsRoutes(manager));
  api.route("/world", graphOpLogRoutes(manager));
  api.route("/manual", manualRoutes(manager));

  app.route("/api/v1", api);
  app.route("/dashboard", dashboardPage(manager));

  return { app, manager, escalationStore, decisionExecutor };
}

export { WorldManager } from "./world_manager.js";

// ── API Documentation ──

const API_DOCS = {
  name: "WindborneOS World Model API",
  version: "v1",
  base_url: "/api/v1",
  auth: {
    type: "Bearer token",
    header: "Authorization: Bearer <API_KEY>",
    note: "所有 /api/* 端点需要认证，/health 和 /api（本文档）除外",
  },
  endpoints: [
    {
      group: "世界管理",
      routes: [
        { method: "POST", path: "/world", desc: "创建世界实例", body: { domain: "string", meta: "object?" } },
        { method: "GET", path: "/world", desc: "列出所有世界" },
        { method: "GET", path: "/world/:domain/meta", desc: "获取世界元数据" },
      ],
    },
    {
      group: "图谱操作",
      routes: [
        { method: "GET", path: "/world/:domain/state", desc: "世界状态快照（节点数、边数、意图、统计）" },
        { method: "GET", path: "/world/:domain/intro", desc: "★ 世界自描述简介（meta + 拓扑 + key nodes + agent_hint · agent 首调）" },
        { method: "GET", path: "/world/:domain/graph", desc: "查询图谱（支持 ?limit=&offset= 分页）" },
        { method: "POST", path: "/world/:domain/graph/node", desc: "添加单个节点", body: { id: "string", type: "structure|flow|artifact", "...": "按类型补充字段" } },
        { method: "POST", path: "/world/:domain/graph/edge", desc: "添加单条边", body: { id: "string", from_node_id: "string", to_node_id: "string", relation: "string" } },
        { method: "POST", path: "/world/:domain/graph/batch", desc: "批量添加节点+边", body: { nodes: "array", edges: "array" } },
      ],
    },
    {
      group: "事件处理",
      routes: [
        { method: "POST", path: "/event", desc: "发送单个事件（触发行为层处理）", body: { id: "string", domain: "string", type: "string", source: { kind: "string", id: "string" }, payload: "object", timestamp: "number" } },
        { method: "POST", path: "/event/batch", desc: "批量事件（跨域并发，同域串行）", body: { events: "array" } },
      ],
    },
    {
      group: "规则管理",
      routes: [
        { method: "GET", path: "/world/:domain/rules", desc: "列出已注册规则" },
        { method: "POST", path: "/world/:domain/rules", desc: "注册事件→行为映射规则", body: { event_type: "string", behaviors: "array" } },
        { method: "DELETE", path: "/world/:domain/rules/:event_type", desc: "移除规则" },
      ],
    },
    {
      group: "意图层",
      routes: [
        { method: "GET", path: "/world/:domain/intent", desc: "获取当前意图张量（9维）" },
        { method: "POST", path: "/world/:domain/intent/inject", desc: "注入意图覆盖", body: { overrides: "Partial<IntentDimensions>", mode: "override|nudge|lock", reason: "string", ttl: "number?" } },
        { method: "POST", path: "/world/:domain/intent/injections/:id/unlock", desc: "解锁已锁定的注入" },
      ],
    },
    {
      group: "推理层",
      routes: [
        { method: "POST", path: "/world/:domain/reasoning/run", desc: "触发推理引擎（缺口检测+组合推理+演化预测）" },
        { method: "GET", path: "/world/:domain/reasoning", desc: "获取缓存的推理报告" },
        { method: "GET", path: "/world/:domain/guidance", desc: "获取翻译后的操作指导（健康评分+建议）" },
        { method: "POST", path: "/world/:domain/guidance/apply", desc: "应用指导建议到图谱" },
      ],
    },
    {
      group: "人类接口",
      routes: [
        { method: "POST", path: "/human/escalation", desc: "创建升级（需人类决策）", body: { domain: "string", type: "string", context: "object", options: "array" } },
        { method: "POST", path: "/human/decision", desc: "提交人类决策", body: { escalation_id: "string", option_id: "string", action: "intent_update|rollback|defer|task_directive", payload: "object?", decided_by: "string" } },
      ],
    },
    {
      group: "智能注册",
      routes: [
        { method: "POST", path: "/world/register", desc: "全量注册（推理节点类型+自动生成边）", body: { domain: "string", items: "array", meta: "object?" } },
        { method: "POST", path: "/world/register/preview", desc: "预览模式（不持久化）" },
      ],
    },
    {
      group: "快照",
      routes: [
        { method: "POST", path: "/world/:domain/state/snapshot", desc: "保存当前状态快照", body: { reason: "string?" } },
        { method: "GET", path: "/world/:domain/state/snapshots", desc: "列出快照历史（?limit=10）" },
        { method: "GET", path: "/world/:domain/state/snapshot/:id", desc: "获取指定快照" },
      ],
    },
    {
      group: "系统",
      routes: [
        { method: "GET", path: "/health", desc: "健康检查（无需认证）" },
        { method: "GET", path: "/api", desc: "本文档（无需认证 · 端点列表）" },
        { method: "GET", path: "/api/v1/manual", desc: "★ 完整操作手册（认证 · 含枚举/字段/工作流/示例/当前状态）" },
        { method: "GET", path: "/manual/quick", desc: "★ 精简操作手册（无需认证 · 仅静态参考）" },
        { method: "GET", path: "/dashboard", desc: "可视化面板（HTML）" },
      ],
    },
  ],
  architecture: {
    layers: ["Behavior（事件→行为）", "Object（世界图谱）", "Law（约束校验）", "Reasoning（推理引擎）", "Intent（意图张量）"],
    flow: "Event → RuleEngine/LLM → BehaviorRecord → LawCheck → GraphMutation → IntentRecompute",
  },
  limits: {
    max_body_size: "1MB",
    batch_events_max: 100,
    idempotency: "事件 ID + payload hash 去重，持久化到 SQLite",
  },
};
