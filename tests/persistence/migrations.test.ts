// ============================================================
// RSN-026: schema migration
// ============================================================

import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteStore } from "../../src/persistence/sqlite_store.js";
import { applyMigrations } from "../../src/persistence/migrations.js";

describe("schema migrations", () => {
  it("applies the baseline and reports version 1", () => {
    const dir = mkdtempSync(join(tmpdir(), "wm-mig-"));
    const path = join(dir, "test.db");
    try {
      const store = new SqliteStore({ path });
      expect(store.schemaVersion()).toBe(2);
      const rows = store.db.prepare("SELECT version, name FROM schema_version ORDER BY version").all() as any[];
      expect(rows).toEqual([{ version: 1, name: "baseline" }, { version: 2, name: "composite_node_edge_pk" }]);
      // 幂等：再跑一次不新增
      expect(applyMigrations(store.db)).toEqual([]);
      store.db.close();

      const reopened = new SqliteStore({ path });
      expect(reopened.schemaVersion()).toBe(2);
      reopened.db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
