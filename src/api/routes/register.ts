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
import { hashPayload, shortHash } from "../idempotency.js";
import { mergeIntoWorld } from "../register_merge.js";
import type { BoxSink } from "../box_sink.js";
import type { AnyWorldNode } from "../../object_layer/nodes.js";
import type { WorldEdge } from "../../object_layer/edges.js";

export function registerRoutes(manager: WorldManager, boxSink?: BoxSink): Hono {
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
    const raw = await c.req.json();
    // mode=merge：对已有世界做 upsert（图谱演进）；默认 create 行为不变
    const mode: "create" | "merge" = raw?.mode === "merge" ? "merge" : "create";
    const { mode: _mode, ...body } = raw ?? {};
    const parsed = RegisterWorldSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid registration input", parsed.error.flatten());
    }

    const { domain, meta, items } = parsed.data;

    // RSN-021: 幂等 — 同一份注册重复提交返回 200 duplicate，而不是 409
    const registrationHash = hashPayload({ domain, items });
    if (manager.has(domain)) {
      const existing = manager.get(domain)!;

      // RSN-024: 合并模式 — 不新建世界，直接 upsert 节点/边
      if (mode === "merge") {
        const sinkOutcome = boxSink
          ? await boxSink.sink(domain, items)
          : { items, warnings: [], stored: [] };
        const merged = mergeIntoWorld(existing, domain, sinkOutcome);
        existing.meta = { ...(existing.meta ?? {}), registration_hash: registrationHash };
        existing.sqlite?.saveWorldMeta(domain, existing.meta);
        return c.json({
          domain,
          mode: "merge",
          ...merged,
          box_stored: sinkOutcome.stored,
          warnings: sinkOutcome.warnings,
        }, 200);
      }

      const stored = typeof existing.meta?.registration_hash === "string"
        ? existing.meta.registration_hash
        : undefined;
      if (stored && stored === registrationHash) {
        return c.json({
          domain,
          duplicate: true,
          nodes_created: 0,
          edges_created: 0,
          categories_auto_created: 0,
          nodes: [],
          edges: [],
          box_stored: [],
          warnings: [],
        }, 200);
      }
      throw Errors.conflict(
        stored
          ? `World '${domain}' already exists with a different registration (${shortHash(stored)} != ${shortHash(registrationHash)}); use POST /graph/batch to update, or pick a new domain`
          : `World '${domain}' already exists`
      );
    }

    // RSN-019: artifact 载荷先落 box（幂等，失败不阻断注册）
    const sinkOutcome = boxSink
      ? await boxSink.sink(domain, items)
      : { items, warnings: [], stored: [] };

    // Infer nodes and edges
    const result = inferWorld(domain, sinkOutcome.items);

    // Create the world（把注册指纹写进 meta，供重复提交时比对）
    const world = manager.create(domain, { ...(meta ?? {}), registration_hash: registrationHash });
    if (world.sqlite) world.sqlite.saveWorldMeta(domain, world.meta);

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

    // SQLite persistence — 事务包裹，失败回滚世界
    if (world.sqlite) {
      try {
        world.sqlite.saveNodesAndEdges(addedNodes, addedEdges);
      } catch (err: any) {
        // 持久化失败 → 回滚内存世界
        manager.delete(domain);
        throw Errors.internal(`Registration persistence failed: ${err.message}`);
      }
    }

    const allWarnings = [
      ...sinkOutcome.warnings,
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
      // RSN-019: 落盘明细，方便调用方确认 artifact 是否真的进了 box
      box_stored: sinkOutcome.stored,
      warnings: allWarnings,
    }, 201);
  });

  return app;
}
