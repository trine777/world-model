// ============================================================
// Phase 4 Tests: API Layer (API-001~010)
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../../src/api/server.js";
import type { WorldManager } from "../../src/api/world_manager.js";
import type { Hono } from "hono";

let app: Hono;
let manager: WorldManager;

beforeEach(() => {
  const created = createApp();
  app = created.app;
  manager = created.manager;
});

function req(method: string, path: string, body?: unknown) {
  const init: RequestInit = { method, headers: { "Content-Type": "application/json" } };
  if (body) init.body = JSON.stringify(body);
  return app.request(`http://localhost${path}`, init);
}

// --- API-001: Health ---

describe("API-001: Server", () => {
  it("health check", async () => {
    const res = await req("GET", "/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
  });
});

// --- API-002: World Management ---

describe("API-002: World routes", () => {
  it("creates a world", async () => {
    const res = await req("POST", "/api/v1/world", { domain: "test-world" });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.domain).toBe("test-world");
  });

  it("rejects duplicate world", async () => {
    await req("POST", "/api/v1/world", { domain: "dup" });
    const res = await req("POST", "/api/v1/world", { domain: "dup" });
    expect(res.status).toBe(409);
  });

  it("lists worlds", async () => {
    await req("POST", "/api/v1/world", { domain: "w1" });
    await req("POST", "/api/v1/world", { domain: "w2" });
    const res = await req("GET", "/api/v1/world");
    const body = await res.json();
    expect(body.worlds).toHaveLength(2);
  });

  it("gets world meta", async () => {
    await req("POST", "/api/v1/world", { domain: "meta-w" });
    const res = await req("GET", "/api/v1/world/meta-w/meta");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe("meta-w");
  });

  it.skip("deletes a world (DELETE disabled)", async () => {
    await req("POST", "/api/v1/world", { domain: "del-w" });
    const res = await req("DELETE", "/api/v1/world/del-w");
    expect(res.status).toBe(200);
    const list = await req("GET", "/api/v1/world");
    const body = await list.json();
    expect(body.worlds).toHaveLength(0);
  });

  it("returns 404 for unknown world", async () => {
    const res = await req("GET", "/api/v1/world/nope/meta");
    expect(res.status).toBe(404);
  });

  it("validates domain format", async () => {
    const res = await req("POST", "/api/v1/world", { domain: "bad domain!" });
    expect(res.status).toBe(400);
  });
});

// --- API-003: State Query ---

describe("API-003: State routes", () => {
  it("gets world state", async () => {
    await req("POST", "/api/v1/world", { domain: "sw" });
    const res = await req("GET", "/api/v1/world/sw/state");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe("sw");
    expect(body.node_count).toBe(0);
  });

  it("gets graph with pagination", async () => {
    await req("POST", "/api/v1/world", { domain: "gw" });
    const res = await req("GET", "/api/v1/world/gw/graph?limit=10&offset=0");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total_nodes).toBe(0);
    expect(body.limit).toBe(10);
  });

  it("returns 404 for node in unknown world", async () => {
    const res = await req("GET", "/api/v1/world/nope/node/n1");
    expect(res.status).toBe(404);
  });
});

// --- API-004: Event Ingestion ---

describe("API-004: Event routes", () => {
  it("processes a valid event", async () => {
    await req("POST", "/api/v1/world", { domain: "ev-w" });
    const res = await req("POST", "/api/v1/event", {
      id: "evt-1", domain: "ev-w", type: "flow_started",
      source: { kind: "agent", id: "a1" },
      payload: {}, timestamp: Date.now(),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("processed");
  });

  it("rejects event for unknown world", async () => {
    const res = await req("POST", "/api/v1/event", {
      id: "evt-2", domain: "no-world", type: "flow_started",
      source: { kind: "agent", id: "a1" },
      payload: {}, timestamp: Date.now(),
    });
    expect(res.status).toBe(404);
  });

  it("validates event schema", async () => {
    const res = await req("POST", "/api/v1/event", { bad: true });
    expect(res.status).toBe(400);
  });

  it("processes batch events", async () => {
    await req("POST", "/api/v1/world", { domain: "batch-w" });
    const res = await req("POST", "/api/v1/event/batch", {
      events: [
        { id: "b1", domain: "batch-w", type: "flow_started", source: { kind: "agent", id: "a1" }, payload: {}, timestamp: Date.now() },
        { id: "b2", domain: "batch-w", type: "structure_defined", source: { kind: "agent", id: "a1" }, payload: {}, timestamp: Date.now() },
      ],
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(2);
  });
});

// --- API-005 + API-010: Intent routes ---

describe("API-005/010: Intent routes", () => {
  it("gets current intent", async () => {
    await req("POST", "/api/v1/world", { domain: "iw" });
    const res = await req("GET", "/api/v1/world/iw/intent");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe("iw");
  });

  it("injects intent override", async () => {
    await req("POST", "/api/v1/world", { domain: "iw2" });
    const res = await req("POST", "/api/v1/world/iw2/intent/inject", {
      overrides: { exploration: 0.9 },
      mode: "override",
      reason: "test injection",
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.domain).toBe("iw2");
  });

  it("rejects invalid injection", async () => {
    await req("POST", "/api/v1/world", { domain: "iw3" });
    const res = await req("POST", "/api/v1/world/iw3/intent/inject", {
      overrides: {},
      mode: "override",
      reason: "test",
    });
    expect(res.status).toBe(400);
  });
});

// --- API-006: Reasoning routes ---

describe("API-006: Reasoning routes", () => {
  it("returns no cached report initially", async () => {
    await req("POST", "/api/v1/world", { domain: "rw" });
    const res = await req("GET", "/api/v1/world/rw/reasoning");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.cached).toBe(false);
  });

  it("triggers reasoning run", async () => {
    await req("POST", "/api/v1/world", { domain: "rw2" });
    const res = await req("POST", "/api/v1/world/rw2/reasoning/run", {});
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.report).toBeDefined();
    expect(body.report.domain).toBe("rw2");
  });
});

// --- API-007: Validate routes ---

describe("API-007: Validate routes", () => {
  it("validates proposed records", async () => {
    await req("POST", "/api/v1/world", { domain: "vw" });
    const res = await req("POST", "/api/v1/world/vw/validate", {
      records: [{
        id: "r1", event_id: "e1", domain: "vw",
        behavior_type: "interpret", target_objects: [],
        payload: {}, interpretation_path: "rule", timestamp: Date.now(),
      }],
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe("vw");
    expect(body.record_count).toBe(1);
  });
});

// --- API-008: Error handling ---

describe("API-008: Error handling", () => {
  it("returns structured error for 404", async () => {
    const res = await req("GET", "/api/v1/world/nonexistent/state");
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("NOT_FOUND");
    expect(body.timestamp).toBeGreaterThan(0);
  });
});
