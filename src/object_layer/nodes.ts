// ============================================================
// 对象层：核心节点类型定义
// ============================================================

// --- 通用基础 ---

export type NodeType =
  // 旧 4 类（不动）
  | "structure"
  | "flow"
  | "artifact"
  | "intent_snapshot"
  // Layer 1 新增（符号本体）
  | "concept"
  | "symbol"
  // Layer 3 新增（观察认识论）
  | "observation"
  // Layer 4A 新增（征兆论）
  | "signal"
  | "incident";

export type NodeStatus = "draft" | "active" | "deprecated" | "completed" | "failed" | "archived";
export type NodeSource = "human" | "ai" | "imported" | "autonomous" | "injected" | "blended";

/**
 * NodeCore - 所有节点的核心元数据
 * 提供统一的生命周期管理、可视化标签、来源追踪
 */
export interface NodeCore {
  id: string;                    // 全局唯一标识
  type: NodeType;                // 节点类型
  name: string;                  // 完整名称（用于搜索、文档）
  short_label: string;           // 短标签（UI/图上显示，建议≤20字符）
  description: string;           // 1-3行描述（用于tooltip、文档生成）
  status: NodeStatus;            // 生命周期状态
  source: NodeSource;            // 来源（人工创建/AI生成/外部导入）
  version: string;               // 版本号（如 v0.1, v1.0）
  domain: string;                // 所属域
  created_at: number;            // 创建时间戳
  updated_at: number;            // 更新时间戳
  meta: Record<string, any>;     // 扩展元数据
}

export interface WorldNode extends NodeCore {
  // WorldNode 现在继承 NodeCore，保持向后兼容
}

// --- 子链（Children）关系 ---

export interface NodeChild {
  child_id: string;              // 子节点ID
  relation: string;              // 关系类型（如 "component", "step", "variant"）
  order?: number;                // 排序（可选）
  meta?: Record<string, any>;    // 子关系元数据
}

export interface NodeWithChildren {
  children?: NodeChild[];        // 子节点列表（可选）
}

// --- Helper Functions ---

/**
 * 为节点生成默认的核心字段
 * 用于向后兼容，确保所有节点都有必需的核心字段
 */
export function withNodeCoreDefaults<T extends Partial<WorldNode>>(node: T): T & WorldNode {
  const now = Date.now();
  const id = (node as any).id || "";
  const metaName = (node as any).meta?.name;

  return {
    name: node.name || metaName || id,
    short_label: node.short_label || node.name || metaName || id.slice(0, 20),
    description: node.description || (node as any).meta?.description || "",
    status: (node.status || "active") as NodeStatus,
    source: (node.source || "human") as NodeSource,
    created_at: node.created_at || now,
    updated_at: node.updated_at || now,
    meta: node.meta || {},
    ...node,
  } as T & WorldNode;
}

// --- Structure（结构体）---

export interface StructureNode extends WorldNode, NodeWithChildren {
  type: "structure";
  structure_type: string;        // e.g. "schema", "metric_def", "organ_nail_io", "page_layout"
  schema: Record<string, any>;   // 结构定义内容
}

// --- Flow（流）---

export interface FlowStep {
  step_id: string;
  name: string;
  inputs: string[];              // 引用的节点 ID
  outputs: string[];
  executor?: string;             // 执行者标识（Agent / 器官钉 ID）

  // ── 条件分支 ──
  condition?: string;            // 执行条件表达式，如 "${step4.quality_review.needs_refactoring}"
  next_if_pass?: string;         // Evaluate 通过 → 跳转 step_id
  next_if_fail?: string;         // Evaluate 失败 → 跳转 step_id（回退点）
  next_if_uncertain?: string;    // 不确定 → 人类接口

  // ── 循环控制 ──
  loop?: {
    actions: string[];           // 循环体内的 step_ids
    max_iterations: number;      // 最大重试次数（防止死循环）
    exit_condition?: string;     // 退出条件
  };

  // ── 执行模式 ──
  execution_mode?: "sequential" | "parallel";  // 默认 sequential

  config?: Record<string, any>;
}

