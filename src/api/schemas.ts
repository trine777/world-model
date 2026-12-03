// ============================================================
// API-009: Zod 请求校验 schemas
// ============================================================

import { z } from "zod";

// --- World Management (API-002) ---

export const CreateWorldSchema = z.object({
  domain: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/, "Invalid domain format"),
  meta: z.record(z.string(), z.unknown()).optional(),
});

// --- Event Ingestion (API-004) ---

const EventSourceSchema = z.object({
  kind: z.enum(["execution_os", "agent", "external", "human", "seed_loader", "plugin", "scheduler", "webhook"]),
  id: z.string().min(1),
  name: z.string().optional(),
});

export const SubmitEventSchema = z.object({
  id: z.string().min(1),
  domain: z.string().min(1),
  type: z.string().min(1),
  source: EventSourceSchema,
  payload: z.unknown(),
  timestamp: z.number().int().positive(),
  trace_id: z.string().optional(),
  idempotency_key: z.string().optional(),
});

export const BatchEventSchema = z.object({
  events: z.array(SubmitEventSchema).min(1).max(100),
});

// --- Intent Injection (API-005) ---

export const InjectIntentSchema = z.object({
  overrides: z.object({
    stability: z.number().min(0).max(1).optional(),
    exploration: z.number().min(0).max(1).optional(),
    completeness: z.number().min(0).max(1).optional(),
    coherence: z.number().min(0).max(1).optional(),
    expression: z.number().min(0).max(1).optional(),
    expansion: z.number().min(0).max(1).optional(),
    importance: z.number().min(0).max(1).optional(),
  }).refine((o) => Object.values(o).some((v) => v !== undefined), {
    message: "At least one dimension override required",
  }),
  mode: z.enum(["override", "nudge", "lock"]),
  reason: z.string().min(1),
  ttl: z.number().int().min(0).optional(),
});

// --- Reasoning (API-006) ---

export const RunReasoningSchema = z.object({
  modules: z.array(z.enum(["gap", "composition", "evolution", "emergence"])).optional(),
});

export const RouteNailsSchema = z.object({
  task: z.string().min(1),
  context: z.string().optional(),
  max_nails: z.number().int().min(1).max(50).optional(),
});

export const ApplyGuidanceSchema = z.object({
  max_priority: z.enum(["critical", "recommended", "optional"]).default("recommended"),
  dry_run: z.boolean().default(false),
  max_iterations: z.number().int().min(1).max(5).default(1),
});

// --- Validate (API-007) ---

export const ValidateSchema = z.object({
  records: z.array(z.object({
    id: z.string().min(1),
    event_id: z.string().min(1),
    domain: z.string().min(1),
    behavior_type: z.enum(["interpret", "plan", "generate", "act", "evaluate", "remember"]),
    target_objects: z.array(z.string()),
    payload: z.unknown(),
    interpretation_path: z.enum(["rule", "llm"]),
    timestamp: z.number(),
    confidence: z.number().optional(),
    degraded: z.boolean().optional(),
  })).min(1),
});

// --- Graph Write (API-010) ---

const NodeTypeEnum = z.enum([
  "structure", "flow", "artifact", "intent_snapshot",
  "concept", "symbol", "observation", "signal", "incident",
]);
const EdgeRelationEnum = z.enum([
  "depends_on", "produces", "references", "evolves_from",
  "evaluated_by", "feedback_to", "cross_ref", "cross_depends",
  "identity",
]);

const BaseNodeFields = {
  id: z.string().min(1),
  name: z.string().min(1).default(""),
  short_label: z.string().min(1).max(50).default(""),
  description: z.string().max(500).default(""),
  status: z.enum(["draft", "active", "deprecated", "completed", "failed", "archived"]).default("active"),
  source: z.enum(["human", "ai", "imported", "autonomous", "injected", "blended"]).default("human"),
  version: z.string().min(1).default("1.0"),
  meta: z.record(z.string(), z.unknown()).default({}),
  children: z.array(z.object({
    child_id: z.string().min(1),
    relation: z.string().min(1),
    order: z.number().int().optional(),
    meta: z.record(z.string(), z.unknown()).optional(),
  })).optional(),
};

