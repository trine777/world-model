// ============================================================
// RSN-026: schema migration（真正的版本化迁移）
//
// 之前只有 CREATE TABLE IF NOT EXISTS；加列/改结构没有历史，升级靠手写 ALTER。
// 现在每次启动按 schema_version 表逐条应用迁移，幂等且可审计。
// ============================================================

import type Database from "better-sqlite3";

export interface Migration {
  version: number;
  name: string;
  up(db: Database.Database): void;
}

/**
 * 迁移列表。新增结构变更时追加一条，version 递增，永不修改已发布的条目。
 * 基线（v1）为空操作：表结构由 SCHEMA_SQL 的 IF NOT EXISTS 保证。
 */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: "baseline",
    up: () => {
      // no-op: 基线 schema 由 SCHEMA_SQL 创建
    },
  },
  {
    version: 2,
    name: "composite_node_edge_pk",
    up(db) {
      // 旧 schema 用全局 id 作主键，不同世界的同名节点/边会互相覆盖。
      // 重建为 (domain, id) 复合主键，并保留现有数据。
      db.exec(`
        CREATE TABLE world_nodes_v2 (
          id TEXT NOT NULL,
          type TEXT NOT NULL,
          name TEXT NOT NULL DEFAULT '',
          short_label TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'active',
          source TEXT NOT NULL DEFAULT 'human',
          version TEXT NOT NULL,
          domain TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          meta TEXT NOT NULL DEFAULT '{}',
          children TEXT DEFAULT NULL,
          data TEXT NOT NULL,
          PRIMARY KEY (domain, id)
        );
        INSERT OR REPLACE INTO world_nodes_v2
          SELECT id, type, name, short_label, description, status, source, version,
                 domain, created_at, updated_at, meta, children, data
          FROM world_nodes;
        DROP TABLE world_nodes;
        ALTER TABLE world_nodes_v2 RENAME TO world_nodes;
        CREATE INDEX IF NOT EXISTS idx_nodes_domain ON world_nodes(domain);
        CREATE INDEX IF NOT EXISTS idx_nodes_type ON world_nodes(type);
        CREATE INDEX IF NOT EXISTS idx_nodes_status ON world_nodes(status);
        CREATE INDEX IF NOT EXISTS idx_nodes_source ON world_nodes(source);
        CREATE INDEX IF NOT EXISTS idx_nodes_name ON world_nodes(name);

        CREATE TABLE world_edges_v2 (
          id TEXT NOT NULL,
          from_node_id TEXT NOT NULL,
          to_node_id TEXT NOT NULL,
          relation TEXT NOT NULL,
          domain TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          data TEXT NOT NULL,
          PRIMARY KEY (domain, id)
        );
        INSERT OR REPLACE INTO world_edges_v2
          SELECT id, from_node_id, to_node_id, relation, domain, created_at, data
          FROM world_edges;
        DROP TABLE world_edges;
        ALTER TABLE world_edges_v2 RENAME TO world_edges;
        CREATE INDEX IF NOT EXISTS idx_edges_domain ON world_edges(domain);
      `);
    },
  },
];

export function ensureVersionTable(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version    INTEGER PRIMARY KEY,
      name       TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
}

export function currentVersion(db: Database.Database): number {
  ensureVersionTable(db);
  const row = db.prepare("SELECT COALESCE(MAX(version), 0) AS v FROM schema_version").get() as { v: number };
  return row?.v ?? 0;
}

/** 应用所有未执行的迁移，返回本次应用的版本号 */
export function applyMigrations(db: Database.Database): number[] {
  ensureVersionTable(db);
  const from = currentVersion(db);
  const applied: number[] = [];
  const pending = [...MIGRATIONS].sort((a, b) => a.version - b.version);

  for (const m of pending) {
    if (m.version <= from) continue;
    const tx = db.transaction(() => {
      m.up(db);
      db.prepare("INSERT INTO schema_version (version, name, applied_at) VALUES (?, ?, ?)")
        .run(m.version, m.name, new Date().toISOString());
    });
    tx();
    applied.push(m.version);
  }
  return applied;
}
