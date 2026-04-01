// ============================================================
// 世界模型自举种子脚本 — 把自身架构建模为一个世界
// npx tsx scripts/seed_world_model_self.ts
// ============================================================

const BASE = "http://localhost:3001";

interface StructureNode {
  id: string;
  type: "structure";
  structure_type: string;
  schema: Record<string, unknown>;
  meta: Record<string, unknown>;
}

interface FlowStep {
  step_id: string;
  name: string;
  inputs: string[];
  outputs: string[];
  executor?: string;
}

interface FlowNode {
  id: string;
  type: "flow";
  inputs: string[];
  outputs: string[];
  steps: FlowStep[];
  status: "draft" | "active";
  meta: Record<string, unknown>;
}

interface ArtifactNode {
  id: string;
  type: "artifact";
  artifact_type: string;
  content_ref: string;
  produced_by?: string;
  eval_metrics: Record<string, number>;
  meta: Record<string, unknown>;
}

type Node = StructureNode | FlowNode | ArtifactNode;

interface Edge {
  id: string;
  from_node_id: string;
  to_node_id: string;
  relation: string;
}

// ── 层 (layer) ──────────────────────────────────────────────
const layers: StructureNode[] = [
  {
    id: "layer_object", type: "structure", structure_type: "layer",
    schema: { output: { nodes: "WorldNode[]", edges: "WorldEdge[]", graph_state: "GraphState" } },
    meta: { name: "对象层", description: "管理节点、边、图谱状态的核心数据层" },
  },
  {
    id: "layer_behavior", type: "structure", structure_type: "layer",
    schema: { input: { events: "WorldEvent[]" }, output: { behavior_records: "BehaviorRecord[]" } },
    meta: { name: "行为层", description: "将事件转化为行为记录的处理层" },
  },
  {
    id: "layer_reasoning", type: "structure", structure_type: "layer",
    schema: { input: { graph_state: "GraphState" }, output: { reasoning_report: "ReasoningReport" } },
    meta: { name: "推理层", description: "基于图谱状态进行 gap/composition/evolution/emergence 推理" },
  },
  {
    id: "layer_intent", type: "structure", structure_type: "layer",
    schema: { input: { reasoning_report: "ReasoningReport", injected_overrides: "IntentOverride[]" }, output: { intent_tensor: "IntentTensor" } },
    meta: { name: "意图层", description: "融合自主推理与人类注入意图，输出意图张量" },
  },
  {
    id: "layer_event", type: "structure", structure_type: "layer",
    schema: { input: { raw_events: "RawEvent[]" }, output: { validated_events: "WorldEvent[]" } },
    meta: { name: "事件系统", description: "接收、验证、路由原始事件" },
  },
  {
    id: "layer_runtime", type: "structure", structure_type: "layer",
    schema: { input: { validated_events: "WorldEvent[]", behavior_records: "BehaviorRecord[]" }, output: { processing_results: "ProcessingResult[]" } },
    meta: { name: "运行时", description: "事件循环与行为分发的运行时环境" },
  },
  {
    id: "layer_law", type: "structure", structure_type: "layer",
    schema: { input: { behavior_records: "BehaviorRecord[]" }, output: { law_check_results: "LawCheckResult[]" } },
    meta: { name: "法则层", description: "对行为记录进行前置/后置法则校验" },
  },
];

