// ============================================================
// RSN-026: /metrics 端点
// ============================================================

import { describe, it, expect } from "vitest";
import { createApp } from "../../src/api/server.js";

const BASE = "http://localhost";

describe("metrics endpoint", () => {
  it("exposes uptime, world gauges and request counters", async () => {
    const { app } = createApp();

    await app.request(`${BASE}/api/v1/world/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: "metrics_probe",
        items: [{ id: "n1", name: "N1", type_hint: "structure" }],
      }),
    });

    const res = await app.request(`${BASE}/metrics`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    const text = await res.text();

    expect(text).toContain("wm_uptime_seconds");
    expect(text).toContain("wm_worlds_total");
    expect(text).toContain('wm_world_nodes{domain="metrics_probe"} 1');
    expect(text).toContain('wm_world_edges{domain="metrics_probe"} 0');
    expect(text).toContain("wm_http_requests_total");
    expect(text).toContain("wm_http_request_duration_ms_sum");
  });

  it("counts reasoning runs", async () => {
    const { app } = createApp();
    await app.request(`${BASE}/api/v1/world/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: "metrics_reason",
        items: [{ id: "n1", name: "N1", type_hint: "structure" }],
      }),
    });

    await app.request(`${BASE}/api/v1/world/metrics_reason/reasoning/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ modules: ["gap"] }),
    });

    const text = await (await app.request(`${BASE}/metrics`)).text();
    expect(text).toMatch(/wm_reasoning_runs_total\{domain="metrics_reason"\} [1-9]/);
  });
});
