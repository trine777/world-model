// ============================================================
// Rule Registration API + Source Kind 扩展测试
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../../src/api/server.js";
import type { Hono } from "hono";

const BASE = "http://localhost";

function json(body: unknown) {
  return {
    method: "POST" as const,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

describe("Rule Registration API", () => {
  let app: Hono;

  beforeEach(async () => {
    const ctx = createApp();
    app = ctx.app;
    await app.request(`${BASE}/api/v1/world`, json({ domain: "rule_test" }));
  });

  it("GET /rules returns default rules", async () => {
    const res = await app.request(`${BASE}/api/v1/world/rule_test/rules`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.count).toBeGreaterThan(0);
    expect(body.rules).toHaveProperty("artifact_created");
    expect(body.rules).toHaveProperty("flow_started");
  });

  it("POST /rules registers a custom event type", async () => {
    const res = await app.request(`${BASE}/api/v1/world/rule_test/rules`, json({
      event_type: "organ_registered",
      behaviors: ["interpret", "remember"],
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.event_type).toBe("organ_registered");
    expect(body.behaviors).toEqual(["interpret", "remember"]);

    // Verify it appears in the list
    const listRes = await app.request(`${BASE}/api/v1/world/rule_test/rules`);
    const list = await listRes.json();
    expect(list.rules).toHaveProperty("organ_registered");
    expect(list.rules.organ_registered).toEqual(["interpret", "remember"]);
  });

  it("custom rule enables event processing without LLM", async () => {
    // Register rule first
    await app.request(`${BASE}/api/v1/world/rule_test/rules`, json({
      event_type: "nail_executed",
      behaviors: ["act"],
    }));

    // Now send an event with the custom type
    const res = await app.request(`${BASE}/api/v1/event`, json({
      id: "evt-nail-1",
      domain: "rule_test",
      type: "nail_executed",
      source: { kind: "agent", id: "code_forge" },
      payload: { nail_id: "generate_code_skeleton" },
      timestamp: Date.now(),
    }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("processed");
    expect(body.route).toBe("rule");
  });

  it("DELETE /rules removes a rule", async () => {
    await app.request(`${BASE}/api/v1/world/rule_test/rules`, json({
      event_type: "temp_rule",
      behaviors: ["plan"],
    }));

    const delRes = await app.request(`${BASE}/api/v1/world/rule_test/rules/temp_rule`, {
      method: "DELETE",
    });
    expect(delRes.status).toBe(200);

    const listRes = await app.request(`${BASE}/api/v1/world/rule_test/rules`);
    const list = await listRes.json();
    expect(list.rules).not.toHaveProperty("temp_rule");
  });

  it("rejects invalid behavior type", async () => {
    const res = await app.request(`${BASE}/api/v1/world/rule_test/rules`, json({
      event_type: "bad_rule",
      behaviors: ["invalid_behavior"],
    }));
    expect(res.status).toBe(400);
  });

  it("returns 404 for non-existent world", async () => {
    const res = await app.request(`${BASE}/api/v1/world/nope/rules`);
    expect(res.status).toBe(404);
  });
});

describe("Expanded source.kind", () => {
  let app: Hono;

  beforeEach(async () => {
    const ctx = createApp();
    app = ctx.app;
    await app.request(`${BASE}/api/v1/world`, json({ domain: "src_test" }));
  });

  it("accepts seed_loader as source kind", async () => {
    const res = await app.request(`${BASE}/api/v1/event`, json({
      id: "evt-seed-1",
      domain: "src_test",
      type: "flow_started",
      source: { kind: "seed_loader", id: "skill_index" },
      payload: {},
      timestamp: Date.now(),
    }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("processed");
  });

  it("accepts plugin as source kind", async () => {
    const res = await app.request(`${BASE}/api/v1/event`, json({
      id: "evt-plugin-1",
      domain: "src_test",
      type: "artifact_created",
      source: { kind: "plugin", id: "harvest_multi_source" },
      payload: {},
      timestamp: Date.now(),
    }));
    expect(res.status).toBe(200);
  });

  it("accepts scheduler as source kind", async () => {
    const res = await app.request(`${BASE}/api/v1/event`, json({
      id: "evt-sched-1",
      domain: "src_test",
      type: "business_signal",
      source: { kind: "scheduler", id: "cron_daily" },
      payload: {},
      timestamp: Date.now(),
    }));
    expect(res.status).toBe(200);
  });

  it("accepts webhook as source kind", async () => {
    const res = await app.request(`${BASE}/api/v1/event`, json({
      id: "evt-hook-1",
      domain: "src_test",
      type: "context_built",
      source: { kind: "webhook", id: "github_push" },
      payload: {},
      timestamp: Date.now(),
    }));
    expect(res.status).toBe(200);
  });

  it("still rejects unknown source kind", async () => {
    const res = await app.request(`${BASE}/api/v1/event`, json({
      id: "evt-bad-1",
      domain: "src_test",
      type: "flow_started",
      source: { kind: "totally_unknown", id: "x" },
      payload: {},
      timestamp: Date.now(),
    }));
    expect(res.status).toBe(400); // Zod schema rejects unknown source.kind
  });
});
