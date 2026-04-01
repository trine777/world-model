import type { WorldEdge } from "../object_layer/edges.js";
import type { LawCheckResult } from "../shared/types.js";
import { hasCycle } from "../shared/graph_utils.js";

export class DependencyEngine {
  checkDependsOnAcyclic(edges: WorldEdge[]): LawCheckResult {
    const depends = edges.filter((e) => e.relation === "depends_on");
    const graph = new Map<string, Set<string>>();

    for (const e of depends) {
      if (!graph.has(e.from_node_id)) graph.set(e.from_node_id, new Set());
      if (!graph.has(e.to_node_id)) graph.set(e.to_node_id, new Set());
      graph.get(e.from_node_id)?.add(e.to_node_id);
    }

    if (hasCycle(graph)) {
      return {
        passed: false,
        violations: [`[LAW-006] depends_on cycle detected`]
      };
    }
    return { passed: true, violations: [] };
  }
}
