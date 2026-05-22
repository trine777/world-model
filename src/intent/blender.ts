// ============================================================
// INT-006: Intent Blender — 动态 α 计算
// 综合公式: 0.4*node_maturity + 0.3*age + 0.3*usage
// α ∈ [0.1, 0.95], 单次 Δα ≤ 0.1
// INT-007: 融合流程 — lock 跳过融合, override/nudge 参与
// ============================================================

import type { StatisticsCollector } from "../object_layer/statistics.js";
import type { WorldGraph } from "../object_layer/world_graph.js";
import type { InjectedIntentStore } from "./injected_store.js";
import {
  type IntentDimensions,
  type IntentTensor,
  INTENT_DIMENSION_KEYS,
  clampDimension,
} from "./types.js";

export interface BlenderOptions {
  injectedStore: InjectedIntentStore;
  graph?: WorldGraph;
  stats?: StatisticsCollector;
}

export class IntentBlender {
  private readonly injectedStore: InjectedIntentStore;
  private readonly graph?: WorldGraph;
  private readonly stats?: StatisticsCollector;

  // Track previous α per domain for rate limiting
  private previousAlpha = new Map<string, number>();

  constructor(options: BlenderOptions) {
    this.injectedStore = options.injectedStore;
    this.graph = options.graph;
    this.stats = options.stats;
  }

  // INT-007: 融合流程
  blend(autonomous: IntentTensor): IntentTensor {
    const domain = autonomous.domain;
    // ★ 传 autonomous 当 nudge 的 current 锚点（修：stability=1 时也能 nudge 回来）
    const { overrides, hasLock } = this.injectedStore.resolveOverrides(domain, autonomous);

    // Lock mode: skip blending, use injected directly
    if (hasLock) {
      const locked: IntentTensor = {
        ...autonomous,
        source: "injected",
        alpha: 0,
      };
      for (const key of INTENT_DIMENSION_KEYS) {
        if (overrides[key] !== undefined) {
          locked[key] = clampDimension(overrides[key]!);
        }
      }
      locked.computed_at = Date.now();
      return locked;
    }

    // No injected overrides: return autonomous as-is
    const hasOverrides = Object.keys(overrides).length > 0;
    if (!hasOverrides) {
      return { ...autonomous, source: "autonomous", computed_at: Date.now() };
    }

    // INT-006: compute α
    const alpha = this.computeAlpha(domain, autonomous);

    // Blend: blended = α * autonomous + (1-α) * injected
    const blended: IntentTensor = {
      ...autonomous,
      source: "blended",
      alpha,
      computed_at: Date.now(),
    };

    for (const key of INTENT_DIMENSION_KEYS) {
      const autoVal = autonomous[key];
      const injVal = overrides[key];
      if (injVal !== undefined) {
        blended[key] = clampDimension(alpha * autoVal + (1 - alpha) * injVal);
      }
    }

    // Confidence: weighted average
    blended.confidence = clampDimension(
      alpha * autonomous.confidence + (1 - alpha) * 0.8
    );

    return blended;
  }

  // INT-006: 动态 α 计算
  // 0.4 * node_maturity + 0.3 * age_factor + 0.3 * usage_factor
  private computeAlpha(domain: string, autonomous: IntentTensor): number {
    let nodeMaturity = 0.5;
    let ageFactor = 0.5;
    let usageFactor = 0.5;

    if (this.graph && this.stats) {
      const worldStats = this.stats.collectFromGraph(this.graph);
      const domainNodes = this.graph.queryNodes({ domain });

      // Node maturity: more nodes = more mature
      nodeMaturity = Math.min(1, domainNodes.length / 100);

      // Age: average node age
      let totalAge = 0;
      for (const node of domainNodes) {
        totalAge += Date.now() - node.created_at;
      }
      const avgAgeDays = domainNodes.length > 0
        ? totalAge / domainNodes.length / (1000 * 60 * 60 * 24)
        : 0;
      ageFactor = Math.min(1, avgAgeDays / 90);

      // Usage: average access count
      let totalUsage = 0;
      let usageCount = 0;
      for (const node of domainNodes) {
        const usage = this.stats.getUsage(node.id);
        if (usage) {
          totalUsage += usage.access_count;
          usageCount++;
        }
      }
      const avgUsage = usageCount > 0 ? totalUsage / usageCount : 0;
      usageFactor = Math.min(1, avgUsage / 30);
    }

    let rawAlpha = 0.4 * nodeMaturity + 0.3 * ageFactor + 0.3 * usageFactor;

    // Clamp to [0.1, 0.95]
    rawAlpha = Math.max(0.1, Math.min(0.95, rawAlpha));

    // Rate limit: Δα ≤ 0.1 per recomputation
    const prevAlpha = this.previousAlpha.get(domain);
    if (prevAlpha !== undefined) {
      const delta = rawAlpha - prevAlpha;
      if (Math.abs(delta) > 0.1) {
        rawAlpha = prevAlpha + Math.sign(delta) * 0.1;
      }
    }

    rawAlpha = Math.max(0.1, Math.min(0.95, rawAlpha));
    this.previousAlpha.set(domain, rawAlpha);

    return Math.round(rawAlpha * 1000) / 1000;
  }
}
