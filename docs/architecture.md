# 风隐世界模型内核（World Kernel）技术方案

## 1. 系统定位

World Kernel 是风隐 OS 的世界状态解释、推理与约束引擎，处于三维框架中：
- **过程维**的解释端（接收执行事件，输出意图信号）
- **能力维**的元数据层（记录器官/器官钉的存在与使用轨迹，不直接调用）
- **意向维**的生成端（基于世界推理计算并输出意图张量）

```
                    ┌─────────────────────────────────────────────┐
                    │              Human Interface                │
                    │     (主动注入 / 被动触发 / 价值校准)          │
                    │                                             │
                    │  ⚠ 硬约束：疑似价值判断一律升级，禁止自动决策  │
                    └──────────────┬──────────┬───────────────────┘
                                   │          │
                         inject    │          │  escalate
                                   ▼          ▲
┌──────────────────────────────────────────────────────────────────┐
│                        World Kernel                              │
│                                                                  │
│  ┌──────────────────┐                                            │
│  │    行为层         │  ExecutionEvent → N BehaviorRecord         │
│  │ Behavior Layer   │  双通道: 规则引擎 + LLM 语义归约            │
│  └────────┬─────────┘                                            │
│           │                                                      │
│           ▼                                                      │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │                    对象层 Object Layer                      │  │
│  │                                                            │  │
│  │   World Graph (有向图)                                      │  │
│  │   ┌───────────┐ ┌──────┐ ┌──────────┐ ┌────────────────┐  │  │
│  │   │ Structure │ │ Flow │ │ Artifact │ │IntentSnapshot  │  │  │
│  │   └───────────┘ └──────┘ └──────────┘ └────────────────┘  │  │
│  │                                                            │  │
│  │   Edges: depends_on / produces / references / evolves_from │  │
│  │          evaluated_by / feedback_to / cross_ref /          │  │
│  │          cross_depends / identity                          │  │
│  └────────────────────────────────────────────────────────────┘  │
│           │                                                      │
│           ▼                                                      │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │              规律层 Law Layer (Pre/Post Check)              │  │
│  │                                                            │  │
│  │  Coherence Engine ──── 结构/语义/引用一致性 (独立)           │  │
│  │  Composition Engine ── IO兼容/可拼接性 (独立)               │  │
│  │  Evolution Engine ──── 版本演化评估 (读 Intent + Reasoning) │  │
│  └────────────────────────────────────────────────────────────┘  │
│           │                                                      │
│           ▼                                                      │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │          世界推理层 World Reasoning Layer                    │  │
│  │          「读世界 → 想象可能性 → 生产可解释信号」              │  │
│  │          ⚠ 只读对象层，不直接修改 World Graph                │  │
│  │                                                            │  │
│  │  ┌─────────────┐ ┌──────────────────┐ ┌────────────────┐  │  │
│  │  │Gap Detection│ │Composition       │ │Evolution       │  │  │
│  │  │缺口检测      │ │Inference         │ │Prediction      │  │  │
│  │  │(符号)       │ │组合推理 (符号)     │ │演化候选 (数值)  │  │  │
│  │  └─────────────┘ └──────────────────┘ └────────────────┘  │  │
│  │                                                            │  │
│  │  ┌──────────────────────────────────────────────────────┐  │  │
│  │  │ Emergence Suggestion  涌现建议 (LLM)                  │  │  │
│  │  │ 基于图拓扑+业务信号，推理全新 skill/结构 spec 草案      │  │  │
│  │  └──────────────────────────────────────────────────────┘  │  │
│  │                                                            │  │
│  │  输出: ReasoningReport { gaps, candidates, suggestions,   │  │
│  │         summary_signals → completeness / exploration /     │  │
│  │         expansion / ... }                                  │  │
│  └────────────────────────────────────────────────────────────┘  │
│           │                                                      │
│           ▼                                                      │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │              意向层 Intent Layer                            │  │
│  │                                                            │  │
│  │  Autonomous Intent ← ReasoningReport.summary_signals       │  │
│  │  Injected Intent   ← 人类注入                               │  │
│  │  Blended Intent    = α·Auto + (1-α)·Injected               │  │
│  │                                                            │  │
│  │  IntentTensor (运行时) → 执行中台                            │  │
│  │  IntentSnapshot (快照) → 写入对象层                          │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │              World Instance Manager                        │  │
│  │  ┌─────────────┐ ┌─────────────┐ ┌─────────────────────┐  │  │
│  │  │ seo_content │ │metric_world │ │ organ_nail_world    │  │  │
│  │  └─────────────┘ └─────────────┘ └─────────────────────┘  │  │
│  │  跨世界: cross_ref 只读引用，不支持跨世界事务 (v0)           │  │
│  └────────────────────────────────────────────────────────────┘  │
│                                                                  │
│  依赖链:                                                         │
│  Behavior → Object → Law(Coherence/Compose)                     │
│    → Reasoning(Gap/Compose/Evolve/Emerge)                       │
│    → Intent → Law(Evolution) → Output                           │
└──────────────────────┬───────────────────────┬───────────────────┘
                       │                       │
          query/feedback/                event/result
          ReasoningReport                      │
                       │                       │
                       ▼                       ▲
┌──────────────────────────────────────────────────────────────────┐
│                     执行中台 Execution OS                         │
│                                                                  │
│  IntentTensor + ReasoningReport                                  │
│    ──► Task Graph ──► Agent/器官钉调度 ──► 回写事件               │
│                                                                  │
│  ReasoningReport.emergent_skills                                 │
│    ──► 器官钉工坊 ──► 冶炼新 skill ──► 回写事件                   │
└──────────────────────────────────────────────────────────────────┘
```

