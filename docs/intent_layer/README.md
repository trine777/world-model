# 意向层（Intent Layer）模块设计

## 1. 模块定位

意向层是 Kernel 最核心的输出层，负责计算并维护世界的方向性表示——意图张量（IntentTensor）。意图张量不是具体任务指令，而是策略场（policy field），由执行中台消化并转化为指令集。

职责边界：
- **负责**：自主意向计算、注入意向接收与管理、融合计算、IntentSnapshot 快照写入
- **不负责**：任务生成（执行中台）、约束校验（规律层）、状态存储（对象层）
- **被依赖**：Evolution Engine 单向读取 IntentTensor

## 2. 双模态意向模型

```
+-----------------------------------------------------+
|                  Intent Layer                        |
|                                                      |
|  +-----------------+      +----------------------+  |
|  |   Autonomous     |      |    Injected           |  |
|  |   Intent Engine  |      |    Intent Store       |  |
|  |                  |      |                       |  |
|  |  输入:           |      |  输入:                 |  |
|  |  - SummarySignals|      |  - 人类主动注入        |  |
|  |  - 图统计        |      |  - 被动请求后回复       |  |
|  |  - 使用分布      |      |                       |  |
|  |                  |      |  管理:                 |  |
|  |                  |      |  - TTL 衰减           |  |
|  |                  |      |  - 版本记录            |  |
|  +--------+---------+      +----------+------------+  |
|           |                           |               |
|           |    alpha           (1-a)  |               |
|           v                           v               |
|  +------------------------------------------------+   |
|  |              Intent Blender                    |   |
|  |                                                |   |
|  |  BlendedIntent = a * Auto + (1-a) * Injected   |   |
|  |                                                |   |
|  |  a = 0.4*nodeMaturity + 0.3*ageFactor          |   |
|  |      + 0.3*usageFactor                         |   |
|  +--------------------+---------------------------+   |
|                       |                               |
|                       v                               |
|              IntentTensor (运行时)                     |
|                       |                               |
|           +-----------+-----------+                   |
|           v           v           v                   |
|     执行中台      Evolution    IntentSnapshot          |
|     (消费)       Engine(读)   (定期快照->对象层)       |
+-----------------------------------------------------+
```

## 3. IntentTensor 运行时结构

```typescript
interface IntentTensor {
  domain: string;
  source: "autonomous" | "injected" | "blended";
  confidence: number;          // 整体置信度 [0, 1]

  // 核心维度
  stability: number;           // 稳定度：世界结构是否趋于稳定
  exploration: number;         // 探索度：是否鼓励尝试新方向
  completeness: number;        // 完备度：世界覆盖是否充分
  coherence: number;           // 连贯度：世界内部一致性
  expression: number;          // 表达度：对外可见性与输出活跃度
  expansion: number;           // 扩张度：世界边界是否在扩展
  importance: number;          // 重要性：当前世界的业务优先级

  // 融合元信息
  alpha: number;               // 当前融合权重
  computed_at: number;
  inputs?: IntentInputSignals; // 计算输入快照（可选）
}

type IntentDimensions = Pick<IntentTensor,
  "stability" | "exploration" | "completeness" | "coherence"
  | "expression" | "expansion" | "importance"
>;
```

## 4. 自主意向计算（Autonomous Intent Engine）

### 4.1 输入信号

```typescript
interface IntentInputSignals {
  summary_signals?: SummarySignals;              // 世界推理层输出
  graph_centrality?: Record<string, number>;     // 节点中心性
  usage_distribution?: Record<string, number>;   // 使用频率分布
  injected_overrides?: Partial<IntentDimensions>; // 人类注入覆盖
}

// 来自 World Reasoning Layer (src/reasoning_layer/types.ts)
interface SummarySignals {
  completeness_signal: number;     // [0,1] 越低=缺口越多
  exploration_space: number;       // [0,1] 越高=可探索空间越大
  expansion_potential: number;     // [0,1] 越高=跨域连接潜力越大
  evolution_pressure: number;      // [0,1] 越高=演化需求越迫切
}
```

> **v0 待实现的信号类型**：`DriftSignal`（结构漂移检测）、`EvalMetricSummary`（评估指标汇总）、`BusinessSignal`（业务脉冲）。这些信号将在后续版本中纳入 IntentInputSignals。

### 4.2 各维度计算逻辑

v0 实现中，各维度主要依赖 `SummarySignals`，部分维度使用固定默认值：

| 维度 | DefaultStrategy | ExplorationFirstStrategy | 信号来源 |
|------|----------------|------------------------|----------|
| stability | `1 - evolution_pressure` | `1 - evolution_pressure` | SummarySignals |
| exploration | `exploration_space` | `exploration_space * 1.3`（上限1） | SummarySignals |
| completeness | `completeness_signal` | `completeness_signal` | SummarySignals |
| coherence | 0.5（默认值） | 0.4（默认值） | v0 待接入 Coherence Engine |
| expression | 0.5（默认值） | 0.6（默认值） | v0 待接入 Artifact 指标 |
| expansion | `expansion_potential` | `expansion_potential * 1.2`（上限1） | SummarySignals |
| importance | 0.5（默认值） | 0.5（默认值） | v0 待接入 BusinessSignal |

**置信度计算**：
```
confidence = completeness_signal * 0.4
           + (1 - evolution_pressure) * 0.3
           + (1 - exploration_space) * 0.3
```

### 4.3 IntentStrategy 接口（可插拔）

```typescript
interface IntentStrategy {
  name: string;
  compute(signals: IntentInputSignals): IntentDimensions;
}
```

