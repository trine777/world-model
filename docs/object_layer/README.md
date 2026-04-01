# 对象层（Object Layer）模块设计

## 1. 模块定位

对象层是 World Kernel 的状态基底，为世界提供统一本体（ontology）存储。所有世界状态以有向图 World Graph 组织，节点为四类核心对象，边为对象间的关系。

对象层的职责边界：
- **负责**：节点与边的 CRUD、版本管理、图查询、统计指标维护、态射组合
- **不负责**：行为解释（行为层）、约束校验（规律层）、意图计算（意向层）

## 2. World Graph

### 2.1 图结构

```
World Graph = (Nodes, Edges)

Nodes = { Structure, Flow, Artifact, IntentSnapshot }
Edges = { depends_on, produces, references, evolves_from, evaluated_by,
          feedback_to, cross_ref, cross_depends, identity }
```

每个 WorldInstance 持有一个独立的 World Graph 实例，图之间通过 CrossWorldEdge 弱引用。

### 2.2 核心操作

| 操作 | 说明 | 复杂度目标 |
|------|------|-----------|
| `addNode(node)` | 创建节点，自动填充 NodeCore 默认值 | O(1) |
| `updateNode(id, patch)` | 部分更新节点，自动递增版本 | O(1) |
| `removeNode(id)` | 软删除节点，标记 `meta.archived = true`，保留图结构 | O(degree) |
| `getNode(id)` | 按 ID 查询节点 | O(1) |
| `queryNodes(filter)` | 按类型/域/元数据过滤查询（默认排除 archived） | O(n) |
| `addEdge(edge)` | 创建边，校验两端节点存在且未 archived，域一致 | O(1) |
| `removeEdge(id)` | 删除边 | O(1) |
| `getNeighbors(nodeId, direction, relation?)` | 查询邻居节点 | O(degree) |
| `getEdgesFrom(nodeId, relation?)` | 查询从指定节点出发的边 | O(degree) |
| `getEdgesTo(nodeId, relation?)` | 查询指向指定节点的边 | O(degree) |
| `getVersionChain(nodeId)` | 沿 `evolves_from` 边追溯完整版本链 | O(chain_length) |
| `findPath(fromId, toId, relation?)` | BFS 查找最短路径（可按关系类型过滤） | O(n+m) |
| `getSubgraph(nodeIds)` | 提取子图 | O(k * degree) |
| `snapshot()` | 导出图快照（用于持久化/审计） | O(n+m) |

**查询过滤器**：

```typescript
type Direction = "in" | "out" | "both";

interface QueryNodesFilter {
  type?: NodeType;
  domain?: string;
  meta?: Record<string, unknown>;
  includeArchived?: boolean;    // 默认 false，不返回 archived 节点
}
```

## 3. 节点基础结构（NodeCore）

所有节点类型共享 `NodeCore` 基础接口：

```typescript
type NodeType = "structure" | "flow" | "artifact" | "intent_snapshot";
type NodeStatus = "draft" | "active" | "deprecated" | "completed" | "failed" | "archived";
type NodeSource = "human" | "ai" | "imported" | "autonomous" | "injected" | "blended";

interface NodeCore {
  id: string;                    // 全局唯一标识
  type: NodeType;                // 节点类型
  name: string;                  // 完整名称（用于搜索、文档）
  short_label: string;           // 短标签（UI/图上显示，建议<=20字符）
  description: string;           // 1-3行描述（用于tooltip、文档生成）
  status: NodeStatus;            // 生命周期状态
  source: NodeSource;            // 来源（人工创建/AI生成/外部导入）
  version: string;               // 版本号（如 v0.1, v1.0）
  domain: string;                // 所属域
  created_at: number;            // 创建时间戳
  updated_at: number;            // 更新时间戳
  meta: Record<string, any>;     // 扩展元数据
}

interface WorldNode extends NodeCore {}
```

`withNodeCoreDefaults()` 辅助函数可为节点自动填充缺失的核心字段（name、short_label、description、status、source 等），确保向后兼容。

### 3.1 子节点关系（NodeWithChildren）

节点可选地维护层级子关系：

```typescript
interface NodeChild {
  child_id: string;              // 子节点 ID
  relation: string;              // 关系类型（如 "component", "step", "variant"）
  order?: number;                // 排序
  meta?: Record<string, any>;
}

interface NodeWithChildren {
  children?: NodeChild[];
}
```

