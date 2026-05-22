// ============================================================
// INT-009: Intent Engine — 主编排器
// INT-008: IntentSnapshot 持久化到对象层
// 集成到主循环: State Update 后触发意图重计算
// 协调 AutonomousEngine + InjectedStore + Blender
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { IntentSnapshotNode } from "../object_layer/nodes.js";
import type { StatisticsCollector } from "../object_layer/statistics.js";
import type { ReasoningEngine } from "../reasoning_layer/reasoning_engine.js";
import type { SummarySignals } from "../reasoning_layer/types.js";
import { AutonomousIntentEngine, DefaultStrategy } from "./autonomous_engine.js";
import { InjectedIntentStore } from "./injected_store.js";
import { IntentBlender } from "./blender.js";
import { CLanguageGenerator } from "../clanguage/generator.js";
import {
  type IntentTensor,
  type IntentStrategy,
  type InjectionMode,
  type IntentDimensions,
  INTENT_DIMENSION_KEYS,
  createEmptyTensor,
} from "./types.js";

export interface IntentEngineOptions {
  graph: WorldGraph;
  stats: StatisticsCollector;
  reasoningEngine?: ReasoningEngine;
  strategy?: IntentStrategy;
  snapshotInterval?: number; // ms between periodic snapshots, 0 = disabled
  snapshotOnMajorChange?: boolean; // snapshot when dimensions shift > threshold
  majorChangeThreshold?: number; // dimension delta to trigger snapshot (default 0.2)
}

export class IntentEngine {
  private readonly autonomousEngine: AutonomousIntentEngine;
  private readonly injectedStore: InjectedIntentStore;
  private readonly blender: IntentBlender;
  private readonly graph: WorldGraph;
  private readonly stats: StatisticsCollector;
  private readonly reasoningEngine?: ReasoningEngine;

  // INT-008: Snapshot config
  private readonly snapshotInterval: number;
  private readonly snapshotOnMajorChange: boolean;
  private readonly majorChangeThreshold: number;
  private lastSnapshotAt = new Map<string, number>();
  private snapshotCounter = 0;

  // Current blended tensor per domain
  private current = new Map<string, IntentTensor>();

  // 能力 #3：C-Language 入主链
  private readonly cGen = new CLanguageGenerator();

  constructor(options: IntentEngineOptions) {
    this.graph = options.graph;
    this.stats = options.stats;
    this.reasoningEngine = options.reasoningEngine;
    this.snapshotInterval = options.snapshotInterval ?? 0;
    this.snapshotOnMajorChange = options.snapshotOnMajorChange ?? true;
    this.majorChangeThreshold = options.majorChangeThreshold ?? 0.2;
    this.autonomousEngine = new AutonomousIntentEngine(
      options.strategy ?? new DefaultStrategy()
    );
    this.injectedStore = new InjectedIntentStore();
    this.blender = new IntentBlender({
      injectedStore: this.injectedStore,
      graph: options.graph,
      stats: options.stats,
    });
  }

  // INT-009: 主循环 hook — State Update 后调用
  recompute(domain: string): IntentTensor {
    const previous = this.current.get(domain);

    // Get latest reasoning signals
    let signals: SummarySignals;
    if (this.reasoningEngine) {
      const report = this.reasoningEngine.runIncremental(domain);
      signals = report.summary_signals;
    } else {
      signals = {
        completeness_signal: 0.5,
        exploration_space: 0.5,
        expansion_potential: 0,
        evolution_pressure: 0,
      };
    }

    // Compute autonomous intent
    const autonomous = this.autonomousEngine.compute(
      domain, signals, this.graph, this.stats
    );

    // Blend with injected
    const blended = this.blender.blend(autonomous);

    // 能力 #3：填 c_summary（C-Language 入主链）
    blended.c_summary = this.cGen.fromIntentTensor(blended);

    this.current.set(domain, blended);

    // INT-008: Check snapshot triggers
    this.maybeSnapshot(domain, blended, previous, "recompute");

    return blended;
  }

  getCurrentIntent(domain: string): IntentTensor {
    return this.current.get(domain) ?? createEmptyTensor(domain);
  }

  // Inject intent (delegates to store)
  inject(params: {
    domain: string;
    overrides: Partial<IntentDimensions>;
    mode: InjectionMode;
    reason: string;
    ttl?: number;
  }): IntentTensor {
    this.injectedStore.inject(params);
    const tensor = this.recompute(params.domain);
    // Always snapshot on injection
    this.writeSnapshot(params.domain, tensor, `injection:${params.mode}`);
    return tensor;
  }

  unlockInjection(id: string): boolean {
    return this.injectedStore.unlock(id);
  }

  getInjectedStore(): InjectedIntentStore {
    return this.injectedStore;
  }

  setStrategy(strategy: IntentStrategy): void {
    this.autonomousEngine.setStrategy(strategy);
  }

  // INT-008: Force a snapshot (for external triggers)
  forceSnapshot(domain: string, reason: string): IntentSnapshotNode | null {
    const tensor = this.current.get(domain);
    if (!tensor) return null;
    return this.writeSnapshot(domain, tensor, reason);
  }

  getSnapshotCount(): number {
    return this.snapshotCounter;
  }

  // INT-008: Check if snapshot should be taken
  private maybeSnapshot(
    domain: string,
    current: IntentTensor,
    previous: IntentTensor | undefined,
    trigger: string
  ): void {
    // Periodic snapshot
    if (this.snapshotInterval > 0) {
      const lastAt = this.lastSnapshotAt.get(domain) ?? 0;
      if (Date.now() - lastAt >= this.snapshotInterval) {
        this.writeSnapshot(domain, current, `periodic:${trigger}`);
        return;
      }
    }

    // Major change snapshot
    if (this.snapshotOnMajorChange && previous) {
      const maxDelta = this.computeMaxDelta(current, previous);
      if (maxDelta >= this.majorChangeThreshold) {
        this.writeSnapshot(domain, current, `major_change:delta=${maxDelta.toFixed(3)}`);
      }
    }
  }

  private computeMaxDelta(a: IntentTensor, b: IntentTensor): number {
    let max = 0;
    for (const key of INTENT_DIMENSION_KEYS) {
      max = Math.max(max, Math.abs(a[key] - b[key]));
    }
    return max;
  }

  private writeSnapshot(domain: string, tensor: IntentTensor, reason: string): IntentSnapshotNode {
    const now = Date.now();
    const snapId = `intent_snap_${domain}_${++this.snapshotCounter}`;
    const node: IntentSnapshotNode = {
      id: snapId,
      type: "intent_snapshot",
      name: `Intent snapshot #${this.snapshotCounter}`,
      short_label: `snap_${this.snapshotCounter}`,
      description: reason,
      status: "active",
      version: "1.0",
      domain,
      created_at: now,
      updated_at: now,
      meta: {},
      source: tensor.source,
      confidence: tensor.confidence,
      stability: tensor.stability,
      exploration: tensor.exploration,
      completeness: tensor.completeness,
      coherence: tensor.coherence,
      expression: tensor.expression,
      expansion: tensor.expansion,
      importance: tensor.importance,
      alpha: tensor.alpha,
      computed_at: tensor.computed_at,
      snapshot_reason: reason,
    };
    this.graph.addNode(node);
    this.lastSnapshotAt.set(domain, now);
    return node;
  }
}
