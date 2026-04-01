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
    let success = true;
    switch (decision.action) {
      case "intent_update": {
        const result = this.executeIntentUpdate(esc, decision);
        message = result.message;
        success = result.success;
        break;
      }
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
        success = false;
    }

    if (!success) {
      return { escalation_id: escalationId, action: decision.action, success: false, message };
    }

    // Mark resolved only on success
    this.store.resolve(escalationId, decision);

    return { escalation_id: escalationId, action: decision.action, success: true, message };
  }

  private executeIntentUpdate(esc: Escalation, decision: HumanDecision): { message: string; success: boolean } {
    if (!this.intentEngine) {
      return { message: "Intent engine not available — cannot execute intent update", success: false };
    }
    const payload = decision.payload as Record<string, number> | undefined;
    if (!payload || Object.keys(payload).length === 0) {
      return { message: "No overrides provided — intent update requires at least one dimension", success: false };
    }
    this.intentEngine.inject({
      domain: esc.domain,
      overrides: payload,
      mode: "override",
      reason: `human_decision:${esc.id}`,
    });
    return { message: "Intent updated via injection", success: true };
  }

  private executeRollback(esc: Escalation): string {
    // Rollback is domain-specific; for now record the intent
    return `Rollback requested for domain ${esc.domain}`;
  }
}