v0 提供两个实现：
- `DefaultStrategy`：按上述公式均衡计算各维度
- `ExplorationFirstStrategy`：exploration 和 expansion 权重加大，适用于新世界/新领域

每个 WorldInstance 可配置使用哪个策略：`intent_strategy: "default" | "exploration_first"`

> **v0 待实现**：`DomainInitTemplate`（域初始化模板，预设 new_world / mature_world 初始值）。

### 4.4 计算频率

| 触发条件 | 说明 |
|----------|------|
| 事件驱动 | 每次 State Update 完成后触发重算 |
| 定时兜底 | 无事件时每 5 分钟自动重算一次 |
| 强制重算 | 人类注入意向后立即触发 |

## 5. 注入意向管理（Injected Intent Store）

### 5.1 注入记录

```typescript
type InjectionMode = "override" | "nudge" | "lock";

interface InjectedIntent {
  id: string;
  domain: string;
  overrides: Partial<IntentDimensions>;
  mode: InjectionMode;
  reason: string;
  ttl: number;                   // seconds, 0 = permanent (lock only)
  created_at: number;
  expires_at: number;            // 0 = never
  status: "active" | "expired" | "unlocked";
}
```

### 5.2 TTL 衰减机制

注入意向不是永久覆盖，而是随时间线性衰减：

```
decay(t) = max(0, 1 - (now - created_at) / (expires_at - created_at))
```

- TTL = 0 时不衰减，永久生效直到被新注入覆盖或手动解锁
- 多条注入记录按时间排序，最新的优先级最高
- 同一维度被多条记录覆盖时，取最新 active 记录的值

### 5.3 注入模式

| 模式 | 行为 | TTL 过期行为 | 适用场景 |
|------|------|-------------|----------|
| `override` | 直接替换该维度值 | 线性衰减至失效 | 明确的战略方向调整 |
| `nudge` | 在当前值基础上偏移，衰减强度 0.3 | 衰减至失效 | 微调，不完全否定系统判断 |
| `lock` | 锁定该维度值，自主计算不再更新 | **降级为 override 模式**（额外 1 小时宽限期） | 关键维度需要人类完全控制 |

**nudge 模式实现**：
```
result[dim] = current + (injected_value - current) * 0.3 * decay
```

**lock 降级流程**：
```
lock + TTL > 0
  |
  +- TTL 未过期：维度被锁定，自主计算跳过该维度
  |
  +- TTL 过期：
      +- 自动降级为 override 模式
      +- 额外获得 1 小时宽限期
      +- 宽限期内按 override 衰减，宽限期后失效

lock + TTL = 0
  |
  +- 永不过期，必须手动解锁
     解锁接口：POST /api/v1/world/:domain/intent/injections/:id/unlock
```

## 6. 融合计算（Intent Blender）

### 6.1 动态 alpha 权重

alpha 由三因子加权计算：

```typescript
function computeAlpha(graph: WorldGraph, stats: StatisticsCollector): number {
  const nodeMaturity = Math.min(1, graph.nodeCount / 100);
  const ageFactor = Math.min(1, avgNodeAgeDays / 90);
  const usageFactor = Math.min(1, avgNodeUsage / 30);

  let rawAlpha = 0.4 * nodeMaturity + 0.3 * ageFactor + 0.3 * usageFactor;

  // 边界保护：alpha in [0.1, 0.95]
  rawAlpha = Math.max(0.1, Math.min(0.95, rawAlpha));

  // 速率限制：单次重算 delta(alpha) <= 0.1，防止意图震荡
  const delta = rawAlpha - prevAlpha;
  if (Math.abs(delta) > 0.1) {
    return prevAlpha + Math.sign(delta) * 0.1;
  }

  return rawAlpha;
}
```

| 因子 | 计算方式 | 含义 |
|------|----------|------|
| nodeMaturity | `节点数 / 100` | 图规模越大越成熟 |
| ageFactor | `平均节点年龄（天）/ 90` | 节点越老越稳定 |
| usageFactor | `平均节点使用次数 / 30` | 使用越频繁越可信 |

> 当 graph/stats 不可用时，三因子默认为 0.5。

### 6.2 融合流程

```
1. 计算 AutonomousIntent（自主引擎）
2. 获取当前 active 的 InjectedIntent 记录
3. 对每个维度：
   - lock 模式 -> 直接使用注入值，source = "injected", alpha = 0
   - override 模式 -> 作为 InjectedIntent 参与融合
   - nudge 模式 -> current + (injected - current) * 0.3 * decay
4. 计算 alpha
5. BlendedIntent = alpha * Auto + (1-alpha) * Injected
6. 输出 BlendedIntent，标记 source = "blended"
   （若无任何注入，source = "autonomous"，alpha = 1.0）
```

## 7. IntentSnapshot 快照策略

IntentTensor 是运行时对象，需要定期快照到对象层的 IntentSnapshot 节点。

快照触发条件与 `snapshot_reason` 格式：

| 触发条件 | snapshot_reason 格式 | 示例 |
|----------|---------------------|------|
| 人类注入意向后 | `"injection:{mode}"` | `"injection:override"` |
| 定期/事件驱动重算 | `"periodic:{trigger}"` | `"periodic:recompute"` |
| 意图维度变化超过阈值（delta > 0.2） | `"major_change:delta={value}"` | `"major_change:delta=0.250"` |

> **v0 待实现**：`"pre_rollback"`（Evolution Engine 触发 rollback 前）、`"lifecycle"`（世界实例创建/归档时）。

快照写入对象层后，通过 `evolves_from` 边形成意图演化链，支持回溯分析。
