import type { EdgeRelation, WorldEdge } from "./edges.js";
import type { AnyWorldNode, NodeType } from "./nodes.js";
import { isAnyWorldNode } from "./validators.js";
import { withNodeCoreDefaults } from "./nodes.js";
import type { GraphOpLog } from "./graph_op_log.js";

type Direction = "in" | "out" | "both";

export interface QueryNodesFilter {
  type?: NodeType;
  domain?: string;
  meta?: Record<string, unknown>;
  includeArchived?: boolean;
}

export interface WorldGraphOptions {
  /** 可选 append-only 操作日志。注入后所有图写入会被记录（旁路，不影响主路径）。 */
  graphOpLog?: GraphOpLog;
}

export class WorldGraph {
  private readonly nodes = new Map<string, AnyWorldNode>();
  private readonly edges = new Map<string, WorldEdge>();
  private readonly outAdj = new Map<string, Set<string>>();
  private readonly inAdj = new Map<string, Set<string>>();
  private readonly graphOpLog?: GraphOpLog;
  private _revision = 0;

  /** 图状态版本号：任何节点/边写入都会 +1（用于推理缓存失效） */
  get revision(): number {
    return this._revision;
  }

  private touch(): void {
    this._revision++;
  }

  constructor(options: WorldGraphOptions = {}) {
    this.graphOpLog = options.graphOpLog;
  }

  addNode(node: AnyWorldNode): AnyWorldNode {
    // 自动填充缺失的核心字段以保持向后兼容
    const nodeWithDefaults = withNodeCoreDefaults(node as any) as AnyWorldNode;

    if (!isAnyWorldNode(nodeWithDefaults)) {
      throw new Error(`Invalid node payload: ${JSON.stringify(node)}`);
    }
    if (this.nodes.has(nodeWithDefaults.id)) {
      throw new Error(`Node already exists: ${nodeWithDefaults.id}`);
    }

    this.nodes.set(nodeWithDefaults.id, structuredClone(nodeWithDefaults));
    this.outAdj.set(nodeWithDefaults.id, new Set());
    this.inAdj.set(nodeWithDefaults.id, new Set());
    this.touch();
    this.graphOpLog?.append({
      domain: nodeWithDefaults.domain,
      operation: "add_node",
      target_id: nodeWithDefaults.id,
      after: structuredClone(nodeWithDefaults),
    });
    return this.getNodeOrThrow(nodeWithDefaults.id);
  }

  updateNode(id: string, patch: Partial<AnyWorldNode>): AnyWorldNode {
    const current = this.getNodeOrThrow(id);
    if ("id" in patch && patch.id !== id) {
      throw new Error("Node id is immutable");
    }
    if ("type" in patch && patch.type !== current.type) {
      throw new Error("Node type is immutable");
    }
    if ("domain" in patch && patch.domain !== current.domain) {
      throw new Error("Node domain is immutable");
    }

    const updated: AnyWorldNode = {
      ...current,
      ...patch,
      id: current.id,
      type: current.type,
      domain: current.domain,
      updated_at: Date.now()
    } as AnyWorldNode;

    if (!isAnyWorldNode(updated)) {
      throw new Error(`Invalid node after patch: ${id}`);
    }

    this.nodes.set(id, updated);
    this.touch();
    this.graphOpLog?.append({
      domain: updated.domain,
      operation: "update_node",
      target_id: id,
      before: structuredClone(current),
      after: structuredClone(updated),
    });
    return this.getNodeOrThrow(id);
  }

  removeNode(id: string): AnyWorldNode {
    const current = this.getNodeOrThrow(id);
    const currentMeta = current.meta ?? {};
    const archived = this.updateNode(id, {
      meta: { ...currentMeta, archived: true, archived_at: Date.now() }
    });
    // updateNode 已记录一次 update_node；再补一条语义化的 remove_node（软删除 = archive）
    this.graphOpLog?.append({
      domain: archived.domain,
      operation: "remove_node",
      target_id: id,
      before: structuredClone(current),
      after: structuredClone(archived),
    });
    return archived;
  }

