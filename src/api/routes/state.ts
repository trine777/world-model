// ============================================================
// API-003: 世界状态查询 + 图谱写入路由
// GET  /world/:domain/state, /graph, /node/:id
// POST /world/:domain/graph/node, /graph/edge, /graph/batch
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { PaginationSchema, AddNodeSchema, AddEdgeSchema, BatchGraphSchema } from "../schemas.js";
import { fingerprint, shortHash } from "../idempotency.js";
import { repairWorld, verifyWorld } from "../reconcile.js";
import { Errors } from "../errors.js";
import type { AnyWorldNode } from "../../object_layer/nodes.js";
import type { WorldEdge } from "../../object_layer/edges.js";

export function stateRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  // GET /world/:domain/state — full snapshot
  app.get("/:domain/state", (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));
    const snapshot = world.graph.snapshot();
    const intent = world.intentEngine.getCurrentIntent(world.domain);
    return c.json({
      domain: world.domain,
      node_count: snapshot.nodes.length,
      edge_count: snapshot.edges.length,
      intent,
      stats: world.stats.collectFromGraph(world.graph),
    });
  });

  // GET /world/:domain/intro — agent 自描述快照（meta + topology + key nodes + hint）
  app.get("/:domain/intro", (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));
    const snapshot = world.graph.snapshot();
    const nodes = snapshot.nodes;
    const edges = snapshot.edges;

    // by_structure_type 统计（structure_type 是 structure 节点的二级分类）
    const byStructureType: Record<string, number> = {};
    for (const n of nodes) {
      const st = (n as any).structure_type;
      if (st) byStructureType[st] = (byStructureType[st] ?? 0) + 1;
    }

    // by_type 统计（节点 9 大类）
    const byType: Record<string, number> = {};
    for (const n of nodes) {
      byType[n.type] = (byType[n.type] ?? 0) + 1;
    }

    // 边关系分布
    const byRelation: Record<string, number> = {};
    for (const e of edges) {
      byRelation[e.relation] = (byRelation[e.relation] ?? 0) + 1;
    }

    // 度数（按 relation 拆分）— ★ 修 Run 1 评测发现的 P0 bug：原 in_degree 是裸入度
    // 现：{ total, by_relation: { depends_on, references, produces, ... } }
    // 让 agent 能区分"依赖入度" vs "归属入度" vs "产出入度"，避免聚合字段误读
    const inByRel: Record<string, Record<string, number>> = {};
    const outByRel: Record<string, Record<string, number>> = {};
    const inTotal: Record<string, number> = {};
    const outTotal: Record<string, number> = {};
    for (const e of edges) {
      outTotal[e.from_node_id] = (outTotal[e.from_node_id] ?? 0) + 1;
      inTotal[e.to_node_id] = (inTotal[e.to_node_id] ?? 0) + 1;
      (outByRel[e.from_node_id] ??= {})[e.relation] =
        ((outByRel[e.from_node_id] ?? {})[e.relation] ?? 0) + 1;
      (inByRel[e.to_node_id] ??= {})[e.relation] =
        ((inByRel[e.to_node_id] ?? {})[e.relation] ?? 0) + 1;
    }
    const keyNodes = nodes
      .map((n) => ({
        id: n.id,
        name: n.name || undefined,
        short_label: n.short_label || undefined,
        type: n.type,
        structure_type: (n as any).structure_type,
        in_degree: { total: inTotal[n.id] ?? 0, by_relation: inByRel[n.id] ?? {} },
        out_degree: { total: outTotal[n.id] ?? 0, by_relation: outByRel[n.id] ?? {} },
        total_degree: (inTotal[n.id] ?? 0) + (outTotal[n.id] ?? 0),
      }))
      .sort((a, b) => b.total_degree - a.total_degree)
      .slice(0, 5);

    // 入口点：meta.entry_points 优先，否则推断（无入边的节点）
    const declaredEntries = Array.isArray((world.meta as any)?.entry_points)
      ? ((world.meta as any).entry_points as string[])
      : undefined;
    const inferredEntries = declaredEntries
      ? undefined
      : nodes.filter((n) => !(inTotal[n.id] ?? 0)).slice(0, 5).map((n) => n.id);

    return c.json({
      domain: world.domain,
      meta: world.meta,
      created_at: world.created_at,
      topology: {
        node_count: nodes.length,
        edge_count: edges.length,
        by_type: byType,
        by_structure_type: byStructureType,
        by_relation: byRelation,
      },
      entry_points: declaredEntries ?? inferredEntries,
      key_nodes: keyNodes,
      agent_hint: (world.meta as any)?.agent_hint ??
        "调 get_state 看完整统计 · get_graph 翻 key_nodes 之一深入 · query_graph_ops 看历史",
      next_calls_suggestion: [
        { tool: "get_state", purpose: "完整统计含意图张量" },
        { tool: "get_graph", purpose: "翻节点（建议 limit=10 from key_nodes 起）" },
        { tool: "get_node_history", purpose: "查 key_nodes 的变更链" },
      ],
      field_hints: {
        "key_nodes[].in_degree": "{ total, by_relation }：用 by_relation['depends_on'] 拿严格依赖入度，避免用 total 误算包含 references/produces 的混合入度",
        "key_nodes[].out_degree": "同上结构",
      },
    });
  });

  // GET /world/:domain/graph — nodes + edges with pagination
  app.get("/:domain/graph", (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));
    const q = PaginationSchema.safeParse(c.req.query());
    const { limit, offset } = q.success ? q.data : { limit: 100, offset: 0 };
    const snapshot = world.graph.snapshot();
    const nodes = snapshot.nodes.slice(offset, offset + limit);
    return c.json({
      nodes,
      edges: snapshot.edges,
      total_nodes: snapshot.nodes.length,
      total_edges: snapshot.edges.length,
      limit,
      offset,
    });
  });

  // GET /world/:domain/node/:id — single node
  app.get("/:domain/node/:id", (c) => {
    const world = manager.get(c.req.param("domain"));
    if (!world) throw Errors.notFound("World", c.req.param("domain"));
    const node = world.graph.getNode(c.req.param("id"));
    if (!node) throw Errors.notFound("Node", c.req.param("id"));
    const neighbors = world.graph.getNeighbors(node.id, "both");
    const usage = world.stats.getUsage(node.id);
    return c.json({ node, neighbors, usage });
  });

  // ── Graph Write Endpoints ──────────────────────────────────

  // POST /world/:domain/graph/node — add single node
  app.post("/:domain/graph/node", async (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const raw = await c.req.json();
    const upsert = raw?.upsert === true;
    const { upsert: _upsert, ...body } = raw ?? {};
    const parsed = AddNodeSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "validation_error", details: parsed.error.issues }, 400);
    }

    const now = Date.now();
    const nodeData = {
      ...parsed.data,
      domain,
      created_at: now,
      updated_at: now,
    } as AnyWorldNode;

    // RSN-021: 幂等 — 同 id 且内容相同 → 200 unchanged；内容不同 → upsert 或 409
    const existing = world.graph.getNode(parsed.data.id);
    if (existing) {
      if (fingerprint(existing as any) === fingerprint(nodeData as any)) {
        return c.json({ node: existing, unchanged: true }, 200);
      }
      if (!upsert) {
        return c.json({
          error: "conflict",
          message: `node '${parsed.data.id}' exists with a different payload; pass {"upsert": true} to replace`,
          existing_fingerprint: shortHash(fingerprint(existing as any)),
          incoming_fingerprint: shortHash(fingerprint(nodeData as any)),
        }, 409);
      }
      const merged = world.graph.updateNode(parsed.data.id, { ...nodeData, created_at: existing.created_at });
      if (world.sqlite) world.sqlite.saveNode(merged);
      return c.json({ node: merged, updated: true }, 200);
    }

    try {
      const added = world.graph.addNode(nodeData);
      if (world.sqlite) world.sqlite.saveNode(added);
      return c.json({ node: added }, 201);
    } catch (err: any) {
      return c.json({ error: "graph_error", message: err.message }, 409);
    }
  });

  // POST /world/:domain/graph/edge — add single edge
  app.post("/:domain/graph/edge", async (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const raw = await c.req.json();
    const upsert = raw?.upsert === true;
    const { upsert: _upsert, ...body } = raw ?? {};
    const parsed = AddEdgeSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "validation_error", details: parsed.error.issues }, 400);
    }

    const edgeData: WorldEdge = {
      ...parsed.data,
      domain,
      created_at: Date.now(),
    };

    // RSN-021: 边同样按内容幂等
    const existing = world.graph.getEdge(parsed.data.id);
    if (existing) {
      if (
        existing.from_node_id === edgeData.from_node_id &&
        existing.to_node_id === edgeData.to_node_id &&
        existing.relation === edgeData.relation
      ) {
        return c.json({ edge: existing, unchanged: true }, 200);
      }
      if (!upsert) {
        return c.json({
          error: "conflict",
          message: `edge '${parsed.data.id}' exists with different endpoints/relation; pass {"upsert": true} to replace`,
        }, 409);
      }
      world.graph.removeEdge(parsed.data.id);
      const added = world.graph.addEdge(edgeData);
      if (world.sqlite) world.sqlite.saveEdge(added);
      return c.json({ edge: added, updated: true }, 200);
    }

    try {
      const added = world.graph.addEdge(edgeData);
      if (world.sqlite) world.sqlite.saveEdge(added);
      return c.json({ edge: added }, 201);
    } catch (err: any) {
      return c.json({ error: "graph_error", message: err.message }, 409);
    }
  });

  // POST /world/:domain/graph/batch — batch add nodes + edges
  app.post("/:domain/graph/batch", async (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const body = await c.req.json();
    const parsed = BatchGraphSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "validation_error", details: parsed.error.issues }, 400);
    }

    const now = Date.now();
    const addedNodes: AnyWorldNode[] = [];
    const addedEdges: WorldEdge[] = [];
    const errors: { index: number; kind: string; message: string }[] = [];
    let skippedNodes = 0;
    let skippedEdges = 0;

    // Add nodes first
    for (let i = 0; i < parsed.data.nodes.length; i++) {
      const nodeData = {
        ...parsed.data.nodes[i],
        domain,
        created_at: now,
        updated_at: now,
      } as AnyWorldNode;
      // RSN-021: 批量写入也幂等 — 同 id 同内容直接跳过
      const existing = world.graph.getNode(nodeData.id);
      if (existing && fingerprint(existing as any) === fingerprint(nodeData as any)) {
        skippedNodes++;
        continue;
      }
      try {
        addedNodes.push(world.graph.addNode(nodeData));
      } catch (err: any) {
        errors.push({ index: i, kind: "node", message: err.message });
      }
    }

    // Then edges
    for (let i = 0; i < parsed.data.edges.length; i++) {
      const edgeData: WorldEdge = {
        ...parsed.data.edges[i],
        domain,
        created_at: now,
      };
      const existingEdge = world.graph.getEdge(edgeData.id);
      if (
        existingEdge &&
        existingEdge.from_node_id === edgeData.from_node_id &&
        existingEdge.to_node_id === edgeData.to_node_id &&
        existingEdge.relation === edgeData.relation
      ) {
        skippedEdges++;
        continue;
      }
      try {
        addedEdges.push(world.graph.addEdge(edgeData));
      } catch (err: any) {
        errors.push({ index: i, kind: "edge", message: err.message });
      }
    }

    // Persist to SQLite in a transaction
    if (world.sqlite && (addedNodes.length > 0 || addedEdges.length > 0)) {
      world.sqlite.saveNodesAndEdges(addedNodes, addedEdges);
    }

    return c.json({
      added_nodes: addedNodes.length,
      added_edges: addedEdges.length,
      skipped_nodes: skippedNodes,
      skipped_edges: skippedEdges,
      errors,
    }, errors.length > 0 ? 207 : 201);
  });

  // GET /world/:domain/verify — 用 graph_ops 对账当前图（RSN-023）
  app.get("/:domain/verify", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);
    return c.json(verifyWorld(world));
  });

  // POST /world/:domain/repair — 按记录补回缺失节点/边
  app.post("/:domain/repair", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);
    return c.json(repairWorld(world));
  });

  // ── Snapshot Endpoints ──────────────────────────────────

  // POST /world/:domain/state/snapshot — save current state to SQLite
  app.post("/:domain/state/snapshot", async (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    const body = await c.req.json();
    const reason = body.reason || "Manual snapshot";

    if (!world.sqlite) {
      return c.json({ error: "SQLite not configured" }, 503);
    }

    const snapshot = world.graph.snapshot();
    const snapshotId = world.sqlite.saveGraphSnapshot(
      domain,
      snapshot.nodes,
      snapshot.edges,
      reason,
    );

    return c.json({
      snapshot_id: snapshotId,
      node_count: snapshot.nodes.length,
      edge_count: snapshot.edges.length,
      reason,
      timestamp: Date.now(),
    }, 201);
  });

  // GET /world/:domain/state/snapshots — list all snapshots
  app.get("/:domain/state/snapshots", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    if (!world.sqlite) {
      return c.json({ error: "SQLite not configured" }, 503);
    }

    const limit = parseInt(c.req.query("limit") || "10", 10);
    const snapshots = world.sqlite.listGraphSnapshots(domain, limit);

    return c.json({
      domain,
      snapshots,
      count: snapshots.length,
    });
  });

  // GET /world/:domain/state/snapshot/:id — get specific snapshot
  app.get("/:domain/state/snapshot/:id", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);

    if (!world.sqlite) {
      return c.json({ error: "SQLite not configured" }, 503);
    }

    const snapshotId = c.req.param("id");
    const snapshot = world.sqlite.getGraphSnapshot(snapshotId);

    if (!snapshot) {
      throw Errors.notFound("Snapshot", snapshotId);
    }

    return c.json(snapshot);
  });

  return app;
}
