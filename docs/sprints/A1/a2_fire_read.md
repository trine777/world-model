# A1-a2 · 火（Fire） · 精读

> **认知动作**：構(extract, **D→K**) — 知道一点 → 知道很多
> **输入**：a1 影响范围
> **输出**：约束清单 + 类型签名风格 + 测试模式

## 1. nodes.ts 关键代码点（精读后的提炼）

### 1.1 NodeType 联合是字符串字面量（行 7）

```typescript
export type NodeType = "structure" | "flow" | "artifact" | "intent_snapshot";
```

**约束**：扩展时只能加新字面量，不能改变现有 4 个的值。

### 1.2 NodeCore 是所有节点的公共基（行 16-29）

```typescript
export interface NodeCore {
  id: string;
  type: NodeType;
  name: string;
  short_label: string;          // ≤ 20 字符建议
  description: string;
  status: NodeStatus;
  source: NodeSource;
  version: string;
  domain: string;
  created_at: number;
  updated_at: number;
  meta: Record<string, any>;
}
```

**约束**：5 个新接口必须 `extends NodeCore`，不能省字段。

### 1.3 NodeStatus / NodeSource 已有枚举（行 9-10）

```typescript
NodeStatus = "draft" | "active" | "deprecated" | "completed" | "failed" | "archived";
NodeSource = "human" | "ai" | "imported" | "autonomous" | "injected" | "blended";
```

**约束**：5 个新节点 type=`"observation"|"signal"|"incident"|"concept"|"symbol"` 时仍用现有 status/source 枚举，不增加新枚举值。

### 1.4 withNodeCoreDefaults 模式（行 54-70）

```typescript
export function withNodeCoreDefaults<T extends Partial<WorldNode>>(node: T): T & WorldNode {
  // ...
  return {
    name: node.name || metaName || id,
    short_label: ...,
    description: ...,
    status: (node.status || "active") as NodeStatus,
    source: (node.source || "human") as NodeSource,
    created_at: ...,
    updated_at: ...,
    meta: node.meta || {},
    ...node,
  } as T & WorldNode;
}
```

**关键观察**：此函数**不区分 type**——它只填 NodeCore 默认字段。所以新增 5 类节点**无需改 withNodeCoreDefaults**。

### 1.5 已有 4 接口的命名模式

| 接口 | 鉴别字段 | 数据字段 |
|---|---|---|
| StructureNode | `type: "structure"` + `structure_type: string` | `schema: Record<string, any>` |
| FlowNode | `type: "flow"` | `inputs / outputs / steps` + status 收窄 |
| ArtifactNode | `type: "artifact"` + `artifact_type: string` | `content_ref / produced_by? / eval_metrics` |
| IntentSnapshotNode | `type: "intent_snapshot"` + `source` 收窄 | 7 维数值 + `alpha / computed_at` |

**风格抽取**：
- 每个 interface 都用 `type: "<literal>"` 字面量限定（type narrowing）
- 名称 `XxxNode`，`extends WorldNode, NodeWithChildren`（如需子）
- 鉴别 + 子类型字段（如 `structure_type` / `artifact_type`）

## 2. validators.ts 模式（行 22-94）

### 2.1 二级守卫结构

```
isBaseWorldNode → 检 NodeCore 字段
isStructureNode → isBaseWorldNode + 检 type === "structure" + 检子字段
...
isAnyWorldNode  → 联合 isXxxNode
```

**约束**：5 个新守卫必须遵循同样模式 + 加进 `isAnyWorldNode`。

### 2.2 helper 已就绪

```typescript
isString, isNumber, isRecord
```

**约束**：复用，不引入新 helper。

## 3. test_nodes.ts 模式（tests/helpers/）

每个 `createTestXxxNode` helper 提供 sensible defaults + override pattern。

**约束**：5 个新节点应有对应 `createTest{Observation|Signal|Incident|Concept|Symbol}Node` helper。

## 4. 现有测试覆盖了哪些行为？

| 测试文件 | 覆盖什么 |
|---|---|
| `tests/object_layer/world_graph.test.ts` | addNode/getNode/queryNodes/getNeighbors |
| `tests/object_layer/category_laws.test.ts` | 范畴论 morphism 合成律 |
| `tests/law_layer/coherence_engine.test.ts` | schema 一致性 |
| `tests/law_layer/composition_engine.test.ts` | IO 兼容性 |
| `tests/law_layer/semantic_consistency_engine.test.ts` | NodeType 不变性 |

**关键**：`tests/law_layer/semantic_consistency_engine.test.ts:8` 的 `node()` helper 仅传 `type: "structure"|"artifact"`——加新类型**不会破坏**这个测试，但应增加新类型的不变性测试。

## 5. 5 个新接口的语义抽取（来自前面所有理论 + C-Language）

按 `clanguage_centric_completion_plan.md` + `skyeye_epistemology.md` + `skyeye_evolution.md`：

### ConceptNode（Layer 1 / 所指）

字段假设（a3 设计时确认）：
- `concept_id: string` — 全局唯一概念标识
- `definition: string` — 自然语言定义
- `related_concepts: string[]` — 关联概念（domain 内）

### SymbolNode（Layer 1 / 约定符号载体）

字段（来自 C-Language semiotic_theory_upgrade.md UPGRADE-04A 设计）：
- `symbol_form: 'c_language' | 'unicode' | 'ascii_token'`
- `surface: string` — 实际字符（如 `⟁`）
- `paradigmatic_class: string` — 类别（generation_factor / directive_base / directive_plus）
- `stipulated_semantics: string` — 约定语义
- `human_readable_name?: string` — 单字短名（A2 Sprint 时启用 seed）

### ObservationNode（Layer 3 · evolution v0.3 简化）

字段：
- `observation_type: 'log' | 'metric' | 'span' | 'state_change' | 'execution'`
- `observer_id: string` — 谁观察的
- `observation_frame: string` — 哪个视角（domain/world/scope）
- `event_time: number` + `ingest_time: number` — 双时间轴
- `payload: Record<string, any>`

### SignalNode（Layer 4A）

字段：
- `signal_type: 'threshold_crossed' | 'pattern_matched' | 'anomaly_detected' | 'drift_detected' | 'silent_failure' | 'human_flagged'`
- `severity: 'info' | 'warn' | 'critical'`
- `confidence: number`
- `subject_node_ids: string[]` — 信号涉及哪些节点
- `payload: Record<string, any>`

### IncidentNode（Layer 4A）

字段：
- `incident_status: 'open' | 'investigating' | 'mitigated' | 'closed' | 'false_alarm' | 'auto_archived'`
- `category: 'anomaly' | 'drift' | 'regression' | 'saturation' | 'contradiction' | 'silent_failure'`
- `triggering_signal_ids: string[]`
- `opened_at: number`
- `closed_at?: number`

## 6. 知识沉淀

a2 完成后，已"知道很多"：
- 命名模式：XxxNode + `type: "<literal>"` 鉴别字段
- 类型守卫：二级（base + 子类）
- 测试 helper：`createTestXxxNode` + override 模式
- withNodeCoreDefaults 不区分 type，新接口零侵入

接下来 a3（土）将"理解关系" → 把这些字段组合成连贯的 5 个 interface 设计。

## 7. 状态

- ✓ a2 完成
- → 进入 a3 土（设计）
