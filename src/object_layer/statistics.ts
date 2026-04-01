// ============================================================
// OBJ-009: 运行时统计指标维护（最小版本）
// 提供 node_count_by_type, edge_count, degree, access_count
// 供 Reasoning Layer (RSN-007) 和 Intent Layer (INT-002) 消费
// ============================================================

import type { AnyWorldNode, NodeType } from "./nodes.js";
import type { WorldEdge } from "./edges.js";
import type { WorldGraph } from "./world_graph.js";

export interface NodeStats {
  total: number;
  by_type: Record<NodeType, number>;
  by_domain: Record<string, number>;
  archived_count: number;
}

export interface EdgeStats {
  total: number;
  by_relation: Record<string, number>;
}

export interface NodeUsageRecord {
  node_id: string;
  access_count: number;
  last_accessed: number;
  created_at: number;
}

export interface WorldStatistics {
  node_stats: NodeStats;
  edge_stats: EdgeStats;
  usage_records: Map<string, NodeUsageRecord>;
}

export class StatisticsCollector {
  private usage = new Map<string, NodeUsageRecord>();

  collectFromGraph(graph: WorldGraph): WorldStatistics {
    const snapshot = graph.snapshot();
    return {
      node_stats: this.computeNodeStats(snapshot.nodes),
      edge_stats: this.computeEdgeStats(snapshot.edges),
      usage_records: new Map(this.usage),
    };
  }

  recordAccess(nodeId: string, createdAt: number): void {
    const existing = this.usage.get(nodeId);
    if (existing) {
      existing.access_count++;
      existing.last_accessed = Date.now();
    } else {
      this.usage.set(nodeId, {
        node_id: nodeId,
        access_count: 1,
        last_accessed: Date.now(),
        created_at: createdAt,
      });
    }
  }

  getUsage(nodeId: string): NodeUsageRecord | undefined {
    return this.usage.get(nodeId);
  }

  getNodeAge(nodeId: string): number {
    const record = this.usage.get(nodeId);
    if (!record) return 0;
    return Date.now() - record.created_at;
  }

  private computeNodeStats(nodes: AnyWorldNode[]): NodeStats {
    const by_type: Record<string, number> = {};
    const by_domain: Record<string, number> = {};
    let archived = 0;

    for (const node of nodes) {
      by_type[node.type] = (by_type[node.type] ?? 0) + 1;
      by_domain[node.domain] = (by_domain[node.domain] ?? 0) + 1;
      if (node.meta?.archived) archived++;
    }

    return {
      total: nodes.length,
      by_type: by_type as Record<NodeType, number>,
      by_domain,
      archived_count: archived,
    };
  }

  private computeEdgeStats(edges: WorldEdge[]): EdgeStats {
    const by_relation: Record<string, number> = {};
    for (const edge of edges) {
      by_relation[edge.relation] = (by_relation[edge.relation] ?? 0) + 1;
    }
    return { total: edges.length, by_relation };
  }
}
