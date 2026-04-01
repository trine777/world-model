// ============================================================
// LAW-008: Evolution Version Tree Integrity
// evolves_from 链无断裂，版本树连通
// LAW-009: Evolution Assessment (reads IntentTensor)
// 可配置阈值，级联影响评估，rollback stale nodes
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { AnyWorldNode } from "../object_layer/nodes.js";
import type { WorldEdge } from "../object_layer/edges.js";
import type { IntentEngine } from "../intent/intent_engine.js";
import type { LawCheckResult } from "../shared/types.js";

// --- LAW-008: Version Tree Integrity ---

export interface VersionIntegrityViolation {
  type: "orphaned_version" | "broken_chain" | "cycle_detected";
  node_id: string;
  details: string;
}

export class EvolutionIntegrityEngine {
  check(graph: WorldGraph, domain: string): LawCheckResult {
    const violations: string[] = [];
    const snapshot = graph.snapshot();
    const domainNodes = snapshot.nodes.filter((n) => n.domain === domain);
    const domainEdges = snapshot.edges.filter(
      (e) => e.domain === domain && e.relation === "evolves_from"
    );

    // Build parent map: child → parent
    const parentMap = new Map<string, string>();
    for (const edge of domainEdges) {
      // evolves_from: from_node_id evolves from to_node_id (from is child, to is parent)
      // Or: from_node_id → to_node_id means "from evolves into to"
      parentMap.set(edge.to_node_id, edge.from_node_id);
    }

    // Check for broken chains: node referenced but doesn't exist or is archived
    const activeNodeIds = new Set(
      domainNodes.filter((n) => !n.meta?.archived).map((n) => n.id)
    );
    for (const edge of domainEdges) {
      if (!activeNodeIds.has(edge.from_node_id)) {
        violations.push(`LAW-008: broken chain — source node '${edge.from_node_id}' missing or archived in evolves_from edge '${edge.id}'`);
      }
      if (!activeNodeIds.has(edge.to_node_id)) {
        violations.push(`LAW-008: broken chain — target node '${edge.to_node_id}' missing or archived in evolves_from edge '${edge.id}'`);
      }
    }

    // Check for cycles in evolves_from
    const cycleViolations = this.detectCycles(domainEdges, activeNodeIds);
    violations.push(...cycleViolations);

    return { passed: violations.length === 0, violations };
  }

  private detectCycles(edges: WorldEdge[], nodeIds: Set<string>): string[] {
    const violations: string[] = [];
    const adj = new Map<string, string[]>();
    for (const edge of edges) {
      const list = adj.get(edge.from_node_id) ?? [];
      list.push(edge.to_node_id);
      adj.set(edge.from_node_id, list);
    }

    const visited = new Set<string>();
    const inStack = new Set<string>();

    const dfs = (id: string): boolean => {
      if (inStack.has(id)) return true;
      if (visited.has(id)) return false;
      visited.add(id);
      inStack.add(id);
      for (const next of adj.get(id) ?? []) {
        if (dfs(next)) {
          violations.push(`LAW-008: cycle detected involving node '${id}'`);
          return true;
        }
      }
      inStack.delete(id);
      return false;
    };

    for (const id of nodeIds) {
      if (!visited.has(id)) dfs(id);
    }
    return violations;
  }
}

// --- LAW-009: Evolution Assessment ---

export interface EvolutionThresholds {
  coherence_delta_max: number;   // max allowed coherence delta (default 0.3)
  stale_threshold: number;       // delta above this marks downstream as stale (default 0.15)
}

export interface EvolutionAssessmentResult {
  passed: boolean;
  rollback_required: boolean;
  stale_nodes: string[];
  coherence_delta: number;
  details: string[];
}

export class EvolutionAssessmentEngine {
  private readonly thresholds: EvolutionThresholds;

  constructor(thresholds: Partial<EvolutionThresholds> = {}) {
    this.thresholds = {
      coherence_delta_max: thresholds.coherence_delta_max ?? 0.3,
      stale_threshold: thresholds.stale_threshold ?? 0.15,
    };
  }

  assess(
    graph: WorldGraph,
    domain: string,
    changedNodeIds: string[],
    intentEngine?: IntentEngine,
  ): EvolutionAssessmentResult {
    const details: string[] = [];
    const staleNodes: string[] = [];
    let maxDelta = 0;

    // Get current intent for coherence baseline
    const intent = intentEngine?.getCurrentIntent(domain);
    const baselineCoherence = intent?.coherence ?? 0.5;

    for (const nodeId of changedNodeIds) {
      const chain = graph.getVersionChain(nodeId);
      if (chain.length < 2) continue;

      // Compute coherence delta based on version count and age spread
      const newest = chain[chain.length - 1];
      const oldest = chain[0];
      const ageSpreadDays = (newest.updated_at - oldest.created_at) / (1000 * 60 * 60 * 24);
      const versionDensity = chain.length / Math.max(1, ageSpreadDays);

      // Higher version density = more churn = higher coherence impact
      const delta = Math.min(1, versionDensity * 0.1);
      maxDelta = Math.max(maxDelta, delta);

      // Find direct downstream nodes (nodes that depend_on this node)
      const downstream = graph.getNeighbors(nodeId, "out", "depends_on");
      for (const dep of downstream) {
        if (delta >= this.thresholds.stale_threshold) {
          staleNodes.push(dep.id);
          details.push(`Node '${dep.id}' marked stale (depends on '${nodeId}', delta=${delta.toFixed(3)})`);
        }
      }
    }

    const rollbackRequired = maxDelta > this.thresholds.coherence_delta_max;
    if (rollbackRequired) {
      details.push(`Rollback required: coherence_delta ${maxDelta.toFixed(3)} > threshold ${this.thresholds.coherence_delta_max}`);
    }

    return {
      passed: !rollbackRequired,
      rollback_required: rollbackRequired,
      stale_nodes: [...new Set(staleNodes)],
      coherence_delta: maxDelta,
      details,
    };
  }
}