// ── 模块 (module) ───────────────────────────────────────────
const modules: StructureNode[] = [
  {
    id: "mod_world_graph", type: "structure", structure_type: "module",
    schema: { input: { nodes: "WorldNode[]", edges: "WorldEdge[]" }, output: { graph_state: "GraphState", statistics: "GraphStatistics" } },
    meta: { name: "WorldGraph 图谱引擎", description: "核心图谱数据结构，管理节点/边的增删查改与状态快照" },
  },
  {
    id: "mod_statistics", type: "structure", structure_type: "module",
    schema: { input: { graph_state: "GraphState" }, output: { statistics_report: "StatisticsReport" } },
    meta: { name: "StatisticsCollector", description: "收集图谱统计信息：节点数、边数、度分布、连通性" },
  },
  {
    id: "mod_rule_engine", type: "structure", structure_type: "module",
    schema: { input: { event: "WorldEvent", graph_state: "GraphState" }, output: { behavior_record: "BehaviorRecord", actions: "Action[]" } },
    meta: { name: "BehaviorRuleEngine", description: "基于规则的行为引擎，快速路径处理已知模式事件" },
  },
  {
    id: "mod_llm_reducer", type: "structure", structure_type: "module",
    schema: { input: { event: "WorldEvent", graph_state: "GraphState", context: "string" }, output: { behavior_record: "BehaviorRecord", reasoning: "string" } },
    meta: { name: "BehaviorLlmReducer", description: "基于 LLM 的行为引擎，处理复杂/未知模式事件" },
  },
  {
    id: "mod_gap_detection", type: "structure", structure_type: "module",
    schema: { input: { graph_state: "GraphState" }, output: { gaps: "GapReport[]", missing_edges: "EdgeSuggestion[]" } },
    meta: { name: "Gap 检测", description: "检测图谱中的结构断裂、孤立节点、缺失边" },
  },
  {
    id: "mod_composition", type: "structure", structure_type: "module",
    schema: { input: { graph_state: "GraphState", io_signatures: "IOSignature[]" }, output: { compositions: "CompositionResult[]", io_matches: "IOMatch[]" } },
    meta: { name: "Composition 推断", description: "基于 IO 签名匹配发现模块间潜在组合关系" },
  },
  {
    id: "mod_evolution", type: "structure", structure_type: "module",
    schema: { input: { graph_state: "GraphState", usage_history: "UsageRecord[]" }, output: { evolution_predictions: "EvolutionPrediction[]", trends: "Trend[]" } },
    meta: { name: "Evolution 预测", description: "基于使用历史预测节点/边的演化趋势" },
  },
  {
    id: "mod_emergence", type: "structure", structure_type: "module",
    schema: { input: { graph_state: "GraphState", gaps: "GapReport[]" }, output: { emergent_capabilities: "EmergentCapability[]", suggestions: "string[]" } },
    meta: { name: "Emergence 涌现", description: "基于 LLM 分析架构 gap，建议新涌现能力" },
  },
  {
    id: "mod_reasoning_engine", type: "structure", structure_type: "module",
    schema: { input: { graph_state: "GraphState" }, output: { reasoning_report: "ReasoningReport", summary_signals: "SummarySignals" } },
    meta: { name: "ReasoningEngine 编排器", description: "编排 gap→composition→evolution→emergence 四模块推理流" },
  },
  {
    id: "mod_intent_engine", type: "structure", structure_type: "module",
    schema: { input: { summary_signals: "SummarySignals", injected_overrides: "IntentOverride[]" }, output: { intent_tensor: "IntentTensor" } },
    meta: { name: "IntentEngine", description: "融合自主推理信号与人类注入意图，计算最终意图张量" },
  },
  {
    id: "mod_blender", type: "structure", structure_type: "module",
    schema: { input: { autonomous_intent: "IntentVector", injected_intent: "IntentVector", alpha: "number" }, output: { blended_intent: "IntentVector" } },
    meta: { name: "Intent Blender (α 混合)", description: "按 α 系数混合自主意图与注入意图向量" },
  },
  {
    id: "mod_event_loop", type: "structure", structure_type: "module",
    schema: { input: { raw_events: "RawEvent[]" }, output: { validated_events: "WorldEvent[]", rejected_events: "RejectedEvent[]" } },
    meta: { name: "EventLoop", description: "事件循环：接收、验证、分发事件" },
  },
  {
    id: "mod_dispatcher", type: "structure", structure_type: "module",
    schema: { input: { behavior_record: "BehaviorRecord" }, output: { dispatch_result: "DispatchResult", side_effects: "SideEffect[]" } },
    meta: { name: "BehaviorDispatcher (6 动作闭环)", description: "行为分发器：precheck→execute→postcheck→intent_recompute→snapshot→notify" },
  },
];