export interface FlowNode extends WorldNode, NodeWithChildren {
  type: "flow";
  inputs: string[];              // 流的全局输入节点 ID
  outputs: string[];             // 流的全局输出节点 ID
  steps: FlowStep[];
  status: "draft" | "active" | "completed" | "failed" | "archived";
}

// --- Artifact（产物）---

export interface ArtifactNode extends WorldNode, NodeWithChildren {
  type: "artifact";
  artifact_type: string;         // e.g. "article", "report", "dataset", "config", "page"
  content_ref: string;           // 内容引用（URI / 存储路径）
  produced_by?: string;          // 产出该产物的 Flow ID
  eval_metrics: Record<string, number>;
}

// --- IntentSnapshot（意图快照）---
// 注意：IntentSnapshot 仅用于存储历史快照，写入 World Graph 作为审计/回溯/演化分析节点。
// 实时意图由 Intent Layer 的 IntentTensor 维护，不在对象层中。

export interface IntentSnapshotNode extends WorldNode, NodeWithChildren {
  type: "intent_snapshot";
  source: "autonomous" | "injected" | "blended";
  confidence: number;

  // 核心维度
  stability: number;
  exploration: number;
  completeness: number;
  coherence: number;
  expression: number;
  expansion: number;
  importance: number;

  // 融合参数
  alpha: number;
  computed_at: number;
  snapshot_reason?: string;      // 快照触发原因（定时 / 重大变更 / 人类注入等）
}

// --- Concept（概念 · Layer 1 内容层所指）---

export interface ConceptNode extends WorldNode {
  type: "concept";
  concept_id: string;            // 全局唯一概念标识（如 "search_intent"）
  definition: string;            // 自然语言定义
  related_concepts?: string[];   // 关联概念 id（domain 内）
}

// --- Symbol（符号 · Layer 1 表达层约定载体）---

export interface SymbolNode extends WorldNode {
  type: "symbol";
  symbol_form: "c_language" | "unicode" | "ascii_token";
  surface: string;               // 实际字符（如 "⟁"）
  paradigmatic_class: string;    // 类别（如 "generation_factor"）
  stipulated_semantics: string;  // 约定语义（中文释义）
  human_readable_name?: string;  // 单字短名（如 "澈"）
}

// --- Observation（观察 · Layer 3 原子观测单元）---

export interface ObservationNode extends WorldNode {
  type: "observation";
  observation_type:
    | "log" | "metric" | "span" | "state_change" | "execution";
  observer_id: string;            // 谁观察的（agent/system/human id）
  observation_frame: string;      // 视角（domain:world:scope）
  event_time: number;             // 事件实际发生时间
  ingest_time: number;            // 进入系统时间
  payload: Record<string, any>;
  trace_id?: string;
  span_id?: string;
}

// --- Signal（信号 · Layer 4A 显著事件）---

export interface SignalNode extends WorldNode {
  type: "signal";
  signal_type:
    | "threshold_crossed"
    | "pattern_matched"
    | "anomaly_detected"
    | "drift_detected"
    | "silent_failure"
    | "human_flagged";
  severity: "info" | "warn" | "critical";
  confidence: number;             // 0..1
  subject_node_ids: string[];     // 信号涉及的节点
  source_event_ids?: string[];    // 派生自哪些 ObservationNode
  payload: Record<string, any>;
}

// --- Incident（事件 · Layer 4A 风险实例化）---

export interface IncidentNode extends WorldNode {
  type: "incident";
  incident_status:
    | "open"
    | "investigating"
    | "mitigated"
    | "closed"
    | "false_alarm"
    | "auto_archived";
  category:
    | "anomaly" | "drift" | "regression"
    | "saturation" | "contradiction" | "silent_failure";
  triggering_signal_ids: string[];
  opened_at: number;
  closed_at?: number;
}

// --- 联合类型 ---

export type AnyWorldNode =
  | StructureNode
  | FlowNode
  | ArtifactNode
  | IntentSnapshotNode
  | ConceptNode
  | SymbolNode
  | ObservationNode
  | SignalNode
  | IncidentNode;
