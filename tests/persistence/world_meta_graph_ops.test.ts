// ============================================================
// World meta + GraphOpLog persistence + restore
// ============================================================

import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteStore } from "../../src/persistence/sqlite_store.js";
import { WorldManager } from "../../src/api/world_manager.js";
import { createTestStructureNode } from "../helpers/test_nodes.js";

describe("world meta + GraphOpLog persistence", () => {
  it("restores meta and audit without duplicating restore operations", async () => {
    const dir = mkdtempSync(join(tmpdir(), "wm-meta-"));
    const dbPath = join(dir, "test.db");
    const sqlite = new SqliteStore({ path: dbPath });

    try {
      const m1 = new WorldManager({ sqlite });
      const w = m1.create("meta_world", { name: "营养世界", purpose: "测试权威源" });
      w.graph.addNode(createTestStructureNode({ id: "n1", domain: "meta_world" }));
      w.graph.addNode(createTestStructureNode({ id: "n2", domain: "meta_world" }));
      w.graph.addEdge({
        id: "e1", from_node_id: "n1", to_node_id: "n2",
        relation: "depends_on", domain: "meta_world", created_at: Date.now(),
      });
      // 直接 graph 写入不经过 API 持久化，测试里显式落库
      sqlite.saveNode(w.graph.getNode("n1")!);
      sqlite.saveNode(w.graph.getNode("n2")!);
      sqlite.saveEdge(w.graph.snapshot().edges[0]);

      expect(sqlite.getWorldMeta("meta_world")).toEqual({
        name: "营养世界",
        purpose: "测试权威源",
      });
      const beforeOps = w.graphOpLog.query({ domain: "meta_world" });
      expect(beforeOps.length).toBe(3);
      const beforeIds = new Set(beforeOps.map((o) => o.id));

      // 新 manager 从同一 SQLite 恢复
      const m2 = new WorldManager({ sqlite });
      const restored = await m2.restoreAllWorlds();
      expect(restored.restored).toBe(1);
      expect(restored.errors).toEqual([]);

      const w2 = m2.get("meta_world")!;
      expect(w2.meta).toEqual({ name: "营养世界", purpose: "测试权威源" });
      expect(w2.graph.getNode("n1")).toBeDefined();
      expect(w2.graph.getNode("n2")).toBeDefined();

      // 恢复过程不应把 add_node/add_edge 再写一遍
      const afterOps = w2.graphOpLog.query({ domain: "meta_world" });
      expect(afterOps.length).toBe(beforeOps.length);
      expect(new Set(afterOps.map((o) => o.id))).toEqual(beforeIds);

      // 恢复后继续写，ID 不能和历史冲突
      w2.graph.addNode(createTestStructureNode({ id: "n3", domain: "meta_world" }));
      const newest = w2.graphOpLog.query({ domain: "meta_world" }).at(-1)!;
      expect(beforeIds.has(newest.id)).toBe(false);
      expect(w2.graphOpLog.query({ domain: "meta_world" }).length).toBe(beforeOps.length + 1);
    } finally {
      sqlite.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("getAllDomains includes meta-only worlds", async () => {
    const dir = mkdtempSync(join(tmpdir(), "wm-meta-only-"));
    const dbPath = join(dir, "test.db");
    const sqlite = new SqliteStore({ path: dbPath });

    try {
      const manager = new WorldManager({ sqlite });
      manager.create("meta_only", { name: "只有 meta" });
      expect(sqlite.getAllDomains()).toContain("meta_only");
      expect(sqlite.getNodesByDomain("meta_only")).toEqual([]);
    } finally {
      sqlite.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
