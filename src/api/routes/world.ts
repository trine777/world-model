// ============================================================
// API-002: 世界实例管理路由
// POST /world, GET /world, GET /world/:domain/meta, DELETE /world/:domain
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { CreateWorldSchema } from "../schemas.js";
import { Errors } from "../errors.js";
import {
  saveGraphSnapshot,
  restoreGraphFromLatest,
  restoreGraphFromSnapshot,
} from "../../persistence/snapshot_recovery.js";

export function worldRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  // POST /world — create world instance
  app.post("/", async (c) => {
    const body = await c.req.json();
    const parsed = CreateWorldSchema.safeParse(body);
    if (!parsed.success) {
      throw Errors.validation("Invalid request body", parsed.error.flatten());
    }
    const { domain, meta } = parsed.data;
    if (manager.has(domain)) {
      throw Errors.conflict(`World '${domain}' already exists`);
    }
    const instance = manager.create(domain, meta ?? {});
    return c.json({
      domain: instance.domain,
      created_at: instance.created_at,
      meta: instance.meta,
    }, 201);
  });

  // GET /world — list all worlds（默认排除 archived；支持 ?namespace=prod|game|sandbox 过滤）
  app.get("/", (c) => {
    const includeArchived = c.req.query("include_archived") === "1";
    const namespaceFilter = c.req.query("namespace");
    let list = manager.list(includeArchived);
    if (namespaceFilter && namespaceFilter !== "all") {
      list = list.filter((w) => {
        const ns = String((w.meta as Record<string, unknown>)?.namespace ?? "prod");
        return ns === namespaceFilter;
      });
    }
    const worlds = list.map((w) => ({
      domain: w.domain,
      namespace: String((w.meta as Record<string, unknown>)?.namespace ?? "prod"),
      created_at: w.created_at,
      meta: w.meta,
      node_count: w.graph.snapshot().nodes.length,
      edge_count: w.graph.snapshot().edges.length,
    }));
    return c.json({ worlds });
  });

  // GET /world/:domain/meta — get world metadata
  app.get("/:domain/meta", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);
    return c.json({
      domain: world.domain,
      created_at: world.created_at,
      meta: world.meta,
    });
  });

  // DELETE /world/:domain — archive world (soft delete, RSN-023)
  // 数据保留，仅从默认列表隐藏；可用 POST /:domain/restore 恢复。
  app.delete("/:domain", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);
    world.meta = {
      ...(world.meta ?? {}),
      status: "archived",
      archived_at: new Date().toISOString(),
    };
    world.sqlite?.saveWorldMeta(domain, world.meta);
    return c.json({ domain, archived: true });
  });

  // POST /world/:domain/restore — unarchive
  app.post("/:domain/restore", (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);
    const { archived_at, ...rest } = (world.meta ?? {}) as Record<string, unknown>;
    world.meta = { ...rest, status: "active" };
    world.sqlite?.saveWorldMeta(domain, world.meta);
    return c.json({ domain, restored: true });
  });

  // POST /world/:domain/snapshot — save full graph snapshot (S/L 存档 / 架构演练快照)
  app.post("/:domain/snapshot", async (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);
    if (!world.sqlite) {
      throw Errors.validation("Snapshot requires SQLite persistence");
    }
    const body = await c.req.json().catch(() => ({})) as Record<string, unknown>;
    const reason = typeof body.reason === "string" ? body.reason : "manual_snapshot";
    const snapshot_id = saveGraphSnapshot(world.sqlite, world.graph, domain, reason);
    const snap = world.graph.snapshot();
    return c.json({
      domain,
      snapshot_id,
      reason,
      node_count: snap.nodes.length,
      edge_count: snap.edges.length,
    }, 201);
  });

  // POST /world/:domain/rollback — restore graph from snapshot_id or latest snapshot
  app.post("/:domain/rollback", async (c) => {
    const domain = c.req.param("domain");
    const world = manager.get(domain);
    if (!world) throw Errors.notFound("World", domain);
    if (!world.sqlite) {
      throw Errors.validation("Rollback requires SQLite persistence");
    }
    const body = await c.req.json().catch(() => ({})) as Record<string, unknown>;
    const snapshotId = typeof body.snapshot_id === "string" ? body.snapshot_id : undefined;
    const result = snapshotId
      ? restoreGraphFromSnapshot(world.sqlite, world.graph, snapshotId)
      : restoreGraphFromLatest(world.sqlite, world.graph, domain);
    if (!result) {
      throw Errors.notFound("Snapshot", snapshotId ?? `latest:${domain}`);
    }
    return c.json({ rolled_back: true, ...result });
  });

  // POST /world/:domain/fork — clone world (current or from snapshot_id) to target_domain
  app.post("/:domain/fork", async (c) => {
    const sourceDomain = c.req.param("domain");
    const sourceWorld = manager.get(sourceDomain);
    if (!sourceWorld) throw Errors.notFound("World", sourceDomain);

    const body = await c.req.json().catch(() => ({})) as Record<string, unknown>;
    const targetDomain = typeof body.target_domain === "string" ? body.target_domain.trim() : "";
    if (!targetDomain) {
      throw Errors.validation("target_domain is required");
    }
    if (manager.has(targetDomain)) {
      throw Errors.conflict(`World '${targetDomain}' already exists`);
    }

    let nodes = sourceWorld.graph.snapshot().nodes;
    let edges = sourceWorld.graph.snapshot().edges;
    const snapshotId = typeof body.snapshot_id === "string" ? body.snapshot_id : undefined;
    if (snapshotId) {
      if (!sourceWorld.sqlite) throw Errors.validation("Fork from snapshot requires SQLite persistence");
      const snap = sourceWorld.sqlite.getGraphSnapshot(snapshotId);
      if (!snap) throw Errors.notFound("Snapshot", snapshotId);
      nodes = snap.nodes;
      edges = snap.edges;
    }

    const sourceMeta = (sourceWorld.meta ?? {}) as Record<string, unknown>;
    const extraMeta = (body.meta && typeof body.meta === "object" ? body.meta : {}) as Record<string, unknown>;
    const namespace = typeof body.namespace === "string"
      ? body.namespace
      : (typeof extraMeta.namespace === "string" ? extraMeta.namespace : String(sourceMeta.namespace ?? "prod"));

    const forked = manager.create(targetDomain, {
      ...sourceMeta,
      ...extraMeta,
      status: "active",
      namespace,
      forked_from: sourceDomain,
      forked_snapshot_id: snapshotId ?? null,
      forked_at: new Date().toISOString(),
    });

    let nodesCopied = 0;
    let edgesCopied = 0;
    for (const node of nodes) {
      try {
        forked.graph.addNode({ ...node, domain: targetDomain } as any);
        nodesCopied++;
      } catch { /* skip duplicates */ }
    }
    for (const edge of edges) {
      try {
        forked.graph.addEdge({ ...edge, domain: targetDomain });
        edgesCopied++;
      } catch { /* skip invalid */ }
    }

    return c.json({
      source_domain: sourceDomain,
      target_domain: targetDomain,
      namespace,
      snapshot_id: snapshotId ?? null,
      nodes_copied: nodesCopied,
      edges_copied: edgesCopied,
    }, 201);
  });

  return app;
}
