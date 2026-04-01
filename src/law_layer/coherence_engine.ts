import type { BehaviorRecord } from "../behavior_layer/types.js";
import type { WorldEdge } from "../object_layer/edges.js";
import type { AnyWorldNode } from "../object_layer/nodes.js";
import type { LawCheckResult } from "../shared/types.js";

export interface CoherenceViolation {
  rule_id: string;
  severity: "error" | "warning";
  message: string;
  affected_nodes: string[];
}

export interface NodeReader {
  getNode(nodeId: string): AnyWorldNode | undefined;
}

export class CoherenceEngine {
  constructor(private readonly nodeReader: NodeReader) {}

  checkReferenceIntegrity(edges: WorldEdge[]): LawCheckResult {
    const violations: string[] = [];
    for (const edge of edges) {
      const from = this.nodeReader.getNode(edge.from_node_id);
      const to = this.nodeReader.getNode(edge.to_node_id);
      if (!from || !to) {
        violations.push(
          `[LAW-002] edge=${edge.id} missing endpoint(s): from=${edge.from_node_id} to=${edge.to_node_id}`
        );
        continue;
      }
      if (from.domain !== edge.domain || to.domain !== edge.domain) {
        violations.push(
          `[LAW-002] edge=${edge.id} domain mismatch: edge=${edge.domain}, from=${from.domain}, to=${to.domain}`
        );
      }
      if (Boolean(from.meta?.archived) || Boolean(to.meta?.archived)) {
        violations.push(
          `[LAW-002] edge=${edge.id} references archived node(s): from=${from.id}, to=${to.id}`
        );
      }
    }
    return { passed: violations.length === 0, violations };
  }

  // Lightweight extraction for pre-check integration:
  // when payload contains `edges_to_create`, validate those edges.
  checkBehaviorRecordsReferenceIntegrity(records: BehaviorRecord[]): LawCheckResult {
    const edges: WorldEdge[] = [];
    for (const r of records) {
      const p = r.payload as Record<string, unknown> | null;
      if (!p) continue;
      const list = p.edges_to_create;
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (isWorldEdgeLike(item)) {
          edges.push(item);
        }
      }
    }
    if (edges.length === 0) {
      return { passed: true, violations: [] };
    }
    return this.checkReferenceIntegrity(edges);
  }
}

function isWorldEdgeLike(v: unknown): v is WorldEdge {
  if (!v || typeof v !== "object") return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.id === "string" &&
    typeof e.from_node_id === "string" &&
    typeof e.to_node_id === "string" &&
    typeof e.relation === "string" &&
    typeof e.domain === "string" &&
    typeof e.created_at === "number"
  );
}

