// ============================================================
// API-004: 事件接收 + 规则注册路由
// POST /event, POST /event/batch
// GET/POST/DELETE /world/:domain/rules
// ============================================================

import { Hono } from "hono";
import { z } from "zod";
import type { WorldManager } from "../world_manager.js";
import { SubmitEventSchema, BatchEventSchema } from "../schemas.js";
import { Errors } from "../errors.js";
import { BackpressureGuard } from "../../runtime/backpressure.js";

const RegisterRuleSchema = z.object({
  event_type: z.string().min(1),
  behaviors: z.array(z.enum(["interpret", "plan", "generate", "act", "evaluate", "remember"])).min(1),
});

export function eventRoutes(manager: WorldManager): Hono {
  const app = new Hono();
  const backpressure = new BackpressureGuard({ maxQueueDepth: 100 });

  // POST /event — single event ingestion
  app.post("/", async (c) => {
    if (!backpressure.canAccept()) {
      throw Errors.tooManyRequests("Event queue full", { depth: backpressure.depth(), limit: backpressure.limit() });
    }
    backpressure.acquire();
    try {
      const body = await c.req.json();
      const parsed = SubmitEventSchema.safeParse(body);
      if (!parsed.success) {
        throw Errors.validation("Invalid event", parsed.error.flatten());
      }
      const event = parsed.data;
      const world = manager.get(event.domain);
      if (!world) throw Errors.notFound("World", event.domain);

      const result = await world.eventLoop.process(event);
      const status = result.status === "processed" ? 200 :
                     result.status === "duplicate" ? 409 : 422;
      return c.json(result, status as any);
    } finally {
      backpressure.release();
    }
  });

  // POST /event/batch — batch event ingestion
  app.post("/batch", async (c) => {
    const body = await c.req.json();
    const parsed = BatchEventSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid batch", parsed.error.flatten());
    }

    // 按 domain 分组：跨域并发，同域串行（保护共享图谱一致性）
    const byDomain = new Map<string, typeof parsed.data.events>();
    const notFound: Array<{ event_id: string; status: "rejected"; error: string }> = [];

    for (const event of parsed.data.events) {
      const world = manager.get(event.domain);
      if (!world) {
        notFound.push({
          event_id: event.id,
          status: "rejected" as const,
          error: `World '${event.domain}' not found`,
        });
        continue;
      }
      const group = byDomain.get(event.domain) ?? [];
      group.push(event);
      byDomain.set(event.domain, group);
    }

    // 每个 domain 内串行处理，各 domain 间并发
    const domainResults = await Promise.all(
      Array.from(byDomain.entries()).map(async ([domain, events]) => {
        const world = manager.get(domain)!;
        const out = [];
        for (const event of events) {
          out.push(await world.eventLoop.process(event));
        }
        return out;
      })
    );

    const results = [...notFound, ...domainResults.flat()];
    return c.json({ results, total: results.length });
  });

  return app;
}

// ── Rule registration routes (mounted on /world) ────────────

export function ruleRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  // GET in/rules — list all registered rules
  app.get("/:domain/rules", (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));

    const registry = world.ruleEngine.getRuleRegistry();
    const rules: Record<string, string[]> = {};
    for (const [eventType, behaviors] of registry) {
      rules[eventType] = [...behaviors];
    }
    return c.json({ rules, count: registry.size });
  });

  // POST /world/:domain/rules — register a custom rule
  app.post("/:domain/rules", async (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));

    const body = await c.req.json();
    const parsed = RegisterRuleSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "validation_error", details: parsed.error.issues }, 400);
    }

    world.ruleEngine.registerRule(parsed.data.event_type, parsed.data.behaviors);
    return c.json({
      event_type: parsed.data.event_type,
      behaviors: parsed.data.behaviors,
      message: "Rule registered",
    }, 201);
  });

  // DELETE /world/:domain/rules/:event_type — remove rule
  app.delete("/:domain/rules/:event_type", (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));

    const eventType = c.req.param("event_type");
    world.ruleEngine.removeRule(eventType);
    return c.json({ event_type: eventType, message: "Rule removed" });
  });

  return app;
}
