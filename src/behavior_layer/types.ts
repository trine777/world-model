export interface EventSource {
  kind: "execution_os" | "agent" | "external" | "human" | "seed_loader" | "plugin" | "scheduler" | "webhook";
  id: string;
  name?: string;
}

export interface ExecutionEvent {
  id: string;
  domain: string;
  type: string;
  source: EventSource;
  payload: unknown;
  timestamp: number;
  trace_id?: string;
  idempotency_key?: string;
}

import type { CExpression } from "../clanguage/types.js";

export type BehaviorType =
  | "interpret"
  | "plan"
  | "generate"
  | "act"
  | "evaluate"
  | "remember";

export interface BehaviorRecord {
  id: string;
  event_id: string;
  domain: string;
  behavior_type: BehaviorType;
  target_objects: string[];
  payload: unknown;
  interpretation_path: "rule" | "llm";
  timestamp: number;
  confidence?: number;
  degraded?: boolean;

  // ── 能力 #2：决策追溯字段 ──
  /**
   * 归约决策的人可读理由（来自 LLM reasoning / 规则名 / 人工注释）。
   * 例：「LLM 归约为 generate，因载荷含 produces 字段且无错误标记」
   */
  reasoning_trace?: string;

  /**
   * 支持归约的证据引用（节点 id / 事件 id / 规则 id）。
   * 例：["rule:artifact_created", "schema:doc_v1.2", "prev_event:e-100"]
   */
  evidence_refs?: string[];

  /**
   * 决策置信度的细分来源（互补于 confidence 单一数字）。
   * 例：{ rule_match: 0.9, schema_validity: 0.8, llm_self_reported: 0.6 }
   */
  confidence_breakdown?: Record<string, number>;

  // ── 能力 #3：C-Language 入主链 ──
  /**
   * 行为的澄界语言表达（generator.fromBehaviorRecord 自动填）。
   * 例：interpret + 因果触发 → ['⥴', '⟐']
   *     generate + 闭环结束 → ['⟡', '↺']
   * 让低置信度归约保留 C-Expression（不被 degrade 吞掉含义）。
   */
  c_expression?: CExpression;
}

