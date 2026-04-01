// ============================================================
// Phase 6c Tests: Production Hardening
// BHV-010, BHV-011, HUM-004, INF-004, INF-005
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { Logger, createTestLogger, createSilentLogger } from "../../src/shared/logger.js";
import { BackpressureGuard } from "../../src/runtime/backpressure.js";
import { EscalationStore } from "../../src/human/escalation_store.js";
import { SqliteStore } from "../../src/persistence/sqlite_store.js";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { saveGraphSnapshot, restoreGraphFromLatest, restoreGraphFromSnapshot } from "../../src/persistence/snapshot_recovery.js";
import type { StructureNode } from "../../src/object_layer/nodes.js";
import type { EventLogEntry } from "../../src/event_system/event_log.js";

const now = Date.now();

function makeNode(id: string, domain: string): StructureNode {
  return {
    id, type: "structure", version: "1.0", domain,
    created_at: now, updated_at: now, meta: {},
    structure_type: "schema", schema: {},
  };
}

function makeEventLogEntry(eventId: string, domain: string, valid = true): EventLogEntry {
  return {
    event: {
      id: eventId, domain, type: "test",
      source: { kind: "execution_os", id: "t1" },
      payload: {}, timestamp: now,
    },
    received_at: now,
    validation_result: { valid, error: valid ? undefined : { code: "INVALID_FORMAT", message: "bad" } },
    processing_result: valid ? { behavior_record_ids: ["br1"], intent_updated: false, law_violations: [] } : undefined,
    processing_duration_ms: 12,
  };
}

// --- INF-005: Structured Logging ---

describe("INF-005: Structured Logger", () => {
  it("logs at correct levels", () => {
    const { logger, entries } = createTestLogger();
    logger.debug("d");
    logger.info("i");
    logger.warn("w");
    logger.error("e");
    expect(entries).toHaveLength(4);
    expect(entries.map((e) => e.level)).toEqual(["debug", "info", "warn", "error"]);
  });

  it("filters below minimum level", () => {
    const entries: any[] = [];
    const logger = new Logger({ level: "warn", sink: (e) => entries.push(e) });
    logger.debug("no");
    logger.info("no");
    logger.warn("yes");
    logger.error("yes");
    expect(entries).toHaveLength(2);
  });

  it("creates child logger with merged context", () => {
    const { logger, entries } = createTestLogger();
    const child = logger.child({ domain: "w1" });
    child.info("hello", { extra: true });
    expect(entries[0].context).toEqual({ domain: "w1", extra: true });
  });

  it("silent logger produces no output", () => {
    const silent = createSilentLogger();
    // Should not throw
    silent.debug("x");
    silent.info("x");
    silent.warn("x");
  });
});

// --- BHV-011: Backpressure Guard ---

describe("BHV-011: BackpressureGuard", () => {
  it("accepts when under limit", () => {
    const guard = new BackpressureGuard({ maxQueueDepth: 3 });
    expect(guard.canAccept()).toBe(true);
    guard.acquire();
    guard.acquire();
    expect(guard.canAccept()).toBe(true);
    expect(guard.depth()).toBe(2);
  });

  it("rejects when at limit", () => {
    const guard = new BackpressureGuard({ maxQueueDepth: 2 });
    guard.acquire();
    guard.acquire();
    expect(guard.canAccept()).toBe(false);
  });

  it("accepts again after release", () => {
    const guard = new BackpressureGuard({ maxQueueDepth: 1 });
    guard.acquire();
    expect(guard.canAccept()).toBe(false);
    guard.release();
    expect(guard.canAccept()).toBe(true);
  });

  it("release does not go below zero", () => {
    const guard = new BackpressureGuard();
    guard.release();
    guard.release();
    expect(guard.depth()).toBe(0);
  });

  it("reports limit", () => {
    const guard = new BackpressureGuard({ maxQueueDepth: 50 });
    expect(guard.limit()).toBe(50);
  });
});

// --- HUM-004: Timeout Fallback ---

describe("HUM-004: Timeout Fallback", () => {
  let store: EscalationStore;

  beforeEach(() => { store = new EscalationStore(); });

  it("auto-selects defer option on timeout", () => {
    const esc = store.create({
      domain: "w1", type: "ambiguity",
      context: { question: "which approach?" },
      options: [
        { id: "opt1", label: "Go fast", action: "intent_update" },
        { id: "opt2", label: "Defer", action: "defer" },
      ],
      deadline_ms: 0, // immediate timeout
    });
    const fetched = store.get(esc.id)!;
    expect(fetched.status).toBe("timeout");
    expect(fetched.decision).toBeDefined();
    expect(fetched.decision!.option_id).toBe("opt2"); // defer preferred
    expect(fetched.decision!.decided_by).toBe("system:timeout_fallback");
  });

  it("falls back to rollback when no defer option", () => {
    const esc = store.create({
      domain: "w1", type: "value_conflict",
      context: {},
      options: [
        { id: "opt1", label: "Apply", action: "intent_update" },
        { id: "opt2", label: "Rollback", action: "rollback" },
      ],
      deadline_ms: 0,
    });
    const fetched = store.get(esc.id)!;
    expect(fetched.decision!.option_id).toBe("opt2"); // rollback
  });

  it("falls back to first option when no defer/rollback", () => {
    const esc = store.create({
      domain: "w1", type: "low_confidence",
      context: {},
      options: [
        { id: "opt1", label: "Do A", action: "intent_update" },
        { id: "opt2", label: "Do B", action: "task_directive" },
      ],
      deadline_ms: 0,
    });
    const fetched = store.get(esc.id)!;
    expect(fetched.decision!.option_id).toBe("opt1"); // first
  });

  it("sweepTimeouts returns newly timed-out escalations", () => {
    store.create({
      domain: "w1", type: "ambiguity", context: {},
      options: [{ id: "o1", label: "Defer", action: "defer" }],
      deadline_ms: 0,
    });
    store.create({
      domain: "w1", type: "ambiguity", context: {},
      options: [{ id: "o2", label: "Go", action: "intent_update" }],
      deadline_ms: 999999999, // far future, won't timeout
    });
    const swept = store.sweepTimeouts();
    expect(swept).toHaveLength(1);
    expect(swept[0].status).toBe("timeout");
  });
});

