# 事件系统（Event System）模块设计

## 1. 模块定位

事件系统是 Kernel 的输入通道与内部通信骨架。所有外部输入（执行中台回传、Agent 回执、人类操作）统一封装为 ExecutionEvent 进入 Kernel，由事件总线分发到主循环处理。

职责边界：
- **负责**：事件接收、校验、去重、分发、事件日志
- **不负责**：行为解释（行为层）、状态变更（对象层）

## 2. 事件流转全景

```
外部来源                          Kernel 内部
---------                        ----------
执行中台 --+
           |     +----------+    +--------------+    +-------------+
Agent 回执 -+---->| Event    |--->|  Event Bus   |--->| Event Loop  |
           |     | Gateway  |    |  (分发)       |    | (主循环)     |
外部系统 --+     | (校验)   |    +------+-------+    +-------------+
           |     +----------+           |
人类操作 --+                            v
                                 +--------------+
                                 | Event Log    |
                                 | (审计日志)    |
                                 +--------------+
```

## 3. 事件定义

### 3.1 ExecutionEvent

```typescript
interface ExecutionEvent {
  id: string;                    // 全局唯一事件 ID (ULID)
  domain: string;                // 目标世界实例
  type: string;                  // 事件类型标识
  source: EventSource;           // 来源
  payload: unknown;              // 事件载荷
  timestamp: number;             // 事件产生时间
  trace_id?: string;             // 链路追踪 ID
  idempotency_key?: string;      // 幂等键（可选，默认用 id + payload hash）
}

interface EventSource {
  kind: "execution_os" | "agent" | "external" | "human"
      | "seed_loader" | "plugin" | "scheduler" | "webhook";
  id: string;                    // 来源实体 ID
  name?: string;                 // 来源可读名称
}
```

### 3.2 预定义事件类型

| 事件类型 | 来源 | 说明 |
|----------|------|------|
| `artifact_created` | execution_os / agent | 产物创建完成 |
| `artifact_updated` | execution_os / agent | 产物更新 |
| `flow_started` | execution_os | 流程启动 |
| `flow_completed` | execution_os | 流程正常完成 |
| `flow_failed` | execution_os | 流程执行失败 |
| `structure_defined` | agent / human | 新结构定义 |
| `structure_updated` | agent / human | 结构变更 |
| `evaluation_reported` | agent / execution_os | 评估结果回传 |
| `context_built` | agent | 上下文构建完成 |
| `intent_injected` | human | 人类注入意向 |
| `escalation_resolved` | human | 人类回复升级请求 |
| `business_signal` | external | 业务脉冲信号 |
| `custom` | any | 自定义事件（走 LLM 归约） |

事件类型可扩展，未知类型统一走行为层 LLM 归约路径。

## 4. Event Gateway（事件网关）

事件进入 Kernel 的第一道关卡，负责校验与预处理。

### 4.1 校验流程

```
收到事件
  |
  +- 1. 格式校验：必填字段（id, domain, type, source, payload, timestamp）
  |   -> 缺失则 reject，返回 400
  |
  +- 2. 域校验：domain 对应的 WorldInstance 是否存在
  |   -> 不存在则 reject，返回 404
  |
  +- 3. 幂等校验：idempotency_key 是否已处理过
  |   -> 已处理则返回之前的结果，不重复处理
  |
  +- 4. 通过 -> 写入 Event Log -> 发送到 Event Bus
```

### 4.2 校验结果

```typescript
interface EventValidationResult {
  valid: boolean;
  error?: {
    code: "INVALID_FORMAT" | "UNKNOWN_DOMAIN" | "DUPLICATE_EVENT";
    message: string;
  };
}
```

## 5. Event Bus（事件总线）

### 5.1 设计

v0 采用进程内 EventEmitter 实现（`InMemoryEventBus`）。

```typescript
interface EventBus {
  // 发布事件
  publish(event: ExecutionEvent): Promise<void>;

  // 订阅事件（主循环订阅）
  subscribe(handler: EventHandler): void;

  // 按域订阅
  subscribeByDomain(domain: string, handler: EventHandler): void;

  // 取消订阅
  unsubscribe(handler: EventHandler): void;

  // 取消域订阅
  unsubscribeByDomain(domain: string, handler: EventHandler): void;
}

type EventHandler = (event: ExecutionEvent) => void | Promise<void>;
```

### 5.2 分发策略

| 策略 | 说明 |
|------|------|
| 顺序处理 | 同一 domain 内的事件严格按序处理（通过 `domainChains` Promise 链保证） |
| 跨域并行 | 不同 domain 的事件可并行处理（各世界实例独立） |
| 背压控制 | `BackpressureGuard`（`src/runtime/backpressure.ts`）通过 `canAccept()`/`acquire()`/`release()` 控制并发深度（默认 100） |

