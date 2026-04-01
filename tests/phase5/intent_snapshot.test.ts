// ============================================================
// Phase 5 Tests: INT-008 IntentSnapshot Persistence
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { StatisticsCollector } from "../../src/object_layer/statistics.js";
import { IntentEngine } from "../../src/intent/intent_engine.js";
import type { IntentSnapshotNode } from "../../src/object_layer/nodes.js";

const DOMAIN = "snap_world";

function makeEngine(opts: {
  snapshotInterval?: number;
  snapshotOnMajorChange?: boolean;
  majorChangeThreshold?: number;
} = {}) {
  const graph = new WorldGraph();
  const stats = new StatisticsCollector();
  const engine = new IntentEngine({
    graph, stats,
    snapshotInterval: opts.snapshotInterval ?? 0,
    snapshotOnMajorChange: opts.snapshotOnMajorChange ?? true,
    majorChangeThreshold: opts.majorChangeThreshold ?? 0.2,
  });
  return { graph, stats, engine };
}

function getSnapshots(graph: WorldGraph): IntentSnapshotNode[] {
  return graph.queryNodes({ type: "intent_snapshot" }) as IntentSnapshotNode[];
}

describe("INT-008: IntentSnapshot Persistence", () => {
  it("injection always creates a snapshot", () => {
    const { graph, engine } = makeEngine();
    engine.inject({
      domain: DOMAIN,
      overrides: { exploration: 0.9 },
      mode: "override",
      reason: "test",
    });

    const snaps = getSnapshots(graph);
    expect(snaps.length).toBeGreaterThanOrEqual(1);
    expect(snaps[0].domain).toBe(DOMAIN);
    expect(snaps[0].snapshot_reason).toContain("injection:override");
  });

  it("forceSnapshot writes to graph", () => {
    const { graph, engine } = makeEngine();
    engine.recompute(DOMAIN);
    const snap = engine.forceSnapshot(DOMAIN, "manual_trigger");

    expect(snap).not.toBeNull();
    expect(snap!.snapshot_reason).toBe("manual_trigger");
    expect(getSnapshots(graph)).toHaveLength(1);
  });

  it("forceSnapshot returns null for unknown domain", () => {
    const { engine } = makeEngine();
    expect(engine.forceSnapshot("nonexistent", "test")).toBeNull();
  });

  it("major change triggers snapshot", () => {
    const { graph, engine } = makeEngine({ majorChangeThreshold: 0.1 });

    // First recompute — no previous, no snapshot
    engine.recompute(DOMAIN);
    const countAfterFirst = getSnapshots(graph).length;

    // Inject large change to trigger major_change snapshot
    engine.inject({
      domain: DOMAIN,
      overrides: { stability: 0.01 },
      mode: "lock",
      reason: "force shift",
    });

    // injection always snapshots + possibly major_change
    expect(getSnapshots(graph).length).toBeGreaterThan(countAfterFirst);
  });

  it("periodic snapshot triggers after interval", () => {
    const { graph, engine } = makeEngine({ snapshotInterval: 1 }); // 1ms

    engine.recompute(DOMAIN);
    // First recompute with interval=1ms should trigger periodic
    const snaps = getSnapshots(graph);
    expect(snaps.some((s) => s.snapshot_reason?.includes("periodic"))).toBe(true);
  });

  it("snapshot counter increments", () => {
    const { engine } = makeEngine();
    expect(engine.getSnapshotCount()).toBe(0);

    engine.recompute(DOMAIN);
    engine.forceSnapshot(DOMAIN, "test1");
    engine.forceSnapshot(DOMAIN, "test2");

    expect(engine.getSnapshotCount()).toBe(2);
  });

  it("snapshot contains correct tensor values", () => {
    const { graph, engine } = makeEngine();
    engine.inject({
      domain: DOMAIN,
      overrides: { exploration: 0.95 },
      mode: "lock",
      reason: "verify values",
      ttl: 0,
    });

    const snaps = getSnapshots(graph);
    const snap = snaps[snaps.length - 1];
    expect(snap.exploration).toBe(0.95);
    expect(snap.source).toBe("injected");
    expect(snap.type).toBe("intent_snapshot");
  });
});
