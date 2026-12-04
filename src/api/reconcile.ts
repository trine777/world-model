// ============================================================
// RSN-023: 世界一致性对账
//
// 问题：graph_ops 记录了 add_node，但 world_nodes 可能没落库（或反之）。
// 实测出现过 trace_e2e：ops=1 / nodes=0。一旦漂移，没有任何机制会发现。
//
// 这里做两件事：
//   verifyWorld  — 用 graph_ops 重放期望状态，与当前图对账
//   repairWorld  — 把缺失的节点/边按最后一条 after 快照补回
// ============================================================

import type { WorldInstance } from "./world_manager.js";
import type { AnyWorldNode } from "../object_layer/nodes.js";
import type { WorldEdge } from "../object_layer/edges.js";

export interface ReconcileReport {
  domain: string;
  ok: boolean;
  ops_considered: number;
  ops_capped: boolean;
  expected_nodes: number;
  expected_edges: number;
  actual_nodes: number;
  actual_edges: number;
  missing_nodes: string[];
  missing_edges: string[];
  extra_nodes: string[];
  extra_edges: string[];
}

const OP_SCAN_LIMIT = 100_000;

/** 重放 graph_ops，得到"按记录应该存在"的节点/边集合 */
function expectedState(world: WorldInstance): {
  nodes: Map<string, AnyWorldNode>;
  edges: Map<string, WorldEdge>;
  considered: number;
  capped: boolean;
} {
  const ops = world.graphOpLog.query({ domain: world.domain, limit: OP_SCAN_LIMIT });
  const nodes = new Map<string, AnyWorldNode>();
  const edges = new Map<string, WorldEdge>();

  for (const op of ops) {
    switch (op.operation) {
      case "add_node":
      case "update_node":
        if (op.after) nodes.set(op.target_id, op.after as AnyWorldNode);
        break;
      case "remove_node":
        nodes.delete(op.target_id);
        break;
      case "add_edge":
        if (op.after) edges.set(op.target_id, op.after as WorldEdge);
        break;
      case "remove_edge":
        edges.delete(op.target_id);
        break;
    }
  }
  return { nodes, edges, considered: ops.length, capped: ops.length >= OP_SCAN_LIMIT };
}

export function verifyWorld(world: WorldInstance): ReconcileReport {
  const expected = expectedState(world);
  const snapshot = world.graph.snapshot();
  const actualNodes = new Set(snapshot.nodes.map((n) => n.id));
  const actualEdges = new Set(snapshot.edges.map((e) => e.id));

  const missingNodes = [...expected.nodes.keys()].filter((id) => !actualNodes.has(id));
  const missingEdges = [...expected.edges.keys()].filter((id) => !actualEdges.has(id));
  const extraNodes = [...actualNodes].filter((id) => !expected.nodes.has(id));
  const extraEdges = [...actualEdges].filter((id) => !expected.edges.has(id));

  return {
    domain: world.domain,
    ok: missingNodes.length === 0 && missingEdges.length === 0 && extraNodes.length === 0 && extraEdges.length === 0,
    ops_considered: expected.considered,
    ops_capped: expected.capped,
    expected_nodes: expected.nodes.size,
    expected_edges: expected.edges.size,
    actual_nodes: actualNodes.size,
    actual_edges: actualEdges.size,
    missing_nodes: missingNodes,
    missing_edges: missingEdges,
    extra_nodes: extraNodes,
    extra_edges: extraEdges,
  };
}

export interface RepairReport extends ReconcileReport {
  repaired_nodes: number;
  repaired_edges: number;
}

/** 把"记录里有、图里没有"的节点/边补回；extra（图有记录无）只报告不删除 */
export function repairWorld(world: WorldInstance): RepairReport {
  const before = verifyWorld(world);
  const expected = expectedState(world);
  let repairedNodes = 0;
  let repairedEdges = 0;

  for (const id of before.missing_nodes) {
    const node = expected.nodes.get(id);
    if (!node) continue;
    try {
      const added = world.graph.addNode(node);
      world.sqlite?.saveNode(added);
      repairedNodes++;
    } catch {
      // 节点可能已存在（并发）或数据非法，跳过并保留在 missing 列表
    }
  }
  for (const id of before.missing_edges) {
    const edge = expected.edges.get(id);
    if (!edge) continue;
    try {
      const added = world.graph.addEdge(edge);
      world.sqlite?.saveEdge(added);
      repairedEdges++;
    } catch {
      // 端点仍缺失或边非法
    }
  }

  const after = verifyWorld(world);
  return { ...after, repaired_nodes: repairedNodes, repaired_edges: repairedEdges };
}
