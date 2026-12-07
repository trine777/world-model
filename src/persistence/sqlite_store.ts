// ============================================================
// INF-003: SQLite Persistence Layer
// Schema migration + CRUD for all core tables
// ============================================================

import Database from "better-sqlite3";
import type { AnyWorldNode } from "../object_layer/nodes.js";
import type { WorldEdge } from "../object_layer/edges.js";
import type { ExecutionEvent } from "../behavior_layer/types.js";
import type { InjectedIntent } from "../intent/types.js";
import type { Escalation } from "../human/escalation_store.js";
import type { EventLogEntry } from "../event_system/event_log.js";
import type { GraphOpEntry } from "../object_layer/graph_op_log.js";
import { applyMigrations, currentVersion } from "./migrations.js";

export interface SqliteStoreOptions {
  path?: string; // default ":memory:"
}

export class SqliteStore {
  readonly db: Database.Database;
  private snapshotSeq = 0;

  constructor(options: SqliteStoreOptions = {}) {
    this.db = new Database(options.path ?? ":memory:");
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.migrate();
  }

  // --- Migration ---

  private migrate(): void {
    this.db.exec(SCHEMA_SQL);
    // RSN-026: 版本化迁移（基线之后的结构变更走 MIGRATIONS）
    applyMigrations(this.db);
  }

  /** 当前 schema 版本（供 /metrics 与运维脚本使用） */
  schemaVersion(): number {
    return currentVersion(this.db);
  }

  // --- Nodes ---

  saveNode(node: AnyWorldNode): void {
    const nodeWithChildren = node as any;
    this.db.prepare(`
      INSERT OR REPLACE INTO world_nodes (
        id, type, name, short_label, description, status, source, version, domain,
        created_at, updated_at, meta, children, data
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      node.id,
      node.type,
      node.name || node.id,
      node.short_label || node.name || node.id,
      node.description || '',
      node.status || 'active',
      node.source || 'human',
      node.version,
      node.domain,
      node.created_at,
      node.updated_at,
      JSON.stringify(node.meta),
      nodeWithChildren.children ? JSON.stringify(nodeWithChildren.children) : null,
      JSON.stringify(node),
    );
  }

  getNode(id: string): AnyWorldNode | undefined {
    const row = this.db.prepare("SELECT data FROM world_nodes WHERE id = ?").get(id) as any;
    return row ? JSON.parse(row.data) : undefined;
  }

  getNodesByDomain(domain: string): AnyWorldNode[] {
    const rows = this.db.prepare("SELECT data FROM world_nodes WHERE domain = ?").all(domain) as any[];
    return rows.map((r) => JSON.parse(r.data));
  }

  deleteNode(id: string): boolean {
    return this.db.prepare("DELETE FROM world_nodes WHERE id = ?").run(id).changes > 0;
  }

  // --- Edges ---

  saveEdge(edge: WorldEdge): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO world_edges (id, from_node_id, to_node_id, relation, domain, created_at, data)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      edge.id, edge.from_node_id, edge.to_node_id,
      edge.relation, edge.domain, edge.created_at,
      JSON.stringify(edge),
    );
  }

  getEdgesByDomain(domain: string): WorldEdge[] {
    const rows = this.db.prepare("SELECT data FROM world_edges WHERE domain = ?").all(domain) as any[];
    return rows.map((r) => JSON.parse(r.data));
  }

  deleteEdge(id: string): boolean {
    return this.db.prepare("DELETE FROM world_edges WHERE id = ?").run(id).changes > 0;
  }

  // --- Events ---

  saveEvent(event: ExecutionEvent): void {
    this.db.prepare(`
      INSERT OR IGNORE INTO execution_events (id, domain, type, source_kind, source_id, payload, timestamp, trace_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      event.id, event.domain, event.type,
      event.source.kind, event.source.id,
      JSON.stringify(event.payload), event.timestamp,
      event.trace_id ?? null,
    );
  }

  getEventsByDomain(domain: string, limit = 100, offset = 0): ExecutionEvent[] {
    const rows = this.db.prepare(
      "SELECT * FROM execution_events WHERE domain = ? ORDER BY timestamp DESC LIMIT ? OFFSET ?"
    ).all(domain, limit, offset) as any[];
    return rows.map((r) => ({
      id: r.id, domain: r.domain, type: r.type,
      source: { kind: r.source_kind, id: r.source_id },
      payload: JSON.parse(r.payload),
      timestamp: r.timestamp, trace_id: r.trace_id,
    }));
  }

  // --- Injected Intents ---

  saveInjectedIntent(intent: InjectedIntent): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO injected_intents (id, domain, overrides, mode, reason, ttl, created_at, expires_at, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      intent.id, intent.domain, JSON.stringify(intent.overrides),
      intent.mode, intent.reason, intent.ttl,
      intent.created_at, intent.expires_at, intent.status,
    );
  }

