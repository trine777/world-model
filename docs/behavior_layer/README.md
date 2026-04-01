# 行为层（Behavior Semantics Layer）模块设计

## 1. 模块定位

行为层是 Kernel 的语义解释中枢。它接收执行中台回传的事件，将多源、多格式的执行结果标准化归约为六类统一行为语义，再投射到对象层产生世界状态变更。

行为层的职责边界：
- **负责**：事件接收、语义归约（规则 + LLM 双通道）、行为拆分、BehaviorRecord 生成、对象层投射
- **不负责**：约束校验（规律层）、意图计算（意向层）、事件的产生（执行中台）

## 2. 双通道解释架构

```
ExecutionEvent (中台回传)
      |
      v
+-----------------------------------------+
|         Behavior Interpreter            |
|                                         |
|  1. 路由判断                              |
|  |  event.type 在已知映射表中？            |
|  |                                       |
|  +- YES -> 2. 规则引擎 (Rule Engine)      |
|  |         预定义映射，零延迟              |
|  |         直接输出 BehaviorRecord[]      |
|  |                                       |
|  +- NO  -> 3. LLM 语义归约 (LLM Reducer) |
|            Prompt: 事件内容 + 归约指令      |
|            输出: 结构化归约结果             |
|            -> 转换为 BehaviorRecord[]     |
+-----------------------------------------+
      |
      v
BehaviorRecord[] -> 进入主循环后续步骤
```

### 2.1 规则引擎（快速路径）

预定义的事件类型到行为类型的确定性映射：

| 事件类型 | 映射行为 | 说明 |
|----------|----------|------|
| `artifact_created` | `generate` | 产物创建 |
| `artifact_updated` | `generate` | 产物更新 |
| `flow_started` | `plan` | 流程启动 |
| `flow_completed` | `act` + `remember` | 流程完成，拆为两条记录 |
| `flow_failed` | `act` + `evaluate` | 流程失败，含失败评估 |
| `structure_defined` | `interpret` | 结构定义 |
| `structure_updated` | `interpret` + `remember` | 结构更新 |
| `evaluation_reported` | `evaluate` | 评估结果回传 |
| `context_built` | `interpret` | 上下文构建完成 |
| `intent_injected` | `remember` | 人类注入意向 |
| `escalation_resolved` | `evaluate` | 升级请求已解决 |
| `business_signal` | `interpret` | 业务脉冲信号 |

v0 共 12 种映射规则（9 基础 + 3 常见组合）。规则表通过 `registerRule()` / `removeRule()` 动态扩展，无需修改解释器核心代码。

### 2.2 LLM 语义归约（慢速路径）

当事件类型不在规则表中，或事件载荷为非结构化内容（如 Agent 自由文本回执）时，走 LLM 归约。

**依赖**：统一 LLMService（`src/shared/llm_service.ts`），优先级为 `behavior`（最高），超时 15 秒。

**Prompt**：

v0 使用简化的 JSON 指令格式：

```json
{
  "instruction": "reduce execution event to behavior items",
  "event": { ... }
}
```

> **v0 待实现**：完整的中文 Prompt 模板（含六类行为定义、结构化输出要求、置信度说明），将在 LLM 归约准确率基线建立后替换。

**LLM 输出结构**：

```typescript
interface LlmBehaviorItem {
  behavior_type: BehaviorType;
  target_objects?: string[];    // 影响的节点 ID 列表
  payload_summary?: unknown;
  confidence: number;           // [0, 1]
}
```

**LLM 输出后处理**：
- 解析 JSON，校验 behavior_type 合法性（`isValidBehaviorType()`）
- 记录 `interpretation_path: "llm"` 用于审计

> **v0 待实现**：将 `target_objects` 匹配到 World Graph 中的具体节点 ID。匹配失败时标记为 `unresolved`，由后续人工或规则补全。

**降级策略（confidence < 0.7 时）**：
1. 将事件降级为 `remember` 类型（最保守的行为），附带 `degraded: true` 标记
2. 降级的 BehaviorRecord 仍正常进入主循环，保证事件不丢失
3. 返回结果中标记 `unresolved: true`

> **v0 待实现**：降级时同步将原始事件写入死信队列（Dead Letter Queue），等待人工处理或自动重试。

**质量验证机制（双跑对比）**：

`DualRunComparator`（`src/behavior_layer/dual_run.ts`）对已知类型的事件同时走规则引擎和 LLM 两条路径，对比结果一致性：

```typescript
interface DualRunRecord {
  event_id: string;
  rule_types: BehaviorType[];
  llm_types: BehaviorType[];
  match: boolean;
  timestamp: number;
}

interface DualRunStats {
  total: number;
  matched: number;
  mismatched: number;
  match_rate: number;           // [0, 1]
}
```

- 默认保留最近 100 条对比记录
- 可通过 `getStats()` 查看匹配率

> **v0 待实现**：匹配率 < 85% 时自动告警、偏差率 > 15% 时提示 LLM prompt 调优。

### 2.3 路由判断逻辑

