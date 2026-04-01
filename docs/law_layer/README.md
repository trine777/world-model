# 规律层（Law / Constraint Layer）模块设计

## 1. 模块定位

规律层是世界的"物理定律"，为世界演化提供硬约束。任何对象层的状态变更，在写入前后都必须经过规律层校验。

职责边界：
- **负责**：连贯性校验、可组合性校验、可演化性评估与版本管理
- **不负责**：行为解释（行为层）、意图计算（意向层）、状态存储（对象层）

**依赖关系**：
- Coherence Engine 与 Composition Engine 完全独立于 Intent Layer，只读对象层
- Evolution Engine 对 Intent Layer 有单向读依赖（读意图张量，不写意图）
- 依赖链：`Object Layer -> Coherence/Composition -> Intent -> Evolution`，无循环

## 2. 三引擎架构

```
BehaviorRecord (待写入)
      |
      v
+-------------------------------------------------+
|                 Law Layer                        |
|                                                  |
|  +---------------------------------------------+|
|  |         Pre-Check（写入前校验）               ||
|  |                                             ||
|  |  +--------------+  +--------------------+   ||
|  |  |  Coherence   |  |   Composition      |   ||
|  |  |  Engine      |  |   Engine           |   ||
|  |  |              |  |                    |   ||
|  |  | Schema一致性  |  | IO规范兼容性        |   ||
|  |  | 流程一致性    |  | 步骤类型匹配        |   ||
|  |  | 语义一致性    |  | 适配器建议          |   ||
|  |  | 引用完整性    |  |                    |   ||
|  |  +--------------+  +--------------------+   ||
|  |         -> pass / reject / warn               ||
|  +---------------------------------------------+|
|                      |                           |
|                      v                           |
|              State Update (对象层写入)             |
|                      |                           |
|                      v                           |
|  +---------------------------------------------+|
|  |         Post-Check（写入后校验）              ||
|  |                                             ||
|  |  +--------------------------------------+   ||
|  |  |         Evolution Engine             |   ||
|  |  |                                      |   ||
|  |  |  版本树完整性检查                      |   ||
|  |  |  演化评估（读 IntentTensor）           |   ||
|  |  |  -> pass / rollback / flag            |   ||
|  |  +--------------------------------------+   ||
|  +---------------------------------------------+|
+-------------------------------------------------+
```

### 2.1 PreCheckPipeline

`PreCheckPipeline`（`src/law_layer/precheck_pipeline.ts`）编排前置校验引擎：

```typescript
class PreCheckPipeline {
  check(graph: WorldGraph, behavior: BehaviorRecord): LawCheckResult;
}

interface LawCheckResult {
  passed: boolean;
  violations: string[];
}
```

## 3. 连贯性引擎（Coherence Engine）

保障世界状态在结构与语义上的一致性。在状态写入前执行。

### 3.1 校验规则

| 规则 ID | 校验项 | 规则描述 | 触发时机 | 违规处理 |
|---------|--------|----------|----------|----------|
| LAW-001 | Schema 一致性 | 三级策略：每个 Structure 可配置 `level`（strict/backward_compatible/relaxed），默认 backward_compatible。支持 `fieldRenames` 映射。 | Structure 更新 | reject |
| LAW-002 | 引用完整性 | 边指向的两端节点必须存在且未被 archived，域一致 | 边创建 | reject |
| LAW-003 | 流程一致性 | Flow 拓扑无非法环路（DAG 校验）、无破碎边（步骤间连接完整） | Flow 创建/更新 | reject |
| LAW-004 | 语义一致性 | 同 ID 对象在全图中语义稳定，不允许 type 变更 | 任意节点更新 | reject |

> **v0 待实现**：
> - 版本连续性检查（节点版本号单调递增）
> - 域归属一致检查（节点 domain 字段不可变更）

### 3.2 Schema 兼容性矩阵

`SchemaCoherenceEngine`（`src/law_layer/schema_coherence_engine.ts`）：

```typescript
interface SchemaCheckOptions {
  level: "strict" | "backward_compatible" | "relaxed";
  fieldRenames?: Record<string, string>;  // { oldName: newName }
}
```

| 变更类型 | strict | backward_compatible | relaxed |
|----------|--------|---------------------|---------|
| 新增字段 | reject | pass | pass |
| 删除字段 | reject | reject | reject |
| 字段类型不变 | pass | pass | pass |
| 字段类型放宽 | reject | reject | pass |
| 字段类型收窄 | reject | reject | reject |
| 重命名（无 mapping） | reject | reject | reject |
| 重命名（有 mapping） | reject | pass | pass |

### 3.3 校验结果

所有引擎统一使用 `LawCheckResult`：

```typescript
interface LawCheckResult {
  passed: boolean;
  violations: string[];    // 违规描述列表，格式: "[LAW-00X] 描述"
}
```

