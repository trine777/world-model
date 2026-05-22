import type {
  AnyWorldNode,
  ArtifactNode,
  ConceptNode,
  FlowNode,
  IncidentNode,
  IntentSnapshotNode,
  ObservationNode,
  SignalNode,
  StructureNode,
  SymbolNode,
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

export function isConceptNode(node: unknown): node is ConceptNode {
  if (!isBaseWorldNode(node)) return false;
  const n = node as unknown as Record<string, unknown>;
  return (
    n.type === "concept" &&
    isString(n.concept_id) &&
    isString(n.definition)
  );
}

export function isSymbolNode(node: unknown): node is SymbolNode {
  if (!isBaseWorldNode(node)) return false;
  const n = node as unknown as Record<string, unknown>;
  const validForms = new Set(["c_language", "unicode", "ascii_token"]);
  return (
    n.type === "symbol" &&
    isString(n.symbol_form) && validForms.has(n.symbol_form as string) &&
    isString(n.surface) &&
    isString(n.paradigmatic_class) &&
    isString(n.stipulated_semantics)
  );
}

export function isObservationNode(node: unknown): node is ObservationNode {
  if (!isBaseWorldNode(node)) return false;
  const n = node as unknown as Record<string, unknown>;
  const validTypes = new Set(["log", "metric", "span", "state_change", "execution"]);
  return (
    n.type === "observation" &&
    isString(n.observation_type) && validTypes.has(n.observation_type as string) &&
    isString(n.observer_id) &&
    isString(n.observation_frame) &&
    isNumber(n.event_time) &&
    isNumber(n.ingest_time) &&
    isRecord(n.payload)
  );
}

export function isSignalNode(node: unknown): node is SignalNode {
  if (!isBaseWorldNode(node)) return false;
  const n = node as unknown as Record<string, unknown>;
  const validTypes = new Set([
    "threshold_crossed", "pattern_matched", "anomaly_detected",
    "drift_detected", "silent_failure", "human_flagged"
  ]);
  const validSev = new Set(["info", "warn", "critical"]);
  return (
    n.type === "signal" &&
    isString(n.signal_type) && validTypes.has(n.signal_type as string) &&
    isString(n.severity) && validSev.has(n.severity as string) &&
    isNumber(n.confidence) &&
    Array.isArray(n.subject_node_ids) &&
    isRecord(n.payload)
  );
}

export function isIncidentNode(node: unknown): node is IncidentNode {
  if (!isBaseWorldNode(node)) return false;
  const n = node as unknown as Record<string, unknown>;
  const validStatus = new Set([
    "open", "investigating", "mitigated", "closed", "false_alarm", "auto_archived"
  ]);
  const validCat = new Set([
    "anomaly", "drift", "regression", "saturation", "contradiction", "silent_failure"
  ]);
  return (
    n.type === "incident" &&
    isString(n.incident_status) && validStatus.has(n.incident_status as string) &&
    isString(n.category) && validCat.has(n.category as string) &&
    Array.isArray(n.triggering_signal_ids) &&
    isNumber(n.opened_at)
  );
}

export function isAnyWorldNode(node: unknown): node is AnyWorldNode {
  return (
    isStructureNode(node) ||
    isFlowNode(node) ||
    isArtifactNode(node) ||
    isIntentSnapshotNode(node) ||
    isConceptNode(node) ||
    isSymbolNode(node) ||
    isObservationNode(node) ||
    isSignalNode(node) ||
    isIncidentNode(node)
  );
}

