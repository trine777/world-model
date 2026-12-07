// ============================================================
// API-006: 推理报告查询路由
// GET /world/:domain/reasoning — cached report
// POST /world/:domain/reasoning/run — trigger real-time reasoning
// POST /world/:domain/reasoning/route-nails — nail router
// GET /world/:domain/guidance — 生产指令（推理报告翻译）
// POST /world/:domain/guidance/apply — 应用推理指令到图谱
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { RunReasoningSchema, RouteNailsSchema, ApplyGuidanceSchema } from "../schemas.js";
import { Errors } from "../errors.js";
import { NailRouter } from "../../reasoning_layer/nail_router.js";
import { GuidanceTranslator } from "../guidance.js";
import { GuidanceApplicator } from "../guidance_applicator.js";
import type { BoxTrace } from "../box_trace.js";
import { metrics } from "../../shared/metrics.js";

export function reasoningRoutes(manager: WorldManager, boxTrace?: BoxTrace): Hono {
  const app = new Hono();
  const translator = new GuidanceTranslator();

  // GET /world/:domain/reasoning — cached report
  app.get("/:domain/reasoning", (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));
    const cached = world.reasoningEngine.getCachedReport(world.domain);
    if (!cached) {
      return c.json({ domain: world.domain, cached: false, report: null });
    }
    return c.json({ domain: world.domain, cached: true, report: cached });
  });

  // POST /world/:domain/reasoning/run — trigger reasoning
  app.post("/:domain/reasoning/run", async (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));

    const body = await c.req.json().catch(() => ({}));
    const parsed = RunReasoningSchema.safeParse(body);
    const modules = parsed.success ? parsed.data.modules : undefined;

    const report = await world.reasoningEngine.run(world.domain, modules);
    metrics.inc("wm_reasoning_runs_total", { domain: world.domain });

    // RSN-020: 过程落 box 程辙；失败只进 warnings，绝不影响推理结果
    let trace;
    const warnings: string[] = [];
    if (boxTrace?.enabled) {
      try {
        trace = await boxTrace.recordReasoning(world.domain, report);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`box trace skipped: ${msg}`);
      }
    }

    return c.json({
      domain: world.domain,
      report,
      ...(trace ? { trace } : {}),
      ...(warnings.length > 0 ? { warnings } : {}),
    });
  });

  // POST /world/:domain/reasoning/route-nails — nail router
  app.post("/:domain/reasoning/route-nails", async (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const body = await c.req.json().catch(() => ({}));
    const parsed = RouteNailsSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid route-nails request", parsed.error.issues);
    }

    const router = new NailRouter(world.graph, domain);
    const result = router.route(parsed.data);
    return c.json({ domain, ...result });
  });

  // GET /world/:domain/guidance — 生产指令（推理报告翻译）
  app.get("/:domain/guidance", async (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    // 优先用缓存，没有就跑一次推理
    let report = world.reasoningEngine.getCachedReport(domain);
    if (!report) {
      report = await world.reasoningEngine.run(domain);
    }

    const guidance = translator.translate(report, world.graph, domain);
    return c.json(guidance);
  });

  // POST /world/:domain/guidance/apply — 应用推理指令到图谱
  app.post("/:domain/guidance/apply", async (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const body = await c.req.json().catch(() => ({}));
    const parsed = ApplyGuidanceSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid apply-guidance request", parsed.error.issues);
    }

    const applicator = new GuidanceApplicator(world, translator);
    const result = await applicator.apply(parsed.data);
    return c.json(result);
  });

  return app;
}