> **v0 待实现**：Redis Stream 扩展接口、Gateway 层 429 响应。

### 5.3 InMemoryEventBus 实现细节

- `globalHandlers`: 全局事件处理器列表
- `domainHandlers`: 按域注册的处理器 Map
- `domainChains`: 按域维护的 Promise 链，保证同域事件串行处理

## 6. IdempotencyStore（幂等存储）

`IdempotencyStore`（`src/event_system/idempotency_store.ts`）负责事件去重。

```typescript
interface IdempotencyRecord {
  key: string;                   // 存储键
  event_id: string;
  processed_at: number;
}
```

**去重算法**：
- 使用 SHA-256 哈希：`hash = SHA256(${event.id}|${event.domain}|${event.type}|${canonicalPayload})`
- `canonicalPayload` 通过 `stableJson()` 对 key 排序后序列化
- 存储键格式：`${eventId}:${eventHash}`
- 查询时先检查哈希是否存在，存在则为重复事件

## 7. Event Log（事件日志）

所有进入 Kernel 的事件持久化记录，用于审计与回放。

```typescript
interface EventLogEntry {
  event: ExecutionEvent;
  received_at: number;           // Kernel 收到时间
  validation_result: EventValidationResult;
  processing_result?: {
    behavior_record_ids: string[];
    intent_updated: boolean;
    law_violations: string[];
  };
  processing_duration_ms?: number;
}
```

### 7.1 日志用途

- **审计**：追溯任意世界状态变更的原始事件
- **回放**：从某个时间点重放事件，重建世界状态（灾难恢复）
- **调试**：排查行为解释或规律校验的异常
- **统计**：事件吞吐量、处理延迟、失败率等运维指标

## 8. 死信队列（Dead Letter Queue）

事件处理失败时不丢弃，写入死信队列等待恢复。

### 8.1 进入死信队列的条件

| 条件 | 来源 |
|------|------|
| LLM 归约 confidence < 0.7 | 行为层 LLM 通道 |
| Pre-Check reject | 规律层前置校验 |
| Post-Check rollback | 规律层后置校验 |
| 事务回滚（原子事务中某条 BehaviorRecord 失败） | 行为层事务管理 |

### 8.2 死信记录结构

```typescript
interface DeadLetterRecord {
  id: string;
  event: ExecutionEvent;
  failure_reason: {
    stage: "llm_reduction" | "pre_check" | "post_check" | "transaction_rollback";
    error_code: string;
    message: string;
    details?: any;
  };
  retry_count: number;
  max_retries: number;            // 默认 3
  next_retry_at?: number;         // 自动重试时间戳
  status: "pending" | "retrying" | "resolved" | "abandoned";
  created_at: number;
  resolved_at?: number;
}
```

### 8.3 操作方法

`InMemoryDeadLetterQueue` 提供以下方法：
- `enqueue(record)`: 入队
- `get(id)`: 按 ID 查询
- `list(status?)`: 按状态列出
- `retry(id)`: 标记为重试中
- `resolve(id)`: 标记为已解决
- `abandon(id)`: 标记为放弃

### 8.4 重试策略

| 策略 | 说明 |
|------|------|
| 自动重试 | 指数退避（1min -> 5min -> 30min），最多 3 次 |
| 手动重试 | 通过 `retry(id)` 方法触发 |
| 放弃 | 超过最大重试次数后标记为 `abandoned`，生成告警 |

> **v0 待实现**：HTTP API `POST /api/v1/event/dead_letter/:id/retry` 端点。

## 9. 回调通知

事件来源方可接收事件处理结果。

```typescript
interface EventResultCallback {
  onResult(result: EventProcessResult): void | Promise<void>;
}

interface EventProcessResult {
  event_id: string;
  status: "processed" | "rejected" | "duplicate";
  behavior_record_ids: string[];
  intent_updated: boolean;
}
```

> **v0 待实现**：`CallbackRegistry`（HTTP webhook 回调注册 + 重试机制）。

## 10. 性能目标

| 指标 | 目标 | 说明 |
|------|------|------|
| 单事件处理延迟（不含 LLM） | < 50ms | 规则引擎路径 |
| 单事件处理延迟（含 LLM） | < 3s | LLM 归约路径 |
| 事件吞吐量 | > 100 events/s | 单进程，规则引擎路径 |
| 死信队列积压告警 | > 50 条 | 触发运维告警 |

> **v0 待实现**：`PerformanceTrace` 接口（各阶段耗时分解）。性能监控由 `src/runtime/performance_monitor.ts` 提供基础支持。
