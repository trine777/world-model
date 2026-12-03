// ============================================================
// Phase 7: Dashboard API + HTML 端点测试
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../../src/api/server.js";
import type { Hono } from "hono";
import type { WorldManager } from "../../src/api/world_manager.js";
import { createTestStructureNode, createTestSignalNode } from "../helpers/test_nodes.js";

function makeStructureNode(id: string, domain: string) {
  return createTestStructureNode({ id, domain, structure_type: "schema" });
}

function json(body: unknown) {
  return {
    method: "POST" as const,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

describe("Dashboard: API + HTML", () => {
  let app: Hono;
  let manager: WorldManager;

  beforeEach(() => {
    const ctx = createApp();
    app = ctx.app;
    manager = ctx.manager;
  });

  // ── T-074: GET /dashboard 返回 HTML ──
  it("GET /dashboard returns HTML page", async () => {
    const res = await app.request("/dashboard");
    expect(res.status).toBe(200);
    const ct = res.headers.get("content-type") ?? "";
    expect(ct).toContain("text/html");
    const body = await res.text();
    expect(body).toContain("WindborneOS");
    expect(body).toContain("d3");
    expect(body).toContain("chart.js");
    // API Key 输入 + signal 风险面板
    expect(body).toContain('id="api-key"');
    expect(body).toContain('id="risk-list"');
    expect(body).toContain("viz/overview");
  });

  // ── T-075: GET /viz/graph 返回 nodes + links ──
  it("GET /viz/graph returns correct structure", async () => {
    await app.request("/api/v1/world", json({ domain: "viz_test" }));
    const world = manager.get("viz_test")!;
    const node = makeStructureNode("sn1", "viz_test");
    world.graph.addNode(node);

    const res = await app.request("/api/v1/world/viz_test/viz/graph");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.nodes).toBeInstanceOf(Array);
    expect(body.links).toBeInstanceOf(Array);
    expect(body.nodes.length).toBe(1);
    expect(body.nodes[0].id).toBe("sn1");
    expect(body.nodes[0].type).toBe("structure");
    expect(body.nodes[0].domain).toBe("viz_test");
    expect(body.nodes[0].structure_type).toBe("schema");
  });

  it("GET /viz/graph 带 signal 的 severity 字段", async () => {
    await app.request("/api/v1/world", json({ domain: "viz_sig" }));
    const world = manager.get("viz_sig")!;
    world.graph.addNode(createTestSignalNode({
      id: "s1", domain: "viz_sig", name: "风险",
      description: "风险", severity: "critical", subject_node_ids: [],
    }));

    const res = await app.request("/api/v1/world/viz_sig/viz/graph");
    const body = await res.json();
    expect(body.nodes[0].severity).toBe("critical");
    expect(body.nodes[0].signal_type).toBe("anomaly_detected");
  });

  it("GET /viz/overview 返回 signal-aware health", async () => {
    await app.request("/api/v1/world", json({ domain: "overview_test" }));
    const world = manager.get("overview_test")!;
    world.graph.addNode(createTestStructureNode({ id: "n1", domain: "overview_test" }));
    world.graph.addNode(createTestSignalNode({
      id: "s1", domain: "overview_test", name: "严重风险",
      description: "严重风险", severity: "critical", subject_node_ids: ["n1"],
    }));

    const res = await app.request("/api/v1/world/overview_test/viz/overview");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.health.score).toBeLessThan(100);
    expect(body.health.label).not.toBe("健康");
    expect(body.signals.stats.critical).toBe(1);
    expect(body.signals.items[0].id).toBe("s1");
    expect(body.actions.some((a: any) => a.source === "signal")).toBe(true);
    expect(body.node_count).toBe(2);
  });

  // ── T-076: GET /viz/timeline 返回事件条目 ──
  it("GET /viz/timeline returns event entries", async () => {
    await app.request("/api/v1/world", json({ domain: "tl_test" }));

    // Send an event to populate the timeline
    await app.request("/api/v1/event", json({
      id: "evt1", domain: "tl_test", type: "flow_started",
      source: { kind: "execution_os", id: "os1" },
      payload: {}, timestamp: Date.now(),
    }));

    const res = await app.request("/api/v1/world/tl_test/viz/timeline");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.entries).toBeInstanceOf(Array);
    expect(body.entries.length).toBeGreaterThan(0);
    const entry = body.entries[0];
    expect(entry).toHaveProperty("event_id");
    expect(entry).toHaveProperty("type");
    expect(entry).toHaveProperty("timestamp");
    expect(entry).toHaveProperty("status");
    expect(entry).toHaveProperty("duration_ms");
    expect(entry).toHaveProperty("law_passed");
  });

  it("GET /viz/timeline 无事件时用 GraphOpLog 兜底", async () => {
    await app.request("/api/v1/world", json({ domain: "tl_graph_test" }));
    const world = manager.get("tl_graph_test")!;
    world.graph.addNode(createTestStructureNode({ id: "sn1", domain: "tl_graph_test" }));

    const res = await app.request("/api/v1/world/tl_graph_test/viz/timeline");
    const body = await res.json();
    expect(body.entries.length).toBeGreaterThan(0);
    expect(body.entries[0].type).toContain("graph:");
    expect(body.entries[0].target_id).toBe("sn1");
  });

  // ── T-077: GET /viz/perf 返回性能指标 ──
  it("GET /viz/perf returns performance metrics", async () => {
    await app.request("/api/v1/world", json({ domain: "perf_test" }));

    // Send an event so the performance monitor has data
    await app.request("/api/v1/event", json({
      id: "pevt1", domain: "perf_test", type: "flow_started",
      source: { kind: "execution_os", id: "os1" },
      payload: {}, timestamp: Date.now(),
    }));

    const res = await app.request("/api/v1/world/perf_test/viz/perf");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.metrics).toBeDefined();
    expect(body.metrics).toHaveProperty("total_events");
    expect(body.metrics).toHaveProperty("p99_duration_ms");
    expect(body.metrics).toHaveProperty("sla_violations");
    expect(body.metrics.total_events).toBeGreaterThan(0);
    expect(body.recent).toBeInstanceOf(Array);
    expect(body.recent.length).toBeGreaterThan(0);
  });

  // ── T-078a: 空世界的 viz 端点返回空数组 ──
  it("viz endpoints return empty arrays for empty world", async () => {
    await app.request("/api/v1/world", json({ domain: "empty_viz" }));

    const [graphRes, tlRes, perfRes] = await Promise.all([
      app.request("/api/v1/world/empty_viz/viz/graph"),
      app.request("/api/v1/world/empty_viz/viz/timeline"),
      app.request("/api/v1/world/empty_viz/viz/perf"),
    ]);

    expect(graphRes.status).toBe(200);
    expect(tlRes.status).toBe(200);
    expect(perfRes.status).toBe(200);

    const graph = await graphRes.json();
    expect(graph.nodes).toEqual([]);
    expect(graph.links).toEqual([]);

    const tl = await tlRes.json();
    expect(tl.entries).toEqual([]);

    const perf = await perfRes.json();
    expect(perf.metrics.total_events).toBe(0);
    expect(perf.recent).toEqual([]);
  });

  // ── T-078b: 不存在的世界返回 404 ──
  it("viz endpoints return 404 for non-existent world", async () => {
    const [graphRes, tlRes, perfRes] = await Promise.all([
      app.request("/api/v1/world/nope/viz/graph"),
      app.request("/api/v1/world/nope/viz/timeline"),
      app.request("/api/v1/world/nope/viz/perf"),
    ]);

    expect(graphRes.status).toBe(404);
    expect(tlRes.status).toBe(404);
    expect(perfRes.status).toBe(404);
  });
});
