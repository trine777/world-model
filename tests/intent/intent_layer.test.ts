// ============================================================
// Phase 3 Tests: Intent Layer
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import type { StructureNode } from "../../src/object_layer/nodes.js";
import { StatisticsCollector } from "../../src/object_layer/statistics.js";
import { ReasoningEngine } from "../../src/reasoning_layer/reasoning_engine.js";
import { AutonomousIntentEngine, DefaultStrategy, ExplorationFirstStrategy } from "../../src/intent/autonomous_engine.js";
import { InjectedIntentStore } from "../../src/intent/injected_store.js";
import { IntentBlender } from "../../src/intent/blender.js";
import { IntentEngine } from "../../src/intent/intent_engine.js";
import { createEmptyTensor, type SummarySignals } from "../../src/intent/types.js";
import { createTestStructureNode } from "../helpers/test_nodes.js";

const DOMAIN = "test_world";
const now = Date.now();

const defaultSignals: SummarySignals = {
  completeness_signal: 0.7,
  exploration_space: 0.4,
  expansion_potential: 0.2,
  evolution_pressure: 0.3,
};

// --- INT-001: IntentTensor ---

describe("IntentTensor", () => {
  it("creates empty tensor with defaults", () => {
    const tensor = createEmptyTensor(DOMAIN);
    expect(tensor.domain).toBe(DOMAIN);
    expect(tensor.source).toBe("autonomous");
    expect(tensor.stability).toBe(0.5);
    expect(tensor.alpha).toBe(0.5);
  });
});

// --- INT-002: Autonomous Intent Engine ---

describe("AutonomousIntentEngine", () => {
  it("computes intent from summary signals with DefaultStrategy", () => {
    const engine = new AutonomousIntentEngine(new DefaultStrategy());
    const tensor = engine.compute(DOMAIN, defaultSignals);

    expect(tensor.domain).toBe(DOMAIN);
    expect(tensor.source).toBe("autonomous");
    expect(tensor.completeness).toBeCloseTo(0.7, 1);
    expect(tensor.exploration).toBeCloseTo(0.4, 1);
    expect(tensor.stability).toBeCloseTo(0.7, 1); // 1 - 0.3
    expect(tensor.confidence).toBeGreaterThan(0);
    expect(tensor.confidence).toBeLessThanOrEqual(1);
  });

  it("ExplorationFirstStrategy boosts exploration", () => {
    const engine = new AutonomousIntentEngine(new ExplorationFirstStrategy());
    const tensor = engine.compute(DOMAIN, defaultSignals);

    const defaultEngine = new AutonomousIntentEngine(new DefaultStrategy());
    const defaultTensor = defaultEngine.compute(DOMAIN, defaultSignals);

    expect(tensor.exploration).toBeGreaterThan(defaultTensor.exploration);
  });

  it("allows strategy swap at runtime", () => {
    const engine = new AutonomousIntentEngine();
    expect(engine.getStrategy().name).toBe("default");

    engine.setStrategy(new ExplorationFirstStrategy());
    expect(engine.getStrategy().name).toBe("exploration_first");
  });
});

// --- INT-003/004/005: Injected Intent Store ---

