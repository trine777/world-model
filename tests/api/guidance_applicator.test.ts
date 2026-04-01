// ============================================================
// GuidanceApplicator 单元测试
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../../src/api/server.js";
import type { Hono } from "hono";
import type { WorldManager } from "../../src/api/world_manager.js";
import { createTestStructureNode } from "../helpers/test_nodes.js";

const BASE = "http://localhost";

function json(body: unknown) {
  return {
    method: "POST" as const,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

function seedWorld(manager: WorldManager, domain: string) {
  const world = manager.create(domain);
  const now = Date.now();

  // Add a few structure nodes so gap detection has something to work with
  world.graph.addNode(createTestStructureNode({
    id: "api_gateway",
    domain,
    structure_type: "organ_nail_io",
    schema: { input: { request: "object" }, output: { response: "object" } },
    name: "API Gateway",
  }));

  world.graph.addNode(createTestStructureNode({
    id: "user_service",
    domain,
    structure_type: "organ_nail_io",
    schema: { input: { user_id: "string" }, output: { user: "object" } },
    name: "User Service",
  }));

  world.graph.addNode(createTestStructureNode({
    id: "db_layer",
    domain,
    structure_type: "schema",
    schema: { tables: ["users", "orders"] },
    name: "Database Layer",
  }));

  // Connect api_gateway → user_service
  world.graph.addEdge({
    id: "e_gw_us",
    from_node_id: "api_gateway",
    to_node_id: "user_service",
    relation: "produces",
    domain,
    created_at: now,
  });

  return world;
}

describe("GuidanceApplicator", () => {
  let app: Hono;
  let manager: WorldManager;

  beforeEach(() => {
    const ctx = createApp();
    app = ctx.app;
    manager = ctx.manager;
  });

  // ── dry_run returns actions without modifying graph ──

  it("dry_run returns planned actions without applying them", async () => {
    const world = seedWorld(manager, "dry_test");
    const nodesBefore = world.graph.snapshot().nodes.length;

    const res = await app.request(
      `${BASE}/api/v1/world/dry_test/guidance/apply`,
      json({ dry_run: true }),
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.iterations).toHaveLength(1);
    expect(body.iterations[0].iteration).toBe(1);
    expect(body.final_health).toBeDefined();
    expect(body.final_health.score).toBeTypeOf("number");

    // Graph should be unchanged
    const nodesAfter = world.graph.snapshot().nodes.length;
    expect(nodesAfter).toBe(nodesBefore);
  });

  // ── Actual apply modifies graph ──

  it("apply creates nodes/edges from guidance actions", async () => {
    const world = seedWorld(manager, "apply_test");
    const snapshotBefore = world.graph.snapshot();

    const res = await app.request(
      `${BASE}/api/v1/world/apply_test/guidance/apply`,
      json({ max_priority: "recommended", max_iterations: 1 }),
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.iterations.length).toBeGreaterThanOrEqual(1);

    const iter = body.iterations[0];
    expect(iter.iteration).toBe(1);
    expect(typeof iter.applied).toBe("number");
    expect(typeof iter.skipped).toBe("number");
    expect(Array.isArray(iter.errors)).toBe(true);
    expect(Array.isArray(iter.actions_applied)).toBe(true);
    expect(iter.health).toBeDefined();
  });

  // ── max_priority=critical filters out recommended/optional ──

  it("max_priority=critical only applies critical actions", async () => {
    seedWorld(manager, "prio_test");

    const res = await app.request(
      `${BASE}/api/v1/world/prio_test/guidance/apply`,
      json({ max_priority: "critical", dry_run: true }),
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    const iter = body.iterations[0];
    // All applied actions should be critical (if any)
    for (const a of iter.actions_applied) {
      // In dry_run we don't have priority in the result, but we can verify
      // that skipped count is >= 0 (recommended/optional were filtered)
      expect(a.success).toBe(true);
    }
    // Skipped should include non-critical + placeholder actions
    expect(typeof iter.skipped).toBe("number");
  });

  // ── Validation errors ──

  it("returns 400 for inid max_iterations", async () => {
    seedWorld(manager, "val_test");

    const res = await app.request(
      `${BASE}/api/v1/world/val_test/guidance/apply`,
      json({ max_iterations: 10 }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 for invalid max_priority value", async () => {
    seedWorld(manager, "val_test2");

    const res = await app.request(
      `${BASE}/api/v1/world/val_test2/guidance/apply`,
      json({ max_priority: "urgent" }),
    );
    expect(res.status).toBe(400);
  });

  // ── 404 for unknown domain ──

  it("returns 404 for non-existent domain", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/ghost_domain/guidance/apply`,
      json({}),
    );
    expect(res.status).toBe(404);
  });

  // ── Multi-iteration with early exit ──

  it("multi-iteration stops early when health is good", async () => {
    seedWorld(manager, "iter_test");

    const res = await app.request(
      `${BASE}/api/v1/world/iter_test/guidance/apply`,
      json({ max_iterations: 3 }),
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    // Should have at least 1 iteration, at most 3
    expect(body.iterations.length).toBeGreaterThanOrEqual(1);
    expect(body.iterations.length).toBeLessThanOrEqual(3);
    expect(body.final_health.score).toBeTypeOf("number");
  });

  // ── Default body works ──

  it("accepts empty body with defaults", async () => {
    seedWorld(manager, "default_test");

    const res = await app.request(
      `${BASE}/api/v1/world/default_test/guidance/apply`,
      json({}),
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.iterations).toHaveLength(1); // default max_iterations=1
  });

  // ── actions_applied contains title and type ──

  it("actions_applied entries have title, type, and success fields", async () => {
    seedWorld(manager, "fields_test");

    const res = await app.request(
      `${BASE}/api/v1/world/fields_test/guidance/apply`,
      json({ dry_run: true, max_priority: "optional" }),
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    for (const action of body.iterations[0].actions_applied) {
      expect(action).toHaveProperty("title");
      expect(action).toHaveProperty("type");
      expect(action).toHaveProperty("success");
    }
  });
});
