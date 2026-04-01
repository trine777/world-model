# 世界推理层（World Reasoning Layer）模块设计

## 1. 模块定位

世界推理层是 Kernel 的"自我观察与缺口意识"引擎。它读取对象层的 World Graph 与规律层的校验结果，主动分析世界状态中的缺口、未探索组合、演化候选与涌现可能性，输出结构化的 ReasoningReport。

这一层是 Kernel 从"被动状态机 + 校验器"升级为"有自我观察能力的世界模型"的关键。

### 职责边界

**可以**：
- 读取当前 World Graph 的结构与统计
- 提出缺口 / 组合候选 / 演化候选 / 新 skill 草案
- 输出结构化 ReasoningReport + 给 Intent 提供 summary_signals
- 调用 LLM 生成建议性质的新 skill spec

**不可以**：
- 直接修改 World Graph（增改删节点/边）
- 直接调整 Law 配置
- 直接下达执行任务给 Agent（那是 Execution OS 的事）

> 修改世界 -> 还是要走 Behavior -> Law -> OS 那条正经链路。

## 2. 四类推理引擎

```
World Graph (只读)
      |
      v
+---------------------------------------------------------+
|              World Reasoning Layer                       |
|                                                         |
|  +------------------+  +-----------------------------+  |
|  |  Gap Detection   |  |  Composition Inference      |  |
|  |  缺口检测         |  |  组合推理                    |  |
|  |  (符号: 图+类型)  |  |  (符号: 图遍历+IOMatch)     |  |
|  +--------+---------+  +--------------+--------------+  |
|           |                           |                 |
|  +--------+---------+  +-------------+---------------+  |
|  |  Evolution       |  |  Emergence Suggestion       |  |
|  |  Prediction      |  |  涌现建议                    |  |
|  |  演化候选         |  |  (LLM: 图摘要->spec)        |  |
|  |  (数值)          |  |                             |  |
|  +--------+---------+  +--------------+--------------+  |
|           |                           |                 |
|           +-----------+---------------+                 |
|                       v                                 |
|           ReasoningReport                               |
|           + summary_signals -> Intent Layer             |
+---------------------------------------------------------+
```

## 3. Gap Detection（缺口检测）

纯符号实现，基于图结构与类型系统分析。

### 3.1 检测维度

| 检测项 | 逻辑 | 示例 |
|--------|------|------|
| 输出无消费者 | 某节点的 output_type 在全图中无任何 Flow 步骤作为 input 消费 | skill A 输出 `TopicCluster`，但没有任何 skill 接收它 |
| 输入无生产者 | 某节点的 input_type 在全图中无任何节点产出 | skill B 需要 `UserProfile`，但没有 skill 生产它 |
| 领域空白 | 某器官/世界下完全缺少某类操作 | SEO 世界有大量 generate 类 skill，但没有 evaluate 类 |
| 孤立节点 | 节点无任何边连接 | 定义了 Structure 但从未被 Flow 或 Artifact 引用 |

实现细节：
- 自动过滤 `deprecated` 状态的节点
- 支持 sink 类型结构（`api_endpoint_delete`, `api_endpoint_void`, `sink`）不视为输出无消费者
- 递归检查子节点（`getChildrenRecursive`）

### 3.2 输出结构

```typescript
interface GapSignal {
  type: "output_no_consumer" | "input_no_producer" | "domain_blank" | "isolated_node";
  node_id?: string;
  domain?: string;
  field?: string;
  field_type?: string;
  severity: "high" | "medium" | "low";
  description: string;
  suggested_targets?: string[];
}
```

## 4. Composition Inference（组合推理）

纯符号实现，遍历 IO 兼容的节点对，找出从未被尝试的合法组合。

> **IOMatchEngine 复用**：Composition Inference 使用与 Law Layer 相同的共享 IOMatchEngine（`src/shared/io_match_engine.ts`），但传入 `mode: "loose"`（字段交集 > 70% 即可），避免两套匹配逻辑产生矛盾。

### 4.1 推理逻辑

