# 多世界实例（Multi-World）模块设计

## 1. 模块定位

多世界实例架构允许 Kernel 同时管理多个独立的业务/领域世界，共享同一套内核实现，各自维护独立的状态与意图。

职责边界：
- **负责**：世界实例的生命周期管理、隔离保障、跨世界弱引用管理
- **不负责**：单世界内部的状态管理（对象层）、跨世界事务（v0 明确不支持）

## 2. 共享与隔离模型

```
WorldKernel (单例)
  |
  +- 共享层（所有世界实例共用）
  |   +- BehaviorInterpreter     统一行为解释器（含规则表 + LLM）
  |   +- CoherenceEngine          连贯性引擎
  |   +- CompositionEngine        可组合性引擎
  |   +- EvolutionEngine          可演化性引擎
  |   +- EventBus                 事件总线
  |   +- API Server               统一 API 入口
  |
  +- WorldInstance: seo_content_world
  |   +- WorldGraph               独立有向图
  |   +- IntentEngine             可插拔意图计算策略
  |   +- InjectedIntentStore      独立注入意向存储
  |   +- EventLog                 独立事件日志
  |   +- StateStore               独立持久化
  |
  +- WorldInstance: metric_world
  |   +- WorldGraph
  |   +- IntentEngine
  |   +- InjectedIntentStore
  |   +- EventLog
  |   +- StateStore
  |
  +- WorldInstance: organ_nail_world
      +- ...（同上）
```

### 2.1 共享原则

| 组件 | 共享/隔离 | 原因 |
|------|----------|------|
| BehaviorInterpreter | 共享 | 六类行为语义是全局统一的 |
| Coherence/Composition Engine | 共享 | 校验规则是通用的世界物理定律 |
| Evolution Engine | 共享 | 演化逻辑通用，读各世界的 IntentTensor |
| WorldGraph | 隔离 | 各世界状态独立 |
| IntentEngine | 隔离 | 各世界可用不同的意图计算策略 |
| InjectedIntentStore | 隔离 | 注入意向按世界独立管理 |
| EventLog | 隔离 | 事件按世界独立记录 |

### 2.2 隔离保障

- 事件路由：EventBus 按 `event.domain` 分发到对应 WorldInstance
- 状态隔离：WorldGraph 实例间无直接引用，只能通过 CrossWorldEdge
- 意图隔离：每个世界独立计算 IntentTensor，互不影响
- 故障隔离：单个世界实例异常不影响其他世界

## 3. 世界实例生命周期

> **v0 实现说明**：当前世界实例由 `WorldManager`（`src/api/world_manager.ts`）管理。生命周期状态机在 v0 中简化为 active/archived 两态，完整四态（created → active → archived → destroyed）为远期目标。

```
  create          activate         archive          destroy
    |                |                |                |
    v                v                v                v
+--------+    +----------+    +----------+    +----------+
| created |-->|  active  |-->| archived |-->| destroyed|
+--------+    +----------+    +----------+    +----------+
                   |                ^
                   |   reactivate   |
                   +----------------+
```

| 状态 | 说明 | 允许操作 |
|------|------|----------|
| `created` | 刚创建，初始化中 | 配置、激活 |
| `active` | 正常运行 | 全部操作 |
| `archived` | 归档，只读 | 查询、重新激活 |
| `destroyed` | 已销毁（物理删除） | 无 |

> **v0 待实现**：WorldInstance 目前不维护独立的 `status` 字段。所有通过 WorldManager 创建的世界即为 active 状态，DELETE 操作已禁用（返回 403）。

## 4. 跨世界引用

### 4.1 CrossWorldEdge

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

> **与文档差异说明**：代码中 CrossWorldEdge 使用 `stale?: boolean` 标记是否过期，而非 `status: "active" | "stale"` 枚举。

### 4.2 硬约束

1. **只读引用**：跨世界引用只能读，不能建立强一致依赖。A 世界不能要求 B 世界更新时同步触发 A 的变更。
2. **无跨世界事务**：v0 明确不支持。跨世界操作拆为各世界独立事件分别处理。
3. **Stale 标记**：当引用目标节点被删除或版本变更时，CrossWorldEdge 标记 `stale: true`，由源世界自行决定是否处理。
4. **全局扫描**：通过 `CrossWorldScanner.scan()` 手动触发一致性扫描，检测 stale 引用。

> **v0 待实现**：定时自动扫描（默认每小时）尚未实现，当前仅支持手动调用 `scan()` 方法。

### 4.3 跨世界查询

```typescript
interface CrossWorldQuery {
  from_domain: string;
  to_domain?: string;          // 不指定则查所有
  relation?: "cross_ref" | "cross_depends";
  include_stale?: boolean;     // 是否包含已过期引用
}
```

通过 API 查询：`GET /api/v1/world/:domain/cross_refs?to_domain=&include_stale=`
