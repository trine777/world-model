# API 接口模块设计

## 1. 模块定位

API 层是 Kernel 对外暴露的唯一通信界面。所有外部系统（执行中台、人类客户端、管理工具）通过 HTTP API 与 Kernel 交互。

职责边界：
- **负责**：请求路由、参数校验、鉴权（预留）、响应格式化、错误处理
- **不负责**：业务逻辑（委托给内核各层）

## 2. 总体设计

```
外部调用方
    |
    v
+------------------------------------------+
|              API Server (Hono)            |
|                                          |
|  Middleware Pipeline:                    |
|  +--------+ +----------+ +-----------+  |
|  |Request |>|  Auth    |>| Validation|  |
|  |Logger  | |(预留)    | | (Zod)     |  |
|  +--------+ +----------+ +-----------+  |
|                    |                     |
|         +--+--+--+--+--+--+            |
|         v  v  v  v  v  v  v            |
|   /world /event /human /dashboard      |
|   /state /intent /reasoning            |
|   /validate /register /feedback        |
|   /context /clanguage                  |
+------------------------------------------+
```

## 3. 路由总览

### 3.1 世界实例管理 `/api/v1/world`

| 方法 | 路径 | 说明 | 请求体 | 响应 |
|------|------|------|--------|------|
| POST | `/api/v1/world` | 创建世界实例 | `CreateWorldRequest` | `WorldMeta` |
| GET | `/api/v1/world` | 列出所有世界实例 | - | `WorldMeta[]` |
| GET | `/api/v1/world/:domain/meta` | 获取世界实例元信息 | - | `WorldMeta` |
| DELETE | `/api/v1/world/:domain` | **已禁用**，返回 403 | - | `ApiError` |

```typescript
interface CreateWorldRequest {
  domain: string;
  name: string;
  description?: string;
  intent_strategy?: string;
}

interface WorldMeta {
  domain: string;
  name: string;
  description?: string;
  intent_strategy: string;
  node_count: number;
  edge_count: number;
  created_at: number;
  updated_at: number;
  status: "active" | "archived";
}
```

### 3.2 世界状态查询 `/api/v1/world/:domain`

| 方法 | 路径 | 说明 | 响应 |
|------|------|------|------|
| GET | `/:domain/state` | 世界状态快照（含 intent + 统计） | `WorldStateSnapshot` |
| GET | `/:domain/graph` | 图查询（支持分页） | `GraphQueryResult` |
| GET | `/:domain/node/:id` | 单节点详情（含关联边） | `NodeDetail` |

> **v0 待实现**：`GET /:domain/node/:id/history`（节点版本历史）

### 3.3 图谱写入 `/api/v1/world/:domain/graph`

| 方法 | 路径 | 说明 | 请求体 |
|------|------|------|--------|
| POST | `/:domain/graph/node` | 添加节点 | `WorldNode` |
| POST | `/:domain/graph/edge` | 添加边 | `WorldEdge` |
| POST | `/:domain/graph/batch` | 批量操作（节点+边） | `BatchGraphRequest` |

### 3.4 事件接收 `/api/v1/event`

| 方法 | 路径 | 说明 | 请求体 | 响应 |
|------|------|------|--------|------|
| POST | `/api/v1/event` | 单事件提交 | `ExecutionEvent` | `EventProcessResult` |
| POST | `/api/v1/event/batch` | 批量事件提交 | `ExecutionEvent[]` | `EventProcessResult[]` |

```typescript
interface EventProcessResult {
  event_id: string;
  status: "processed" | "rejected" | "duplicate";
  behavior_record_ids: string[];
  intent_updated: boolean;
}
```

### 3.5 规则管理 `/api/v1/world/:domain/rules`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/:domain/rules` | 查询当前行为规则映射表 |
| POST | `/:domain/rules` | 注册新规则 |
| DELETE | `/:domain/rules/:event_type` | 删除指定事件类型的规则 |

### 3.6 意图查询与注入 `/api/v1/world/:domain/intent`

| 方法 | 路径 | 说明 | 请求体 | 响应 |
|------|------|------|--------|------|
| GET | `/:domain/intent` | 获取当前意图张量 | - | `IntentTensor` |
| POST | `/:domain/intent/inject` | 人类注入意向 | `IntentInjectRequest` | `IntentInjectResponse` |
| POST | `/:domain/intent/injections/:id/unlock` | 解锁 lock 模式注入 | - | `{ unlocked: true }` |

> **v0 待实现**：`GET /:domain/intent/history`、`GET /:domain/intent/injections`、`DELETE /:domain/intent/injections/:id`

