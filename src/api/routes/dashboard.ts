// ============================================================
// VIZ: Dashboard 可视化路由
// GET /viz/graph, /viz/timeline, /viz/perf — JSON 数据端点
// GET /dashboard — 内联 HTML 仪表盘页面
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { Errors } from "../errors.js";
import { DASHBOARD_HTML } from "./dashboard_html.js";
import { GuidanceTranslator } from "../guidance.js";

// ── JSON API 端点（挂载在 /api/v1/world 下） ──────────────

export function dashboardRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  // GET /world/:domain/viz/graph — D3 力导向图数据
  app.get("/:domain/viz/graph", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const snapshot = world.graph.snapshot();
    const nodes = snapshot.nodes.map((n) => ({
      id: n.id,
      type: n.type,
      label: n.short_label || n.name || n.id,
      name: n.name,
      short_label: n.short_label,
      description: n.description,
      status: n.status,
      domain: n.domain,
      version: n.version,
      // structure_type / signal fields 是顶层字段，不在 meta 里
      structure_type: (n as any).structure_type,
      severity: (n as any).severity,
      signal_type: (n as any).signal_type,
      confidence: (n as any).confidence,
      subject_node_ids: (n as any).subject_node_ids,
      meta: n.meta,
    }));
    const links = snapshot.edges.map((e) => ({
      source: e.from_node_id,
      target: e.to_node_id,
      relation: e.relation,
      id: e.id,
    }));

    return c.json({ nodes, links });
  });

  // GET /world/:domain/viz/timeline — 事件流时间线
  app.get("/:domain/viz/timeline", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const limitParam = c.req.query("limit");
    const limit = limitParam ? Math.min(Math.max(parseInt(limitParam, 10) || 50, 1), 500) : 50;

    const allEntries = world.eventLog.list();
    const recent = allEntries.slice(-limit);

    let entries = recent.map((entry) => ({
      event_id: entry.event.id,
      type: entry.event.type,
      source_kind: entry.event.source.kind,
      target_id: entry.event.id,
      timestamp: entry.received_at,
      status: entry.processing_result
        ? (entry.processing_result.law_violations.length > 0 ? "violated" : "processed")
        : (entry.validation_result.valid ? "pending" : "rejected"),
      route: "rule" as const,
      duration_ms: entry.processing_duration_ms ?? 0,
      behavior_types: entry.processing_result?.behavior_record_ids ?? [],
      law_passed: entry.processing_result
        ? entry.processing_result.law_violations.length === 0
        : false,
    }));

    // 没有 execution event 的世界（例如结构化世界）用 GraphOpLog 兜底
    if (entries.length === 0) {
      const ops = world.graphOpLog.query({ domain, limit });
      entries = ops.map((op) => ({
        event_id: op.id,
        type: `graph:${op.operation}`,
        source_kind: "execution_os" as const,
        target_id: op.target_id,
        timestamp: op.ts,
        status: "processed",
        route: "rule" as const,
        duration_ms: 0,
        behavior_types: [],
        law_passed: true,
      }));
    }

    return c.json({ entries });
  });

  // GET /world/:domain/viz/perf — 性能指标
  app.get("/:domain/viz/perf", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const metrics = world.performanceMonitor.getMetrics();
    const allEntries = world.performanceMonitor.getEntries();
    const recent = allEntries.slice(-50);

    return c.json({ metrics, recent });
  });

  // GET /world/:domain/viz/overview — 健康 + signal 风险 + top actions
  // 不跑 emergence（避免 LLM），只用 cached report 或 gap/composition/evolution
  app.get("/:domain/viz/overview", async (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    let report = world.reasoningEngine.getCachedReport(domain);
    if (!report) {
      report = await world.reasoningEngine.run(domain, ["gap", "composition", "evolution"]);
    }

    const guidance = new GuidanceTranslator().translate(report, world.graph, domain);
    const signals = world.graph
      .queryNodes({ type: "signal", domain })
      .map((s: any) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        severity: s.severity,
        signal_type: s.signal_type,
        confidence: s.confidence,
        subject_node_ids: s.subject_node_ids ?? [],
      }));

    const stats = { critical: 0, warn: 0, info: 0 };
    for (const s of signals) {
      if (s.severity === "critical") stats.critical++;
      else if (s.severity === "warn") stats.warn++;
      else stats.info++;
    }

    const snapshot = world.graph.snapshot();
    return c.json({
      domain,
      health: guidance.health,
      signals: { stats, items: signals.slice(0, 20) },
      actions: guidance.actions.slice(0, 12),
      insights: guidance.insights,
      next_iteration: guidance.next_iteration,
      node_count: snapshot.nodes.length,
      edge_count: snapshot.edges.length,
      source_count: snapshot.nodes.filter((n) => n.id.startsWith("src_")).length,
    });
  });

  return app;
}

// ── HTML Dashboard 页面（挂载在 /dashboard） ──────────────

export function dashboardPage(manager: WorldManager): Hono {
  const app = new Hono();

  app.get("/", (c) => {
    return c.html(DASHBOARD_HTML);
  });

  return app;
}

// ── 内联 HTML ─────────────────────────────────────────────
