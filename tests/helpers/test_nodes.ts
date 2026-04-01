// ============================================================
// 测试辅助函数 - 用于创建符合新NodeCore规范的测试节点
// ============================================================

import type { StructureNode, FlowNode, ArtifactNode, IntentSnapshotNode } from "../../src/object_layer/nodes.js";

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