  /** 按 id 取一条边（不存在返回 undefined）；用于幂等比较 */
  getEdge(id: string): WorldEdge | undefined {
    return this.edges.get(id);
  }

  getNode(id: string): AnyWorldNode | undefined {
    const node = this.nodes.get(id);
    return node ? structuredClone(node) : undefined;
  }

  queryNodes(filter: QueryNodesFilter = {}): AnyWorldNode[] {
    const list = [...this.nodes.values()];
    return list
      .filter((node) => {
        if (!filter.includeArchived && isArchived(node)) return false;
        if (filter.type && node.type !== filter.type) return false;
        if (filter.domain && node.domain !== filter.domain) return false;
        if (filter.meta) {
          for (const [k, v] of Object.entries(filter.meta)) {
            if (node.meta?.[k] !== v) return false;
          }
        }
        return true;
      })
      .map((node) => structuredClone(node));
  }

  addEdge(edge: WorldEdge): WorldEdge {
    if (this.edges.has(edge.id)) {
      throw new Error(`Edge already exists: ${edge.id}`);
    }
    const from = this.getNodeOrThrow(edge.from_node_id);
    const to = this.getNodeOrThrow(edge.to_node_id);
    if (from.domain !== edge.domain || to.domain !== edge.domain) {
      throw new Error("Edge domain must match both endpoint node domains");
    }
    if (isArchived(from) || isArchived(to)) {
      throw new Error("Cannot connect archived nodes");
    }

    this.edges.set(edge.id, structuredClone(edge));
    this.outAdj.get(edge.from_node_id)?.add(edge.id);
    this.inAdj.get(edge.to_node_id)?.add(edge.id);
    this.touch();
    this.graphOpLog?.append({
      domain: edge.domain,
      operation: "add_edge",
      target_id: edge.id,
      after: structuredClone(edge),
    });
    return this.getEdgeOrThrow(edge.id);
  }

  removeEdge(id: string): void {
    const edge = this.getEdgeOrThrow(id);
    this.edges.delete(id);
    this.outAdj.get(edge.from_node_id)?.delete(id);
    this.inAdj.get(edge.to_node_id)?.delete(id);
    this.touch();
    this.graphOpLog?.append({
      domain: edge.domain,
      operation: "remove_edge",
      target_id: id,
      before: structuredClone(edge),
    });
  }

  getNeighbors(nodeId: string, direction: Direction, relation?: EdgeRelation): AnyWorldNode[] {
    this.getNodeOrThrow(nodeId);
    const neighborIds = new Set<string>();

    if (direction === "out" || direction === "both") {
      for (const edgeId of this.outAdj.get(nodeId) ?? []) {
        const edge = this.getEdgeOrThrow(edgeId);
        if (!relation || edge.relation === relation) {
          neighborIds.add(edge.to_node_id);
        }
      }
    }
    if (direction === "in" || direction === "both") {
      for (const edgeId of this.inAdj.get(nodeId) ?? []) {
        const edge = this.getEdgeOrThrow(edgeId);
        if (!relation || edge.relation === relation) {
          neighborIds.add(edge.from_node_id);
        }
      }
    }

    return [...neighborIds]
      .map((id) => this.getNode(id))
      .filter((n): n is AnyWorldNode => !!n);
  }

  getSubgraph(nodeIds: string[]): { nodes: AnyWorldNode[]; edges: WorldEdge[] } {
    const idSet = new Set(nodeIds);
    const nodes: AnyWorldNode[] = [];
    const edges: WorldEdge[] = [];

    for (const id of idSet) {
      const n = this.getNode(id);
      if (n) nodes.push(n);
    }

    for (const edge of this.edges.values()) {
      if (idSet.has(edge.from_node_id) && idSet.has(edge.to_node_id)) {
        edges.push(structuredClone(edge));
      }
    }

    return { nodes, edges };
  }

  snapshot(): { nodes: AnyWorldNode[]; edges: WorldEdge[] } {
    return {
      nodes: [...this.nodes.values()].map((n) => structuredClone(n)),
      edges: [...this.edges.values()].map((e) => structuredClone(e))
    };
  }

