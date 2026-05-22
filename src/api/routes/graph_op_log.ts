// ============================================================
// Sprint B · GraphOpLog 路由
// GET /:domain/events                  — 查询图操作历史（时间维度）
// GET /:domain/node/:id/history        — 单一节点全部变更链
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { QueryGraphOpsSchema } from "../schemas.js";
import { Errors } from "../errors.js";

export function graphOpLogRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  // GET /world/:domain/events — 查询图操作历史
  app.get("/:domain/events", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const query = c.req.query();
    const parsed = QueryGraphOpsSchema.safeParse(query);
    if (!parsed.success) {
      throw Errors.validation("Invalid query params", parsed.error.flatten());
    }

    const filter = {
      since: parsed.data.since,
      until: parsed.data.until,
      operation: parsed.data.operation,
      target_id: parsed.data.target_id,
      caller_id: parsed.data.caller_id,
      limit: parsed.data.limit,
    };
    const entries = world.graphOpLog.query(filter);

    return c.json({
      domain,
      total: entries.length,
      entries,
    });
  });

  // GET /world/:domain/node/:id/history — 节点全部变更链
  app.get("/:domain/node/:id/history", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const nodeId = c.req.param("id");
    const entries = world.graphOpLog.history(nodeId);

    return c.json({
      domain,
      node_id: nodeId,
      operations_count: entries.length,
      entries,
    });
  });

  return app;
}
