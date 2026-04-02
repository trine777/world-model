// ============================================================
// API-003: 世界状态查询 + 图谱写入路由
// GET  /world/:domain/state, /graph, /node/:id
// POST /world/:domain/graph/node, /graph/edge, /graph/batch
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { PaginationSchema, AddNodeSchema, AddEdgeSchema, BatchGraphSchema } from "../schemas.js";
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

    const body = await c.req.json();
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

    const body = await c.req.json();
    const parsed = AddEdgeSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: "validation_error", details: parsed.error.issues }, 400);
    }

    const edgeData: WorldEdge = {
      ...parsed.data,
      domain,
      created_at: Date.now(),
    };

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

    // Add nodes first
    for (let i = 0; i < parsed.data.nodes.length; i++) {
      const nodeData = {
        ...parsed.data.nodes[i],
        domain,
        created_at: now,
        updated_at: now,
      } as AnyWorldNode;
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
      errors,
    }, errors.length > 0 ? 207 : 201);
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
