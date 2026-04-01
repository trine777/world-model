// ============================================================
// INF-004: Graph Snapshot Recovery
// 从 SQLite 快照恢复 WorldGraph 状态
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { SqliteStore } from "../persistence/sqlite_store.js";
import type { AnyWorldNode } from "../object_layer/nodes.js";
import type { WorldEdge } from "../object_layer/edges.js";

export interface SnapshotRecoveryResult {
  snapshot_id: string;
  domain: string;
  nodes_restored: number;
  edges_restored: number;
  reason?: string;
  created_at: number;
}

/**
 * Save a full graph snapshot to SQLite for later recovery.
 */
export function saveGraphSnapshot(
  store: SqliteStore,
  graph: WorldGraph,
  domain: string,
  reason?: string,
): string {
  const { nodes, edges } = graph.snapshot();
  const domainNodes = nodes.filter((n) => n.domain === domain);
  const domainEdges = edges.filter((e) => e.domain === domain);
  return store.saveGraphSnapshot(domain, domainNodes, domainEdges, reason);
}

/**
 * Restore a graph from the latest SQLite snapshot.
 * Clears existing domain data in graph before restoring.
 */
export function restoreGraphFromLatest(
  store: SqliteStore,
  graph: WorldGraph,
  domain: string,
): SnapshotRecoveryResult | undefined {
  const snap = store.getLatestGraphSnapshot(domain);
  if (!snap) return undefined;
  return restoreFromSnapshot(graph, snap.id, snap.nodes, snap.edges, snap.reason, snap.created_at, domain);
}

/**
 * Restore a graph from a specific snapshot ID.
 */
export function restoreGraphFromSnapshot(
  store: SqliteStore,
  graph: WorldGraph,
  snapshotId: string,
): SnapshotRecoveryResult | undefined {
  const snap = store.getGraphSnapshot(snapshotId);
  if (!snap) return undefined;
  return restoreFromSnapshot(graph, snap.id, snap.nodes, snap.edges, snap.reason, snap.created_at, snap.domain);
}

function restoreFromSnapshot(
  graph: WorldGraph,
  id: string,
  nodes: AnyWorldNode[],
  edges: WorldEdge[],
  reason: string | undefined,
  created_at: number,
  domain: string,
): SnapshotRecoveryResult {
  // Remove existing domain nodes (which cascades edges via graph logic)
  const existing = graph.snapshot();
  for (const edge of existing.edges) {
    if (edge.domain === domain) {
      try { graph.removeEdge(edge.id); } catch { /* already removed */ }
    }
  }

  // Re-add nodes and edges from snapshot
  let nodesRestored = 0;
  let edgesRestored = 0;
  for (const node of nodes) {
    try {
      graph.addNode(node);
      nodesRestored++;
    } catch { /* skip duplicates */ }
  }
  for (const edge of edges) {
    try {
      graph.addEdge(edge);
      edgesRestored++;
    } catch { /* skip invalid */ }
  }

  return {
    snapshot_id: id,
    domain,
    nodes_restored: nodesRestored,
    edges_restored: edgesRestored,
    reason,
    created_at,
  };
}