## 2. 内核分层详细设计

### 2.1 对象层（Object Layer）

对象层是世界状态的统一本体存储，基于有向图 World Graph 组织。

#### 2.1.1 四类核心节点

| 类型 | 职责 | 典型实例 |
|------|------|----------|
| Structure | 显式结构定义 | Schema、指标定义、器官钉 IO 规范 |
| Flow | 有向过程 | 任务流水线、SkillChain、数据管道 |
| Artifact | 可消费产物 | 文章、报表、数据集、配置文件 |
| IntentSnapshot | 意图历史快照 | 某时刻的意图张量快照（仅用于审计/回溯/演化分析） |

> **命名约定**：Object Layer 中的 `IntentSnapshot` 仅用于存储历史快照，写入 World Graph 作为审计与演化分析节点。实时意图由 Intent Layer 的 `IntentTensor` 维护，是运行时产物，直接提供给 Execution OS 消费。两者不可混用。

#### 2.1.2 边类型

| 边类型 | 语义 | 示例 |
|--------|------|------|
| `depends_on` | A 依赖 B | Flow 依赖某 Structure |
| `produces` | A 产出 B | Flow 产出 Artifact |
| `references` | A 引用 B | Artifact 引用 Structure |
| `evolves_from` | A 从 B 演化 | Structure v2 从 v1 演化 |
| `evaluated_by` | A 被 B 评估 | Artifact 被某评估记录评估 |
| `feedback_to` | A 反馈到 B | 评估记录反馈到原始节点 |
| `cross_ref` | 跨世界弱引用 | 跨域只读引用 |
| `cross_depends` | 跨世界依赖 | 跨域依赖关系 |
| `identity` | 恒等态射 | 范畴论恒等（用于态射组合） |

**态射系统（Morphism）**：边关系被提升为可组合的语义类别（MorphismKind）：

| MorphismKind | 包含的 EdgeRelation |
|--------------|-------------------|
| `structural` | references, cross_ref |
| `dependency` | depends_on, cross_depends |
| `production` | produces, evaluated_by, feedback_to |
| `evolution` | evolves_from |
| `identity` | identity |
| `adapter` | 预留 |

#### 2.1.3 节点通用字段（NodeCore）

```typescript
type NodeType = "structure" | "flow" | "artifact" | "intent_snapshot";
type NodeStatus = "draft" | "active" | "deprecated" | "completed" | "failed" | "archived";
type NodeSource = "human" | "ai" | "imported" | "autonomous" | "injected" | "blended";

interface NodeCore {
  id: string;                    // 全局唯一标识
  type: NodeType;                // 节点类型
  name: string;                  // 完整名称（用于搜索、文档）
  short_label: string;           // 短标签（UI/图上显示，建议≤20字符）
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

### 2.2 行为层（Behavior Semantics Layer）

行为层是 Kernel 的语义解释中枢，负责将执行中台回传的事件标准化归约为统一行为语义。

#### 2.2.0 核心定位

行为层的输入来源是执行中台（Execution OS）的回传事件——Agent 执行完毕后，中台将执行结果、状态变更、产物信息等封装为 ExecutionEvent 回传给 Kernel。

行为解释器（Behavior Interpreter）的核心职责是对这些多源、多格式的回传事件进行**标准化处理**：

```
执行中台回传事件（非结构化/半结构化）
        │
        ▼
┌─────────────────────────────────┐
│     Behavior Interpreter        │
│                                 │
│  ┌───────────┐  ┌────────────┐  │
│  │ LLM 语义  │  │ 规则引擎   │  │
│  │ 归约模块  │  │ (快速路径) │  │
│  └─────┬─────┘  └──────┬─────┘  │
│        └───────┬───────┘        │
│                ▼                │
│        标准化行为语义            │
│   { BehaviorType, Targets,     │
│     Payload }                  │
└─────────────────────────────────┘
        │
        ▼
  N 条 BehaviorRecord（写入对象层）