// ── 基础设施 (infra) ────────────────────────────────────────
const infra: StructureNode[] = [
  {
    id: "infra_sqlite", type: "structure", structure_type: "infra",
    schema: { input: { queries: "SQLQuery[]" }, output: { results: "QueryResult[]" } },
    meta: { name: "SQLite 持久化", description: "基于 better-sqlite3 的持久化层，存储节点/边/事件/行为记录" },
  },
  {
    id: "infra_event_gateway", type: "structure", structure_type: "infra",
    schema: { input: { incoming_events: "RawEvent[]" }, output: { routed_events: "WorldEvent[]" } },
    meta: { name: "事件网关", description: "事件入口网关，负责路由、限流、死信处理" },
  },
  {
    id: "infra_dead_letter", type: "structure", structure_type: "infra",
    schema: { input: { failed_events: "FailedEvent[]" }, output: { retry_events: "WorldEvent[]", dead_events: "DeadEvent[]" } },
    meta: { name: "死信队列", description: "处理失败事件的重试与最终归档" },
  },
  {
    id: "infra_llm_service", type: "structure", structure_type: "infra",
    schema: { input: { prompt: "string", context: "string" }, output: { response: "string", tokens_used: "number" } },
    meta: { name: "LLM 服务", description: "封装 LLM API 调用，支持 BehaviorLlmReducer 和 Emergence 模块" },
  },
  {
    id: "infra_world_manager", type: "structure", structure_type: "infra",
    schema: { input: { domain: "string", operation: "string" }, output: { world_state: "WorldState" } },
    meta: { name: "WorldManager 多世界管理", description: "管理多个世界实例的创建、删除、隔离" },
  },
  {
    id: "infra_performance", type: "structure", structure_type: "infra",
    schema: { input: { metrics: "Metric[]" }, output: { performance_report: "PerformanceReport", alerts: "Alert[]" } },
    meta: { name: "性能监控", description: "收集运行时性能指标，触发告警" },
  },
];

// ── API 端点 (api_endpoint) ─────────────────────────────────
const apiEndpoints: StructureNode[] = [
  {
    id: "api_context", type: "structure", structure_type: "api_endpoint",
    schema: { input: { domain: "string" }, output: { context: "WorldContext" }, method: "GET", path: "/context" },
    meta: { name: "GET /context", description: "获取指定世界的完整上下文" },
  },
  {
    id: "api_world_crud", type: "structure", structure_type: "api_endpoint",
    schema: { input: { domain: "string", operation: "create|read|update|delete" }, output: { world: "World" }, method: "CRUD", path: "/world" },
    meta: { name: "World CRUD", description: "世界的增删查改操作" },
  },
  {
    id: "api_state", type: "structure", structure_type: "api_endpoint",
    schema: { input: { domain: "string" }, output: { state: "WorldState", node_count: "number", edge_count: "number" }, method: "GET", path: "/state" },
    meta: { name: "GET /state", description: "获取世界状态快照" },
  },
  {
    id: "api_event", type: "structure", structure_type: "api_endpoint",
    schema: { input: { domain: "string", event: "RawEvent" }, output: { event_id: "string", status: "string" }, method: "POST", path: "/event" },
    meta: { name: "POST /event", description: "注入事件到指定世界" },
  },
  {
    id: "api_intent", type: "structure", structure_type: "api_endpoint",
    schema: { input: { domain: "string", intent: "IntentOverride" }, output: { intent_tensor: "IntentTensor" }, method: "POST", path: "/intent" },
    meta: { name: "Intent API", description: "注入/查询意图" },
  },
  {
    id: "api_reasoning", type: "structure", structure_type: "api_endpoint",
    schema: { input: { domain: "string", modules: "string[]" }, output: { reasoning_report: "ReasoningReport" }, method: "POST", path: "/reasoning/run" },
    meta: { name: "Reasoning API", description: "触发推理并返回报告" },
  },
  {
    id: "api_feedback", type: "structure", structure_type: "api_endpoint",
    schema: { input: { domain: "string", feedback: "Feedback" }, output: { feedback_id: "string", status: "string" }, method: "POST", path: "/feedback" },
    meta: { name: "Feedback API", description: "提交/查询用户反馈" },
  },
  {
    id: "api_graph_batch", type: "structure", structure_type: "api_endpoint",
    schema: { input: { domain: "string", nodes: "WorldNode[]", edges: "WorldEdge[]" }, output: { added_nodes: "number", added_edges: "number", errors: "string[]" }, method: "POST", path: "/graph/batch" },
    meta: { name: "POST /graph/batch", description: "批量写入节点和边" },
  },
];

