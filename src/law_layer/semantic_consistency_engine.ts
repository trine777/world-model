import type { AnyWorldNode } from "../object_layer/nodes.js";
import type { LawCheckResult } from "../shared/types.js";

export class SemanticConsistencyEngine {
  checkNodeTypeImmutable(previous: AnyWorldNode, next: AnyWorldNode): LawCheckResult {
    if (previous.id !== next.id) {
      return {
        passed: false,
        violations: [`[LAW-004] node id mismatch: ${previous.id} vs ${next.id}`]
      };
    }
    if (previous.type !== next.type) {
      return {
        passed: false,
        violations: [`[LAW-004] node type changed for ${previous.id}: ${previous.type} -> ${next.type}`]
      };
    }
    return { passed: true, violations: [] };
  }
}

