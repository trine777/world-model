// ============================================================
// HUM-001: Escalation Types + Store
// 升级请求生成、存储、状态管理
// ============================================================

export type EscalationType = "ambiguity" | "value_conflict" | "major_change" | "low_confidence";

export type EscalationStatus = "pending" | "resolved" | "timeout";

export type DecisionAction = "intent_update" | "task_directive" | "rollback" | "defer";

export interface DecisionOption {
  id: string;
  label: string;
  action: DecisionAction;
  payload?: unknown;
}

export interface HumanDecision {
  option_id: string;
  action: DecisionAction;
  payload?: unknown;
  decided_by: string;
  decided_at: number;
}

export interface Escalation {
  id: string;
  domain: string;
  type: EscalationType;
  context: Record<string, unknown>;
  options: DecisionOption[];
  status: EscalationStatus;
  deadline: number;
  created_at: number;
  resolved_at?: number;
  decision?: HumanDecision;
}

export interface CreateEscalationParams {
  domain: string;
  type: EscalationType;
  context: Record<string, unknown>;
  options: DecisionOption[];
  deadline_ms?: number; // ms from now, default 24h
}

export class EscalationStore {
  private readonly store = new Map<string, Escalation>();
  private nextId = 1;

  create(params: CreateEscalationParams): Escalation {
    const now = Date.now();
    const deadlineMs = params.deadline_ms ?? 24 * 3600 * 1000;
    const deadline = deadlineMs > 0 ? now + deadlineMs : now; // 0 = immediate timeout
    const escalation: Escalation = {
      id: `esc-${this.nextId++}`,
      domain: params.domain,
      type: params.type,
      context: params.context,
      options: params.options,
      status: "pending",
      deadline,
      created_at: now,
    };
    this.store.set(escalation.id, escalation);
    return escalation;
  }

  get(id: string): Escalation | undefined {
    const esc = this.store.get(id);
    if (esc) this.refreshStatus(esc);
    return esc;
  }

  resolve(id: string, decision: HumanDecision): Escalation | undefined {
    const esc = this.store.get(id);
    if (!esc || esc.status !== "pending") return undefined;
    esc.status = "resolved";
    esc.resolved_at = Date.now();
    esc.decision = decision;
    return esc;
  }

  listByDomain(domain: string, status?: EscalationStatus): Escalation[] {
    const results: Escalation[] = [];
    for (const esc of this.store.values()) {
      this.refreshStatus(esc);
      if (esc.domain !== domain) continue;
      if (status && esc.status !== status) continue;
      results.push(esc);
    }
    return results;
  }

  listPending(): Escalation[] {
    const results: Escalation[] = [];
    for (const esc of this.store.values()) {
      this.refreshStatus(esc);
      if (esc.status === "pending") results.push(esc);
    }
    return results;
  }

  private refreshStatus(esc: Escalation): void {
    if (esc.status === "pending" && Date.now() >= esc.deadline) {
      esc.status = "timeout";
      // HUM-004: Auto-select conservative fallback option
      const fallback = this.selectFallbackOption(esc);
      if (fallback) {
        esc.decision = {
          option_id: fallback.id,
          action: fallback.action,
          payload: fallback.payload,
          decided_by: "system:timeout_fallback",
          decided_at: Date.now(),
        };
      }
    }
  }

  /**
   * HUM-004: Select the most conservative option as fallback.
   * Priority: defer > rollback > first option
   */
  private selectFallbackOption(esc: Escalation): DecisionOption | undefined {
    if (esc.options.length === 0) return undefined;
    const defer = esc.options.find((o) => o.action === "defer");
    if (defer) return defer;
    const rollback = esc.options.find((o) => o.action === "rollback");
    if (rollback) return rollback;
    return esc.options[0];
  }

  /**
   * HUM-004: Scan all pending escalations and apply timeout fallback.
   * Returns escalations that were timed out in this sweep.
   */
  sweepTimeouts(): Escalation[] {
    const timedOut: Escalation[] = [];
    for (const esc of this.store.values()) {
      const wasPending = esc.status === "pending";
      this.refreshStatus(esc);
      if (wasPending && esc.status === "timeout") {
        timedOut.push(esc);
      }
    }
    return timedOut;
  }
}
