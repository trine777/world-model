// ============================================================
// Phase 7: Full System Wiring
// 通过 API 层（Hono test client）验证端到端
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../../src/api/server.js";
import type { Hono } from "hono";
import type { WorldManager } from "../../src/api/world_manager.js";
import { EscalationStore } from "../../src/human/escalation_store.js";
import { CrossWorldEdgeStore, CrossWorldConsistencyScanner } from "../../src/multi_world/cross_world.js";
import { SqliteStore } from "../../src/persistence/sqlite_store.js";
import { saveGraphSnapshot, restoreGraphFromLatest } from "../../src/persistence/snapshot_recovery.js";
import type { StructureNode } from "../../src/object_layer/nodes.js";
import { createTestStructureNode } from "../helpers/test_nodes.js";

const now = Date.now();

function makeStructureNode(id: string, domain: string): StructureNode {
  return createTestStructureNode({
    id,
    domain,
    structure_type: "schema",
    schema: {},
  });
}

function json(body: unknown) {
  return {
    method: "POST" as const,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

describe("Phase 7: Full System Wiring (API E2E)", () => {
  let app: Hono;
  let manager: WorldManager;
  let escalationStore: EscalationStore;

  beforeEach(() => {
    const ctx = createApp();
    app = ctx.app;
    manager = ctx.manager;
    escalationStore = ctx.escalationStore;
  });

  it("POST /world → 创建世界", async () => {
    const res = await app.request("/api/v1/world", json({ domain: "wiring_test" }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.domain).toBe("wiring_test");
    expect(body.created_at).toBeGreaterThan(0);
  });

  it("POST /event → 发送事件并验证 200", async () => {
    await app.request("/api/v1/world", json({ domain: "evt_test" }));
    const res = await app.request("/api/v1/event", json({
      id: "e1", domain: "evt_test", type: "flow_started",
      source: { kind: "execution_os", id: "os1" },
      payload: {}, timestamp: Date.now(),
    }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("processed");
    expect(body.behavior_record_ids.length).toBeGreaterThan(0);
  });

  it("GET /world/:domain/state → 查询状态", async () => {
    await app.request("/api/v1/world", json({ domain: "state_test" }));
    const world = manager.get("state_test")!;
    world.graph.addNode(makeStructureNode("sn1", "state_test"));

    const res = await app.request("/api/v1/world/state_test/state");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe("state_test");
    expect(body.node_count).toBe(1);
    expect(body.intent).toBeDefined();
  });

  it("GET /world/:domain/intent → 查询意图张量", async () => {
    await app.request("/api/v1/world", json({ domain: "intent_test" }));
    const res = await app.request("/api/v1/world/intent_test/intent");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe("intent_test");
    expect(typeof body.stability).toBe("number");
  });

  it("POST /intent/inject + POST /reasoning/run + POST /validate", async () => {
    await app.request("/api/v1/world", json({ domain: "combo_test" }));

    // Inject intent
    const injectRes = await app.request("/api/v1/world/combo_test/intent/inject", json({
      overrides: { exploration: 0.8 },
      mode: "nudge",
      reason: "wiring test nudge",
    }));
    expect(injectRes.status).toBe(201);
    const tensor = await injectRes.json();
    expect(tensor.domain).toBe("combo_test");

    // Run reasoning
    const reasonRes = await app.request("/api/v1/world/combo_test/reasoning/run", json({}));
    expect(reasonRes.status).toBe(200);
    const reasonBody = await reasonRes.json();
    expect(reasonBody.report).toBeDefined();
    expect(reasonBody.report.domain).toBe("combo_test");

    // Validate
    const validateRes = await app.request("/api/v1/world/combo_test/validate", json({
      records: [{
        id: "br1", event_id: "e1", domain: "combo_test",
        behavior_type: "interpret", target_objects: [],
        payload: {}, interpretation_path: "rule", timestamp: Date.now(),
      }],
    }));
    expect(validateRes.status).toBe(200);
    const valBody = await validateRes.json();
    expect(valBody.domain).toBe("combo_test");
  });

  it("POST /human/escalation + POST /human/decision", async () => {
    const escRes = await app.request("/api/v1/human/escalation", json({
      domain: "human_test",
      type: "ambiguity",
      context: { question: "which approach?" },
      options: [
        { id: "opt1", label: "Go fast", action: "intent_update" },
        { id: "opt2", label: "Defer", action: "defer" },
      ],
    }));
    expect(escRes.status).toBe(201);
    const esc = await escRes.json();
    expect(esc.id).toBeDefined();
    expect(esc.status).toBe("pending");

    const decRes = await app.request("/api/v1/human/decision", json({
      escalation_id: esc.id,
      option_id: "opt1",
      action: "intent_update",
      decided_by: "test_user",
    }));
    expect(decRes.status).toBe(200);
    const dec = await decRes.json();
    expect(dec.success).toBe(true);
  });

  it("跨世界边: 创建两个世界 + CrossWorldEdge + 一致性扫描", async () => {
    await app.request("/api/v1/world", json({ domain: "world_a" }));
    await app.request("/api/v1/world", json({ domain: "world_b" }));

    const worldA = manager.get("world_a")!;
    const worldB = manager.get("world_b")!;
    worldA.graph.addNode(makeStructureNode("a1", "world_a"));
    worldB.graph.addNode(makeStructureNode("b1", "world_b"));

    const edgeStore = new CrossWorldEdgeStore();
    const edge = edgeStore.add({
      from_domain: "world_a", from_node_id: "a1",
      to_domain: "world_b", to_node_id: "b1",
      relation: "cross_ref",
    });
    expect(edge.id).toContain("cwe-");

    const scanner = new CrossWorldConsistencyScanner(edgeStore, manager);
    const alerts = scanner.scan();
    // Both worlds and nodes exist, so no alerts
    expect(alerts).toHaveLength(0);

    // Remove target node and rescan
    worldB.graph.removeNode("b1");
    const alerts2 = scanner.scan();
    expect(alerts2.length).toBeGreaterThan(0);
    expect(alerts2[0].type).toBe("stale_target");
  });

  it("演化引擎: 版本链完整性检查", async () => {
    await app.request("/api/v1/world", json({ domain: "evo_test" }));
    const world = manager.get("evo_test")!;

    world.graph.addNode(makeStructureNode("v1", "evo_test"));
    world.graph.addNode(makeStructureNode("v2", "evo_test"));
    world.graph.addNode(makeStructureNode("v3", "evo_test"));

    world.graph.addEdge({
      id: "ev1", from_node_id: "v1", to_node_id: "v2",
      relation: "evolves_from", domain: "evo_test", created_at: now,
    });
    world.graph.addEdge({
      id: "ev2", from_node_id: "v2", to_node_id: "v3",
      relation: "evolves_from", domain: "evo_test", created_at: now,
    });

    const chain = world.graph.getVersionChain("v1");
    expect(chain.length).toBeGreaterThanOrEqual(2);

    // Integrity check via evolution engine
    const { EvolutionIntegrityEngine } = await import("../../src/law_layer/evolution_engine.js");
    const engine = new EvolutionIntegrityEngine();
    const result = engine.check(world.graph, "evo_test");
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it.skip("快照恢复: 保存 → 删除世界 → 恢复 → 验证 (DELETE disabled)", async () => {
    await app.request("/api/v1/world", json({ domain: "snap_test" }));
    const world = manager.get("snap_test")!;

    world.graph.addNode(makeStructureNode("sn1", "snap_test"));
    world.graph.addNode(makeStructureNode("sn2", "snap_test"));
    world.graph.addEdge({
      id: "se1", from_node_id: "sn1", to_node_id: "sn2",
      relation: "depends_on", domain: "snap_test", created_at: now,
    });

    const sqlite = new SqliteStore();
    saveGraphSnapshot(sqlite, world.graph, "snap_test", "before_delete");

    // Delete world
    const delRes = await app.request("/api/v1/world/snap_test", { method: "DELETE" });
    expect(delRes.status).toBe(200);
    expect(manager.has("snap_test")).toBe(false);

    // Recreate and restore
    await app.request("/api/v1/world", json({ domain: "snap_test" }));
    const restored = manager.get("snap_test")!;
    const result = restoreGraphFromLatest(sqlite, restored.graph, "snap_test");
    expect(result).toBeDefined();
    expect(result!.nodes_restored).toBe(2);
    expect(result!.edges_restored).toBe(1);

    // Verify state via API
    const stateRes = await app.request("/api/v1/world/snap_test/state");
    const state = await stateRes.json();
    expect(state.node_count).toBe(2);
    expect(state.edge_count).toBe(1);
  });
});