```

**双通道处理策略**：
- **快速路径（规则引擎）**：对于格式明确、类型已知的事件（如 `artifact_created`、`flow_completed`），直接通过预定义规则映射，零延迟。
- **LLM 归约路径**：对于格式模糊、语义复杂的事件（如 Agent 自由文本回执、多步骤混合结果），调用 LLM 进行语义理解，提取行为类型、影响对象、结构化载荷。

> **为什么需要 LLM**：多源智能体（不同 LLM-Agent、人类、外部系统）的回执风格差异极大，纯规则映射无法覆盖所有情况。LLM 作为语义归约层，将非结构化信息标准化为六类行为语义，是保证行为层通用性的关键。

#### 2.2.1 行为解释器流程

```
ExecutionEvent (中台回传)
      │
      ├─── 事件类型已知？──► YES ──► 规则引擎快速映射 ──┐
      │                                                │
      └─── NO ──► LLM 语义归约 ──────────────────────┐ │
                  (提取行为类型/影响对象/结构化载荷)     │ │
                                                      ▼ ▼
                                              BehaviorRecord[]
                                                      │
                                                      ├─ event_id: 原始事件 ID
                                                      ├─ domain: 所属世界
                                                      ├─ behavior_type: BehaviorType
                                                      ├─ target_objects: string[]
                                                      ├─ payload: unknown
                                                      ├─ interpretation_path: "rule" | "llm"
                                                      ├─ confidence?: number
                                                      ├─ degraded?: boolean
                                                      └─ timestamp: number
```

#### 2.2.2 六类行为语义及其对象层投射

| 行为类型 | 语义 | 对象层效果 |
|----------|------|-----------|
| `interpret` | 解释输入、构建语义表示 | 创建/更新 Structure |
| `plan` | 构建执行路径 | 创建/更新 Flow |
| `generate` | 生成产物 | 创建 Artifact，建立 `produces` 边 |
| `act` | 对外部环境实际修改 | 更新 Flow 运行记录，写入执行日志 |
| `evaluate` | 质量/对齐性评估 | 更新节点 eval 指标，建立 `evaluated_by` 边 |
| `remember` | 持久化世界状态变更 | 更新图结构、版本树、统计计数 |

#### 2.2.3 行为解释器设计原则

1. **归约性**：无论事件来源多复杂，最终必须映射到 6 类之一或其组合
2. **可扩展**：新事件类型通过注册映射规则接入，不修改解释器核心
3. **幂等性**：同一事件重复投递不应产生重复状态变更
4. **可追溯**：每次行为解释产生完整的 BehaviorRecord，支持审计回溯
5. **单一行为原则**：一个 BehaviorRecord 只对应一个 BehaviorType。当一个 ExecutionEvent 涉及多种行为语义时（如同时 Generate + Evaluate + Remember），由 Interpreter 将其拆分为多条 BehaviorRecord，共享同一 `event_id`。这保证了统计、审计、演化分析时的数据干净度。

> **拆分策略**：Interpreter 内部维护拆分规则表（SplitRule），定义哪些事件类型需要拆分、拆分为哪些行为组合、以及各行为的执行顺序。拆分产生的多条 BehaviorRecord 按序处理，共享同一事务边界。

### 2.3 规律层（Law / Constraint Layer）

规律层为世界演化提供"物理约束"，由三个引擎实现。

> **依赖关系澄清**：
> - Coherence Engine 与 Composition Engine 完全独立于 Intent Layer，只校验结构与组合，不读取意图。
> - Evolution Engine 对 Intent Layer 有单向读依赖（读意图，不写意图），用于决定演化策略。
> - 依赖链为：`Object Layer → Law(Coherence/Composition) → Intent → Law(Evolution)`，无循环依赖。

#### 2.3.1 连贯性引擎（Coherence Engine）

| 校验项 | 规则 | 触发时机 |
|--------|------|----------|
| Schema 一致性 | Structure 定义变更不得破坏已有 Flow/Artifact 的引用 | Structure 更新时 |
| 流程一致性 | Flow 拓扑无非法环路、无破碎边 | Flow 创建/更新时 |
| 语义一致性 | 同 ID 对象在全图中语义稳定 | 任意节点更新时 |
| 引用完整性 | 边指向的节点必须存在且未被 archived | 任意边创建时 |

#### 2.3.2 可组合性引擎（Composition Engine）

- 校验 Structure 的 IO 规范兼容性（器官钉可拼接）
- 校验 Flow 中步骤间的输入输出类型匹配
- 提供适配器（Adapter）建议：当类型不完全匹配时，推荐转换方案

#### 2.3.3 可演化性引擎（Evolution Engine）

- 版本树管理：所有节点支持 `evolves_from` 链
- 演化评估：新版本引入后，检查是否破坏连贯性与可组合性
- stale 节点标记：对下游受影响节点标记为 stale

```
EvolutionAssessment = assess(graph, diff, intent?)
  → { passed, rollback_required, stale_nodes, coherence_delta }