所有四类节点均实现 `NodeWithChildren`，支持层级结构。

## 4. 四类核心节点

### 4.1 Structure（结构体）

显式结构定义，是世界的"骨架"。

```typescript
interface StructureNode extends WorldNode, NodeWithChildren {
  type: "structure";
  structure_type: string;
  // 可选值: "schema" | "metric_def" | "organ_nail_io" | "page_layout" | ...
  schema: Record<string, any>;
}
```

典型场景：
- 数据 Schema 定义（字段名、类型、约束）
- 指标定义（计算公式、数据源、更新频率）
- 器官钉 IO 规范（输入输出格式、参数约束）
- 页面布局结构

### 4.2 Flow（流）

有向过程，描述任务的执行路径与步骤编排。

```typescript
interface FlowNode extends WorldNode, NodeWithChildren {
  type: "flow";
  inputs: string[];       // 全局输入节点 ID
  outputs: string[];      // 全局输出节点 ID
  steps: FlowStep[];
  status: "draft" | "active" | "completed" | "failed" | "archived";
}

interface FlowStep {
  step_id: string;
  name: string;
  inputs: string[];       // 本步骤引用的节点 ID
  outputs: string[];
  executor?: string;      // Agent / 器官钉 ID

  // 条件分支
  condition?: string;            // 执行条件表达式
  next_if_pass?: string;         // 通过 -> 跳转 step_id
  next_if_fail?: string;         // 失败 -> 跳转 step_id
  next_if_uncertain?: string;    // 不确定 -> 人类接口

  // 循环控制
  loop?: {
    actions: string[];           // 循环体内的 step_ids
    max_iterations: number;      // 最大迭代次数
    exit_condition?: string;     // 退出条件
  };

  // 执行模式
  execution_mode?: "sequential" | "parallel";  // 默认 sequential

  config?: Record<string, any>;
}
```

典型场景：
- 任务流水线（多步骤 Agent 协作）
- SkillChain（器官钉串联）
- 数据管道（ETL 流程）

### 4.3 Artifact（产物）

可被消费的结果，是 Flow 执行的产出物。

```typescript
interface ArtifactNode extends WorldNode, NodeWithChildren {
  type: "artifact";
  artifact_type: string;
  // 可选值: "article" | "report" | "dataset" | "config" | "page" | ...
  content_ref: string;           // 内容引用（URI / 存储路径）
  produced_by?: string;          // 产出该产物的 Flow ID
  eval_metrics: Record<string, number>;
}
```

典型场景：
- 文章、报表（内容产出）
- 数据集（分析结果）
- 配置文件（系统配置产出）
- 生成页面（前端产物）

### 4.4 IntentSnapshot（意图快照）

某个时间点的意图张量历史快照，仅用于审计、回溯、演化分析。

```typescript
interface IntentSnapshotNode extends WorldNode, NodeWithChildren {
  type: "intent_snapshot";
  source: "autonomous" | "injected" | "blended";
  confidence: number;

  stability: number;
  exploration: number;
  completeness: number;
  coherence: number;
  expression: number;
  expansion: number;
  importance: number;

  alpha: number;
  computed_at: number;
  snapshot_reason?: string;  // 触发原因，格式: "injection:override" | "periodic:recompute" | "major_change:delta=0.25"
}
```

> **注意**：IntentSnapshot 不是实时意图。实时意图由 Intent Layer 的 IntentTensor 运行时维护，直接提供给执行中台。IntentSnapshot 是 IntentTensor 在关键时刻的持久化副本。

## 5. 边类型

| 边类型 | 语义 | 方向 | 示例 |
|--------|------|------|------|
| `depends_on` | A 依赖 B | A -> B | Flow 依赖某 Structure |
| `produces` | A 产出 B | A -> B | Flow 产出 Artifact |
| `references` | A 引用 B | A -> B | Artifact 引用 Structure |
| `evolves_from` | A 从 B 演化 | A -> B | Structure v2 -> v1 |
| `evaluated_by` | A 被 B 评估 | A -> B | Artifact -> 评估记录 |
| `feedback_to` | A 反馈到 B | A -> B | 评估记录 -> 原始节点 |
| `cross_ref` | 跨世界弱引用 | A -> B | 跨域只读引用 |
| `cross_depends` | 跨世界依赖 | A -> B | 跨域依赖关系 |
| `identity` | 恒等态射 | A -> A | 范畴论恒等 |

