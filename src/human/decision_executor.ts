// ============================================================
// HUM-003: Human Decision Executor
// 接收决策: intent_update / task_directive / rollback / defer
// ============================================================

import type { IntentEngine } from "../intent/intent_engine.js";
import type { WorldGraph } from "../object_layer/world_graph.js";
import {
  type Escalation,
  type HumanDecision,
  type DecisionAction,
  EscalationStore,
} from "./escalation_store.js";

export interface DecisionResult {
  escalation_id: string;
  action: DecisionAction;
  success: boolean;
  message: string;
}

export interface DecisionExecutorOptions {
  escalationStore: EscalationStore;
  intentEngine?: IntentEngine;
  graph?: WorldGraph;
}

export class DecisionExecutor {
  private readonly store: EscalationStore;
  private readonly intentEngine?: IntentEngine;
  private readonly graph?: WorldGraph;

  constructor(options: DecisionExecutorOptions) {
    this.store = options.escalationStore;
    this.intentEngine = options.intentEngine;
    this.graph = options.graph;
  }

  execute(escalationId: string, decision: HumanDecision): DecisionResult {
    const esc = this.store.get(escalationId);
    if (!esc) {
      return { escalation_id: escalationId, action: decision.action, success: false, message: "Escalation not found" };
    }
    if (esc.status !== "pending") {
      return { escalation_id: escalationId, action: decision.action, success: false, message: `Escalation is ${esc.status}` };
    }

    // Validate option exists
    const option = esc.options.find((o) => o.id === decision.option_id);
    if (!option) {
      return { escalation_id: escalationId, action: decision.action, success: false, message: "Invalid option" };
    }

    // Execute action
    let message: string;
    switch (decision.action) {
      case "intent_update":
        message = this.executeIntentUpdate(esc, decision);
        break;
      case "rollback":
        message = this.executeRollback(esc);
        break;
      case "defer":
        message = "Decision deferred";
        break;
      case "task_directive":
        message = "Task directive recorded";
        break;
      default:
        message = `Unknown action: ${decision.action}`;
    }

    // Mark resolved
    this.store.resolve(escalationId, decision);

    return { escalation_id: escalationId, action: decision.action, success: true, message };
  }

  private executeIntentUpdate(esc: Escalation, decision: HumanDecision): string {
    if (!this.intentEngine) return "Intent update skipped (no engine)";
    const payload = decision.payload as Record<string, number> | undefined;
    if (payload && Object.keys(payload).length > 0) {
      this.intentEngine.inject({
        domain: esc.domain,
        overrides: payload,
        mode: "override",
        reason: `human_decision:${esc.id}`,
      });
      return "Intent updated via injection";
    }
    return "Intent update acknowledged (no overrides)";
  }

  private executeRollback(esc: Escalation): string {
    // Rollback is domain-specific; for now record the intent
    return `Rollback requested for domain ${esc.domain}`;
  }
}
