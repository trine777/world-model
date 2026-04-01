// ============================================================
// API-005 + API-010: 意图查询/注入/解锁路由
// GET /world/:domain/intent
// POST /world/:domain/intent/inject
// POST /world/:domain/intent/injections/:id/unlock
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { InjectIntentSchema } from "../schemas.js";
import { Errors } from "../errors.js";

export function intentRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  // GET /world/:domain/intent — current intent tensor
  app.get("/:domain/intent", (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));
    const tensor = world.intentEngine.getCurrentIntent(world.domain);
    return c.json(tensor);
  });

  // POST /world/:domain/intent/inject — inject intent override
  app.post("/:domain/intent/inject", async (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));

    const body = await c.req.json();
    const parsed = InjectIntentSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid injection", parsed.error.flatten());
    }

    const tensor = world.intentEngine.inject({
      domain: world.domain,
      overrides: parsed.data.overrides,
      mode: parsed.data.mode,
      reason: parsed.data.reason,
      ttl: parsed.data.ttl,
    });

    // 持久化注入到 SQLite
    if (world.sqlite) {
      const store = world.intentEngine.getInjectedStore();
      for (const inj of store.getActiveByDomain(world.domain)) {
        world.sqlite.saveInjectedIntent(inj);
      }
    }

    return c.json(tensor, 201);
  });

  // POST /world/:domain/intent/injections/:id/unlock — unlock locked injection
  app.post("/:domain/intent/injections/:id/unlock", (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));

    const id = c.req.param("id");
    const store = world.intentEngine.getInjectedStore();
    const intent = store.get(id);
    if (!intent) throw Errors.notFound("Injection", id);

    const unlocked = world.intentEngine.unlockInjection(id);
    if (!unlocked) {
      throw Errors.badRequest(`Injection '${id}' is not a lock or already unlocked`);
    }

    return c.json({ unlocked: true, id });
  });

  return app;
}
