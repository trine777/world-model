// ============================================================
// RSN-026: /metrics — Prometheus 文本端点
//
// 无鉴权（与 /health 同类），仅暴露计数与体量，不含节点内容。
// 本机使用；公网部署时应在反代层限制来源。
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { metrics } from "../../shared/metrics.js";

export function metricsRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  app.get("/metrics", (c) => {
    const all = manager.list(true);
    const archived = all.filter((w) => (w.meta as Record<string, unknown>)?.status === "archived").length;

    const gauges: string[] = [
      "# HELP wm_worlds_total Number of worlds (including archived)",
      "# TYPE wm_worlds_total gauge",
      `wm_worlds_total ${all.length}`,
      "# HELP wm_worlds_archived Number of archived worlds",
      "# TYPE wm_worlds_archived gauge",
      `wm_worlds_archived ${archived}`,
    ];
    for (const w of all) {
      const snap = w.graph.snapshot();
      const domain = w.domain.replace(/"/g, '\\"');
      gauges.push(`wm_world_nodes{domain="${domain}"} ${snap.nodes.length}`);
      gauges.push(`wm_world_edges{domain="${domain}"} ${snap.edges.length}`);
    }

    return c.text(metrics.render(gauges), 200, {
      "content-type": "text/plain; version=0.0.4; charset=utf-8",
    });
  });

  return app;
}
