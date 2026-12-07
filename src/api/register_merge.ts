// ============================================================
// RSN-024: 注册合并（图谱演进）
//
// 之前 register 只能"新建"或"完全相同的重复"；图谱要演进只能开新世界。
// 现在 mode=merge 时对已有世界做 upsert：
//   - 新节点/边      → 添加
//   - 内容相同的      → 跳过（不变）
//   - 内容不同的      → 更新（保留 created_at）
// 不删除 payload 里没有的节点（那是 replace 语义，v1 不做）。
// ============================================================

import type { WorldInstance } from "./world_manager.js";
import type { BoxSinkOutcome } from "./box_sink.js";
import { inferWorld } from "./inference_engine.js";
import { fingerprint } from "./idempotency.js";
import type { AnyWorldNode } from "../object_layer/nodes.js";

export interface MergeResult {
  nodes_added: number;
  nodes_updated: number;
  nodes_unchanged: number;
  edges_added: number;
  edges_updated: number;
  edges_unchanged: number;
  errors: string[];
}

export function mergeIntoWorld(
  world: WorldInstance,
  domain: string,
  sinkOutcome: BoxSinkOutcome
): MergeResult {
  const result: MergeResult = {
    nodes_added: 0,
    nodes_updated: 0,
    nodes_unchanged: 0,
    edges_added: 0,
    edges_updated: 0,
    edges_unchanged: 0,
    errors: [],
  };

  const inferred = inferWorld(domain, sinkOutcome.items);

  for (const node of inferred.nodes as AnyWorldNode[]) {
    try {
      const existing = world.graph.getNode(node.id);
      if (!existing) {
        const added = world.graph.addNode(node);
        world.sqlite?.saveNode(added);
        result.nodes_added++;
        continue;
      }
      if (fingerprint(existing as any) === fingerprint(node as any)) {
        result.nodes_unchanged++;
        continue;
      }
      const merged = world.graph.updateNode(node.id, { ...node, created_at: existing.created_at });
      world.sqlite?.saveNode(merged);
      result.nodes_updated++;
    } catch (err) {
      result.errors.push(`node '${node.id}': ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  for (const edge of inferred.edges) {
    try {
      const existing = world.graph.getEdge(edge.id);
      if (!existing) {
        const added = world.graph.addEdge(edge);
        world.sqlite?.saveEdge(added);
        result.edges_added++;
        continue;
      }
      if (
        existing.from_node_id === edge.from_node_id &&
        existing.to_node_id === edge.to_node_id &&
        existing.relation === edge.relation
      ) {
        result.edges_unchanged++;
        continue;
      }
      world.graph.removeEdge(edge.id);
      const added = world.graph.addEdge(edge);
      world.sqlite?.saveEdge(added);
      result.edges_updated++;
    } catch (err) {
      result.errors.push(`edge '${edge.id}': ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return result;
}