```
1. 遍历所有 Structure (type=organ_nail_io / skill) 的 io_signature
2. 对每对 (A, B)，使用 IOMatchEngine(loose) 检查 A.output 与 B.input 兼容性
3. 排除已出现在任何 Flow 中的组合
4. 按预估价值排序，输出 Top 50
```

IO 签名提取（`extractIOSignature()`）支持多种字段名：`input`, `inputs`, `output`, `outputs`, `io_input`, `io_output`。

### 4.2 输出结构

```typescript
interface CompositionCandidate {
  producer_node_id: string;
  consumer_node_id: string;
  match_score: number;           // [0, 1] 类型匹配度
  matched_fields: string[];      // 匹配的字段列表
  estimated_value: number;       // 预估价值
  cross_domain: boolean;         // 是否跨世界
}
```

## 5. Evolution Prediction（演化候选）

数值实现，基于使用统计与评估指标识别需要演化的节点。

### 5.1 候选评分模型

```
evolution_score = usage * (1 - quality) * drift * age
```

| 因子 | 含义 | 高分意味着 |
|------|------|-----------|
| usage | 使用频率 | 被大量依赖，演化影响面大 |
| 1 - quality | 质量缺陷 | 质量差，急需改进 |
| drift | 结构漂移 | 与周围环境不再对齐 |
| age | 版本年龄 | 长期未更新 |

### 5.2 输出结构

```typescript
interface EvolutionCandidate {
  node_id: string;
  node_type: string;
  score: number;                 // 综合评分
  urgency: "critical" | "high" | "medium" | "low";
  factors: {
    usage: number;
    quality: number;
    drift: number;
    age: number;
  };
  description: string;           // 演化建议文本
}
```

### 5.3 与 Evolution Engine 的区别

| | Evolution Engine (规律层) | Evolution Prediction (推理层) |
|---|---|---|
| 时机 | 状态写入后触发 | 定期/事件驱动主动扫描 |
| 职责 | 对已发生的变更做合规校验 | 对未来可能的演化做预测建议 |
| 输出 | pass/rollback/flag | 候选列表 + 评分 + 建议 |
| 是否修改世界 | 可以（rollback） | 不可以（只读） |

## 6. Emergence Suggestion（涌现建议）

这是唯一需要 LLM 的推理模块，负责推理"世界中尚不存在但应该存在"的全新 skill/结构。

### 6.1 输入

Kernel 导出一个结构化的世界摘要喂给 LLM：

```typescript
interface WorldSummaryForLLM {
  domain: string;
  node_count_by_type: Record<string, number>;
  top_skills: { id: string; name: string; io: any; usage: number }[];
  top_flows: { id: string; steps: string[]; success_rate: number }[];
  gaps: GapSignal[];
  composition_candidates: CompositionCandidate[];  // 前 10 个
  evolution_candidates: EvolutionCandidate[];      // 前 10 个
}
```

### 6.2 输出结构

```typescript
interface EmergentSkillSpec {
  name: string;
  description: string;
  io_signature: {
    inputs: Record<string, string>;    // { fieldName: typeName }
    outputs: Record<string, string>;
  };
  confidence: number;                  // LLM 自评置信度 [0, 1]
  reasoning: string;                   // 推荐理由
  review_status: "pending" | "approved" | "rejected";
}
```

### 6.3 三重防护机制

LLM 输出的 spec 草案经过三层校验后才进入 ReasoningReport：

```
LLM 原始输出
      |
      v
  1. Schema 校验：输出必须符合 EmergentSkillSpec 结构
      |  不符合 -> 丢弃，记录错误日志
      v
  2. io_signature 类型名校验：匹配 /^[a-zA-Z_][a-zA-Z0-9_\[\]|<>,.\s]*$/
      |  不合法 -> 标记 warning
      v
  3. confidence 过滤：confidence < 0.3 -> 丢弃
      |
      v
  通过 -> 写入 ReasoningReport，review_status: "pending"
```

### 6.4 输出流转

```
EmergentSkillSpec (pending)
      |
      +- 写入 ReasoningReport -> 执行中台可见
      |
      +- 执行中台 / 人类审阅确认
      |   +- 确认 -> review_status: "approved" -> 器官钉工坊冶炼
      |   +- 拒绝 -> review_status: "rejected" -> 记录反馈
      |
      +- 不直接写入 World Graph（硬约束）
```