```typescript
function route(event: ExecutionEvent): "rule" | "llm" {
  // 1. 事件类型在规则表中 -> 规则引擎
  if (ruleRegistry.has(event.type)) return "rule";

  // 2. payload 为结构化且包含明确 behavior_hint -> 规则引擎
  if (event.payload?.behavior_hint) return "rule";

  // 3. 其余 -> LLM 归约
  return "llm";
}
```

## 3. 六类行为语义详解

### 3.1 Interpret（解释）

将输入信息转化为世界可理解的结构化表示。

- 对象层效果：创建/更新 Structure 节点
- 典型来源：NLU 解析结果、Schema 推断、上下文构建
- 边效果：可能建立 `references` 边

### 3.2 Plan（规划）

构建执行路径与任务编排。

- 对象层效果：创建/更新 Flow 节点
- 典型来源：任务分解结果、流水线编排、SkillChain 规划
- 边效果：建立 `depends_on` 边（Flow -> Structure/Artifact）

### 3.3 Generate（生成）

产出可消费的结果物。

- 对象层效果：创建 Artifact 节点，建立 `produces` 边
- 典型来源：内容生成、代码生成、报表生成
- 边效果：`produces`（Flow -> Artifact）、`references`（Artifact -> Structure）

### 3.4 Act（执行）

对外部环境或系统状态进行实际修改。

- 对象层效果：更新 Flow 运行记录（status、执行日志）
- 典型来源：API 调用结果、数据写入确认、作业触发回执
- 边效果：无新边，更新已有 Flow 节点状态

### 3.5 Evaluate（评价）

对产物、流程、结构进行质量与对齐性评估。

- 对象层效果：更新节点 `eval_metrics`，建立 `evaluated_by` 边
- 典型来源：质量评分、一致性检查、A/B 测试结果
- 边效果：`evaluated_by`（被评估节点 -> 评估记录）

### 3.6 Remember（记忆）

将过程转写为持久的世界状态变更。

- 对象层效果：更新图结构、版本树、统计计数
- 典型来源：流程完成后的状态固化、经验沉淀、知识归档
- 边效果：可能建立 `evolves_from` 边（版本演化）

## 4. 单一行为原则与拆分策略

**核心规范**：一个 BehaviorRecord 只对应一个 BehaviorType。

当一个 ExecutionEvent 涉及多种行为语义时，Interpreter 将其拆分为多条 BehaviorRecord：

```
ExecutionEvent (flow_completed)
      |
      v Interpreter 拆分
      +- BehaviorRecord { type: "act",      event_id: "evt_001" }
      +- BehaviorRecord { type: "remember", event_id: "evt_001" }
```

拆分规则：
- 规则引擎：拆分规则预定义在映射表中（如 `flow_completed -> [act, remember]`），v0 覆盖 12 种模式
- LLM 路径：LLM 直接输出多条归约结果
- 同一事件拆分的多条记录共享 `event_id`，按序处理
- 统计/审计时可按 `event_id` 聚合还原完整事件视图

**事务语义（原子性保障）**：

> **v0 待实现**：TransactionContext 尚未实现。当前拆分后的多条 BehaviorRecord 独立处理，不保证原子性。

设计目标（远期）：
- 同一事件拆分的多条 BehaviorRecord 共享一个事务边界
- 任一条 BehaviorRecord 在 Law Check 阶段被 reject，则全部回滚
- 回滚后原始事件写入死信队列，附带失败原因

## 5. 幂等性保障

幂等性由 `IdempotencyStore`（`src/event_system/idempotency_store.ts`）在事件网关层统一处理，不在行为层内部实现。

实现方式：
- 基于 SHA-256 哈希的去重：`hashKey = ${event.id}|${event.domain}|${event.type}|${canonicalPayload}`
- `canonicalPayload` 通过 `stableJson()` 对 key 排序后序列化，保证相同内容哈希一致
- `EventGateway` 在事件进入行为层前执行幂等校验
- 已处理的事件直接返回之前的结果，不重复处理

```typescript
// 存储键格式
storeKey = `${eventId}:${eventHash}`
```

## 附录：核心类型定义

```typescript
// --- 事件来源 ---
interface EventSource {
  kind: "execution_os" | "agent" | "external" | "human"
      | "seed_loader" | "plugin" | "scheduler" | "webhook";
  id: string;
  name?: string;
}

// --- 执行事件 ---
interface ExecutionEvent {
  id: string;
  domain: string;
  type: string;
  source: EventSource;
  payload: unknown;
  timestamp: number;
  trace_id?: string;
  idempotency_key?: string;
}

// --- 行为类型 ---
type BehaviorType =
  | "interpret" | "plan" | "generate"
  | "act" | "evaluate" | "remember";

// --- 行为记录 ---
interface BehaviorRecord {
  id: string;
  event_id: string;
  domain: string;
  behavior_type: BehaviorType;
  target_objects: string[];
  payload: unknown;
  interpretation_path: "rule" | "llm";
  timestamp: number;
  confidence?: number;         // LLM 归约置信度
  degraded?: boolean;          // 是否为降级记录
}
```
