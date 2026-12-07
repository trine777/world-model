// ============================================================
// RSN-026: world_nodes/world_edges 复合主键（domain, id）
// ============================================================

import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteStore } from "../../src/persistence/sqlite_store.js";
import { createTestStructureNode } from "../helpers/test_nodes.js";

describe("composite primary key", () => {
  it("keeps same-id nodes from different worlds", () => {
    const dir = mkdtempSync(join(tmpdir(), "wm-pk-"));
    const path = join(dir, "test.db");
    try {
      const store = new SqliteStore({ path });
      store.saveNode(createTestStructureNode({ id: "n1", domain: "world_a" }));
      store.saveNode(createTestStructureNode({ id: "n1", domain: "world_b" }));
      store.saveEdge({
        id: "e1", from_node_id: "n1", to_node_id: "n1",
        relation: "depends_on", domain: "world_a", created_at: Date.now(),
      });
      store.saveEdge({
        id: "e1", from_node_id: "n1", to_node_id: "n1",
        relation: "depends_on", domain: "world_b", created_at: Date.now(),
      });
      store.db.close();

      const reopened = new SqliteStore({ path });
      expect(reopened.getNodesByDomain("world_a").map((n) => n.id)).toEqual(["n1"]);
      expect(reopened.getNodesByDomain("world_b").map((n) => n.id)).toEqual(["n1"]);
      expect(reopened.getEdgesByDomain("world_a")).toHaveLength(1);
      expect(reopened.getEdgesByDomain("world_b")).toHaveLength(1);
      reopened.db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