```typescript
type EdgeRelation =
  | "depends_on" | "produces" | "references" | "evolves_from"
  | "evaluated_by" | "feedback_to" | "cross_ref" | "cross_depends"
  | "identity";

interface WorldEdge {
  id: string;
  from_node_id: string;
  to_node_id: string;
  relation: EdgeRelation;
  domain: string;
  weight?: number;
  meta?: Record<string, any>;
  created_at: number;
}
```

**边创建约束**：
- 两端节点必须存在且未被 archived
- 边的 domain 必须与两端节点的 domain 一致

### 5.1 CrossWorldEdge

跨世界引用使用独立的边结构：

```typescript
interface CrossWorldEdge {
  id: string;
  from_domain: string;
  from_node_id: string;
  to_domain: string;
  to_node_id: string;
  relation: "cross_ref" | "cross_depends";
  meta?: Record<string, any>;
  created_at: number;
}
```

## 6. 版本管理

所有节点支持版本化：
- `version` 字段采用语义化版本（如 `1.0.0`）
- 版本变更通过 `evolves_from` 边形成版本树
- `getVersionChain(nodeId)` 追溯完整版本链（向前找祖先 + 向后找后代）
- 软删除节点标记为 `meta.archived = true`（附带 `meta.archived_at` 时间戳），不从图中物理移除，保留版本历史完整性

## 7. 态射系统（Morphism）

对象层引入范畴论中的态射概念，将边关系提升为可组合的语义类别。

### 7.1 态射类型（MorphismKind）

```typescript
type MorphismKind =
  | "structural"    // 结构引用 (references, cross_ref)
  | "dependency"    // 依赖关系 (depends_on, cross_depends)
  | "production"    // 生产关系 (produces, evaluated_by, feedback_to)
  | "evolution"     // 演化关系 (evolves_from)
  | "identity"      // 恒等态射 (identity)
  | "adapter";      // 适配变换（预留）
```

`morphismKindOf(relation)` 将 EdgeRelation 映射到对应的 MorphismKind。

### 7.2 Morphism 接口

```typescript
interface Morphism {
  source: string;          // 源节点 ID
  target: string;          // 目标节点 ID
  kind: MorphismKind;      // 语义类别
  edges: string[];         // 包含的有序边 ID 列表（identity 为空数组）
  domain: string;
  isIdentity: boolean;
}
```

### 7.3 组合 API（`src/object_layer/morphisms.ts`）

| 方法 | 说明 |
|------|------|
| `identity(nodeId, domain)` | 创建恒等态射 |
| `fromEdge(edge)` | 将单条边包装为态射 |
| `isComposable(f, g)` | 检查两个态射是否可组合（f.target === g.source） |
| `compose(f, g)` | 组合两个态射（f ; g） |
| `composePath(morphisms)` | 组合一条态射链 |
| `morphismEquals(f, g)` | 检查态射等价性 |
| `resolveKind(kindA, kindB)` | 解析组合后态射的语义类别 |

## 8. 统计指标

`StatisticsCollector`（`src/object_layer/statistics.ts`）维护以下运行时统计：

```typescript
interface NodeStats {
  total: number;
  by_type: Record<string, number>;
  by_domain: Record<string, number>;
  archived_count: number;
}

interface EdgeStats {
  total: number;
  by_relation: Record<string, number>;
}

interface NodeUsageRecord {
  node_id: string;
  access_count: number;
  last_accessed: number;
  created_at: number;
}
```

| 方法 | 说明 |
|------|------|
| `collectFromGraph(graph)` | 从图中统计节点/边数据 |
| `recordAccess(nodeId, createdAt)` | 记录节点访问 |
| `getUsage(nodeId)` | 查询节点使用统计 |
| `getNodeAge(nodeId)` | 计算节点年龄 |

这些统计作为 IntentInputSignals 的 `usage_distribution` 和 `graph_centrality` 的数据源。

## 9. 节点校验器

`validators.ts` 提供运行时类型守卫：

| 校验器 | 说明 |
|--------|------|
| `isBaseWorldNode(v)` | 校验核心 WorldNode 结构 |
| `isStructureNode(v)` | 校验 StructureNode |
| `isFlowNode(v)` | 校验 FlowNode |
| `isArtifactNode(v)` | 校验 ArtifactNode |
| `isIntentSnapshotNode(v)` | 校验 IntentSnapshotNode |
| `isAnyWorldNode(v)` | 校验任意节点类型 |