```

### 2.4 世界推理层（World Reasoning Layer）

世界推理层是 Kernel 从"被动状态机"升级为"有缺口意识的世界模型"的关键层。它读取对象层与规律层的结果，主动分析世界状态，生产可解释的推理信号，喂给意向层。

> **硬性边界**：世界推理层只读对象层，不直接修改 World Graph，不下达执行任务，不调整 Law 配置。修改世界仍然走 Behavior → Law → OS 正经链路。

#### 2.4.1 四类推理能力

| 推理模块 | 职责 | 实现方式 | 输出 |
|----------|------|----------|------|
| Gap Detection | 发现图中的"洞"——缺少消费者的输出、缺少生产者的输入、空白领域 | 符号（图+类型系统） | `gaps[]` |
| Composition Inference | 推演 IO 兼容但从未被尝试的合法组合 | 符号（图遍历） | `composition_candidates[]` |
| Evolution Prediction | 识别高使用+低质量的演化候选节点 | 数值+规则 | `evolution_candidates[]` |
| Emergence Suggestion | 基于图拓扑+业务信号推理全新 skill/结构 spec 草案 | LLM | `emergent_skills[]` |

#### 2.4.2 ReasoningReport

```typescript
interface ReasoningReport {
  domain: string;
  computed_at: number;

  gaps: GapSignal[];
  composition_candidates: CompositionCandidate[];
  evolution_candidates: EvolutionCandidate[];
  emergent_skills: EmergentSkillSpec[];

  // 折算为 Intent 可消费的数值信号
  summary_signals: SummarySignals;
}

interface SummarySignals {
  completeness_signal: number;   // ← Gap Detection
  exploration_space: number;     // ← Composition Inference + Emergence
  expansion_potential: number;   // ← 跨世界/跨类型连接潜力
  evolution_pressure: number;    // ← Evolution Prediction
}
```

#### 2.4.3 与 Intent 的关系

ReasoningReport.summary_signals 直接作为 IntentInputSignals 的一部分，让 IntentTensor 各维度有具体、可解释的来源：

| Intent 维度 | 信号来源 |
|-------------|----------|
| completeness | Gap Detection（缺口数量/权重） |
| exploration | Composition Inference + Emergence（可尝试但未尝试的空间大小） |
| expansion | 跨世界/跨器官的组合潜力 |
| stability | Law Layer + Eval Metrics（不经过 Reasoning） |

#### 2.4.4 Emergence Suggestion 的特殊约束

Emergence Suggestion 的输出是 skill spec 草案，不是可执行代码：
- 输出交给执行中台 / 人类确认
- 确认后由器官钉工坊冶炼为真正的器官钉
- 再通过正常事件链路回写 World Graph

### 2.5 意向层（Intent Layer）

意向层是 Kernel 最核心的输出层，分为两种运行模态。

#### 2.5.1 双模态意向模型

```
                  ┌──────────────────────┐
                  │   Injected Intent    │
                  │   (人类主动注入)       │
                  │   source: injected   │
                  └──────────┬───────────┘
                             │
                             │  (1-α)
                             ▼
                  ┌──────────────────────┐
                  │   Blended Intent     │──────► 输出给执行中台
                  │   (融合意图张量)       │
                  └──────────────────────┘
                             ▲
                             │  α
                             │
                  ┌──────────┴───────────┐
                  │  Autonomous Intent   │
                  │  (系统自主计算)        │
                  │  source: autonomous  │
                  └──────────────────────┘
```

**自主意向（Autonomous Intent）**
- 由系统根据世界状态自动计算
- 输入信号：SummarySignals（来自 ReasoningReport）、图统计、使用分布
- 适用场景：价值方向明确、置信度高的领域

**注入意向（Injected Intent）**
- 人类主动注入价值权重与方向修正
- 触发方式：主动注入（战略调整、新领域开拓）或被动请求（价值冲突、边界模糊）
- 注入模式：`override`（直接替换）、`nudge`（偏移，衰减强度 0.3）、`lock`（锁定，TTL 过期后降级为 override）

**融合公式**

```
BlendedIntent = α · AutonomousIntent + (1 - α) · InjectedIntent
```

α 为动态权重，由三因子加权计算：

```
alpha = 0.4 * nodeMaturity + 0.3 * ageFactor + 0.3 * usageFactor
```

- `nodeMaturity`：`min(1, nodeCount / 100)`
- `ageFactor`：`min(1, avgNodeAgeDays / 90)`
- `usageFactor`：`min(1, avgNodeUsage / 30)`
- 边界保护：alpha ∈ [0.1, 0.95]
- 速率限制：单次重算 delta(alpha) ≤ 0.1

#### 2.5.2 意图张量结构

```typescript
interface IntentTensor {
  domain: string;              // 所属世界实例
  source: "autonomous" | "injected" | "blended";
  confidence: number;          // 置信度 [0, 1]