describe("InjectedIntentStore", () => {
  let store: InjectedIntentStore;

  beforeEach(() => {
    store = new InjectedIntentStore();
  });

  it("INT-003: injects and retrieves intent", () => {
    const intent = store.inject({
      domain: DOMAIN,
      overrides: { exploration: 0.9 },
      mode: "override",
      reason: "test",
    });

    expect(intent.id).toBeDefined();
    expect(intent.status).toBe("active");
    expect(intent.mode).toBe("override");

    const retrieved = store.get(intent.id);
    expect(retrieved).toBeDefined();
    expect(retrieved!.overrides.exploration).toBe(0.9);
  });

  it("INT-003: lists active by domain", () => {
    store.inject({ domain: DOMAIN, overrides: { stability: 0.8 }, mode: "override", reason: "a" });
    store.inject({ domain: DOMAIN, overrides: { exploration: 0.9 }, mode: "nudge", reason: "b" });
    store.inject({ domain: "other", overrides: { stability: 0.1 }, mode: "override", reason: "c" });

    const active = store.getActiveByDomain(DOMAIN);
    expect(active.length).toBe(2);
  });

  it("INT-004: computes decay factor", () => {
    const intent = store.inject({
      domain: DOMAIN,
      overrides: { stability: 0.8 },
      mode: "override",
      reason: "test",
      ttl: 3600,
    });

    const decay = store.computeDecayFactor(intent);
    // Just created, should be close to 1
    expect(decay).toBeGreaterThan(0.9);
    expect(decay).toBeLessThanOrEqual(1);
  });

  it("INT-004: permanent lock has decay = 1", () => {
    const intent = store.inject({
      domain: DOMAIN,
      overrides: { stability: 0.8 },
      mode: "lock",
      reason: "strategic",
      ttl: 0,
    });

    expect(store.computeDecayFactor(intent)).toBe(1);
  });

  it("INT-005: unlock releases lock", () => {
    const intent = store.inject({
      domain: DOMAIN,
      overrides: { stability: 0.8 },
      mode: "lock",
      reason: "strategic",
      ttl: 0,
    });

    expect(store.unlock(intent.id)).toBe(true);
    expect(store.get(intent.id)!.status).toBe("unlocked");
  });

  it("INT-005: resolveOverrides merges correctly", () => {
    store.inject({ domain: DOMAIN, overrides: { stability: 0.9 }, mode: "override", reason: "a" });
    store.inject({ domain: DOMAIN, overrides: { exploration: 0.8 }, mode: "nudge", reason: "b" });

    const { overrides, hasLock } = store.resolveOverrides(DOMAIN);
    expect(hasLock).toBe(false);
    expect(overrides.stability).toBeDefined();
    expect(overrides.exploration).toBeDefined();
  });

  it("INT-005: lock takes priority", () => {
    store.inject({ domain: DOMAIN, overrides: { stability: 0.2 }, mode: "override", reason: "a" });
    store.inject({ domain: DOMAIN, overrides: { stability: 0.9 }, mode: "lock", reason: "b", ttl: 0 });

    const { overrides, hasLock } = store.resolveOverrides(DOMAIN);
    expect(hasLock).toBe(true);
    expect(overrides.stability).toBe(0.9);
  });

  // ── PR#6 回归：nudge 锚点用 autonomousAnchor 真值 ──
  it("★ nudge 用 autonomousAnchor 当 current · stability=1 时能真正推动", () => {
    // 不传 anchor 时：current 退回 0.5 default · nudge(0.5) → 推动 = 0
    store.inject({ domain: DOMAIN, overrides: { stability: 0.5 }, mode: "nudge", reason: "no-anchor" });
    const r1 = store.resolveOverrides(DOMAIN);
    expect(r1.overrides.stability).toBe(0.5); // 0.5 + (0.5 - 0.5) * 0.3 = 0.5

    // 传 anchor 时：current = autonomous 真值 1.0 · nudge(0.5) 真正推动
    const r2 = store.resolveOverrides(DOMAIN, {
      stability: 1.0,
      exploration: 0.3,
      completeness: 0.5,
      coherence: 0.5,
      expression: 0.5,
      expansion: 0.5,
      importance: 0.5,
    });
    // 1.0 + (0.5 - 1.0) * 0.3 * decay(≈1) ≈ 0.85
    expect(r2.overrides.stability).toBeDefined();
    expect(r2.overrides.stability!).toBeLessThan(1.0);
    expect(r2.overrides.stability!).toBeGreaterThan(0.5);
  });

  it("anchor 仅对 nudge 起作用 · 不影响 override / lock", () => {
    store.inject({ domain: DOMAIN, overrides: { stability: 0.3 }, mode: "override", reason: "x" });
    const r = store.resolveOverrides(DOMAIN, {
      stability: 1.0,
      exploration: 0.5, completeness: 0.5, coherence: 0.5,
      expression: 0.5, expansion: 0.5, importance: 0.5,
    });
    // override 模式 anchor 应该被忽略
    expect(r.overrides.stability).toBe(0.3); // override 直接生效 · decay≈1
  });
});

