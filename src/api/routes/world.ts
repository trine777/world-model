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

  // GET /world — list all worlds（默认排除 archived）
  app.get("/", (c) => {
    const includeArchived = c.req.query("include_archived") === "1";
    const worlds = manager.list(includeArchived).map((w) => ({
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

  // DELETE /world/:domain — archive world (soft delete, RSN-023)
  // 数据保留，仅从默认列表隐藏；可用 POST /:domain/restore 恢复。
  app.delete("/:domain", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);
    world.meta = {
      ...(world.meta ?? {}),
      status: "archived",
      archived_at: new Date().toISOString(),
    };
    world.sqlite?.saveWorldMeta(domain, world.meta);
    return c.json({ domain, archived: true });
  });

  // POST /world/:domain/restore — unarchive
  app.post("/:domain/restore", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);
    const { archived_at, ...rest } = (world.meta ?? {}) as Record<string, unknown>;
    world.meta = { ...rest, status: "active" };
    world.sqlite?.saveWorldMeta(domain, world.meta);
    return c.json({ domain, restored: true });
  });

  return app;
}
