// ============================================================
// INT-001: IntentTensor 运行时数据结构
// 7 维度 + 元信息 + alpha
// ============================================================

import type { SummarySignals } from "../reasoning_layer/types.js";
export type { SummarySignals } from "../reasoning_layer/types.js";

export interface IntentTensor {
  domain: string;
  source: "autonomous" | "injected" | "blended";
  confidence: number;

  // 核心 7 维度 [0, 1]
  stability: number;
  exploration: number;
  completeness: number;
  coherence: number;
  expression: number;
  expansion: number;
  importance: number;

  // 元信息
  computed_at: number;
  inputs?: IntentInputSignals;
  alpha: number;
}

export interface IntentInputSignals {
  summary_signals?: SummarySignals;
  graph_centrality?: Record<string, number>;
  usage_distribution?: Record<string, number>;
  injected_overrides?: Partial<IntentDimensions>;
}

export type IntentDimensions = Pick<
  IntentTensor,
  "stability" | "exploration" | "completeness" | "coherence" | "expression" | "expansion" | "importance"
>;

export const INTENT_DIMENSION_KEYS: (keyof IntentDimensions)[] = [
  "stability", "exploration", "completeness", "coherence",
  "expression", "expansion", "importance",
];

// --- Injected Intent (INT-003) ---

export type InjectionMode = "override" | "nudge" | "lock";

export interface InjectedIntent {
  id: string;
  domain: string;
  overrides: Partial<IntentDimensions>;
  mode: InjectionMode;
  reason: string;
  ttl: number;            // seconds, 0 = permanent (lock only)
  created_at: number;
  expires_at: number;     // 0 = never
  status: "active" | "expired" | "unlocked";
}

// --- Intent Strategy (INT-002) ---

export interface IntentStrategy {
  name: string;
  compute(signals: IntentInputSignals): IntentDimensions;
}

export function clampDimension(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function createEmptyTensor(domain: string): IntentTensor {
  return {
    domain,
    source: "autonomous",
    confidence: 0,
    stability: 0.5,
    exploration: 0.5,
    completeness: 0.5,
    coherence: 0.5,
    expression: 0.5,
    expansion: 0.5,
    importance: 0.5,
    computed_at: Date.now(),
    alpha: 0.5,
  };
}
