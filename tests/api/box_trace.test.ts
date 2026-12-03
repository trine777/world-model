// ============================================================
// RSN-020 (R17.2): 推理过程 → box 程辙
// ============================================================

import { describe, it, expect } from "vitest";
import { createApp } from "../../src/api/server.js";
import { BoxTrace, summarizeReport } from "../../src/api/box_trace.js";
import type { BoxClient } from "../../src/shared/box_client.js";
import type { ReasoningReport } from "../../src/reasoning_layer/types.js";

const BASE = "http://localhost";

class FakeBox {
  calls: Array<{ name: string; args: Record<string, any> }> = [];
  failStart = false;

  async callTool(name: string, args: Record<string, any> = {}) {
    this.calls.push({ name, args });
    switch (name) {
      case "box_get_box_by_key":
        return { id: "box_trace" };
      case "box_task_start":
        if (this.failStart) throw new Error("conflict: box sealed");
        return { task: { id: "item_task1" }, token: "tok1" };
      case "box_append_event":
        return { events: [] };
      case "box_task_finish":
        return {};
      default:
        throw new Error(`unexpected ${name}`);
    }
  }
}

function reportWith(gaps = 2): ReasoningReport {
  return {
    domain: "trace_probe",
    computed_at: 123,
    gaps: Array.from({ length: gaps }, (_, i) => ({
      type: "domain_blank" as const,
      domain: "trace_probe",
      severity: "medium" as const,
      description: `gap ${i}`,
    })),
    composition_candidates: [],
    evolution_candidates: [],
    emergent_skills: [],
    summary_signals: {
      completeness_signal: 0.9,
      exploration_space: 0,
      expansion_potential: 0,
      evolution_pressure: 0,
    },
  };
}

function traceWith(fake: FakeBox, enabled = true): BoxTrace {
  return new BoxTrace({
    client: fake as unknown as BoxClient,
    boxKey: "ops-wm-traces",
    enabled,
  });
}

describe("BoxTrace", () => {
  it("writes start → event → finish with a ✓ cursor", async () => {
    const fake = new FakeBox();
    const record = await traceWith(fake).recordReasoning("trace_probe", reportWith(3));

    expect(record).toBeDefined();
    expect(record!.task_id).toBe("item_task1");
    expect(record!.content_ref).toBe("box://ops-wm-traces/item_task1");

    const names = fake.calls.map((c) => c.name);
    expect(names).toEqual([
      "box_get_box_by_key",
      "box_task_start",
      "box_append_event",
      "box_task_finish",
    ]);

    const start = fake.calls.find((c) => c.name === "box_task_start")!;
    expect(start.args.box_id).toBe("box_trace");
    expect(start.args.intent).toContain("world-model reasoning");
    expect(start.args.goal).toEqual([{ kind: "status", value: "✓" }]);

    const event = fake.calls.find((c) => c.name === "box_append_event")!;
    expect(event.args.item_id).toBe("item_task1");
    expect(event.args.step.op).toBe("reasoning");
    expect(event.args.step.result.gaps).toBe(3);

    const finish = fake.calls.find((c) => c.name === "box_task_finish")!;
    expect(finish.args.token).toBe("tok1");
    expect(finish.args.status).toBe("✓");
  });

  it("is a no-op when disabled", async () => {
    const fake = new FakeBox();
    const record = await traceWith(fake, false).recordReasoning("trace_probe", reportWith());
    expect(record).toBeUndefined();
    expect(fake.calls).toHaveLength(0);
  });

  it("throws when box_task_start returns no token", async () => {
    const fake = new FakeBox();
    fake.callTool = (async (name: string) =>
      name === "box_get_box_by_key" ? { id: "box_trace" } : { task: { id: "item_x" } }) as any;
    await expect(traceWith(fake).recordReasoning("trace_probe", reportWith()))
      .rejects.toThrow(/did not return task.id \+ token/);
  });

  it("summarizes a report for the ledger", () => {
    const s = summarizeReport(reportWith(2));
    expect(s.gaps).toBe(2);
    expect(s.gaps_by_type).toEqual({ domain_blank: 2 });
    expect(s.completeness_signal ?? (s.signals as any).completeness_signal).toBe(0.9);
  });
});

describe("POST /reasoning/run with box trace", () => {
  function json(body: unknown) {
    return {
      method: "POST" as const,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    };
  }

  it("returns the trace handle alongside the report", async () => {
    const fake = new FakeBox();
    const { app, manager } = createApp({ boxTrace: traceWith(fake) });
    manager.create("trace_probe");

    const res = await app.request(`${BASE}/api/v1/world/trace_probe/reasoning/run`, json({}));
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.report.domain).toBe("trace_probe");
    expect(body.trace.task_id).toBe("item_task1");
    expect(body.trace.content_ref).toBe("box://ops-wm-traces/item_task1");
  });

  it("degrades to warnings when box rejects the task", async () => {
    const fake = new FakeBox();
    fake.failStart = true;
    const { app, manager } = createApp({ boxTrace: traceWith(fake) });
    manager.create("trace_down");

    const res = await app.request(`${BASE}/api/v1/world/trace_down/reasoning/run`, json({}));
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.report).toBeDefined();
    expect(body.trace).toBeUndefined();
    expect(body.warnings?.[0]).toContain("box trace skipped");
  });
});