// ── 数据流 (flow) ───────────────────────────────────────────
const flows: FlowNode[] = [
  {
    id: "flow_event_processing", type: "flow",
    inputs: [],
    outputs: [],
    steps: [
      { step_id: "s1", name: "路由事件", inputs: ["raw_event"], outputs: ["routed_event"], executor: "infra_event_gateway" },
      { step_id: "s2", name: "生成行为", inputs: ["routed_event"], outputs: ["behavior_record"], executor: "mod_rule_engine" },
      { step_id: "s3", name: "前置校验", inputs: ["behavior_record"], outputs: ["checked_record"], executor: "layer_law" },
      { step_id: "s4", name: "分发动作", inputs: ["checked_record"], outputs: ["dispatch_result"], executor: "mod_dispatcher" },
      { step_id: "s5", name: "后置校验", inputs: ["dispatch_result"], outputs: ["verified_result"], executor: "layer_law" },
      { step_id: "s6", name: "重算意图", inputs: ["verified_result"], outputs: ["intent_tensor"], executor: "mod_intent_engine" },
    ],
    status: "active",
    meta: { name: "事件处理流", description: "event_gateway → rule/llm → precheck → dispatch → postcheck → intent_recompute" },
  },
  {
    id: "flow_reasoning", type: "flow",
    inputs: [],
    outputs: [],
    steps: [
      { step_id: "s1", name: "gap 检测", inputs: ["graph_state"], outputs: ["gaps"], executor: "mod_gap_detection" },
      { step_id: "s2", name: "composition 推断", inputs: ["graph_state", "gaps"], outputs: ["compositions"], executor: "mod_composition" },
      { step_id: "s3", name: "evolution 预测", inputs: ["graph_state"], outputs: ["predictions"], executor: "mod_evolution" },
      { step_id: "s4", name: "emergence 涌现", inputs: ["graph_state", "gaps"], outputs: ["emergent"], executor: "mod_emergence" },
      { step_id: "s5", name: "汇总信号", inputs: ["gaps", "compositions", "predictions", "emergent"], outputs: ["summary_signals"], executor: "mod_reasoning_engine" },
    ],
    status: "active",
    meta: { name: "推理流", description: "gap → composition → evolution → emergence → summary_signals" },
  },
  {
    id: "flow_intent_computation", type: "flow",
    inputs: [],
    outputs: [],
    steps: [
      { step_id: "s1", name: "自主意图计算", inputs: ["summary_signals"], outputs: ["autonomous_intent"], executor: "mod_intent_engine" },
      { step_id: "s2", name: "α 混合", inputs: ["autonomous_intent", "injected_overrides"], outputs: ["blended_intent"], executor: "mod_blender" },
      { step_id: "s3", name: "生成张量", inputs: ["blended_intent"], outputs: ["intent_tensor"], executor: "mod_intent_engine" },
      { step_id: "s4", name: "保存快照", inputs: ["intent_tensor"], outputs: ["intent_snapshot"], executor: "mod_intent_engine" },
    ],
    status: "active",
    meta: { name: "意图计算流", description: "summary_signals → autonomous → blender(+injected) → intent_tensor → snapshot" },
  },
  {
    id: "flow_self_evolution", type: "flow",
    inputs: [],
    outputs: [],
    steps: [
      { step_id: "s1", name: "分析 gap", inputs: ["reasoning_report"], outputs: ["gap_analysis"], executor: "mod_gap_detection" },
      { step_id: "s2", name: "生成代码变更", inputs: ["gap_analysis"], outputs: ["code_changes"], executor: "infra_llm_service" },
      { step_id: "s3", name: "重新灌入种子", inputs: ["code_changes"], outputs: ["reseed_result"] },
      { step_id: "s4", name: "验证结果", inputs: ["reseed_result"], outputs: ["evolution_result"] },
    ],
    status: "draft",
    meta: { name: "自举演化流", description: "reasoning_report → gap_analysis → code_change → re-seed → verify" },
  },
];

