// ============================================================
// HUM-005: Escalation API Routes
// GET /human/escalations
// POST /human/escalation
// POST /human/decision
// ============================================================

import { Hono } from "hono";
import { z } from "zod";
import type { EscalationStore } from "../../human/escalation_store.js";
import type { DecisionExecutor } from "../../human/decision_executor.js";
import { Errors } from "../errors.js";

const CreateEscalationSchema = z.object({
  domain: z.string().min(1),
  type: z.enum(["ambiguity", "value_conflict", "major_change", "low_confidence"]),
  context: z.record(z.string(), z.unknown()),
  options: z.array(z.object({
    id: z.string().min(1),
    label: z.string().min(1),
    action: z.enum(["intent_update", "task_directive", "rollback", "defer"]),
    payload: z.unknown().optional(),
  })).min(1),
  deadline_ms: z.number().int().positive().optional(),
});

const DecisionSchema = z.object({
  escalation_id: z.string().min(1),
  option_id: z.string().min(1),
  action: z.enum(["intent_update", "task_directive", "rollback", "defer"]),
  payload: z.unknown().optional(),
  decided_by: z.string().min(1),
});

export function humanRoutes(
  escalationStore: EscalationStore,
  decisionExecutor: DecisionExecutor,
): Hono {
  const app = new Hono();

  // GET /human/escalations — list pending escalations
  app.get("/escalations", (c) => {
    const domain = c.req.query("domain");
    const status = c.req.query("status") as any;
    const list = domain
      ? escalationStore.listByDomain(domain, status)
      : escalationStore.listPending();
    return c.json({ escalations: list, total: list.length });
  });

  // POST /human/escalation — create escalation
  app.post("/escalation", async (c) => {
    const body = await c.req.json();
    const parsed = CreateEscalationSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid escalation", parsed.error.flatten());
    }
    const esc = escalationStore.create(parsed.data);
    return c.json(esc, 201);
  });

  // POST /human/decision — submit decision
  app.post("/decision", async (c) => {
    const body = await c.req.json();
    const parsed = DecisionSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid decision", parsed.error.flatten());
    }
    const result = decisionExecutor.execute(parsed.data.escalation_id, {
      option_id: parsed.data.option_id,
      action: parsed.data.action,
      payload: parsed.data.payload,
      decided_by: parsed.data.decided_by,
      decided_at: Date.now(),
    });
    if (!result.success) {
      throw Errors.badRequest(result.message);
    }
    return c.json(result);
  });

  return app;
}
