# A1-a3 · 土（Earth） · 设计

> **认知动作**：生(design, **K→K**) — 知道很多 → 理解关系
> **输入**：a2 知识抽取
> **输出**：5 个 interface 完整设计 + NodeType 联合 + AnyWorldNode 联合 + 5 个 validator + 5 个 test helper

## 1. NodeType 联合扩展

```typescript
// src/object_layer/nodes.ts:7
export type NodeType =
  // ── 旧 4 类（不动） ──
  | "structure"
  | "flow"
  | "artifact"
  | "intent_snapshot"
  // ── Layer 1 新增 ──
  | "concept"           // 内容层所指（领域本体概念）
  | "symbol"            // 表达层约定符号载体（如 C-Language 字符）
  // ── Layer 3 新增 ──
  | "observation"       // 原子观测单元
  // ── Layer 4A 新增 ──
  | "signal"            // 显著事件
  | "incident";         // 风险实例化
```

## 2. 五个新 interface 设计

### 2.1 ConceptNode

```typescript
export interface ConceptNode extends WorldNode {
  type: "concept";
  concept_id: string;            // 全局唯一概念标识（如 "search_intent"）
  definition: string;            // 自然语言定义
  related_concepts?: string[];   // 关联概念 ID
}
```

### 2.2 SymbolNode

```typescript
export interface SymbolNode extends WorldNode {
  type: "symbol";
  symbol_form: "c_language" | "unicode" | "ascii_token";
  surface: string;               // 实际字符（如 "⟁"）
  paradigmatic_class: string;    // 类别（如 "generation_factor"）
  stipulated_semantics: string;  // 约定语义（中文释义）
  human_readable_name?: string;  // 单字短名（如 "澈"）
}
```

### 2.3 ObservationNode

```typescript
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
```

### 2.4 SignalNode

```typescript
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
  subject_node_ids: string[];     // 信号涉及哪些节点
  source_event_ids?: string[];    // 从哪些 ObservationEvent 派生
  payload: Record<string, any>;
}
```

### 2.5 IncidentNode

```typescript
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
```

## 3. AnyWorldNode 联合扩展

```typescript
export type AnyWorldNode =
  | StructureNode
  | FlowNode
  | ArtifactNode
  | IntentSnapshotNode
  | ConceptNode          // ★ 新
  | SymbolNode           // ★ 新
  | ObservationNode      // ★ 新
  | SignalNode           // ★ 新
  | IncidentNode;        // ★ 新
```

## 4. validators.ts · 5 个守卫

```typescript
export function isConceptNode(node: unknown): node is ConceptNode {
  if (!isBaseWorldNode(node)) return false;
  const n = node as Record<string, unknown>;
  return n.type === "concept" && isString(n.concept_id) && isString(n.definition);
}

export function isSymbolNode(node: unknown): node is SymbolNode {
  if (!isBaseWorldNode(node)) return false;
  const n = node as Record<string, unknown>;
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
  const n = node as Record<string, unknown>;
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
  const n = node as Record<string, unknown>;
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
  const n = node as Record<string, unknown>;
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
```

## 5. tests/helpers/test_nodes.ts · 5 个 helper

```typescript
export function createTestConceptNode(overrides: Partial<ConceptNode> = {}): ConceptNode {
  const now = Date.now();
  const id = overrides.id || "test_concept";
  return {
    id, type: "concept",
    name: overrides.name || id,
    short_label: overrides.short_label || id.slice(0, 20),
    description: overrides.description || "",
    status: overrides.status || "active",
    source: overrides.source || "human",
    version: overrides.version || "1.0",
    domain: overrides.domain || "test",
    concept_id: overrides.concept_id || id,
    definition: overrides.definition || "test concept",
    related_concepts: overrides.related_concepts,
    created_at: overrides.created_at || now,
    updated_at: overrides.updated_at || now,
    meta: overrides.meta || {},
    ...overrides,
  };
}

// 类似 5 个 helper（SymbolNode / ObservationNode / SignalNode / IncidentNode）
```

## 6. 兼容性

| 项 | 状态 |
|---|---|
| `withNodeCoreDefaults` | 不动（type-agnostic） |
| `addNode/queryNodes/getNeighbors` | 不动（联合自动扩展） |
| `Record<NodeType, number>` 类型 | 自动接 9 类（statistics 不需 patch） |
| 现有 4 类节点行为 | 0 影响 |
| 旧测试 | 0 影响 |
| 持久化层 | 不需 schema 变更（type 字段已是 string） |

## 7. 鉴别字段冲突检查

新加的 5 个 type 字面量（concept/symbol/observation/signal/incident）**不与**任何旧字段冲突——validators 中 `n.type === "..."` 检查精确，无歧义。

## 8. 与 A2/A3 Sprint 的接口预留

A2 (C-1 SymbolNode 一等公民) 将：
- 调用 `addNode({type: "symbol", ...})` seed 19 个 C-Language 符号
- 不需要 A1 之外的接口改动

A3 (C-3 C-Annotation 边) 将：
- 在 EdgeRelation 加 `c_annotated_as`
- 用 `add_edge({from: <node>, to: <symbol>, relation: "c_annotated_as"})` 标注
- 不需要 A1 之外的接口改动

A1 设计就此**完成**且**自封**——不依赖未来 Sprint。

## 9. 改动文件清单（最终）

| 文件 | 改动 | 行数估算 |
|---|---|---|
| `src/object_layer/nodes.ts` | NodeType 9 → 9, 5 新 interface, AnyWorldNode 联合 | +90 |
| `src/object_layer/validators.ts` | 5 守卫 + isAnyWorldNode 扩展 | +75 |
| `tests/helpers/test_nodes.ts` | 5 helper | +120 |
| `tests/object_layer/nodes.test.ts` (新) | 5 类节点最小测试 | +150 |
| **合计** | | **+435** |

略超 a1 估的 270——但加 helper + 测试是必要质量保障，可接受。

## 10. 自指（设计本身的反身性）

a3 设计的是**世界模型自身的扩展**——5 个新节点类型让世界模型获得：

- `concept` → "我用什么概念思考"
- `symbol` → "我用什么符号表达"
- `observation` → "我看到了什么"
- `signal` → "哪些是显著的"
- `incident` → "哪里出问题了"

这正是 5-atom 认知循环的**世界模型版本**——我们不是在为它加功能，是在让它**获得自我观察的能力**。

## 11. 状态

- ✓ a3 完成
- → 进入 a4 水（产出）
