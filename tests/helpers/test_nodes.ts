// ============================================================
// 测试辅助函数 - 用于创建符合新NodeCore规范的测试节点
// ============================================================

import type {
  StructureNode, FlowNode, ArtifactNode, IntentSnapshotNode,
  ConceptNode, SymbolNode, ObservationNode, SignalNode, IncidentNode
} from "../../src/object_layer/nodes.js";

/**
 * 创建测试用的StructureNode，自动填充所有必需字段
 */
export function createTestStructureNode(overrides: Partial<StructureNode> = {}): StructureNode {
  const now = Date.now();
  const id = overrides.id || "test_structure";

  return {
    id,
    type: "structure",
    name: overrides.name || id,
    short_label: overrides.short_label || id.slice(0, 20),
    description: overrides.description || "",
    status: overrides.status || "active",
    source: overrides.source || "human",
    version: overrides.version || "1.0",
    domain: overrides.domain || "test",
    structure_type: overrides.structure_type || "generic",
    schema: overrides.schema || {},
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    meta: overrides.meta || {},
    ...overrides,
  };
}

/**
 * 创建测试用的FlowNode
 */
export function createTestFlowNode(overrides: Partial<FlowNode> = {}): FlowNode {
  const now = Date.now();
  const id = overrides.id || "test_flow";

  return {
    id,
    type: "flow",
    name: overrides.name || id,
    short_label: overrides.short_label || id.slice(0, 20),
    description: overrides.description || "",
    status: overrides.status || "active",
    source: overrides.source || "human",
    version: overrides.version || "1.0",
    domain: overrides.domain || "test",
    inputs: overrides.inputs || [],
    outputs: overrides.outputs || [],
    steps: overrides.steps || [],
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    meta: overrides.meta || {},
    ...overrides,
  };
}

/**
 * 创建测试用的ArtifactNode
 */
export function createTestArtifactNode(overrides: Partial<ArtifactNode> = {}): ArtifactNode {
  const now = Date.now();
  const id = overrides.id || "test_artifact";

  return {
    id,
    type: "artifact",
    name: overrides.name || id,
    short_label: overrides.short_label || id.slice(0, 20),
    description: overrides.description || "",
    status: overrides.status || "active",
    source: overrides.source || "human",
    version: overrides.version || "1.0",
    domain: overrides.domain || "test",
    artifact_type: overrides.artifact_type || "generic",
    content_ref: overrides.content_ref || "test://content",
    produced_by: overrides.produced_by,
    eval_metrics: overrides.eval_metrics || {},
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    meta: overrides.meta || {},
    ...overrides,
  };
}

/**
 * 创建测试用的IntentSnapshotNode
 */
export function createTestIntentSnapshotNode(overrides: Partial<IntentSnapshotNode> = {}): IntentSnapshotNode {
  const now = Date.now();
  const id = overrides.id || "test_intent_snapshot";

  return {
    id,
    type: "intent_snapshot",
    name: overrides.name || id,
    short_label: overrides.short_label || id.slice(0, 20),
    description: overrides.description || "",
    status: overrides.status || "active",
    source: overrides.source || "autonomous",
    version: overrides.version || "1.0",
    domain: overrides.domain || "test",
    confidence: overrides.confidence ?? 0.8,
    stability: overrides.stability ?? 0.5,
    exploration: overrides.exploration ?? 0.5,
    completeness: overrides.completeness ?? 0.5,
    coherence: overrides.coherence ?? 0.5,
    expression: overrides.expression ?? 0.5,
    expansion: overrides.expansion ?? 0.5,
    importance: overrides.importance ?? 0.5,
    alpha: overrides.alpha ?? 0.5,
    computed_at: overrides.computed_at || now,
    snapshot_reason: overrides.snapshot_reason,
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    meta: overrides.meta || {},
    ...overrides,
  };
}

// ── Sprint A1 新增 5 类节点 helper ──

/**
 * 创建测试用的 ConceptNode（Layer 1 内容层所指）
 */
