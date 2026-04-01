// ============================================================
// API-011: Smart World Registration Routes
// POST /world/register — 执行注册
// POST /world/register/preview — 预览模式（不持久化）
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { RegisterWorldSchema } from "../schemas.js";
import { Errors } from "../errors.js";
import { inferWorld } from "../inference_engine.js";
import type { AnyWorldNode } from "../../object_layer/nodes.js";
import type { WorldEdge } from "../../object_layer/edges.js";

export function registerRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  // POST /world/register/preview — dry-run, returns inferred nodes + edges
  app.post("/register/preview", async (c) => {
    const body = await c.req.json();
    const parsed = RegisterWorldSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid registration input", parsed.error.flatten());
    }

    const { domain, items } = parsed.data;
    const result = inferWorld(domain, items);

    return c.json({
      domain,
      nodes_created: result.nodes.length,
      edges_created: result.edges.length,
      categories_auto_created: result.categories_auto_created,
      nodes: result.nodes.map((n) => ({ id: n.id, type: n.type })),
      edges: result.edges.map((e) => ({ from: e.from_node_id, to: e.to_node_id, relation: e.relation })),
      warnings: result.warnings,
    });
  });

  // POST /world/register — full registration with persistence
  app.post("/register", async (c) => {
    const body = await c.req.json();
    const parsed = RegisterWorldSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid registration input", parsed.error.flatten());
    }

    const { domain, meta, items } = parsed.data;

    // Check domain conflict
    if (manager.has(domain)) {
      throw Errors.conflict(`World '${domain}' already exists`);
    }

    // Infer nodes and edges
    const result = inferWorld(domain, items);

    // Create the world
    const world = manager.create(domain, meta ?? {});

    // Add nodes (with batch-style error tolerance)
    const addedNodes: AnyWorldNode[] = [];
    const nodeErrors: string[] = [];
    for (const node of result.nodes) {
      try {
        addedNodes.push(world.graph.addNode(node));
      } catch (err: any) {
        nodeErrors.push(`node '${node.id}': ${err.message}`);
      }
    }

    // Add edges
    const addedEdges: WorldEdge[] = [];
    const edgeErrors: string[] = [];
    for (const edge of result.edges) {
      try {
        addedEdges.push(world.graph.addEdge(edge));
      } catch (err: any) {
        edgeErrors.push(`edge '${edge.id}': ${err.message}`);
      }
    }

    // SQLite persistence
    if (world.sqlite) {
      try {
        for (const node of addedNodes) {
          world.sqlite.saveNode(node);
        }
        for (const edge of addedEdges) {
          world.sqlite.saveEdge(edge);
        }
      } catch (err: any) {
        result.warnings.push(`sqlite persistence error: ${err.message}`);
      }
    }

    const allWarnings = [
      ...result.warnings,
      ...nodeErrors,
      ...edgeErrors,
    ];

    return c.json({
      domain,
      nodes_created: addedNodes.length,
      edges_created: addedEdges.length,
      categories_auto_created: result.categories_auto_created,
      nodes: addedNodes.map((n) => ({ id: n.id, type: n.type })),
      edges: addedEdges.map((e) => ({ from: e.from_node_id, to: e.to_node_id, relation: e.relation })),
      warnings: allWarnings,
    }, 201);
  });

  return app;
}