## 7. NailRouter（器官钉路由）

`NailRouter`（`src/reasoning_layer/nail_router.ts`）提供任务到器官钉的智能路由能力：

- 基于关键词匹配和 Atom 分类将任务路由到合适的器官钉
- 支持 `routeTask(task)` 接口
- 输出推荐的器官钉列表及匹配分数

## 8. ReasoningReport 完整结构

```typescript
interface ReasoningReport {
  domain: string;
  computed_at: number;

  // 四类推理结果
  gaps: GapSignal[];
  composition_candidates: CompositionCandidate[];
  evolution_candidates: EvolutionCandidate[];
  emergent_skills: EmergentSkillSpec[];

  // 折算为 Intent 可消费的数值信号
  summary_signals: SummarySignals;
}

interface SummarySignals {
  completeness_signal: number;     // [0,1] 越低=缺口越多
  exploration_space: number;       // [0,1] 越高=可探索空间越大
  expansion_potential: number;     // [0,1] 越高=跨域连接潜力越大
  evolution_pressure: number;      // [0,1] 越高=演化需求越迫切
}
```

### 8.1 summary_signals 计算

```typescript
function computeSummarySignals(report: ReasoningReport): SummarySignals {
  return {
    completeness_signal: 1 - Math.min(1,
      report.gaps.filter(g => g.severity === "high").length * 0.2
      + report.gaps.filter(g => g.severity === "medium").length * 0.1
    ),

    exploration_space: Math.min(1,
      report.composition_candidates.length * 0.05
      + report.emergent_skills.length * 0.15
    ),

    expansion_potential: Math.min(1,
      report.composition_candidates.filter(c => c.cross_domain).length * 0.1
    ),

    evolution_pressure: Math.min(1,
      report.evolution_candidates.filter(c => c.urgency === "critical").length * 0.3
      + report.evolution_candidates.filter(c => c.urgency === "high").length * 0.15
    ),
  };
}
```

## 9. 触发策略

| 触发条件 | 执行范围 | 说明 |
|----------|----------|------|
| 事件驱动 | Gap + Composition + Evolution | 每次 State Update 后增量计算（`runIncremental()`） |
| 定时全量 | 全部四类 | 每小时全量扫描（含 LLM Emergence） |
| 人类请求 | 全部四类 | `POST /api/v1/world/:domain/reasoning/run` |
| Intent 变化大 | Emergence | IntentTensor 维度变化 delta > 0.3 时触发 |

> Emergence Suggestion 因涉及 LLM 调用，不在每次事件后触发，仅在定时/人类请求/Intent 大变化时执行。

## 10. 与 Skill 世界的具体对接示例

以 `organ_nail_world` 为例：

```yaml
# Gap Detection 输出
gaps:
  - type: "output_no_consumer"
    node_id: "metric.compute.dau.v1"
    field_type: "Metric:DAU"
    description: "metric.compute.dau.v1 输出 Metric:DAU，但无 skill 消费"
  - type: "domain_blank"
    domain: "序律腺"
    description: "序律腺下没有任何评估类器官钉"

# Composition Inference 输出
composition_candidates:
  - producer_node_id: "outline.generate.v3"
    consumer_node_id: "article.write.v5"
    match_score: 0.85
    estimated_value: 0.9

# Evolution Prediction 输出
evolution_candidates:
  - node_id: "seo.write_article.v3"
    score: 0.87
    factors: { usage: 0.92, quality: 0.61, drift: 0.4, age: 0.3 }
    description: "需要 v4：更新语调 + 长尾关键词处理"
    urgency: "high"

# Emergence Suggestion 输出
emergent_skills:
  - name: "seo.topic_cluster.designer"
    description: "全局话题集群规划器"
    io_signature:
      inputs: { keywords: "KeywordSet", articles: "ArticleList" }
      outputs: { plan: "TopicClusterPlan" }
    reasoning: "大量 seo.write_article 调用，但无全局规划 skill"
    confidence: 0.75
    review_status: "pending"
```