// ── 产出物 (artifact) ───────────────────────────────────────
const artifacts: ArtifactNode[] = [
  {
    id: "artifact_reasoning_report", type: "artifact",
    artifact_type: "ReasoningReport", content_ref: "runtime://reasoning_engine/report",
    produced_by: "mod_reasoning_engine", eval_metrics: {},
    meta: { name: "推理报告", description: "包含 gap/composition/evolution/emergence 四模块推理结果" },
  },
  {
    id: "artifact_intent_snapshot", type: "artifact",
    artifact_type: "IntentSnapshot", content_ref: "runtime://intent_engine/snapshot",
    produced_by: "mod_intent_engine", eval_metrics: {},
    meta: { name: "意图快照", description: "某一时刻的完整意图张量快照" },
  },
  {
    id: "artifact_behavior_record", type: "artifact",
    artifact_type: "BehaviorRecord", content_ref: "runtime://dispatcher/behavior",
    produced_by: "mod_rule_engine", eval_metrics: {},
    meta: { name: "行为记录", description: "事件处理产生的行为记录，包含动作和副作用" },
  },
  {
    id: "artifact_event_log", type: "artifact",
    artifact_type: "EventLog", content_ref: "runtime://event_loop/log",
    produced_by: "mod_event_loop", eval_metrics: {},
    meta: { name: "事件日志", description: "所有事件的持久化日志" },
  },
  {
    id: "artifact_graph_snapshot", type: "artifact",
    artifact_type: "GraphSnapshot", content_ref: "runtime://world_graph/snapshot",
    produced_by: "mod_world_graph", eval_metrics: {},
    meta: { name: "图谱快照", description: "图谱在某一时刻的完整状态快照" },
  },
];

// ── 人机交互 (human) ────────────────────────────────────────
const humans: StructureNode[] = [
  {
    id: "human_escalation", type: "structure", structure_type: "human",
    schema: { input: { escalation_request: "EscalationRequest" }, output: { decision: "HumanDecision" } },
    meta: { name: "人类升级决策", description: "当系统遇到超出自主处理能力的情况时，升级给人类决策" },
  },
  {
    id: "human_intent_injection", type: "structure", structure_type: "human",
    schema: { input: { intent_override: "IntentOverride" }, output: { injected_intent: "IntentVector" } },
    meta: { name: "人类意图注入", description: "人类通过 API 注入意图覆盖，影响系统行为方向" },
  },
  {
    id: "human_feedback", type: "structure", structure_type: "human",
    schema: { input: { feedback: "Feedback" }, output: { feedback_record: "FeedbackRecord" } },
    meta: { name: "用户反馈", description: "用户对系统行为的反馈，用于调整规则和意图" },
  },
];

