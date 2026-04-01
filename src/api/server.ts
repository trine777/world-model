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

  // Global error handler
  app.onError(errorHandler);

  // Health check
  app.get("/health", (c) => c.json({ status: "ok", timestamp: Date.now() }));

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
