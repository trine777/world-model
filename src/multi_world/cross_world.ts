// ============================================================
// MUL-003: CrossWorldEdge Management
// 只读引用 + stale 标记
// MUL-004: Global Cross-World Consistency Scan
// 周期检测 stale 引用，生成告警
// ============================================================

import type { CrossWorldEdge } from "../object_layer/edges.js";
import type { WorldManager } from "../api/world_manager.js";

export interface CrossWorldAlert {
  edge_id: string;
  type: "stale_target" | "missing_source" | "missing_target_world" | "missing_source_world";
  message: string;
  timestamp: number;
}

export class CrossWorldEdgeStore {
  private readonly edges = new Map<string, CrossWorldEdge & { stale?: boolean }>();
  private nextId = 1;

  add(edge: Omit<CrossWorldEdge, "id" | "created_at">): CrossWorldEdge {
    const full: CrossWorldEdge = {
      ...edge,
      id: `cwe-${this.nextId++}`,
      created_at: Date.now(),
    };
    this.edges.set(full.id, full);
    return full;
  }

  get(id: string): (CrossWorldEdge & { stale?: boolean }) | undefined {
    return this.edges.get(id);
  }

  list(): (CrossWorldEdge & { stale?: boolean })[] {
    return Array.from(this.edges.values());
  }

  listByDomain(domain: string): (CrossWorldEdge & { stale?: boolean })[] {
    return this.list().filter(
      (e) => e.from_domain === domain || e.to_domain === domain
    );
  }

  markStale(id: string): boolean {
    const edge = this.edges.get(id);
    if (!edge) return false;
    (edge as any).stale = true;
    return true;
  }

  remove(id: string): boolean {
    return this.edges.delete(id);
  }
}

// MUL-004: Global Consistency Scanner

export class CrossWorldConsistencyScanner {
  constructor(
    private readonly edgeStore: CrossWorldEdgeStore,
    private readonly worldManager: WorldManager,
  ) {}

  scan(): CrossWorldAlert[] {
    const alerts: CrossWorldAlert[] = [];
    const now = Date.now();

    for (const edge of this.edgeStore.list()) {
      // Check source world exists
      const sourceWorld = this.worldManager.get(edge.from_domain);
      if (!sourceWorld) {
        alerts.push({
          edge_id: edge.id,
          type: "missing_source_world",
          message: `Source world '${edge.from_domain}' not found for edge '${edge.id}'`,
          timestamp: now,
        });
        this.edgeStore.markStale(edge.id);
        continue;
      }

      // Check target world exists
      const targetWorld = this.worldManager.get(edge.to_domain);
      if (!targetWorld) {
        alerts.push({
          edge_id: edge.id,
          type: "missing_target_world",
          message: `Target world '${edge.to_domain}' not found for edge '${edge.id}'`,
          timestamp: now,
        });
        this.edgeStore.markStale(edge.id);
        continue;
      }

      // Check source node exists and is not archived
      const sourceNode = sourceWorld.graph.getNode(edge.from_node_id);
      if (!sourceNode || sourceNode.meta?.archived) {
        alerts.push({
          edge_id: edge.id,
          type: "missing_source",
          message: `Source node '${edge.from_node_id}' missing or archived in '${edge.from_domain}'`,
          timestamp: now,
        });
        this.edgeStore.markStale(edge.id);
        continue;
      }

      // Check target node exists and is not archived
      const targetNode = targetWorld.graph.getNode(edge.to_node_id);
      if (!targetNode || targetNode.meta?.archived) {
        alerts.push({
          edge_id: edge.id,
          type: "stale_target",
          message: `Target node '${edge.to_node_id}' missing or archived in '${edge.to_domain}'`,
          timestamp: now,
        });
        this.edgeStore.markStale(edge.id);
      }
    }

    return alerts;
  }
}