// ── 边 ──────────────────────────────────────────────────────
const edges: Edge[] = [
  // ── 层间 depends_on ──
  { id: "e_beh_dep_obj", from_node_id: "layer_behavior", to_node_id: "layer_object", relation: "depends_on" },
  { id: "e_rea_dep_obj", from_node_id: "layer_reasoning", to_node_id: "layer_object", relation: "depends_on" },
  { id: "e_int_dep_rea", from_node_id: "layer_intent", to_node_id: "layer_reasoning", relation: "depends_on" },
  { id: "e_run_dep_evt", from_node_id: "layer_runtime", to_node_id: "layer_event", relation: "depends_on" },
  { id: "e_run_dep_beh", from_node_id: "layer_runtime", to_node_id: "layer_behavior", relation: "depends_on" },
  { id: "e_law_dep_beh", from_node_id: "layer_law", to_node_id: "layer_behavior", relation: "depends_on" },

  // ── 模块 → 层 references ──
  { id: "e_wg_ref_obj", from_node_id: "mod_world_graph", to_node_id: "layer_object", relation: "references" },
  { id: "e_stat_ref_obj", from_node_id: "mod_statistics", to_node_id: "layer_object", relation: "references" },
  { id: "e_rule_ref_beh", from_node_id: "mod_rule_engine", to_node_id: "layer_behavior", relation: "references" },
  { id: "e_llm_ref_beh", from_node_id: "mod_llm_reducer", to_node_id: "layer_behavior", relation: "references" },
  { id: "e_gap_ref_rea", from_node_id: "mod_gap_detection", to_node_id: "layer_reasoning", relation: "references" },
  { id: "e_comp_ref_rea", from_node_id: "mod_composition", to_node_id: "layer_reasoning", relation: "references" },
  { id: "e_evo_ref_rea", from_node_id: "mod_evolution", to_node_id: "layer_reasoning", relation: "references" },
  { id: "e_emrg_ref_rea", from_node_id: "mod_emergence", to_node_id: "layer_reasoning", relation: "references" },
  { id: "e_reng_ref_rea", from_node_id: "mod_reasoning_engine", to_node_id: "layer_reasoning", relation: "references" },
  { id: "e_ieng_ref_int", from_node_id: "mod_intent_engine", to_node_id: "layer_intent", relation: "references" },
  { id: "e_blend_ref_int", from_node_id: "mod_blender", to_node_id: "layer_intent", relation: "references" },
  { id: "e_eloop_ref_evt", from_node_id: "mod_event_loop", to_node_id: "layer_event", relation: "references" },
  { id: "e_disp_ref_run", from_node_id: "mod_dispatcher", to_node_id: "layer_runtime", relation: "references" },

  // ── 模块内部 depends_on ──
  { id: "e_reng_dep_gap", from_node_id: "mod_reasoning_engine", to_node_id: "mod_gap_detection", relation: "depends_on" },
  { id: "e_reng_dep_comp", from_node_id: "mod_reasoning_engine", to_node_id: "mod_composition", relation: "depends_on" },
  { id: "e_reng_dep_evo", from_node_id: "mod_reasoning_engine", to_node_id: "mod_evolution", relation: "depends_on" },
  { id: "e_reng_dep_emrg", from_node_id: "mod_reasoning_engine", to_node_id: "mod_emergence", relation: "depends_on" },
  { id: "e_ieng_dep_reng", from_node_id: "mod_intent_engine", to_node_id: "mod_reasoning_engine", relation: "depends_on" },
  { id: "e_ieng_dep_blend", from_node_id: "mod_intent_engine", to_node_id: "mod_blender", relation: "depends_on" },
  { id: "e_disp_dep_rule", from_node_id: "mod_dispatcher", to_node_id: "mod_rule_engine", relation: "depends_on" },
  { id: "e_disp_dep_llm", from_node_id: "mod_dispatcher", to_node_id: "mod_llm_reducer", relation: "depends_on" },
  { id: "e_eloop_dep_gw", from_node_id: "mod_event_loop", to_node_id: "infra_event_gateway", relation: "depends_on" },
  { id: "e_comp_dep_gap", from_node_id: "mod_composition", to_node_id: "mod_gap_detection", relation: "depends_on" },

  // ── 模块 produces 产出物 ──
  { id: "e_reng_prod_rr", from_node_id: "mod_reasoning_engine", to_node_id: "artifact_reasoning_report", relation: "produces" },
  { id: "e_ieng_prod_is", from_node_id: "mod_intent_engine", to_node_id: "artifact_intent_snapshot", relation: "produces" },
  { id: "e_rule_prod_br", from_node_id: "mod_rule_engine", to_node_id: "artifact_behavior_record", relation: "produces" },
  { id: "e_llm_prod_br", from_node_id: "mod_llm_reducer", to_node_id: "artifact_behavior_record", relation: "produces" },
  { id: "e_eloop_prod_el", from_node_id: "mod_event_loop", to_node_id: "artifact_event_log", relation: "produces" },
  { id: "e_wg_prod_gs", from_node_id: "mod_world_graph", to_node_id: "artifact_graph_snapshot", relation: "produces" },
  { id: "e_disp_prod_br", from_node_id: "mod_dispatcher", to_node_id: "artifact_behavior_record", relation: "produces" },

  // ── API → 模块 depends_on ──
  { id: "e_apictx_dep_wg", from_node_id: "api_context", to_node_id: "mod_world_graph", relation: "depends_on" },
  { id: "e_apicrud_dep_wm", from_node_id: "api_world_crud", to_node_id: "infra_world_manager", relation: "depends_on" },
  { id: "e_apist_dep_wg", from_node_id: "api_state", to_node_id: "mod_world_graph", relation: "depends_on" },
  { id: "e_apievt_dep_el", from_node_id: "api_event", to_node_id: "mod_event_loop", relation: "depends_on" },
  { id: "e_apiint_dep_ie", from_node_id: "api_intent", to_node_id: "mod_intent_engine", relation: "depends_on" },
  { id: "e_apirea_dep_re", from_node_id: "api_reasoning", to_node_id: "mod_reasoning_engine", relation: "depends_on" },
  { id: "e_apifb_dep_disp", from_node_id: "api_feedback", to_node_id: "mod_dispatcher", relation: "depends_on" },
  { id: "e_apibatch_dep_wg", from_node_id: "api_graph_batch", to_node_id: "mod_world_graph", relation: "depends_on" },

  // ── 基础设施 depends_on ──
  { id: "e_wg_dep_sqlite", from_node_id: "mod_world_graph", to_node_id: "infra_sqlite", relation: "depends_on" },
  { id: "e_llm_dep_llmsvc", from_node_id: "mod_llm_reducer", to_node_id: "infra_llm_service", relation: "depends_on" },
  { id: "e_emrg_dep_llmsvc", from_node_id: "mod_emergence", to_node_id: "infra_llm_service", relation: "depends_on" },
  { id: "e_gw_dep_dl", from_node_id: "infra_event_gateway", to_node_id: "infra_dead_letter", relation: "depends_on" },
  { id: "e_wm_dep_sqlite", from_node_id: "infra_world_manager", to_node_id: "infra_sqlite", relation: "depends_on" },

  // ── 数据流 depends_on ──
  { id: "e_fep_dep_eloop", from_node_id: "flow_event_processing", to_node_id: "mod_event_loop", relation: "depends_on" },
  { id: "e_fep_dep_rule", from_node_id: "flow_event_processing", to_node_id: "mod_rule_engine", relation: "depends_on" },
  { id: "e_fep_dep_llm", from_node_id: "flow_event_processing", to_node_id: "mod_llm_reducer", relation: "depends_on" },
  { id: "e_fep_dep_disp", from_node_id: "flow_event_processing", to_node_id: "mod_dispatcher", relation: "depends_on" },
  { id: "e_fr_dep_gap", from_node_id: "flow_reasoning", to_node_id: "mod_gap_detection", relation: "depends_on" },
  { id: "e_fr_dep_comp", from_node_id: "flow_reasoning", to_node_id: "mod_composition", relation: "depends_on" },
  { id: "e_fr_dep_evo", from_node_id: "flow_reasoning", to_node_id: "mod_evolution", relation: "depends_on" },
  { id: "e_fr_dep_emrg", from_node_id: "flow_reasoning", to_node_id: "mod_emergence", relation: "depends_on" },
  { id: "e_fic_dep_ie", from_node_id: "flow_intent_computation", to_node_id: "mod_intent_engine", relation: "depends_on" },
  { id: "e_fic_dep_blend", from_node_id: "flow_intent_computation", to_node_id: "mod_blender", relation: "depends_on" },
  { id: "e_fse_dep_fr", from_node_id: "flow_self_evolution", to_node_id: "flow_reasoning", relation: "depends_on" },
  { id: "e_fse_dep_reng", from_node_id: "flow_self_evolution", to_node_id: "mod_reasoning_engine", relation: "depends_on" },

  // ── 人机交互 ──
  { id: "e_hesc_fb_disp", from_node_id: "human_escalation", to_node_id: "mod_dispatcher", relation: "feedback_to" },
  { id: "e_hinj_fb_ie", from_node_id: "human_intent_injection", to_node_id: "mod_intent_engine", relation: "feedback_to" },
  { id: "e_hfb_fb_rule", from_node_id: "human_feedback", to_node_id: "mod_rule_engine", relation: "feedback_to" },
  { id: "e_hfb_fb_llm", from_node_id: "human_feedback", to_node_id: "mod_llm_reducer", relation: "feedback_to" },
  { id: "e_disp_eval_hesc", from_node_id: "mod_dispatcher", to_node_id: "human_escalation", relation: "evaluated_by" },
  { id: "e_ie_eval_hinj", from_node_id: "mod_intent_engine", to_node_id: "human_intent_injection", relation: "evaluated_by" },

  // ── cross_ref ──
  { id: "e_rule_xref_llm", from_node_id: "mod_rule_engine", to_node_id: "mod_llm_reducer", relation: "cross_ref" },
  { id: "e_gap_xref_comp", from_node_id: "mod_gap_detection", to_node_id: "mod_composition", relation: "cross_ref" },
  { id: "e_comp_xref_evo", from_node_id: "mod_composition", to_node_id: "mod_evolution", relation: "cross_ref" },
  { id: "e_evo_xref_emrg", from_node_id: "mod_evolution", to_node_id: "mod_emergence", relation: "cross_ref" },
  { id: "e_fep_xref_fr", from_node_id: "flow_event_processing", to_node_id: "flow_reasoning", relation: "cross_ref" },
  { id: "e_fr_xref_fic", from_node_id: "flow_reasoning", to_node_id: "flow_intent_computation", relation: "cross_ref" },
  { id: "e_fic_xref_fse", from_node_id: "flow_intent_computation", to_node_id: "flow_self_evolution", relation: "cross_ref" },
  { id: "e_law_xref_beh", from_node_id: "layer_law", to_node_id: "layer_behavior", relation: "cross_ref" },

  // ── 层 → 基础设施 references ──
  { id: "e_obj_ref_sqlite", from_node_id: "layer_object", to_node_id: "infra_sqlite", relation: "references" },
  { id: "e_evt_ref_gw", from_node_id: "layer_event", to_node_id: "infra_event_gateway", relation: "references" },
  { id: "e_run_ref_perf", from_node_id: "layer_runtime", to_node_id: "infra_performance", relation: "references" },
];