export const AddStructureNodeSchema = z.object({
  ...BaseNodeFields,
  type: z.literal("structure"),
  structure_type: z.string().min(1),
  schema: z.record(z.string(), z.unknown()).default({}),
});

export const AddFlowNodeSchema = z.object({
  ...BaseNodeFields,
  type: z.literal("flow"),
  inputs: z.array(z.string()).default([]),
  outputs: z.array(z.string()).default([]),
  steps: z.array(z.object({
    step_id: z.string().min(1),
    name: z.string().min(1),
    inputs: z.array(z.string()).default([]),
    outputs: z.array(z.string()).default([]),
    executor: z.string().optional(),
    condition: z.string().optional(),
    next_if_pass: z.string().optional(),
    next_if_fail: z.string().optional(),
    next_if_uncertain: z.string().optional(),
    loop: z.object({
      actions: z.array(z.string().min(1)).min(1),
      max_iterations: z.number().int().min(1).max(10),
      exit_condition: z.string().optional(),
    }).optional(),
    execution_mode: z.enum(["sequential", "parallel"]).optional(),
    config: z.record(z.string(), z.unknown()).optional(),
  })).default([]),
  status: z.enum(["draft", "active", "completed", "failed", "archived"]).default("draft"),
});

export const AddArtifactNodeSchema = z.object({
  ...BaseNodeFields,
  type: z.literal("artifact"),
  artifact_type: z.string().min(1),
  content_ref: z.string().min(1),
  produced_by: z.string().optional(),
  eval_metrics: z.record(z.string(), z.number()).default({}),
});

export const AddIntentSnapshotNodeSchema = z.object({
  ...BaseNodeFields,
  type: z.literal("intent_snapshot"),
  source: z.enum(["autonomous", "injected", "blended"]),
  confidence: z.number().min(0).max(1),
  stability: z.number().min(0).max(1),
  exploration: z.number().min(0).max(1),
  completeness: z.number().min(0).max(1),
  coherence: z.number().min(0).max(1),
  expression: z.number().min(0).max(1),
  expansion: z.number().min(0).max(1),
  importance: z.number().min(0).max(1),
  alpha: z.number().min(0).max(1).default(0.5),
  computed_at: z.number().int().positive(),
  snapshot_reason: z.string().optional(),
});

// ── Sprint A1 新增 5 类节点 zod schema（Layer 1 + 3 + 4A）──

export const AddConceptNodeSchema = z.object({
  ...BaseNodeFields,
  type: z.literal("concept"),
  concept_id: z.string().min(1),
  definition: z.string().min(1),
  related_concepts: z.array(z.string()).optional(),
});

export const AddSymbolNodeSchema = z.object({
  ...BaseNodeFields,
  type: z.literal("symbol"),
  symbol_form: z.enum(["c_language", "unicode", "ascii_token"]),
  surface: z.string().min(1),
  paradigmatic_class: z.string().min(1),
  stipulated_semantics: z.string().min(1),
  human_readable_name: z.string().optional(),
});

export const AddObservationNodeSchema = z.object({
  ...BaseNodeFields,
  type: z.literal("observation"),
  observation_type: z.enum(["log", "metric", "span", "state_change", "execution"]),
  observer_id: z.string().min(1),
  observation_frame: z.string().min(1),
  event_time: z.number().int(),
  ingest_time: z.number().int(),
  payload: z.record(z.string(), z.unknown()).default({}),
  trace_id: z.string().optional(),
  span_id: z.string().optional(),
});

