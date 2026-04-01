// ============================================================
// Phase 5 Tests: HUM-001~003,005 Human Interface
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { EscalationStore } from "../../src/human/escalation_store.js";
import { ValueJudgmentDetector } from "../../src/human/value_judgment_detector.js";
import { DecisionExecutor } from "../../src/human/decision_executor.js";
import { createApp } from "../../src/api/server.js";
import type { Hono } from "hono";

// --- HUM-001: Escalation Store ---

describe("HUM-001: EscalationStore", () => {
  let store: EscalationStore;

  beforeEach(() => { store = new EscalationStore(); });

  it("creates and retrieves escalation", () => {
    const esc = store.create({
      domain: "w1", type: "ambiguity",
      context: { reason: "test" },
      options: [{ id: "a", label: "Approve", action: "intent_update" }],
    });
    expect(esc.id).toBeDefined();
    expect(esc.status).toBe("pending");
    expect(store.get(esc.id)?.domain).toBe("w1");
  });

  it("lists by domain", () => {
    store.create({ domain: "w1", type: "ambiguity", context: {}, options: [{ id: "a", label: "A", action: "defer" }] });
    store.create({ domain: "w2", type: "ambiguity", context: {}, options: [{ id: "a", label: "A", action: "defer" }] });
    expect(store.listByDomain("w1")).toHaveLength(1);
  });

  it("resolves escalation", () => {
    const esc = store.create({ domain: "w1", type: "value_conflict", context: {}, options: [{ id: "a", label: "A", action: "rollback" }] });
    const resolved = store.resolve(esc.id, {
      option_id: "a", action: "rollback", decided_by: "human", decided_at: Date.now(),
    });
    expect(resolved?.status).toBe("resolved");
    expect(resolved?.decision?.action).toBe("rollback");
  });

  it("times out expired escalation", () => {
    const esc = store.create({ domain: "w1", type: "ambiguity", context: {}, options: [{ id: "a", label: "A", action: "defer" }], deadline_ms: 0 });
    const retrieved = store.get(esc.id);
    expect(retrieved?.status).toBe("timeout");
  });

  it("lists pending only", () => {
    store.create({ domain: "w1", type: "ambiguity", context: {}, options: [{ id: "a", label: "A", action: "defer" }] });
    const esc2 = store.create({ domain: "w1", type: "ambiguity", context: {}, options: [{ id: "a", label: "A", action: "defer" }] });
    store.resolve(esc2.id, { option_id: "a", action: "defer", decided_by: "h", decided_at: Date.now() });
    expect(store.listPending()).toHaveLength(1);
  });
});

import type { BehaviorRecord } from "../../src/behavior_layer/types.js";

// --- HUM-002: ValueJudgmentDetector ---

describe("HUM-002: ValueJudgmentDetector", () => {
  function makeRecord(overrides: Partial<BehaviorRecord> = {}): BehaviorRecord {
    return {
      id: "r1", event_id: "e1", domain: "w1",
      behavior_type: "remember", target_objects: [],
      payload: {}, interpretation_path: "llm",
      timestamp: Date.now(), ...overrides,
    };
  }

  it("detects degraded records as low_confidence", () => {
    const detector = new ValueJudgmentDetector({ threshold: 0.2 });
    const result = detector.detect({
      domain: "w1",
      records: [makeRecord({ degraded: true })],
      nodeCount: 3,
    });
    expect(result).not.toBeNull();
    expect(result!.type).toBe("low_confidence");
  });

  it("returns null below threshold", () => {
    const detector = new ValueJudgmentDetector({ threshold: 0.9 });
    const result = detector.detect({
      domain: "w1",
      records: [makeRecord({ behavior_type: "interpret", interpretation_path: "rule" })],
    });
    expect(result).toBeNull();
  });

  it("respects silence period", () => {
    const detector = new ValueJudgmentDetector({ threshold: 0.1, maxPerTypeInSilence: 1 });
    const ctx = {
      domain: "w1",
      records: [makeRecord({ degraded: true })],
      nodeCount: 2,
    };
    const first = detector.detect(ctx);
    expect(first).not.toBeNull();
    const second = detector.detect(ctx);
    expect(second).toBeNull();
  });
});

// --- HUM-003: DecisionExecutor ---

describe("HUM-003: DecisionExecutor", () => {
  it("executes defer decision", () => {
    const store = new EscalationStore();
    const executor = new DecisionExecutor({ escalationStore: store });
    const esc = store.create({ domain: "w1", type: "ambiguity", context: {}, options: [{ id: "d", label: "Defer", action: "defer" }] });

    const result = executor.execute(esc.id, {
      option_id: "d", action: "defer", decided_by: "human", decided_at: Date.now(),
    });
    expect(result.success).toBe(true);
    expect(store.get(esc.id)?.status).toBe("resolved");
  });

  it("rejects unknown escalation", () => {
    const store = new EscalationStore();
    const executor = new DecisionExecutor({ escalationStore: store });
    const result = executor.execute("nope", {
      option_id: "a", action: "defer", decided_by: "h", decided_at: Date.now(),
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid option", () => {
    const store = new EscalationStore();
    const executor = new DecisionExecutor({ escalationStore: store });
    const esc = store.create({ domain: "w1", type: "ambiguity", context: {}, options: [{ id: "a", label: "A", action: "defer" }] });
    const result = executor.execute(esc.id, {
      option_id: "wrong", action: "defer", decided_by: "h", decided_at: Date.now(),
    });
    expect(result.success).toBe(false);
  });
});

// --- HUM-005: Escalation API Routes ---

describe("HUM-005: Escalation API", () => {
  let app: Hono;

  beforeEach(() => {
    const created = createApp();
    app = created.app;
  });

  function req(method: string, path: string, body?: unknown) {
    const init: RequestInit = { method, headers: { "Content-Type": "application/json" } };
    if (body) init.body = JSON.stringify(body);
    return app.request(`http://localhost${path}`, init);
  }

  it("creates escalation via API", async () => {
    const res = await req("POST", "/api/v1/human/escalation", {
      domain: "w1", type: "ambiguity",
      context: { reason: "test" },
      options: [{ id: "a", label: "Approve", action: "intent_update" }],
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.status).toBe("pending");
  });

  it("lists escalations", async () => {
    await req("POST", "/api/v1/human/escalation", {
      domain: "w1", type: "ambiguity", context: {},
      options: [{ id: "a", label: "A", action: "defer" }],
    });
    const res = await req("GET", "/api/v1/human/escalations");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
  });

  it("submits decision via API", async () => {
    const createRes = await req("POST", "/api/v1/human/escalation", {
      domain: "w1", type: "ambiguity", context: {},
      options: [{ id: "ok", label: "OK", action: "defer" }],
    });
    const esc = await createRes.json();

    const res = await req("POST", "/api/v1/human/decision", {
      escalation_id: esc.id, option_id: "ok",
      action: "defer", decided_by: "tester",
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });
});
