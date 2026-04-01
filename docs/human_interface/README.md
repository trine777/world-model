# 人类接口（Human Interface）模块设计

## 1. 模块定位

人类接口是 Kernel 与人类之间的双向通道，保障人类对世界演化方向的最终控制权。

职责边界：
- **负责**：升级请求生成与推送、人类决策接收与执行、注入意向的入口管理
- **不负责**：意图计算（意向层）、约束校验（规律层）

## 2. 硬约束（Safety Guardrail）

> Kernel 禁止在「疑似价值判断」场景下做自动决策。此类情况一律必须走 Human Interface 的升级通道。Kernel 只允许停在"提出选项 + 风险评估"，最终由人类确认。任何绕过此约束的代码路径视为系统 Bug。

此约束在代码中通过 `ValueJudgmentDetector` 强制执行。

## 3. 双向通道模型

```
+------------------------------------------------------+
|                  Human Interface                      |
|                                                       |
|  +---------------------+  +------------------------+  |
|  |   主动通道 (人->系统)  |  |  被动通道 (系统->人)     |  |
|  |                     |  |                        |  |
|  |  - 意向注入          |  |  - 升级请求推送         |  |
|  |    POST /intent/    |  |    Escalation          |  |
|  |    inject           |  |                        |  |
|  |                     |  |  - 选项列表             |  |
|  |  - 决策回复          |  |    DecisionOption[]    |  |
|  |    POST /human/     |  |                        |  |
|  |    decision         |  |  - 超时处理             |  |
|  |                     |  |    deadline + fallback  |  |
|  +---------------------+  +------------------------+  |
+------------------------------------------------------+
```

## 4. 被动通道：升级请求（Escalation）

### 4.1 触发条件

| 触发类型 | 条件 | 示例 |
|----------|------|------|
| `ambiguity` | 意图/指令边界模糊，无法判断是方向调整还是具体任务 | Agent 回执含模糊指令 |
| `value_conflict` | 不同世界/指标/能力之间存在权重冲突 | exploration vs stability 同时被要求提高 |
| `major_change` | 大规模结构变更，影响范围超过阈值 | Schema 重构影响 >10 个节点 |
| `low_confidence` | 行为解释器对事件归约置信度低 | LLM 归约 degraded 标记 |

### 4.2 ValueJudgmentDetector

```typescript
interface DetectorConfig {
  threshold: number;           // 默认 0.6
  silencePeriodMs: number;     // 默认 24h (86400000ms)
  maxPerTypeInSilence: number; // 默认 3
}
```

**加权评分系统**：

| 规则名 | 权重 | 检测逻辑 |
|--------|------|----------|
| `low_confidence` | 0.30 | BehaviorRecord 中存在 `degraded: true` 则得分 1 |
| `value_conflict` | 0.25 | 同一 `event_id` 的记录出现 >2 种不同 `behavior_type` 则得分 1 |
| `major_change` | 0.20 | IntentTensor 存在极端值（<0.1 或 >0.9）的维度 >=2 个得分 1，1 个得分 0.5 |
| `high_volume` | 0.15 | 批次记录数 >5 得分 1，>3 得分 0.5 |
| `sparse_graph` | 0.10 | 图节点数 <5 得分 0.8，<10 得分 0.3 |

```
score = sum(rule.weight * rule.score)
is_value_judgment = score > threshold  // 默认 threshold = 0.6
```

**静默期机制**：

防止同类升级请求频繁触发，淹没人类。

- 同一 domain 内，同一 `escalation_type`，在 `silencePeriodMs` 内最多触发 `maxPerTypeInSilence` 次
- 超过限制时 `detect()` 返回 `null`，不生成升级请求

> **v0 待实现**：被抑制的升级请求合并为摘要升级、critical severity 绕过静默期。

### 4.3 Escalation 生命周期

```
  created        pending         resolved
    |               |               |
    v               v               v
+--------+    +----------+    +----------+
| created |--->| pending  |--->| resolved |
+--------+    +----------+    +----------+
                   |
                   |  deadline 到期
                   v
              +----------+
              | timeout  |---> 执行 fallback 策略
              +----------+
```

### 4.4 Escalation 结构

```typescript
type EscalationType = "ambiguity" | "value_conflict" | "major_change" | "low_confidence";
type EscalationStatus = "pending" | "resolved" | "timeout";
type DecisionAction = "intent_update" | "task_directive" | "rollback" | "defer";

interface DecisionOption {
  id: string;
  label: string;
  action: DecisionAction;
  payload?: unknown;
}

interface Escalation {
  id: string;
  domain: string;
  type: EscalationType;
  context: Record<string, unknown>;    // 触发上下文
  options: DecisionOption[];
  status: EscalationStatus;
  deadline: number;                    // 超时时间戳（必填）
  created_at: number;
  resolved_at?: number;
  decision?: HumanDecision;
}

interface HumanDecision {
  option_id: string;
  action: DecisionAction;
  payload?: unknown;
  decided_by: string;                  // 决策者标识
  decided_at: number;
}
```

### 4.5 超时与 Fallback

| 配置项 | 默认值 | 说明 |
|--------|--------|------|
| `deadline_ms` | 24h (86400000ms) | 默认超时时间 |
| `fallback_strategy` | `conservative` | 超时后选择保守选项 |

超时处理流程（`EscalationStore.refreshStatus()`）：
1. deadline 到期，Escalation 状态变为 `timeout`
2. 自动选择 fallback 选项执行：优先 `defer` > `rollback` > 第一个选项
3. 记录为自动决策，`decided_by: "system:timeout_fallback"`

通过 `sweepTimeouts()` 批量扫描所有 pending 升级，触发超时处理。

## 5. 主动通道：意向注入

人类不需要等待系统请求，可以随时主动注入意向。详细设计见 [意向层文档](../intent_layer/README.md) 第 5 节。

主动通道的入口：
- `POST /api/v1/world/:domain/intent/inject`：注入意向

> **v0 待实现**：`GET /intent/injections`（查看活跃注入）、`DELETE /intent/injections/:id`（撤销注入）尚未实现。

## 6. 决策执行（DecisionExecutor）

`DecisionExecutor`（`src/human/decision_executor.ts`）负责将人类决策转化为系统操作。

```typescript
interface DecisionExecutorOptions {
  escalationStore: EscalationStore;
  intentEngine?: IntentEngine;
  graph?: WorldGraph;
}

interface DecisionResult {
  escalation_id: string;
  action: DecisionAction;
  success: boolean;
  message: string;
}
```

执行流程：
```
HumanDecision
      |
      +- 查找 Escalation（必须为 pending 状态）
      +- 校验 option_id 合法性
      |
      +- action = "intent_update"
      |   -> 调用 IntentEngine.inject()，mode: "override"
      |
      +- action = "rollback"
      |   -> 记录回滚意图（v0 待实现完整回滚链路）
      |
      +- action = "task_directive"
      |   -> 记录任务指令（v0 待实现执行中台对接）
      |
      +- action = "defer"
          -> 记录延期
      |
      +- 调用 store.resolve() 完成升级
      +- 返回 DecisionResult
```