  // 核心维度
  stability: number;           // 稳定度 [0, 1]
  exploration: number;         // 探索度 [0, 1]
  completeness: number;        // 完备度 [0, 1]
  coherence: number;           // 连贯度 [0, 1]
  expression: number;          // 表达/可见度 [0, 1]
  expansion: number;           // 扩张度 [0, 1]
  importance: number;          // 重要性 [0, 1]

  // 元信息
  computed_at: number;         // 计算时间戳
  inputs?: IntentInputSignals; // 计算输入快照（可选）
  alpha: number;               // 当前融合权重
}
```

#### 2.5.3 意图计算输入信号

```typescript
interface IntentInputSignals {
  summary_signals?: SummarySignals;             // 世界推理层输出
  graph_centrality?: Record<string, number>;    // 关键节点中心性
  usage_distribution?: Record<string, number>;  // 使用频率分布
  injected_overrides?: Partial<IntentDimensions>; // 人类注入覆盖
}
```

> **v0 待实现的信号类型**：`DriftSignal`（结构漂移检测）、`EvalMetricSummary`（评估指标汇总）、`BusinessSignal`（业务脉冲）。这些信号将在后续版本中纳入 IntentInputSignals。

## 3. 事件驱动主循环

### 3.1 主循环流程

```
  ┌─────────────────────────────────────────────────────────────┐
  │                    Event Loop                               │
  │                                                             │
  │  ① Event Ingestion                                          │
  │  │  来源: 执行中台 / Agent / 外部系统 / 人类                   │
  │  │  格式: ExecutionEvent { domain, type, source, payload }   │
  │  ▼                                                          │
  │  ② Behavior Interpretation                                  │
  │  │  BehaviorInterpreter.interpret(event)                    │
  │  │  → BehaviorRecord { behavior_type, targets, payload }    │
  │  ▼                                                          │
  │  ③ Pre-Law Check (前置规律校验)                               │
  │  │  CoherenceEngine.preCheck(behavior)                      │
  │  │  CompositionEngine.preCheck(behavior)                    │
  │  │  → pass / reject / warn                                  │
  │  ▼                                                          │
  │  ④ State Update (状态更新)                                    │
  │  │  WorldGraph.apply(behavior)                              │
  │  │  → 更新节点、边、版本、统计指标                              │
  │  ▼                                                          │
  │  ⑤ Post-Law Check (后置规律校验)                              │
  │  │  EvolutionEngine.postCheck(graph_diff)                   │
  │  │  → pass / rollback / flag                                │
  │  ▼                                                          │
  │  ⑥ Intent Recomputation (意图重计算)                          │
  │  │  IntentEngine.recompute(domain)                          │
  │  │  → 新的 BlendedIntent                                    │
  │  ▼                                                          │
  │  ⑦ Output (输出)                                             │
  │     → 意图张量 + 世界状态摘要 → 执行中台                       │
  │     → 需人类介入时 → Human Interface                          │
  └─────────────────────────────────────────────────────────────┘
```

### 3.2 事件定义

```typescript
interface ExecutionEvent {
  id: string;                    // 事件唯一 ID
  domain: string;                // 目标世界实例
  type: string;                  // 事件类型标识
  source: EventSource;           // 来源
  payload: unknown;              // 事件载荷
  timestamp: number;
  trace_id?: string;             // 链路追踪 ID
  idempotency_key?: string;      // 幂等键（可选）
}

interface EventSource {
  kind: "execution_os" | "agent" | "external" | "human"
      | "seed_loader" | "plugin" | "scheduler" | "webhook";
  id: string;                    // 来源实体 ID
  name?: string;                 // 来源名称（可选）
}
```

### 3.3 行为记录

```typescript
interface BehaviorRecord {
  id: string;
  event_id: string;              // 关联的原始事件
  domain: string;                // 所属世界实例
  behavior_type: BehaviorType;
  target_objects: string[];      // 影响的节点 ID 列表
  payload: unknown;
  interpretation_path: "rule" | "llm";  // 解释路径
  timestamp: number;
  confidence?: number;           // 解释置信度（LLM 路径）
  degraded?: boolean;            // 是否为降级结果
}

type BehaviorType =
  | "interpret"
  | "plan"
  | "generate"
  | "act"
  | "evaluate"
  | "remember";
```

## 4. 接口协议

### 4.1 对执行中台接口

#### 查询接口

```
GET /api/v1/world/{domain}/state
  → WorldStateSnapshot { nodes_summary, edges_count, key_metrics, updated_at }

GET /api/v1/world/{domain}/intent
  → IntentTensor { domain, source, confidence, stability, exploration, ... }