export function createTestConceptNode(overrides: Partial<ConceptNode> = {}): ConceptNode {
  const now = Date.now();
  const id = overrides.id || "test_concept";
  return {
    id,
    type: "concept",
    name: overrides.name || id,
    short_label: overrides.short_label || id.slice(0, 20),
    description: overrides.description || "",
    status: overrides.status || "active",
    source: overrides.source || "human",
    version: overrides.version || "1.0",
    domain: overrides.domain || "test",
    concept_id: overrides.concept_id || id,
    definition: overrides.definition || "test concept definition",
    related_concepts: overrides.related_concepts,
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    meta: overrides.meta || {},
    ...overrides,
  };
}

/**
 * 创建测试用的 SymbolNode（Layer 1 表达层约定载体）
 */
export function createTestSymbolNode(overrides: Partial<SymbolNode> = {}): SymbolNode {
  const now = Date.now();
  const id = overrides.id || "test_symbol";
  return {
    id,
    type: "symbol",
    name: overrides.name || id,
    short_label: overrides.short_label || id.slice(0, 20),
    description: overrides.description || "",
    status: overrides.status || "active",
    source: overrides.source || "human",
    version: overrides.version || "1.0",
    domain: overrides.domain || "test",
    symbol_form: overrides.symbol_form || "unicode",
    surface: overrides.surface || "⟁",
    paradigmatic_class: overrides.paradigmatic_class || "generic",
    stipulated_semantics: overrides.stipulated_semantics || "测试符号",
    human_readable_name: overrides.human_readable_name,
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    meta: overrides.meta || {},
    ...overrides,
  };
}

/**
 * 创建测试用的 ObservationNode（Layer 3 原子观测单元）
 */
export function createTestObservationNode(overrides: Partial<ObservationNode> = {}): ObservationNode {
  const now = Date.now();
  const id = overrides.id || "test_observation";
  return {
    id,
    type: "observation",
    name: overrides.name || id,
    short_label: overrides.short_label || id.slice(0, 20),
    description: overrides.description || "",
    status: overrides.status || "active",
    source: overrides.source || "autonomous",
    version: overrides.version || "1.0",
    domain: overrides.domain || "test",
    observation_type: overrides.observation_type || "log",
    observer_id: overrides.observer_id || "test_observer",
    observation_frame: overrides.observation_frame || "test:test:default",
    event_time: overrides.event_time || now,
    ingest_time: overrides.ingest_time || now,
    payload: overrides.payload || {},
    trace_id: overrides.trace_id,
    span_id: overrides.span_id,
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    meta: overrides.meta || {},
    ...overrides,
  };
}

/**
 * 创建测试用的 SignalNode（Layer 4A 显著事件）
 */
export function createTestSignalNode(overrides: Partial<SignalNode> = {}): SignalNode {
  const now = Date.now();
  const id = overrides.id || "test_signal";
  return {
    id,
    type: "signal",
    name: overrides.name || id,
    short_label: overrides.short_label || id.slice(0, 20),
    description: overrides.description || "",
    status: overrides.status || "active",
    source: overrides.source || "autonomous",
    version: overrides.version || "1.0",
    domain: overrides.domain || "test",
    signal_type: overrides.signal_type || "anomaly_detected",
    severity: overrides.severity || "info",
    confidence: overrides.confidence ?? 0.8,
    subject_node_ids: overrides.subject_node_ids || [],
    source_event_ids: overrides.source_event_ids,
    payload: overrides.payload || {},
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    meta: overrides.meta || {},
    ...overrides,
  };
}

/**
 * 创建测试用的 IncidentNode（Layer 4A 风险实例化）
 */
export function createTestIncidentNode(overrides: Partial<IncidentNode> = {}): IncidentNode {
  const now = Date.now();
  const id = overrides.id || "test_incident";
  return {
    id,
    type: "incident",
    name: overrides.name || id,
    short_label: overrides.short_label || id.slice(0, 20),
    description: overrides.description || "",
    status: overrides.status || "active",
    source: overrides.source || "autonomous",
    version: overrides.version || "1.0",
    domain: overrides.domain || "test",
    incident_status: overrides.incident_status || "open",
    category: overrides.category || "anomaly",
    triggering_signal_ids: overrides.triggering_signal_ids || [],
    opened_at: overrides.opened_at || now,
    closed_at: overrides.closed_at,
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    meta: overrides.meta || {},
    ...overrides,
  };
}