// ── main ────────────────────────────────────────────────────
async function main() {
  const allNodes = [...layers, ...modules, ...infra, ...apiEndpoints, ...flows, ...artifacts, ...humans];
  const body = JSON.stringify({ nodes: allNodes, edges });

  console.log(`准备灌入: ${allNodes.length} 节点, ${edges.length} 边`);

  // 1. 删除旧世界
  await fetch(`${BASE}/api/v1/world/world_model`, { method: "DELETE" });
  console.log("已删除旧 world_model（如有）");

  // 2. 创建世界
  const createRes = await fetch(`${BASE}/api/v1/world`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      domain: "world_model",
      meta: {
        name: "世界模型自身架构",
        description: "世界模型代码库的分层架构、核心模块、数据流、API 端点的完整建模，实现自举闭环",
        source: "seed_world_model_self.ts",
        snapshot_date: new Date().toISOString().slice(0, 10),
      },
    }),
  });
  console.log("World created:", (await createRes.json() as any).domain);

  // 3. 批量灌入
  const batchRes = await fetch(`${BASE}/api/v1/world/world_model/graph/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  const result = await batchRes.json() as any;
  console.log(`Loaded: ${result.added_nodes} nodes, ${result.added_edges} edges`);
  if (result.errors?.length) {
    console.log("Errors:", JSON.stringify(result.errors.slice(0, 10), null, 2));
  }

  // 4. 验证状态
  const stateRes = await fetch(`${BASE}/api/v1/world/world_model/state`);
  const state = await stateRes.json() as any;
  console.log(`State: ${state.node_count} nodes, ${state.edge_count} edges`);

  // 5. 触发自举推理
  console.log("自举推理...");
  const reasonRes = await fetch(`${BASE}/api/v1/world/world_model/reasoning/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ modules: ["gap", "composition", "evolution", "emergence"] }),
  });
  const reasonResult = await reasonRes.json() as any;
  console.log("推理结果:", JSON.stringify(reasonResult, null, 2));
}

main().catch(console.error);