GET /api/v1/world/{domain}/graph?node_type=&limit=&offset=
  → { nodes: WorldNode[], edges: WorldEdge[], total: number }

GET /api/v1/world/{domain}/node/{node_id}
  → WorldNode (含完整元数据与关联边)
```

> **v0 待实现**：`GET /api/v1/world/{domain}/node/{node_id}/history`（节点版本历史）

#### 推理报告接口

```
GET /api/v1/world/{domain}/reasoning
  → ReasoningReport { gaps, composition_candidates, evolution_candidates, emergent_skills, summary_signals }

POST /api/v1/world/{domain}/reasoning/run
  Body: { modules?: ("gap" | "composition" | "evolution" | "emergence")[] }
  → ReasoningReport

POST /api/v1/world/{domain}/reasoning/route-nails
  Body: 任务描述
  → 路由结果（NailRouter 器官钉路由）
```

> GET 返回缓存的最近一次报告（毫秒级），POST 触发实时全量推理（含 LLM，秒级）。

#### 事件接收接口

```
POST /api/v1/event
  Body: ExecutionEvent
  → EventProcessResult { event_id, status, behavior_record_ids, intent_updated }

POST /api/v1/event/batch
  Body: ExecutionEvent[]
  → EventProcessResult[]
```

#### 约束反馈接口

```
POST /api/v1/world/{domain}/validate
  Body: ProposedChange { target_nodes, proposed_diff }
  → { valid: boolean, violations: string[], suggestions: string[] }
```

#### 图谱写入接口

```
POST /api/v1/world/{domain}/graph/node
  Body: WorldNode
  → 添加节点

POST /api/v1/world/{domain}/graph/edge
  Body: WorldEdge
  → 添加边

POST /api/v1/world/{domain}/graph/batch
  Body: { nodes?: WorldNode[], edges?: WorldEdge[] }
  → 批量操作
```

#### 指导翻译接口

```
GET /api/v1/world/{domain}/guidance
  → 将 IntentTensor 翻译为可读指导建议

POST /api/v1/world/{domain}/guidance/apply
  Body: 指导建议
  → 应用指导建议到世界
```

#### 规则管理接口

```
GET /api/v1/world/{domain}/rules
  → 查询当前行为规则映射表

POST /api/v1/world/{domain}/rules
  Body: 规则定义
  → 注册新规则

DELETE /api/v1/world/{domain}/rules/{event_type}
  → 删除指定事件类型的规则
```

### 4.2 人类接口

#### 主动注入

```
POST /api/v1/world/{domain}/intent/inject
  Body: {
    injections: IntentInjection[],  // 注入维度列表
    reason: string,                  // 注入原因
    ttl?: number                     // 有效期（秒），0 = 永久
  }
  → { injection_id, blended_intent: IntentTensor, alpha, expires_at }
```

#### 被动触发（Kernel → 人类）

> **硬约束（Safety Guardrail）**：Kernel 禁止在「疑似价值判断」场景下做自动决策。此类情况一律必须走 Human Interface 的升级通道。Kernel 只允许停在"提出选项 + 风险评估"，最终由人类确认。任何绕过此约束的代码路径视为系统 Bug。

```
GET /api/v1/human/escalations  (查看待处理升级列表)
  → Escalation[]

POST /api/v1/human/escalation  (创建升级请求)
  Body: {
    type: "ambiguity" | "value_conflict" | "major_change" | "low_confidence",
    domain: string,
    context: Record<string, unknown>,
    options: DecisionOption[],
    deadline: number
  }

POST /api/v1/human/decision  (人类回复)
  Body: {
    escalation_id: string,
    option_id: string,
    action: "intent_update" | "task_directive" | "rollback" | "defer",
    payload?: unknown,
    decided_by: string
  }
```

### 4.3 世界实例管理接口

```
POST   /api/v1/world                → 创建世界实例
GET    /api/v1/world                → 列出所有世界实例
GET    /api/v1/world/{domain}/meta  → 获取世界实例元信息
DELETE /api/v1/world/{domain}       → **已禁用**，返回 403
```

### 4.4 其他接口

```
POST /api/v1/world/register          → 批量注册结构到世界（自动推断节点/边）
POST /api/v1/world/register/preview  → 预览模式（dry-run，不持久化）

POST /api/v1/world/{domain}/clanguage/interpret  → 解释约束语言表达式
POST /api/v1/world/{domain}/clanguage/generate   → 生成约束语言代码

GET  /api/v1/context                → 获取系统上下文信息
POST /api/v1/feedback               → 提交反馈
GET  /api/v1/feedback/{domain}      → 查看域反馈

