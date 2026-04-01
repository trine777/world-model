// ============================================================
// 反馈 API：POST /  和 GET /:domain
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { SubmitFeedbackSchema } from "../schemas.js";
import { Errors } from "../errors.js";

export function feedbackRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  // POST / — 提交反馈
  app.post("/", async (c) => {
    const body = await c.req.json();
    const parsed = SubmitFeedbackSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid feedback input", parsed.error.flatten());
    }

    const { domain, content, rating } = parsed.data;

    // 验证世界存在
    const world = manager.get(domain);
    if (!world) {
      throw Errors.notFound("World", domain);
    }

    const sqlite = world.sqlite;
    if (!sqlite) {
      throw Errors.internal("Persistence layer not available");
    }

    const feedback = {
      id: `fb-${domain}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      domain,
      content,
      rating: rating ?? null,
      created_at: Date.now(),
    };

    sqlite.saveFeedback(feedback);

    return c.json(feedback, 201);
  });

  // GET /:domain — 查询反馈列表
  app.get("/:domain", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) {
      throw Errors.notFound("World", domain);
    }

    const sqlite = world.sqlite;
    if (!sqlite) {
      throw Errors.internal("Persistence layer not available");
    }

    const limit = Number(c.req.query("limit") ?? 100);
    const offset = Number(c.req.query("offset") ?? 0);

    const feedbacks = sqlite.getFeedbacksByDomain(domain, limit, offset);
    return c.json({ domain, feedbacks, limit, offset });
  });

  return app;
}