  getInjectedIntentsByDomain(domain: string): InjectedIntent[] {
    const rows = this.db.prepare("SELECT * FROM injected_intents WHERE domain = ?").all(domain) as any[];
    return rows.map((r) => ({
      id: r.id, domain: r.domain,
      overrides: JSON.parse(r.overrides),
      mode: r.mode, reason: r.reason, ttl: r.ttl,
      created_at: r.created_at, expires_at: r.expires_at, status: r.status,
    }));
  }

  // --- Escalations ---

  saveEscalation(esc: Escalation): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO escalations (id, domain, type, context, options, status, deadline, created_at, resolved_at, decision)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      esc.id, esc.domain, esc.type,
      JSON.stringify(esc.context), JSON.stringify(esc.options),
      esc.status, esc.deadline, esc.created_at,
      esc.resolved_at ?? null,
      esc.decision ? JSON.stringify(esc.decision) : null,
    );
  }

  getEscalationsByDomain(domain: string): Escalation[] {
    const rows = this.db.prepare("SELECT * FROM escalations WHERE domain = ?").all(domain) as any[];
    return rows.map((r) => ({
      id: r.id, domain: r.domain, type: r.type,
      context: JSON.parse(r.context), options: JSON.parse(r.options),
      status: r.status, deadline: r.deadline,
      created_at: r.created_at, resolved_at: r.resolved_at,
      decision: r.decision ? JSON.parse(r.decision) : undefined,
    }));
  }

  // --- Snapshot (full graph export/import) ---

  exportGraph(domain: string): { nodes: AnyWorldNode[]; edges: WorldEdge[] } {
    return {
      nodes: this.getNodesByDomain(domain),
      edges: this.getEdgesByDomain(domain),
    };
  }

  importGraph(nodes: AnyWorldNode[], edges: WorldEdge[]): void {
    const insertNodes = this.db.transaction(() => {
      for (const node of nodes) this.saveNode(node);
      for (const edge of edges) this.saveEdge(edge);
    });
    insertNodes();
  }

  // --- Event Log (BHV-010) ---

  saveEventLogEntry(entry: EventLogEntry): void {
    this.db.prepare(`
      INSERT OR IGNORE INTO event_log (event_id, domain, received_at, validation_valid, processing_result, processing_duration_ms, data)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      entry.event.id, entry.event.domain, entry.received_at,
      entry.validation_result.valid ? 1 : 0,
      entry.processing_result ? JSON.stringify(entry.processing_result) : null,
      entry.processing_duration_ms ?? null,
      JSON.stringify(entry),
    );
  }

  getEventLogByDomain(domain: string, limit = 100, offset = 0): EventLogEntry[] {
    const rows = this.db.prepare(
      "SELECT data FROM event_log WHERE domain = ? ORDER BY received_at DESC LIMIT ? OFFSET ?"
    ).all(domain, limit, offset) as any[];
    return rows.map((r) => JSON.parse(r.data));
  }

  getEventLogCount(domain: string): number {
    const row = this.db.prepare(
      "SELECT COUNT(*) as cnt FROM event_log WHERE domain = ?"
    ).get(domain) as any;
    return row?.cnt ?? 0;
  }

  // --- Graph Snapshot Recovery (INF-004) ---

  saveGraphSnapshot(domain: string, nodes: any[], edges: any[], reason?: string): string {
    const id = `snap-${domain}-${Date.now()}-${this.snapshotSeq++}`;
    this.db.prepare(`
      INSERT INTO graph_snapshots (id, domain, nodes_json, edges_json, reason, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, domain, JSON.stringify(nodes), JSON.stringify(edges), reason ?? null, Date.now());
    return id;
  }

  getLatestGraphSnapshot(domain: string): { id: string; nodes: any[]; edges: any[]; reason?: string; created_at: number } | undefined {
    const row = this.db.prepare(
      "SELECT * FROM graph_snapshots WHERE domain = ? ORDER BY created_at DESC LIMIT 1"
    ).get(domain) as any;
    if (!row) return undefined;
    return {
      id: row.id,
      nodes: JSON.parse(row.nodes_json),
      edges: JSON.parse(row.edges_json),
      reason: row.reason,
      created_at: row.created_at,
    };
  }

  listGraphSnapshots(domain: string, limit = 10): { id: string; reason?: string; created_at: number }[] {
    const rows = this.db.prepare(
      "SELECT id, reason, created_at FROM graph_snapshots WHERE domain = ? ORDER BY created_at DESC LIMIT ?"
    ).all(domain, limit) as any[];
    return rows.map((r) => ({ id: r.id, reason: r.reason, created_at: r.created_at }));
  }

  getGraphSnapshot(id: string): { id: string; domain: string; nodes: any[]; edges: any[]; reason?: string; created_at: number } | undefined {
    const row = this.db.prepare("SELECT * FROM graph_snapshots WHERE id = ?").get(id) as any;
    if (!row) return undefined;
    return {
      id: row.id, domain: row.domain,
      nodes: JSON.parse(row.nodes_json),
      edges: JSON.parse(row.edges_json),
      reason: row.reason, created_at: row.created_at,
    };
  }

  // --- Feedbacks ---

  saveFeedback(feedback: { id: string; domain: string; content: string; rating?: number | null; created_at: number }): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO feedbacks (id, domain, content, rating, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(feedback.id, feedback.domain, feedback.content, feedback.rating ?? null, feedback.created_at);
  }

  getFeedbacksByDomain(domain: string, limit = 100, offset = 0): { id: string; domain: string; content: string; rating: number | null; created_at: number }[] {
    const rows = this.db.prepare(
      "SELECT * FROM feedbacks WHERE domain = ? ORDER BY created_at DESC LIMIT ? OFFSET ?"
    ).all(domain, limit, offset) as any[];
    return rows.map((r) => ({
      id: r.id,
      domain: r.domain,
      content: r.content,
      rating: r.rating,
      created_at: r.created_at,
    }));
  }

  // --- Transactions ---

  /**
   * 在事务中执行操作。失败自动回滚。
   */
  transaction<T>(fn: () => T): T {
    return this.db.transaction(fn)();
  }

  /**
   * 事务批量保存 nodes + edges
   */
  saveNodesAndEdges(nodes: AnyWorldNode[], edges: WorldEdge[]): void {
    this.transaction(() => {
      for (const node of nodes) this.saveNode(node);
      for (const edge of edges) this.saveEdge(edge);
    });
  }

  // --- Dead Letter Queue ---

  saveDLQRecord(record: {
    id: string;
    event_id: string;
    domain: string;
    stage: string;
    error_code: string;
    message: string;
    details?: unknown;
    retry_count: number;
    max_retries: number;
    status: string;
    created_at: number;
    resolved_at?: number;
  }): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO dead_letter_queue (
        id, event_id, domain, stage, error_code, message, details,
        retry_count, max_retries, status, created_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      record.id, record.event_id, record.domain,
      record.stage, record.error_code, record.message,
      record.details ? JSON.stringify(record.details) : null,
      record.retry_count, record.max_retries, record.status,
      record.created_at, record.resolved_at ?? null,
    );
  }

  getDLQByDomain(domain: string): any[] {
    return this.db.prepare(
      "SELECT * FROM dead_letter_queue WHERE domain = ? ORDER BY created_at DESC"
    ).all(domain) as any[];
  }

  updateDLQStatus(id: string, status: string, resolvedAt?: number): void {
    this.db.prepare(
      "UPDATE dead_letter_queue SET status = ?, resolved_at = ? WHERE id = ?"
    ).run(status, resolvedAt ?? null, id);
  }

  // --- Idempotency ---

  saveIdempotencyRecord(eventId: string, eventHash: string, processedAt: number): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO idempotency_keys (event_id, event_hash, processed_at)
      VALUES (?, ?, ?)
    `).run(eventId, eventHash, processedAt);
  }

  hasIdempotencyRecord(eventId: string, eventHash: string): boolean {
    const row = this.db.prepare(
      "SELECT 1 FROM idempotency_keys WHERE event_id = ? AND event_hash = ?"
    ).get(eventId, eventHash);
    return !!row;
  }

  removeIdempotencyRecord(eventId: string, eventHash: string): void {
    this.db.prepare(
      "DELETE FROM idempotency_keys WHERE event_id = ? AND event_hash = ?"
    ).run(eventId, eventHash);
  }

  // --- Utility ---

  // --- World meta ---

  saveWorldMeta(domain: string, meta: Record<string, unknown>): void {
    const now = Date.now();
    this.db.prepare(`
      INSERT INTO world_meta (domain, meta, created_at, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(domain) DO UPDATE SET meta = excluded.meta, updated_at = excluded.updated_at
    `).run(domain, JSON.stringify(meta ?? {}), now, now);
  }

  getWorldMeta(domain: string): Record<string, unknown> | undefined {
    const row = this.db.prepare("SELECT meta FROM world_meta WHERE domain = ?").get(domain) as any;
    if (!row) return undefined;
    try { return JSON.parse(row.meta); } catch { return {}; }
  }

  // --- GraphOpLog (append-only audit) ---

  saveGraphOp(entry: GraphOpEntry): void {
    this.db.prepare(`
      INSERT OR REPLACE INTO graph_ops
        (id, domain, ts, operation, target_id, before_json, after_json, caller_id, trace_id, meta_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      entry.id,
      entry.domain,
      entry.ts,
      entry.operation,
      entry.target_id,
      entry.before === undefined ? null : JSON.stringify(entry.before),
      entry.after === undefined ? null : JSON.stringify(entry.after),
      entry.caller_id ?? null,
      entry.trace_id ?? null,
      entry.meta === undefined ? "{}" : JSON.stringify(entry.meta),
    );
  }

  getGraphOpsByDomain(domain: string, limit = 10_000): GraphOpEntry[] {
    // 取最近 limit 条，再按时间正序返回（append-only 日志可能超过 limit）
    const rows = this.db.prepare(`
      SELECT * FROM (
        SELECT graph_ops.*, rowid AS _rowid
        FROM graph_ops WHERE domain = ?
        ORDER BY ts DESC, rowid DESC LIMIT ?
      ) ORDER BY ts ASC, _rowid ASC
    `).all(domain, limit) as any[];
    return rows.map((r) => ({
      id: r.id,
      domain: r.domain,
      ts: r.ts,
      operation: r.operation,
      target_id: r.target_id,
      before: r.before_json ? JSON.parse(r.before_json) : undefined,
      after: r.after_json ? JSON.parse(r.after_json) : undefined,
      caller_id: r.caller_id ?? undefined,
      trace_id: r.trace_id ?? undefined,
      meta: r.meta_json ? JSON.parse(r.meta_json) : undefined,
    }));
  }

  getAllDomains(): string[] {
    const rows = this.db.prepare(
      "SELECT domain FROM world_meta UNION SELECT domain FROM world_nodes ORDER BY domain"
    ).all() as any[];
    return rows.map((r) => r.domain);
  }

  close(): void {
    this.db.close();
  }

  clear(): void {
    this.db.exec(`
      DELETE FROM world_nodes;
      DELETE FROM world_edges;
      DELETE FROM execution_events;
      DELETE FROM injected_intents;
      DELETE FROM escalations;
      DELETE FROM event_log;
      DELETE FROM graph_snapshots;
      DELETE FROM feedbacks;
      DELETE FROM dead_letter_queue;
      DELETE FROM world_meta;
      DELETE FROM graph_ops;
    `);
  }
}

