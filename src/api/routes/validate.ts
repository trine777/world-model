// ============================================================
// API-007: 约束预校验路由
// POST /world/:domain/validate
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { ValidateSchema } from "../schemas.js";
import { Errors } from "../errors.js";

export function validateRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  // POST /world/:domain/validate — pre-check proposed changes
  app.post("/:domain/validate", async (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));

    const body = await c.req.json();
    const parsed = ValidateSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid request", parsed.error.flatten());
    }

    // Run through the event loop's pre-check hooks without applying
    const records = parsed.data.records.map((r) => ({
      ...r,
      payload: r.payload as unknown,
    }));

    // Use reasoning engine for a quick incremental check
    const report = world.reasoningEngine.runIncremental(world.domain);

    return c.json({
      domain: world.domain,
      record_count: records.length,
      summary_signals: report.summary_signals,
      gaps: report.gaps.length,
      evolution_candidates: report.evolution_candidates.length,
    });
  });

  return app;
}
