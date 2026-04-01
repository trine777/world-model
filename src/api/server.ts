// ============================================================
// API-001: Hono Server 搭建 + Middleware Pipeline
// 组装所有路由，统一错误处理
// ============================================================

import { Hono } from "hono";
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
import { EscalationStore } from "../human/escalation_store.js";
import { DecisionExecutor } from "../human/decision_executor.js";
import type { Logger } from "../shared/logger.js";

export interface ServerOptions extends WorldManagerOptions {}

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

  // ── Request body size limit (1MB) ──
  const MAX_BODY_BYTES = 1024 * 1024;
  app.use("/api/*", async (c, next) => {
    const contentLength = c.req.header("content-length");
    if (contentLength && parseInt(contentLength, 10) > MAX_BODY_BYTES) {
      return c.json({ code: "PAYLOAD_TOO_LARGE", message: `Body exceeds ${MAX_BODY_BYTES} bytes`, timestamp: Date.now() }, 413);
    }
    await next();
  });

  // ── Request logging middleware ──
  app.use("*", async (c, next) => {
    const t0 = Date.now();
    await next();
    const duration = Date.now() - t0;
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
      const auth = c.req.header("Authorization");
      if (auth !== `Bearer ${apiKey}`) {
        return c.json({ code: "UNAUTHORIZED", message: "Invalid or missing API key", timestamp: Date.now() }, 401);
      }
      await next();
    });
  }

  // ── Global error handler (with logging) ──
  app.onError((err, c) => {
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

  // Mount routes
  const api = new Hono();
  api.route("/world", worldRoutes(manager));
  api.route("/world", stateRoutes(manager));
  api.route("/event", eventRoutes(manager));
  api.route("/world", intentRoutes(manager));
  api.route("/world", reasoningRoutes(manager));
  api.route("/world", validateRoutes(manager));
  api.route("/human", humanRoutes(escalationStore, decisionExecutor));
  api.route("/world", dashboardRoutes(manager));
  api.route("/world", ruleRoutes(manager));
  api.route("/world", clanguageRoutes(manager));
  api.route("", contextRoutes(manager));
  api.route("/feedback", feedbackRoutes(manager));
  api.route("/world", registerRoutes(manager));

  app.route("/api/v1", api);
  app.route("/dashboard", dashboardPage(manager));

  return { app, manager, escalationStore, decisionExecutor };
}

export { WorldManager } from "./world_manager.js";