// --- Schema SQL ---

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS world_nodes (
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
CREATE INDEX IF NOT EXISTS idx_nodes_domain ON world_nodes(domain);
CREATE INDEX IF NOT EXISTS idx_nodes_type ON world_nodes(type);
CREATE INDEX IF NOT EXISTS idx_nodes_status ON world_nodes(status);
CREATE INDEX IF NOT EXISTS idx_nodes_source ON world_nodes(source);
CREATE INDEX IF NOT EXISTS idx_nodes_name ON world_nodes(name);

CREATE TABLE IF NOT EXISTS world_edges (
  id TEXT NOT NULL,
  from_node_id TEXT NOT NULL,
  to_node_id TEXT NOT NULL,
  relation TEXT NOT NULL,
  domain TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (domain, id)
);
CREATE INDEX IF NOT EXISTS idx_edges_domain ON world_edges(domain);

CREATE TABLE IF NOT EXISTS world_meta (
  domain TEXT PRIMARY KEY,
  meta TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS graph_ops (
  id TEXT NOT NULL,
  domain TEXT NOT NULL,
  ts INTEGER NOT NULL,
  operation TEXT NOT NULL,
  target_id TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  caller_id TEXT,
  trace_id TEXT,
  meta_json TEXT DEFAULT '{}',
  PRIMARY KEY (domain, id)
);
CREATE INDEX IF NOT EXISTS idx_graph_ops_domain_ts ON graph_ops(domain, ts);

CREATE TABLE IF NOT EXISTS execution_events (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  type TEXT NOT NULL,
  source_kind TEXT NOT NULL,
  source_id TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  timestamp INTEGER NOT NULL,
  trace_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_domain ON execution_events(domain);
CREATE INDEX IF NOT EXISTS idx_events_timestamp ON execution_events(timestamp);

CREATE TABLE IF NOT EXISTS injected_intents (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  overrides TEXT NOT NULL DEFAULT '{}',
  mode TEXT NOT NULL,
  reason TEXT NOT NULL,
  ttl INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active'
);
CREATE INDEX IF NOT EXISTS idx_intents_domain ON injected_intents(domain);

CREATE TABLE IF NOT EXISTS escalations (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  type TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '{}',
  options TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending',
  deadline INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  decision TEXT
);
CREATE INDEX IF NOT EXISTS idx_escalations_domain ON escalations(domain);
CREATE INDEX IF NOT EXISTS idx_escalations_status ON escalations(status);

CREATE TABLE IF NOT EXISTS event_log (
  event_id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  validation_valid INTEGER NOT NULL DEFAULT 1,
  processing_result TEXT,
  processing_duration_ms INTEGER,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_event_log_domain ON event_log(domain);
CREATE INDEX IF NOT EXISTS idx_event_log_received ON event_log(received_at);

CREATE TABLE IF NOT EXISTS graph_snapshots (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  nodes_json TEXT NOT NULL,
  edges_json TEXT NOT NULL,
  reason TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_snapshots_domain ON graph_snapshots(domain);
CREATE INDEX IF NOT EXISTS idx_snapshots_created ON graph_snapshots(created_at);

CREATE TABLE IF NOT EXISTS feedbacks (
  id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  content TEXT NOT NULL,
  rating INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feedbacks_domain ON feedbacks(domain);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  event_id TEXT NOT NULL,
  event_hash TEXT NOT NULL,
  processed_at INTEGER NOT NULL,
  PRIMARY KEY (event_id, event_hash)
);

CREATE TABLE IF NOT EXISTS dead_letter_queue (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  domain TEXT NOT NULL,
  stage TEXT NOT NULL,
  error_code TEXT NOT NULL,
  message TEXT NOT NULL,
  details TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_dlq_domain ON dead_letter_queue(domain);
CREATE INDEX IF NOT EXISTS idx_dlq_status ON dead_letter_queue(status);
`;
