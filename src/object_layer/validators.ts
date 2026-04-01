import type {
  AnyWorldNode,
  ArtifactNode,
  FlowNode,
  IntentSnapshotNode,
  StructureNode,
  WorldNode
} from "./nodes.js";

function isString(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}

function isNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function isBaseWorldNode(node: unknown): node is WorldNode {
  if (!isRecord(node)) return false;
  return (
    isString(node.id) &&
    isString(node.type) &&
    isString(node.version) &&
    isString(node.domain) &&
    isNumber(node.created_at) &&
    isNumber(node.updated_at) &&
    isRecord(node.meta)
  );
}

export function isStructureNode(node: unknown): node is StructureNode {
  if (!isBaseWorldNode(node)) return false;
  const n = node as unknown as Record<string, unknown>;
  return n.type === "structure" && isString(n.structure_type) && isRecord(n.schema);
}

export function isFlowNode(node: unknown): node is FlowNode {
  if (!isBaseWorldNode(node)) return false;
  const n = node as unknown as Record<string, unknown>;
  const validStatus = new Set(["draft", "active", "completed", "failed", "archived"]);
  return (
    n.type === "flow" &&
    Array.isArray(n.inputs) &&
    Array.isArray(n.outputs) &&
    Array.isArray(n.steps) &&
    isString(n.status) &&
    validStatus.has(n.status)
  );
}

export function isArtifactNode(node: unknown): node is ArtifactNode {
  if (!isBaseWorldNode(node)) return false;
  const n = node as unknown as Record<string, unknown>;
  return (
    n.type === "artifact" &&
    isString(n.artifact_type) &&
    isString(n.content_ref) &&
    isRecord(n.eval_metrics)
  );
}

export function isIntentSnapshotNode(node: unknown): node is IntentSnapshotNode {
  if (!isBaseWorldNode(node)) return false;
  const n = node as unknown as Record<string, unknown>;
  const validSource = new Set(["autonomous", "injected", "blended"]);
  return (
    n.type === "intent_snapshot" &&
    isString(n.source) &&
    validSource.has(n.source) &&
    isNumber(n.confidence) &&
    isNumber(n.stability) &&
    isNumber(n.exploration) &&
    isNumber(n.completeness) &&
    isNumber(n.coherence) &&
    isNumber(n.expression) &&
    isNumber(n.expansion) &&
    isNumber(n.importance) &&
    isNumber(n.alpha) &&
    isNumber(n.computed_at)
  );
}

export function isAnyWorldNode(node: unknown): node is AnyWorldNode {
  return (
    isStructureNode(node) ||
    isFlowNode(node) ||
    isArtifactNode(node) ||
    isIntentSnapshotNode(node)
  );
}

