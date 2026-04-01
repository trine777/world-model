// ============================================================
// HUM-002: ValueJudgmentDetector
// 加权评分（5 条规则，可配置阈值）
// 24h 静默期（每 domain 同类型最多 3 次升级）
// ============================================================

import type { BehaviorRecord } from "../behavior_layer/types.js";
import type { IntentTensor } from "../intent/types.js";
import type { EscalationType, CreateEscalationParams, DecisionOption } from "./escalation_store.js";

export interface DetectionContext {
  domain: string;
  records: BehaviorRecord[];
  intentTensor?: IntentTensor;
  nodeCount?: number;
  edgeCount?: number;
}

export interface DetectionRule {
  name: string;
  weight: number;
  evaluate(ctx: DetectionContext): number; // 0-1 score
}

export interface DetectorConfig {
  threshold?: number;          // score threshold to trigger escalation (default 0.6)
  silencePeriodMs?: number;    // silence window (default 24h)
  maxPerTypeInSilence?: number; // max escalations per type in silence window (default 3)
}

interface SilenceRecord {
  type: EscalationType;
  domain: string;
  timestamp: number;
}

export class ValueJudgmentDetector {
  private readonly rules: DetectionRule[];
  private readonly threshold: number;
  private readonly silencePeriodMs: number;
  private readonly maxPerType: number;
  private readonly silenceLog: SilenceRecord[] = [];

  constructor(config: DetectorConfig = {}) {
    this.threshold = config.threshold ?? 0.6;
    this.silencePeriodMs = config.silencePeriodMs ?? 24 * 3600 * 1000;
    this.maxPerType = config.maxPerTypeInSilence ?? 3;
    this.rules = buildDefaultRules();
  }

  detect(ctx: DetectionContext): CreateEscalationParams | null {
    let totalScore = 0;
    let totalWeight = 0;
    const ruleScores: Record<string, number> = {};

    for (const rule of this.rules) {
      const score = rule.evaluate(ctx);
      ruleScores[rule.name] = score;
      totalScore += score * rule.weight;
      totalWeight += rule.weight;
    }

    const normalizedScore = totalWeight > 0 ? totalScore / totalWeight : 0;
    if (normalizedScore < this.threshold) return null;

    const escType = this.classifyType(ruleScores);

    // Silence period check
    if (this.isSilenced(ctx.domain, escType)) return null;

    this.silenceLog.push({
      type: escType,
      domain: ctx.domain,
      timestamp: Date.now(),
    });

    return {
      domain: ctx.domain,
      type: escType,
      context: {
        score: normalizedScore,
        rule_scores: ruleScores,
        record_count: ctx.records.length,
      },
      options: this.buildOptions(escType),
    };
  }

  private isSilenced(domain: string, type: EscalationType): boolean {
    const cutoff = Date.now() - this.silencePeriodMs;
    const recent = this.silenceLog.filter(
      (r) => r.domain === domain && r.type === type && r.timestamp > cutoff
    );
    return recent.length >= this.maxPerType;
  }

  private classifyType(scores: Record<string, number>): EscalationType {
    if ((scores["low_confidence"] ?? 0) > 0.7) return "low_confidence";
    if ((scores["value_conflict"] ?? 0) > 0.5) return "value_conflict";
    if ((scores["major_change"] ?? 0) > 0.5) return "major_change";
    return "ambiguity";
  }

  private buildOptions(type: EscalationType): DecisionOption[] {
    return [
      { id: "approve", label: "Approve & continue", action: "intent_update" },
      { id: "defer", label: "Defer decision", action: "defer" },
      { id: "rollback", label: "Rollback changes", action: "rollback" },
    ];
  }
}

function buildDefaultRules(): DetectionRule[] {
  return [
    {
      name: "low_confidence",
      weight: 0.3,
      evaluate(ctx) {
        const degraded = ctx.records.filter((r) => r.degraded);
        return degraded.length > 0 ? 1 : 0;
      },
    },
    {
      name: "value_conflict",
      weight: 0.25,
      evaluate(ctx) {
        // Multiple conflicting behavior types for same event
        const eventGroups = new Map<string, Set<string>>();
        for (const r of ctx.records) {
          const set = eventGroups.get(r.event_id) ?? new Set();
          set.add(r.behavior_type);
          eventGroups.set(r.event_id, set);
        }
        for (const types of eventGroups.values()) {
          if (types.size > 2) return 1;
        }
        return 0;
      },
    },
    {
      name: "major_change",
      weight: 0.2,
      evaluate(ctx) {
        // Intent tensor has extreme values
        if (!ctx.intentTensor) return 0;
        const t = ctx.intentTensor;
        const extremes = [t.stability, t.exploration, t.completeness]
          .filter((v) => v < 0.1 || v > 0.9);
        return extremes.length >= 2 ? 1 : extremes.length === 1 ? 0.5 : 0;
      },
    },
    {
      name: "high_volume",
      weight: 0.15,
      evaluate(ctx) {
        // Many records in a single batch suggests complex event
        return ctx.records.length > 5 ? 1 : ctx.records.length > 3 ? 0.5 : 0;
      },
    },
    {
      name: "sparse_graph",
      weight: 0.1,
      evaluate(ctx) {
        // Very few nodes/edges — early stage, decisions matter more
        const nodes = ctx.nodeCount ?? 0;
        if (nodes === 0) return 0;
        return nodes < 5 ? 0.8 : nodes < 10 ? 0.3 : 0;
      },
    },
  ];
}