  // OBJ-008: Version chain tracing via evolves_from edges
  getVersionChain(nodeId: string): AnyWorldNode[] {
    const chain: AnyWorldNode[] = [];
    const visited = new Set<string>();

    // Walk backwards (find ancestors via evolves_from)
    const ancestors: AnyWorldNode[] = [];
    let currentId: string | undefined = nodeId;
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const node = this.getNode(currentId);
      if (!node) break;
      ancestors.unshift(node);
      // Find parent: edge where to_node_id = currentId and relation = evolves_from
      let parentId: string | undefined;
      for (const edge of this.edges.values()) {
        if (edge.to_node_id === currentId && edge.relation === "evolves_from") {
          parentId = edge.from_node_id;
          break;
        }
      }
      currentId = parentId;
    }

    chain.push(...ancestors);

    // Walk forwards (find descendants via evolves_from)
    const queue = [nodeId];
    while (queue.length > 0) {
      const id = queue.shift()!;
      for (const edge of this.edges.values()) {
        if (edge.from_node_id === id && edge.relation === "evolves_from" && !visited.has(edge.to_node_id)) {
          visited.add(edge.to_node_id);
          const node = this.getNode(edge.to_node_id);
          if (node) {
            chain.push(node);
            queue.push(edge.to_node_id);
          }
        }
      }
    }

    return chain;
  }

  // ── 范畴论扩展：边级访问 ──

  /**
   * 获取从指定节点出发的所有边
   */
  getEdgesFrom(nodeId: string, relation?: EdgeRelation): WorldEdge[] {
    const edgeIds = this.outAdj.get(nodeId);
    if (!edgeIds) return [];
    const result: WorldEdge[] = [];
    for (const edgeId of edgeIds) {
      const edge = this.edges.get(edgeId);
      if (edge && (!relation || edge.relation === relation)) {
        result.push(structuredClone(edge));
      }
    }
    return result;
  }

  /**
   * 获取到达指定节点的所有边
   */
  getEdgesTo(nodeId: string, relation?: EdgeRelation): WorldEdge[] {
    const edgeIds = this.inAdj.get(nodeId);
    if (!edgeIds) return [];
    const result: WorldEdge[] = [];
    for (const edgeId of edgeIds) {
      const edge = this.edges.get(edgeId);
      if (edge && (!relation || edge.relation === relation)) {
        result.push(structuredClone(edge));
      }
    }
    return result;
  }

  /**
   * 在图中查找从 fromId 到 toId 的最短路径，返回有序边列表
   * 可选按 relation 类型过滤
   *
   * 路径范畴视角：查找一条可组合的态射链
   * 返回 null 表示两节点不可达
   */
  findPath(fromId: string, toId: string, relation?: EdgeRelation): WorldEdge[] | null {
    if (fromId === toId) return []; // identity path

    const visited = new Set<string>();
    const queue: Array<{ nodeId: string; path: WorldEdge[] }> = [{ nodeId: fromId, path: [] }];
    visited.add(fromId);

    while (queue.length > 0) {
      const { nodeId, path } = queue.shift()!;
      const edgeIds = this.outAdj.get(nodeId);
      if (!edgeIds) continue;

      for (const edgeId of edgeIds) {
        const edge = this.edges.get(edgeId);
        if (!edge) continue;
        if (relation && edge.relation !== relation) continue;
        if (visited.has(edge.to_node_id)) continue;

        const newPath = [...path, structuredClone(edge)];
        if (edge.to_node_id === toId) return newPath;

        visited.add(edge.to_node_id);
        queue.push({ nodeId: edge.to_node_id, path: newPath });
      }
    }

    return null; // 不可达
  }

  private getNodeOrThrow(id: string): AnyWorldNode {
    const node = this.nodes.get(id);
    if (!node) throw new Error(`Node not found: ${id}`);
    return structuredClone(node);
  }

  private getEdgeOrThrow(id: string): WorldEdge {
    const edge = this.edges.get(id);
    if (!edge) throw new Error(`Edge not found: ${id}`);
    return structuredClone(edge);
  }
}

function isArchived(node: AnyWorldNode): boolean {
  return Boolean(node.meta?.archived);
}
