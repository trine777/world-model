// ============================================================
// RSN-022: 统一身份 / trace_id
// ============================================================

import { describe, it, expect } from "vitest";
import { createApp } from "../../src/api/server.js";
import { GraphOpLog } from "../../src/object_layer/graph_op_log.js";
import { parsePrincipal, runWithPrincipal, currentPrincipal } from "../../src/shared/principal.js";

const BASE = "http://localhost";

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "X-Caller-ID": "trine",
    "X-Agent-Framework": "codex",
    "X-Agent-Model": "gpt-5-codex",
    "X-Trace-ID": "trace-abc-123",
    ...extra,
  };
}

describe("principal parsing", () => {
  it("builds the caller/framework/model triple and keeps trace id", () => {
    const p = parsePrincipal({
      get: (n) => ({
        "x-caller-id": "trine",
        "x-agent-framework": "codex",
        "x-agent-model": "gpt-5-codex",
        "x-trace-id": "trace-1",
      }[n] ?? null),
    });
    expect(p.caller_id).toBe("trine");
    expect(p.agent_id).toBe("trine/codex/gpt-5-codex");
    expect(p.trace_id).toBe("trace-1");
  });

  it("generates a trace id when the header is missing", () => {
    const p = parsePrincipal({ get: () => null });
    expect(p.caller_id).toBe("unknown");
    expect(p.trace_id).toMatch(/[0-9a-f-]{36}/);
  });
});

describe("graph op attribution", () => {
  it("stamps caller_id / trace_id from the async context", () => {
    const log = new GraphOpLog();
    const p = parsePrincipal({
      get: (n) => (n === "x-caller-id" ? "trine" : n === "x-trace-id" ? "trace-x" : null),
    });

    const entry = runWithPrincipal(p, () =>
      log.append({ domain: "d", operation: "add_node", target_id: "n1" })
    );

    expect(entry.caller_id).toBe("trine");
    expect(entry.trace_id).toBe("trace-x");
    expect((entry.meta as any).principal.caller_id).toBe("trine");
  });

  it("leaves entries untouched outside a principal context", () => {
    const log = new GraphOpLog();
    const entry = log.append({ domain: "d", operation: "add_node", target_id: "n1" });
    expect(entry.caller_id).toBeUndefined();
    expect(entry.trace_id).toBeUndefined();
  });
});

describe("HTTP propagation", () => {
  it("records principal on graph ops and echoes X-Trace-ID", async () => {
    const { app } = createApp();

    const res = await app.request(`${BASE}/api/v1/world/register`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        domain: "principal_probe",
        items: [{ id: "n1", name: "N1", type_hint: "structure" }],
      }),
    });
    expect(res.status).toBe(201);
    expect(res.headers.get("x-trace-id")).toBe("trace-abc-123");

    const events = await app.request(`${BASE}/api/v1/world/principal_probe/events`, {
      headers: headers(),
    });
    const body = (await events.json()) as any;
    const ops = body.entries ?? [];
    expect(ops.length).toBeGreaterThan(0);
    expect(ops[0].caller_id).toBe("trine/codex/gpt-5-codex");
    expect(ops[0].trace_id).toBe("trace-abc-123");
  });

  it("works without identity headers", async () => {
    const { app } = createApp();
    const res = await app.request(`${BASE}/api/v1/world/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        domain: "anon_probe",
        items: [{ id: "n1", name: "N1", type_hint: "structure" }],
      }),
    });
    expect(res.status).toBe(201);
    expect(res.headers.get("x-trace-id")).toBeTruthy();
  });
});