GET  /api/v1/world/{domain}/viz/graph     → 图可视化数据
GET  /api/v1/world/{domain}/viz/timeline  → 时间线可视化
GET  /api/v1/world/{domain}/viz/perf      → 性能可视化
GET  /dashboard                           → 仪表盘 HTML 页面
```

## 5. 多世界实例架构

### 5.1 共享与隔离

```
WorldKernel (单例)
  ├─ 共享层
  │   ├─ BehaviorInterpreter      (统一行为解释器)
  │   ├─ CoherenceEngine           (连贯性引擎)
  │   ├─ CompositionEngine         (可组合性引擎)
  │   └─ EvolutionEngine           (可演化性引擎)
  │
  ├─ WorldInstance: seo_content_world
  │   ├─ WorldGraph (独立图存储)
  │   ├─ IntentEngine (可插拔计算策略)
  │   └─ StateStore (独立状态)
  │
  ├─ WorldInstance: metric_world
  │   ├─ WorldGraph
  │   ├─ IntentEngine
  │   └─ StateStore
  │
  └─ WorldInstance: organ_nail_world
      ├─ WorldGraph
      ├─ IntentEngine
      └─ StateStore
```

### 5.2 跨世界引用

不同世界实例之间允许通过 `cross_ref` / `cross_depends` 边进行弱引用：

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

跨世界引用不受单世界连贯性引擎约束，但由全局一致性检查定期扫描。

> **跨世界引用硬约束**：
> 1. 跨世界引用只能是"读引用"，不允许建立强一致依赖。即 A 世界可以 `cross_ref` 到 B 世界的某个节点，但不能要求 B 更新时必须同步触发 A 的结构性变更。
> 2. 全局一致性检查只做检测和告警，不做强制事务。跨世界事务在 v0 阶段明确不支持。
> 3. 当跨世界引用的目标节点被删除或版本变更时，仅标记为 `stale: true`，由各世界自行决定是否处理。

## 6. 技术选型

| 模块 | 选型 | 理由 |
|------|------|------|
| 语言 | TypeScript (ES Module, Node.js) | 与风隐 OS 生态一致，类型安全 |
| 图存储 | 内存图 + 持久化到 SQLite | 初期轻量，后续可迁移至图数据库 |
| 事件队列 | 内置 EventEmitter + 背压控制 | 初期单进程，支持背压防护 |
| API 框架 | Hono | 轻量高性能 |
| 测试 | Vitest | 快速，TS 原生支持 |
| 持久化 | SQLite (better-sqlite3) | 零依赖，嵌入式，适合初期 |
| 校验 | Zod | 运行时类型校验 |

## 7. 项目结构

```
world_model/
├── docs/
│   ├── architecture.md              # 本文档
│   ├── object_layer/README.md       # 对象层设计
│   ├── behavior_layer/README.md     # 行为层设计
│   ├── law_layer/README.md          # 规律层设计
│   ├── reasoning_layer/README.md    # 推理层设计
│   ├── intent_layer/README.md       # 意向层设计
│   ├── event_system/README.md       # 事件系统设计
│   ├── human_interface/README.md    # 人类接口设计
│   ├── multi_world/README.md        # 多世界设计
│   └── api/README.md                # API 接口设计
├── src/
│   ├── main.ts                      # 应用主入口
│   ├── seed_skills.ts               # 种子技能加载
│   ├── object_layer/
│   │   ├── nodes.ts                 # 四类节点定义 + NodeCore
│   │   ├── edges.ts                 # 边类型 + MorphismKind 定义
│   │   ├── morphisms.ts             # 态射组合 API
│   │   ├── world_graph.ts           # 有向图实现
│   │   ├── statistics.ts            # 运行时统计指标
│   │   └── validators.ts            # 节点校验器
│   ├── behavior_layer/
│   │   ├── types.ts                 # 事件/行为类型定义
│   │   ├── rule_engine.ts           # 规则引擎（快速路径）
│   │   ├── llm_reducer.ts           # LLM 语义归约
│   │   └── dual_run.ts              # 双跑对比器
│   ├── law_layer/
│   │   ├── precheck_pipeline.ts     # Pre-Check 编排管线
│   │   ├── coherence_engine.ts      # 连贯性引擎（聚合）
│   │   ├── schema_coherence_engine.ts # Schema 一致性
│   │   ├── flow_consistency_engine.ts # 流程一致性（DAG）
│   │   ├── semantic_consistency_engine.ts # 语义一致性
│   │   ├── dependency_engine.ts     # 循环依赖检测
│   │   ├── composition_engine.ts    # 可组合性引擎
│   │   └── evolution_engine.ts      # 可演化性引擎
│   ├── reasoning_layer/
│   │   ├── types.ts                 # 推理层类型定义
│   │   ├── reasoning_engine.ts      # 推理层主入口
│   │   ├── gap_detection.ts         # 缺口检测（符号）
│   │   ├── composition_inference.ts # 组合推理（符号）
│   │   ├── evolution_prediction.ts  # 演化候选（数值+规则）
│   │   ├── emergence_suggestion.ts  # 涌现建议（LLM）
│   │   └── nail_router.ts          # 器官钉路由
│   ├── intent/
│   │   ├── types.ts                 # IntentTensor + 类型定义
│   │   ├── intent_engine.ts         # 意图计算引擎
│   │   ├── autonomous_engine.ts     # 自主意向计算
│   │   ├── injected_store.ts        # 注入意向存储
│   │   └── blender.ts              # 融合计算
│   ├── event_system/
│   │   ├── event_bus.ts             # 事件总线
│   │   ├── event_gateway.ts         # 事件网关（校验/路由）
│   │   ├── event_log.ts             # 事件日志
│   │   ├── idempotency_store.ts     # 幂等存储
│   │   └── dead_letter_queue.ts     # 死信队列
│   ├── human/
│   │   ├── escalation_store.ts      # 升级请求存储
│   │   ├── value_judgment_detector.ts # 价值判断检测
│   │   └── decision_executor.ts     # 决策执行器
│   ├── runtime/
│   │   ├── event_loop.ts            # 事件驱动主循环
│   │   ├── full_stack.ts            # 全栈集成
│   │   ├── behavior_dispatcher.ts   # 行为分发
│   │   ├── backpressure.ts          # 背压控制
│   │   ├── performance_monitor.ts   # 性能监控
│   │   ├── workflow_interpreter.ts  # 工作流解释器
│   │   ├── workflow_registry.ts     # 工作流注册表
│   │   ├── workflow_types.ts        # 工作流类型
│   │   └── llm_action_executor.ts   # LLM 动作执行器
│   ├── multi_world/
│   │   └── cross_world.ts          # 跨世界引用管理
│   ├── persistence/
│   │   ├── sqlite_store.ts          # SQLite 持久化
│   │   └── snapshot_recovery.ts     # 快照与恢复
│   ├── clanguage/
│   │   ├── types.ts                 # 约束语言类型
│   │   ├── interpreter.ts           # 约束语言解释器
│   │   └── generator.ts            # 约束语言生成器
│   ├── shared/
│   │   ├── io_match_engine.ts       # IO 类型匹配引擎（strict/loose）
│   │   ├── llm_service.ts          # LLM 统一调用层
│   │   ├── anthropic_client.ts      # Anthropic API 客户端
│   │   ├── config.ts               # 配置管理
│   │   ├── logger.ts               # 日志
│   │   ├── graph_utils.ts          # 图工具函数
│   │   └── types.ts                # 共享类型
│   └── api/
│       ├── server.ts                # API 服务入口（Hono）
│       ├── schemas.ts               # Zod 校验 Schema
│       ├── errors.ts                # 错误处理
│       ├── world_manager.ts         # 世界管理器
│       ├── inference_engine.ts      # 推理引擎
│       ├── guidance.ts              # 指导翻译
│       ├── guidance_applicator.ts   # 指导应用
│       └── routes/
│           ├── world.ts             # 世界实例路由
│           ├── state.ts             # 状态/图查询路由
│           ├── event.ts             # 事件接收路由
│           ├── intent.ts            # 意图查询/注入路由
│           ├── reasoning.ts         # 推理报告路由
│           ├── validate.ts          # 约束校验路由
│           ├── human.ts             # 人类接口路由
│           ├── register.ts          # 智能注册路由
│           ├── clanguage.ts         # 约束语言路由
│           ├── context.ts           # 上下文路由
│           ├── feedback.ts          # 反馈路由
│           └── dashboard.ts         # 仪表盘路由
├── tests/
│   ├── object_layer/
│   ├── behavior_layer/
│   ├── law_layer/
│   ├── intent/
│   ├── reasoning_layer/
│   ├── event_system/
│   ├── human/
│   ├── runtime/
│   └── integration/
├── package.json
└── tsconfig.json
```

## 8. 开发阶段

项目已完成核心功能开发，当前处于 Phase 9（生产化与扩展）。以下为已完成的阶段概览：

- **Phase 1-3**：基础骨架 + 对象层 + 共享模块（WorldGraph、NodeCore、IOMatchEngine、LLMService）
- **Phase 4-5**：行为层 + 规律层（规则引擎、LLM 归约、Coherence/Composition/Evolution Engine、PreCheck Pipeline）
- **Phase 6-7**：推理层 + 意向层（Gap Detection、Composition Inference、Evolution Prediction、Emergence Suggestion、IntentTensor、Intent Blender、NailRouter）
- **Phase 8**：API 层 + 人类接口 + 多世界 + 事件系统（Hono API、ValueJudgmentDetector、EscalationStore、CrossWorldEdge、EventBus、BackpressureGuard）
- **Phase 9（当前）**：持久化 + 运行时 + 约束语言 + 仪表盘（SQLite、SnapshotRecovery、CLanguage、Dashboard、PerformanceMonitor）