// --- INT-006/007: Blender ---

describe("IntentBlender", () => {
  let store: InjectedIntentStore;
  let blender: IntentBlender;

  beforeEach(() => {
    store = new InjectedIntentStore();
    blender = new IntentBlender({ injectedStore: store });
  });

  it("INT-007: returns autonomous when no injections", () => {
    const auto = createEmptyTensor(DOMAIN);
    auto.stability = 0.8;
    auto.source = "autonomous";

    const result = blender.blend(auto);
    expect(result.source).toBe("autonomous");
    expect(result.stability).toBe(0.8);
  });

  it("INT-007: lock skips blending", () => {
    store.inject({
      domain: DOMAIN,
      overrides: { stability: 0.1 },
      mode: "lock",
      reason: "strategic",
      ttl: 0,
    });

    const auto = createEmptyTensor(DOMAIN);
    auto.stability = 0.9;

    const result = blender.blend(auto);
    expect(result.source).toBe("injected");
    expect(result.stability).toBe(0.1);
    expect(result.alpha).toBe(0);
  });

  it("INT-006: blends with α in [0.1, 0.95]", () => {
    store.inject({
      domain: DOMAIN,
      overrides: { exploration: 0.9 },
      mode: "override",
      reason: "test",
    });

    const auto = createEmptyTensor(DOMAIN);
    auto.exploration = 0.2;

    const result = blender.blend(auto);
    expect(result.source).toBe("blended");
    expect(result.alpha).toBeGreaterThanOrEqual(0.1);
    expect(result.alpha).toBeLessThanOrEqual(0.95);
    // Blended exploration should be between auto and injected
    expect(result.exploration).toBeGreaterThan(0.2);
    expect(result.exploration).toBeLessThan(0.9);
  });
});

// --- INT-009: Intent Engine ---

describe("IntentEngine", () => {
  let graph: WorldGraph;
  let stats: StatisticsCollector;
  let engine: IntentEngine;

  beforeEach(() => {
    graph = new WorldGraph();
    stats = new StatisticsCollector();
    graph.addNode(createTestStructureNode({
      id: "s1", domain: DOMAIN,
      created_at: now - 86400000, updated_at: now,
      structure_type: "schema",
    }));
    engine = new IntentEngine({ graph, stats });
  });

  it("INT-009: recompute produces blended tensor", () => {
    const tensor = engine.recompute(DOMAIN);
    expect(tensor.domain).toBe(DOMAIN);
    expect(tensor.computed_at).toBeGreaterThan(0);
    expect(tensor.confidence).toBeGreaterThanOrEqual(0);
  });

  it("INT-009: getCurrentIntent returns last computed", () => {
    engine.recompute(DOMAIN);
    const current = engine.getCurrentIntent(DOMAIN);
    expect(current.domain).toBe(DOMAIN);
  });

  it("INT-009: inject triggers recompute", () => {
    const tensor = engine.inject({
      domain: DOMAIN,
      overrides: { exploration: 0.95 },
      mode: "override",
      reason: "test",
    });

    expect(tensor.domain).toBe(DOMAIN);
    // Should reflect injection
    expect(tensor.exploration).toBeGreaterThan(0.5);
  });

  it("INT-009: integrates with reasoning engine", () => {
    const reasoning = new ReasoningEngine({ graph, stats });
    const engineWithReasoning = new IntentEngine({ graph, stats, reasoningEngine: reasoning });

    const tensor = engineWithReasoning.recompute(DOMAIN);
    expect(tensor.domain).toBe(DOMAIN);
    expect(tensor.computed_at).toBeGreaterThan(0);
  });
});