```typescript
interface IntentInjectRequest {
  injections: IntentInjection[];
  reason: string;
  ttl?: number;                   // seconds, 0 = permanent
}

interface IntentInjection {
  dimension: string;
  mode: "override" | "nudge" | "lock";
  value: number;
}

interface IntentInjectResponse {
  injection_id: string;
  blended_intent: IntentTensor;
  alpha: number;
  expires_at: number | null;
}
```

### 3.7 约束校验 `/api/v1/world/:domain/validate`

| 方法 | 路径 | 说明 | 请求体 | 响应 |
|------|------|------|--------|------|
| POST | `/:domain/validate` | 预校验变更方案 | `ProposedChange` | `ValidationResult` |

### 3.8 推理报告 `/api/v1/world/:domain/reasoning`

| 方法 | 路径 | 说明 | 请求体 | 响应 |
|------|------|------|--------|------|
| GET | `/:domain/reasoning` | 获取最近一次推理报告 | - | `ReasoningReport` |
| POST | `/:domain/reasoning/run` | 立即触发全量推理 | `ReasoningRunRequest?` | `ReasoningReport` |
| POST | `/:domain/reasoning/route-nails` | 任务路由到器官钉 | task 描述 | 路由结果 |

```typescript
interface ReasoningRunRequest {
  modules?: ("gap" | "composition" | "evolution" | "emergence")[];
}
```

### 3.9 指导翻译 `/api/v1/world/:domain/guidance`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/:domain/guidance` | 将 IntentTensor 翻译为可读指导建议 |
| POST | `/:domain/guidance/apply` | 应用指导建议到世界 |

### 3.10 人类接口 `/api/v1/human`

| 方法 | 路径 | 说明 | 请求体 | 响应 |
|------|------|------|--------|------|
| GET | `/api/v1/human/escalations` | 查看待处理升级列表 | - | `Escalation[]` |
| POST | `/api/v1/human/escalation` | 创建升级请求 | `CreateEscalationParams` | `Escalation` |
| POST | `/api/v1/human/decision` | 提交人类决策 | `HumanDecision` | `DecisionResult` |

```typescript
interface Escalation {
  id: string;
  type: "ambiguity" | "value_conflict" | "major_change" | "low_confidence";
  domain: string;
  context: Record<string, unknown>;
  options: DecisionOption[];
  status: "pending" | "resolved" | "timeout";
  deadline: number;
  created_at: number;
}

interface DecisionOption {
  id: string;
  label: string;
  action: "intent_update" | "task_directive" | "rollback" | "defer";
  payload?: unknown;
}
```

### 3.11 智能注册 `/api/v1/world/register`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/world/register` | 批量注册结构到世界（自动推断节点/边） |
| POST | `/world/register/preview` | 预览模式（dry-run，不持久化） |

### 3.12 约束语言 `/api/v1/world/:domain/clanguage`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/:domain/clanguage/interpret` | 解释约束语言表达式 |
| POST | `/:domain/clanguage/generate` | 生成约束语言代码 |

### 3.13 上下文与反馈

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/context` | 获取系统上下文信息 |
| POST | `/api/v1/feedback` | 提交反馈 |
| GET | `/api/v1/feedback/:domain` | 查看域反馈 |

### 3.14 可视化仪表盘

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/:domain/viz/graph` | 图可视化数据 |
| GET | `/:domain/viz/timeline` | 时间线可视化 |
| GET | `/:domain/viz/perf` | 性能可视化 |
| GET | `/dashboard` | 仪表盘 HTML 页面（挂载在 `/dashboard` 路径） |

## 4. 统一错误格式

```typescript
interface ApiError {
  code: string;
  message: string;
  details?: Record<string, any>;
  trace_id?: string;
}
```

| HTTP 状态码 | 错误码 | 场景 |
|------------|--------|------|
| 400 | `INVALID_REQUEST` | 请求格式错误、缺少必填字段 |
| 403 | `FORBIDDEN` | 操作被禁止（如 DELETE world） |
| 404 | `DOMAIN_NOT_FOUND` | 世界实例不存在 |
| 404 | `NODE_NOT_FOUND` | 节点不存在 |
| 409 | `DUPLICATE_EVENT` | 重复事件（幂等拦截） |
| 422 | `LAW_VIOLATION` | 规律层校验不通过 |
| 429 | `RATE_LIMITED` | 背压控制，请求过多 |
| 500 | `INTERNAL_ERROR` | 内部异常 |

## 5. Middleware

| 中间件 | 职责 | 阶段 |
|--------|------|------|
| ErrorHandler | 统一异常捕获，格式化为 ApiError | 全局 |
| Validation | 基于 Zod schema 校验请求体 | 前置 |
| Auth（预留） | 鉴权，v0 不启用 | 前置 |
