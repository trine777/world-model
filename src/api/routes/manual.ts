// ============================================================
// Operations Manual route
//   GET /api/v1/manual          · 完整手册（认证 · 含动态 current_state）
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { buildManual } from "../manual.js";

export function manualRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  app.get("/", (c) => {
    return c.json(buildManual(manager));
  });

  return app;
}
