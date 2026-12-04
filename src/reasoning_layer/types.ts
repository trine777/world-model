// ============================================================
// RSN-011: ReasoningReport 结构定义
// 四类推理结果 + summary_signals
// ============================================================

// --- Gap Detection 输出 ---

export interface GapSignal {
  type: "output_no_consumer" | "input_no_producer" | "domain_blank" | "isolated_node" | "gap_candidate";
  node_id?: string;
  domain?: string;
  field?: string;
  field_type?: string;
  severity: "high" | "medium" | "low";
  description: string;
  suggested_targets?: string[];
}

// --- Composition Inference 输出 ---

export interface CompositionCandidate {
  producer_node_id: string;
  consumer_node_id: string;
  match_score: number;
  matched_fields: string[];
  estimated_value: number;
  cross_domain: boolean;
  /** RSN-025: 推断依据 — io=字段匹配 / stage=阶段顺序 / name=名称相似 */
  basis?: "io" | "stage" | "name";
}

// --- Evolution Prediction 输出 ---

export interface EvolutionCandidate {
  node_id: string;
  node_type: string;
  score: number;
  urgency: "critical" | "high" | "medium" | "low";
  factors: {
    usage: number;
    quality: number;
    drift: number;
    age: number;
  };
  description: string;
}

// --- Emergence Suggestion 输出 ---

export interface EmergentSkillSpec {
  name: string;
  description: string;
  io_signature: {
    inputs: Record<string, string>;
    outputs: Record<string, string>;
  };
  confidence: number;
  reasoning: string;
  review_status: "pending" | "approved" | "rejected";
}

// --- Summary Signals (RSN-012) ---

export interface SummarySignals {
  completeness_signal: number;   // ← Gap Detection
  exploration_space: number;     // ← Composition Inference + Emergence
  expansion_potential: number;   // ← 跨域连接潜力
  evolution_pressure: number;    // ← Evolution Prediction
}

// --- ReasoningReport ---

export interface ReasoningReport {
  domain: string;
  computed_at: number;
  gaps: GapSignal[];
  composition_candidates: CompositionCandidate[];
  evolution_candidates: EvolutionCandidate[];
  emergent_skills: EmergentSkillSpec[];
  summary_signals: SummarySignals;
}

export type ReasoningModule = "gap" | "composition" | "evolution" | "emergence";