export const AddSignalNodeSchema = z.object({
  ...BaseNodeFields,
  type: z.literal("signal"),
  signal_type: z.enum([
    "threshold_crossed", "pattern_matched", "anomaly_detected",
    "drift_detected", "silent_failure", "human_flagged",
  ]),
  severity: z.enum(["info", "warn", "critical"]),
  confidence: z.number().min(0).max(1),
  subject_node_ids: z.array(z.string()).default([]),
  source_event_ids: z.array(z.string()).optional(),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export const AddIncidentNodeSchema = z.object({
  ...BaseNodeFields,
  type: z.literal("incident"),
  incident_status: z.enum([
    "open", "investigating", "mitigated", "closed", "false_alarm", "auto_archived",
  ]),
  category: z.enum([
    "anomaly", "drift", "regression", "saturation", "contradiction", "silent_failure",
  ]),
  triggering_signal_ids: z.array(z.string()).default([]),
  opened_at: z.number().int(),
  closed_at: z.number().int().optional(),
});

export const AddNodeSchema = z.discriminatedUnion("type", [
  AddStructureNodeSchema,
  AddFlowNodeSchema,
  AddArtifactNodeSchema,
  AddIntentSnapshotNodeSchema,
  AddConceptNodeSchema,
  AddSymbolNodeSchema,
  AddObservationNodeSchema,
  AddSignalNodeSchema,
  AddIncidentNodeSchema,
]);

export const AddEdgeSchema = z.object({
  id: z.string().min(1),
  from_node_id: z.string().min(1),
  to_node_id: z.string().min(1),
  relation: EdgeRelationEnum,
  weight: z.number().optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
});

export const BatchGraphSchema = z.object({
  nodes: z.array(AddNodeSchema).max(500).default([]),
  edges: z.array(AddEdgeSchema).max(1000).default([]),
});

// --- Smart World Registration (API-011) ---

export const RegisterItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  short_label: z.string().min(1).max(50).optional(),
  description: z.string().optional(),
  status: z.enum(["draft", "active", "deprecated", "completed", "failed", "archived"]).optional(),
  source: z.enum(["human", "ai", "imported", "autonomous", "injected", "blended"]).optional(),
  version: z.string().optional(),
  category: z.string().optional(),
  tags: z.array(z.string()).optional(),
  inputs: z.array(z.object({ name: z.string(), type: z.string() })).optional(),
  outputs: z.array(z.object({ name: z.string(), type: z.string() })).optional(),
  depends_on: z.array(z.string()).optional(),
  produces: z.array(z.string()).optional(),
  type_hint: z.enum(["structure", "flow", "artifact"]).optional(),
  structure_type: z.string().optional(),
  artifact_type: z.string().optional(),
  content_ref: z.string().optional(),
  // RSN-019: register → box 自动落盘的内联载荷。
  // content 优先于 content_base64，二者都优先于 content_ref(file://)。
  content: z.string().optional(),
  content_base64: z.string().optional(),
  format: z.string().optional(),
  schema: z.record(z.string(), z.unknown()).optional(),
  // RSN-017 (A4): 器官钉 / 行械钉的标准 IO 形态。注册时与 inputs/outputs
  // 等价看待并落进 schema.inputs / schema.outputs，避免导入管线把类型丢掉
  // 导致组合推理拿不到任何匹配信号。
  io_signature: z.object({
    inputs: z.record(z.string(), z.string()).optional(),
    outputs: z.record(z.string(), z.string()).optional(),
  }).optional(),
  children: z.array(z.object({
    child_id: z.string().min(1),
    relation: z.string().min(1),
    order: z.number().int().optional(),
    meta: z.record(z.string(), z.unknown()).optional(),
  })).optional(),
});

export const RegisterWorldSchema = z.object({
  domain: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  meta: z.record(z.string(), z.unknown()).optional(),
  items: z.array(RegisterItemSchema).min(1).max(500),
});

export type RegisterItem = z.infer<typeof RegisterItemSchema>;
export type RegisterWorldInput = z.infer<typeof RegisterWorldSchema>;

// --- Feedback (context/feedback API) ---

export const SubmitFeedbackSchema = z.object({
  domain: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  content: z.string().min(1).max(2000),
  rating: z.number().int().min(1).max(5).optional(),
});

// --- Query params ---

export const PaginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(1000).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

// --- GraphOpLog (Sprint B) ---

export const QueryGraphOpsSchema = z.object({
  since: z.coerce.number().int().nonnegative().optional(),
  until: z.coerce.number().int().nonnegative().optional(),
  operation: z.enum([
    "add_node", "update_node", "remove_node", "add_edge", "remove_edge",
  ]).optional(),
  target_id: z.string().optional(),
  caller_id: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(100),
}).refine(
  (data) => data.since === undefined || data.until === undefined || data.since <= data.until,
  { message: "since must be <= until" }
);