## 4. 可组合性引擎（Composition Engine）

保障对象之间可被安全拼接与复用。在状态写入前执行。

### 4.1 校验规则

| 规则 ID | 校验项 | 规则描述 | 触发时机 | 违规处理 |
|---------|--------|----------|----------|----------|
| LAW-005 | IO 规范兼容 | Flow 相邻步骤间的输出类型必须匹配下一步骤的输入类型，使用共享 IOMatchEngine（strict 模式） | Flow 创建/更新 | 先查适配器，有则 pass with warning，无则 reject |
| LAW-006 | 循环依赖检测 | Structure 之间的 `depends_on` 关系不得形成环 | 边创建 | reject |

> **v0 待实现**：
> - 器官钉 IO 可拼接性检查（CMP-002）
> - 产物类型匹配校验（Flow outputs 类型与 Artifact 类型一致性）

### 4.2 IOMatchEngine 集成

Composition Engine 使用共享模块 `IOMatchEngine`（`src/shared/io_match_engine.ts`）进行类型匹配：

```typescript
interface IOMatchEngine {
  match(output: IOSignature, input: IOSignature, mode: "strict" | "loose"): IOMatchResult;
}

interface IOMatchResult {
  compatible: boolean;
  match_score: number;           // [0, 1]
  field_matches: FieldMatch[];
  missing_fields: string[];
  extra_fields: string[];
  type_mismatches: TypeMismatch[];
}
```

- Law Layer 使用 `strict` 模式：要求字段名完全覆盖 + 类型严格兼容
- Reasoning Layer 使用 `loose` 模式：字段交集 > 70% 即可

### 4.3 适配器自动查询

当 IOMatchEngine 返回 `compatible: false` 时，Composition Engine 自动查询适配器注册表：

```typescript
interface AdapterRegistry {
  findAdapter(from: IOSignature, to: IOSignature): AdapterSuggestion | null;
}

interface AdapterSuggestion {
  from_type: string;
  to_type: string;
  adapter_name: string;
  confidence: number;
  description: string;
  auto_applicable: boolean;
}
```

### 4.4 Composition 校验结果

```typescript
interface CompositionCheckResult {
  passed: boolean;
  violations: string[];
  warnings: string[];           // 有适配器可用时的警告
  adapter_suggestions: AdapterSuggestion[];
}
```

## 5. 可演化性引擎（Evolution Engine）

管理世界的版本演化，在状态写入后执行。是唯一读取 IntentTensor 的规律层引擎。

### 5.1 职责

1. **版本树管理**（LAW-008）：维护 `evolves_from` 边的完整性，确保版本链无断裂
2. **演化评估**（LAW-009）：新版本引入后，评估是否破坏整体连贯性与可组合性
3. **stale 节点标记**：对下游受影响节点标记为 stale

### 5.2 配置阈值

```typescript
interface EvolutionThresholds {
  coherence_delta_max: number;   // 默认 0.3，coherence 变化量超过此值触发 rollback
  stale_threshold: number;       // 默认 0.15，下游节点 coherence delta 超过此值标记 stale
}
```

### 5.3 评估结果

```typescript
interface EvolutionAssessmentResult {
  passed: boolean;
  rollback_required: boolean;
  stale_nodes: string[];         // 需要标记为 stale 的下游节点 ID
  coherence_delta: number;       // 连贯性变化量
  details: string[];             // 评估详情
}
```

评估逻辑：
- 读取当前 IntentTensor 的 `coherence` 值作为基线
- 计算新版本引入后的 coherence_delta
- `coherence_delta > coherence_delta_max` -> `rollback_required: true`
- 对直接下游节点计算影响，超过 `stale_threshold` 的标记为 stale

> **v0 待实现**：
> - 显式演化决策枚举（retain/deprecate/proliferate/rollback/flag）
> - 级联回滚机制（CascadeRollbackResult）
> - rollback 自动触发 IntentSnapshot 快照
> - `composability_delta`、`deprecate_usage_threshold`、`proliferate_exploration_min` 阈值

## 6. 校验时序

在事件驱动主循环中，规律层的介入点：

```
BehaviorRecord
      |
      v
  Pre-Check (PreCheckPipeline)
  |  CoherenceEngine.check(graph, behavior)
  |  CompositionEngine.check(graph, behavior)
  |
  |  任一 reject -> 拒绝写入，返回违规信息
  |  全部 pass   -> 继续
  +-------------------------------------------+
      |
      v
  State Update (对象层写入)
      |
      v
  Post-Check
  |  EvolutionEngine.assess(graph, diff, intent?)
  |
  |  rollback_required -> 撤销本次写入
  |  stale_nodes       -> 标记下游待检查
  |  passed            -> 正常继续
  +-------------------------------------------+
```