// --- BHV-010: Event Log Persistence ---

describe("BHV-010: Event Log Persistence", () => {
  let db: SqliteStore;

  beforeEach(() => { db = new SqliteStore(); });

  it("saves and retrieves event log entries", () => {
    const entry = makeEventLogEntry("evt-1", "w1");
    db.saveEventLogEntry(entry);
    const results = db.getEventLogByDomain("w1");
    expect(results).toHaveLength(1);
    expect(results[0].event.id).toBe("evt-1");
    expect(results[0].processing_duration_ms).toBe(12);
  });

  it("counts event log entries by domain", () => {
    db.saveEventLogEntry(makeEventLogEntry("e1", "w1"));
    db.saveEventLogEntry(makeEventLogEntry("e2", "w1"));
    db.saveEventLogEntry(makeEventLogEntry("e3", "w2"));
    expect(db.getEventLogCount("w1")).toBe(2);
    expect(db.getEventLogCount("w2")).toBe(1);
    expect(db.getEventLogCount("w3")).toBe(0);
  });

  it("respects limit and offset", () => {
    for (let i = 0; i < 5; i++) {
      db.saveEventLogEntry(makeEventLogEntry(`e${i}`, "w1"));
    }
    expect(db.getEventLogByDomain("w1", 2)).toHaveLength(2);
    expect(db.getEventLogByDomain("w1", 100, 3)).toHaveLength(2);
  });
});

// --- INF-004: Graph Snapshot Recovery ---

describe("INF-004: Graph Snapshot Recovery", () => {
  let db: SqliteStore;
  let graph: WorldGraph;
  const DOMAIN = "snap_world";

  beforeEach(() => {
    db = new SqliteStore();
    graph = new WorldGraph();
  });

  it("saves and restores graph snapshot", () => {
    graph.addNode(makeNode("n1", DOMAIN));
    graph.addNode(makeNode("n2", DOMAIN));
    graph.addEdge({
      id: "e1", from_node_id: "n1", to_node_id: "n2",
      relation: "depends_on", domain: DOMAIN, created_at: now,
    });

    const snapId = saveGraphSnapshot(db, graph, DOMAIN, "before_migration");
    expect(snapId).toContain("snap-");

    // Create a fresh graph and restore
    const freshGraph = new WorldGraph();
    const result = restoreGraphFromLatest(db, freshGraph, DOMAIN);
    expect(result).toBeDefined();
    expect(result!.nodes_restored).toBe(2);
    expect(result!.edges_restored).toBe(1);
    expect(result!.reason).toBe("before_migration");
  });

  it("returns undefined when no snapshot exists", () => {
    const result = restoreGraphFromLatest(db, graph, "nonexistent");
    expect(result).toBeUndefined();
  });

  it("restores from specific snapshot ID", () => {
    graph.addNode(makeNode("n1", DOMAIN));
    const id1 = saveGraphSnapshot(db, graph, DOMAIN, "v1");

    graph.addNode(makeNode("n2", DOMAIN));
    saveGraphSnapshot(db, graph, DOMAIN, "v2");

    // Restore from first snapshot (only n1)
    const freshGraph = new WorldGraph();
    const result = restoreGraphFromSnapshot(db, freshGraph, id1);
    expect(result).toBeDefined();
    expect(result!.nodes_restored).toBe(1);
  });

  it("lists available snapshots", () => {
    graph.addNode(makeNode("n1", DOMAIN));
    saveGraphSnapshot(db, graph, DOMAIN, "snap1");
    saveGraphSnapshot(db, graph, DOMAIN, "snap2");

    const list = db.listGraphSnapshots(DOMAIN);
    expect(list).toHaveLength(2);
    const reasons = list.map((s) => s.reason).sort();
    expect(reasons).toEqual(["snap1", "snap2"]);
  });

  it("clear removes snapshots", () => {
    graph.addNode(makeNode("n1", DOMAIN));
    saveGraphSnapshot(db, graph, DOMAIN, "test");
    db.clear();
    expect(db.listGraphSnapshots(DOMAIN)).toHaveLength(0);
  });
});
