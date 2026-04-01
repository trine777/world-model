// ============================================================
// API-002: 世界实例管理路由
// POST /world, GET /world, GET /world/:domain/meta, DELETE /world/:domain
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { CreateWorldSchema } from "../schemas.js";
import { Errors } from "../errors.js";

export function worldRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  // POST /world — create world instance
  app.post("/", async (c) => {
    const body = await c.req.json();
    const parsed = CreateWorldSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid request body", parsed.error.flatten());
    }
    const { domain, meta } = parsed.data;
    if (manager.has(domain)) {
      throw Errors.conflict(`World '${domain}' already exists`);
    }
    const instance = manager.create(domain, meta ?? {});
    return c.json({
      domain: instance.domain,
      created_at: instance.created_at,
      meta: instance.meta,
    }, 201);
  });

  // GET /world — list all worlds
  app.get("/", (c) => {
    const worlds = manager.list().map((w) => ({
      domain: w.domain,
      created_at: w.created_at,
      meta: w.meta,
      node_count: w.graph.snapshot().nodes.length,
      edge_count: w.graph.snapshot().edges.length,
    }));
    return c.json({ worlds });
  });

  // GET /world/:domain/meta — get world metadata
  app.get("/:domain/meta", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);
    return c.json({
      domain: world.domain,
      created_at: world.created_at,
      meta: world.meta,
    });
  });

  // DELETE /world/:domain — archive world (soft delete)
  // DISABLED: 删除功能已禁用，等待权限系统实现
  app.delete("/:domain", (c) => {
    throw Errors.forbidden("Delete operation is disabled. Contact administrator for access.");
  });

  return app;
}
