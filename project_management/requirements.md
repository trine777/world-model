# 风隐世界模型内核（World Kernel）需求文档

> 来源：架构文档 + 模块设计文档，经 requirement_harvester 流程收割
> 生成时间：2026-02-24
> 版本：v1.0

---

## 一、需求总览

| 指标 | 数值 |
|------|------|
| 总需求数 | 47 |
| P0（紧急且重要） | 8 |
| P1（重要不紧急） | 17 |
| P2（紧急不重要） | 13 |
| P3（不紧急不重要） | 9 |
| 预估总工作量 | ~86 人天 |
| 计划周期 | 16 周（6 Phase + 3 周缓冲） |

### 优先级分布

```
P0 ████████░░░░░░░░░░░░  17%
P1 ██████████████████░░  36%
P2 █████████████░░░░░░░  28%
P3 █████████░░░░░░░░░░░  19%
```

---

## 二、需求聚类

### Cluster 1：对象层 & 图引擎（Object Layer）
### Cluster 2：行为层 & 事件系统（Behavior + Event）
### Cluster 3：规律层（Law Layer）
### Cluster 4：世界推理层（Reasoning Layer）
### Cluster 5：意向层（Intent Layer）
### Cluster 6：API & 多世界 & 人类接口（API + Multi-World + Human）
### Cluster 7：工程基础设施（Infra）

---

## 三、需求详细列表

### Cluster 1：对象层 & 图引擎

| ID | 需求 | 优先级 | 复杂度 | 工作量 | 依赖 | 说明 |
|----|------|--------|--------|--------|------|------|
| OBJ-001 | WorldGraph 有向图核心数据结构 | P0 | medium | 3d | - | 节点/边的内存存储，邻接表实现 |
| OBJ-002 | 节点 CRUD 操作 | P0 | simple | 2d | OBJ-001 | addNode/updateNode/removeNode(软删除)/getNode |
| OBJ-003 | 边 CRUD 操作 | P0 | simple | 1.5d | OBJ-001 | addEdge/removeEdge，创建时校验两端节点存在 |
| OBJ-004 | 四类节点类型定义与校验 | P0 | simple | 1d | OBJ-001 | Structure/Flow/Artifact/IntentSnapshot 的 TS 类型 + 运行时校验 |
| OBJ-005 | 图查询：按类型/域/元数据过滤 | P1 | medium | 2d | OBJ-002 | queryNodes(filter) |
| OBJ-006 | 图查询：邻居查询 | P1 | simple | 1d | OBJ-003 | getNeighbors(nodeId, direction, relation?) |
| OBJ-007 | 图查询：子图提取 | P2 | medium | 1.5d | OBJ-006 | getSubgraph(nodeIds) |
| OBJ-008 | 版本管理：evolves_from 链追溯 | P1 | medium | 2d | OBJ-003 | 给定节点 ID 返回完整版本链 |
| OBJ-009 | 运行时统计指标维护 | P1 | medium | 3.5d | OBJ-002, OBJ-003 | node_count_by_type, edge_count, degree, access_count + 7d/30d/90d 滑动窗口统计 + usage_trend 计算 |
| OBJ-010 | 图快照导出 | P2 | simple | 1d | OBJ-001 | snapshot() → JSON 序列化 |

### Cluster 2：行为层 & 事件系统

| ID | 需求 | 优先级 | 复杂度 | 工作量 | 依赖 | 说明 |
|----|------|--------|--------|--------|------|------|
| BHV-001 | ExecutionEvent 类型定义 | P0 | trivial | 0.5d | - | id/domain/type/source/payload/timestamp |
| BHV-002 | EventBus 事件总线 | P0 | medium | 2d | BHV-001 | 进程内 EventEmitter，按 domain 分发，顺序保证 |
| BHV-003 | Event Gateway 校验层 | P1 | medium | 1.5d | BHV-002 | 格式校验、域校验、幂等校验 |
| BHV-004 | 幂等性记录存储 | P1 | simple | 1d | BHV-003 | IdempotencyRecord：event_id + hash → 去重 |
| BHV-005 | BehaviorInterpreter 规则引擎 | P0 | medium | 2d | BHV-001 | 预定义事件类型→行为类型映射表，可配置扩展 |
| BHV-006 | 规则引擎映射表配置 | P1 | simple | 1d | BHV-005 | 10+ 预定义映射规则（artifact_created→generate 等） |
| BHV-007 | BehaviorInterpreter LLM 归约通道 | P1 | complex | 4.5d | BHV-005, SHR-002 | 未知事件走 LLM 归约，confidence < 0.7 降级为 remember + 写入死信队列，双跑对比框架 + 前 100 条人工抽检基线 |
| BHV-008 | 路由判断逻辑 | P1 | simple | 0.5d | BHV-005, BHV-007 | 已知→规则引擎，未知→LLM |
| BHV-009 | 单一行为原则：事件拆分为多条 BehaviorRecord | P1 | medium | 3d | BHV-005 | 原子事务（任一失败全部回滚），15 种拆分规则（10 基础 + 5 组合），单元测试全覆盖 |
| BHV-010 | Event Log 持久化 | P2 | medium | 1.5d | BHV-002 | 所有事件写入日志，支持审计回放 |
| BHV-011 | 背压控制 | P3 | medium | 1d | BHV-002 | 队列深度超阈值返回 429 |
| BHV-012 | 死信队列 | P1 | medium | 1.5d | BHV-002 | LLM 归约失败 + Pre-Check reject 事件存储，支持手动重试 + 可配置自动重试 |

### Cluster 3：规律层

| ID | 需求 | 优先级 | 复杂度 | 工作量 | 依赖 | 说明 |
|----|------|--------|--------|--------|------|------|
| LAW-001 | Coherence Engine：Schema 一致性校验 | P0 | complex | 4d | OBJ-002 | 三级策略（strict/backward_compatible/relaxed），每个 Structure 可配置兼容级别，支持 rename mapping |
| LAW-002 | Coherence Engine：引用完整性校验 | P0 | simple | 1d | OBJ-003 | 边两端节点必须存在 |
| LAW-003 | Coherence Engine：流程一致性（DAG 校验） | P1 | medium | 1.5d | OBJ-002 | Flow 拓扑无非法环路 |
| LAW-004 | Coherence Engine：语义一致性 | P2 | simple | 0.5d | OBJ-002 | 同 ID 节点 type 不可变 |
| LAW-005 | Composition Engine：IO 规范兼容性校验 | P1 | complex | 3.5d | OBJ-002, SHR-001 | 字段名匹配 + 完整类型兼容矩阵（子类型/可选/union），校验失败时自动查适配器，有适配器则 pass with warning |
| LAW-006 | Composition Engine：循环依赖检测 | P2 | medium | 1d | OBJ-003 | depends_on 关系无环 |
| LAW-007 | Composition Engine：适配器建议 | P3 | medium | 1d | LAW-005 | 适配器注册与推荐（核心逻辑已前移到 LAW-005） |
| LAW-008 | Evolution Engine：版本树完整性检查 | P2 | medium | 1.5d | OBJ-008 | evolves_from 链无断裂 |
| LAW-009 | Evolution Engine：演化评估（读 IntentTensor） | P2 | complex | 4d | INT-001 | 可配置阈值（按世界实例自定义），级联影响评估（直接下游 coherence_delta 超阈值也回滚，其余标记 stale） |
| LAW-010 | Pre-Check / Post-Check 集成到主循环 | P1 | medium | 1.5d | LAW-001, LAW-005, EVT-001 | 写入前后校验时序 |

### Cluster 4：世界推理层

| ID | 需求 | 优先级 | 复杂度 | 工作量 | 依赖 | 说明 |
|----|------|--------|--------|--------|------|------|
| RSN-001 | Gap Detection：输出无消费者检测 | P1 | medium | 1.5d | OBJ-005 | 遍历 IO 类型，找无消费者的 output |
| RSN-002 | Gap Detection：输入无生产者检测 | P1 | simple | 1d | OBJ-005 | 遍历 IO 类型，找无生产者的 input |
| RSN-003 | Gap Detection：领域空白检测 | P2 | medium | 1d | OBJ-005, OBJ-009 | 按器官/行为类型维度扫描空白区 |
| RSN-004 | Gap Detection：孤立节点检测 | P2 | simple | 0.5d | OBJ-009 | 无边连接的节点 |
| RSN-005 | Composition Inference：IO 兼容对遍历 | P1 | medium | 2.5d | OBJ-005, SHR-001 | A.output ⊆ B.input（复用 IOMatchEngine loose 模式），Top 50 按 estimated_value 排序，分页 + 按维度分组 |
| RSN-006 | Composition Inference：价值估算 | P2 | medium | 1d | RSN-005, OBJ-009 | 使用频率 + 跨域加分 |
| RSN-007 | Evolution Prediction：候选评分模型 | P1 | medium | 1.5d | OBJ-009 | usage × (1-quality) × drift × age |
| RSN-008 | Evolution Prediction：紧急度分级 | P2 | simple | 0.5d | RSN-007 | critical/high/medium/low |
| RSN-009 | Emergence Suggestion：世界摘要导出 | P2 | medium | 1d | OBJ-005, RSN-001, RSN-005, RSN-007 | 结构化 WorldSummaryForLLM |
| RSN-010 | Emergence Suggestion：LLM 推理 + spec 草案输出 | P2 | complex | 3d | RSN-009, SHR-002 | Prompt 模板 + 输出 Schema 校验 + io_signature 类型名校验 + confidence < 0.3 丢弃 + review_status 机制 |
| RSN-011 | ReasoningReport 结构定义 | P1 | simple | 0.5d | - | 四类结果 + summary_signals |
| RSN-012 | summary_signals 计算逻辑 | P1 | medium | 1d | RSN-001~RSN-008 | completeness/exploration/expansion/evolution_pressure |
| RSN-013 | 推理触发策略（事件驱动 + 定时 + 手动） | P2 | medium | 1d | RSN-011, EVT-001 | 增量 vs 全量，LLM 仅定时/手动 |

### Cluster 5：意向层

| ID | 需求 | 优先级 | 复杂度 | 工作量 | 依赖 | 说明 |
|----|------|--------|--------|--------|------|------|
| INT-001 | IntentTensor 运行时数据结构 | P0 | simple | 0.5d | - | 7 维度 + 元信息 + alpha |
| INT-002 | Autonomous Intent Engine：各维度计算 | P1 | complex | 4.5d | OBJ-009, RSN-012 | 接入 ReasoningReport.summary_signals，可配置 domain 初始化模板（new_world/mature_world），IntentStrategy 接口 + DefaultStrategy + ExplorationFirstStrategy 两个实现 |
| INT-003 | InjectedIntentStore：注入记录存储 | P1 | medium | 1.5d | INT-001 | CRUD + TTL + status 管理 |
| INT-004 | TTL 衰减机制 | P2 | medium | 1d | INT-003 | 线性/指数衰减，过期标记 |
| INT-005 | 注入模式：override / nudge / lock | P2 | medium | 1.5d | INT-003 | 三种模式 + lock 有 TTL 时过期降级为 override 再衰减，lock + TTL=0 永不过期需手动解锁 |
| INT-006 | Intent Blender：动态 α 计算 | P1 | medium | 2.5d | INT-002, INT-003 | 综合公式 0.4*node + 0.3*age + 0.3*usage，α ∈ [0.1, 0.95]，单次重算 Δα ≤ 0.1 速率限制 |
| INT-007 | Intent Blender：融合流程 | P1 | medium | 1d | INT-006 | lock 跳过融合，override/nudge 参与融合 |
| INT-008 | IntentSnapshot 快照写入对象层 | P2 | simple | 1d | INT-001, OBJ-002 | 定时/重大变更/注入后触发 |
| INT-009 | 意图重计算集成到主循环 | P1 | medium | 1d | INT-007, EVT-001 | State Update 后触发 |

### Cluster 6：API & 多世界 & 人类接口

| ID | 需求 | 优先级 | 复杂度 | 工作量 | 依赖 | 说明 |
|----|------|--------|--------|--------|------|------|
| API-001 | API Server 搭建（Hono） | P1 | simple | 1d | - | 基础框架 + middleware pipeline |
| API-002 | 世界实例管理路由 | P1 | medium | 1.5d | API-001, MUL-001 | POST/GET/DELETE /world |
| API-003 | 世界状态查询路由 | P1 | medium | 1.5d | API-001, OBJ-005 | /state, /graph, /node |
| API-004 | 事件接收路由 | P1 | medium | 1d | API-001, BHV-002 | POST /event, /event/batch |
| API-005 | 意图查询/注入路由 | P1 | medium | 1.5d | API-001, INT-001, INT-003 | GET /intent, POST /intent/inject |
| API-006 | 推理报告查询路由 | P1 | medium | 1.5d | API-001, RSN-011 | GET /reasoning（缓存最近报告）+ POST /reasoning/run（触发实时推理，支持 modules 过滤） |
| API-007 | 约束预校验路由 | P2 | medium | 1d | API-001, LAW-001 | POST /validate |
| API-008 | 统一错误格式 + ErrorHandler | P2 | simple | 0.5d | API-001 | ApiError 结构 + 状态码映射 |
| API-009 | 请求校验中间件（Zod） | P2 | medium | 1d | API-001 | 基于 schema 的请求体校验 |
| MUL-001 | WorldInstance 管理器 | P1 | medium | 2d | OBJ-001 | 创建/激活/归档/销毁生命周期 |
| MUL-002 | 多世界隔离：按 domain 路由事件 | P1 | simple | 1d | MUL-001, BHV-002 | EventBus 按 domain 分发 |
| MUL-003 | CrossWorldEdge 管理 | P3 | medium | 1.5d | OBJ-003, MUL-001 | 只读引用 + stale 标记 |
| MUL-004 | 全局跨世界一致性扫描 | P3 | medium | 1.5d | MUL-003 | 定时扫描 stale 引用，生成告警 |
| HUM-001 | Escalation 生成与存储 | P2 | medium | 1.5d | INT-001 | 升级请求创建 + pending 状态管理 |
| HUM-002 | ValueJudgmentDetector | P2 | complex | 3d | HUM-001 | 加权评分系统（5 条规则各有权重，总分 > 可配置阈值触发），静默期机制（同 domain 24h 内同类升级最多 3 次） |
| HUM-003 | 人类决策接收与执行 | P2 | medium | 1.5d | HUM-001, INT-003 | intent_update/task_directive/rollback/defer |
| HUM-004 | 超时 Fallback 机制 | P3 | medium | 1d | HUM-001 | deadline 到期自动选保守选项 |
| HUM-005 | 升级列表查询路由 | P2 | simple | 0.5d | API-001, HUM-001 | GET /human/escalations |

### Cluster 7：工程基础设施

| ID | 需求 | 优先级 | 复杂度 | 工作量 | 依赖 | 说明 |
|----|------|--------|--------|--------|------|------|
| INF-001 | 项目初始化：TS + Vitest + tsconfig | P0 | trivial | 0.5d | - | package.json + 基础配置 |
| INF-002 | 事件驱动主循环串联 | P0 | complex | 4d | BHV-002, BHV-005, LAW-010, INT-009 | 7 步主循环完整串联 + 死信队列集成 + 回调通知（EventResultCallback 接口）+ 性能监控（< 50ms 不含 LLM，< 3s 含 LLM） |
| INF-003 | SQLite 持久化层 | P3 | medium | 2d | OBJ-001 | 图 + 事件日志 + 注入记录持久化 |
| INF-004 | 图快照与恢复 | P3 | medium | 1.5d | OBJ-010, INF-003 | 从快照恢复世界状态 |
| INF-005 | 日志与可观测性 | P3 | simple | 1d | - | 结构化日志 + 关键指标 |
| INF-006 | 性能监控：事件处理延迟追踪 | P2 | medium | 1d | INF-002 | 50ms/3s 阈值告警，延迟分布统计 |

### Cluster 8：共享模块（新增）

| ID | 需求 | 优先级 | 复杂度 | 工作量 | 依赖 | 说明 |
|----|------|--------|--------|--------|------|------|
| SHR-001 | IOMatchEngine 共享模块 | P1 | medium | 2d | OBJ-004 | strict/loose 双模式，完整类型兼容矩阵（子类型/可选/union），Law 和 Reasoning 共用 |
| SHR-002 | LLMService 统一调用层 | P1 | complex | 3d | - | 请求队列 + 优先级（behavior > reasoning > emergence）+ 并发限制 + 超时重试 + mock 模式 |
| API-010 | 意向注入解锁接口 | P2 | simple | 0.5d | API-005, INT-005 | POST /intent/injections/:id/unlock |

## 四、依赖关系图

```
INF-001 (项目初始化)
  │
  ▼
OBJ-001 (WorldGraph 核心) ──────────────────────────────────────┐
  │                                                              │
  ├─► OBJ-002 (节点 CRUD)                                       │
  │     ├─► OBJ-005 (过滤查询)                                   │
  │     │     ├─► RSN-001~004 (Gap Detection)                    │
  │     │     ├─► RSN-005 (Composition Inference)                │
  │     │     └─► RSN-009 (世界摘要导出)                          │
  │     ├─► OBJ-008 (版本链追溯)                                  │
  │     ├─► OBJ-009 (统计指标)                                    │
  │     │     ├─► RSN-007 (Evolution Prediction)                 │
  │     │     └─► INT-002 (Autonomous Intent)                    │
  │     ├─► LAW-001 (Schema 一致性)                               │
  │     └─► INT-008 (IntentSnapshot 写入)                        │
  │                                                              │
  ├─► OBJ-003 (边 CRUD)                                         │
  │     ├─► OBJ-006 (邻居查询)                                   │
  │     │     └─► OBJ-007 (子图提取)                              │
  │     ├─► LAW-002 (引用完整性)                                  │
  │     └─► LAW-006 (循环依赖检测)                                │
  │                                                              │
  └─► OBJ-004 (类型定义)                                         │
                                                                 │
BHV-001 (事件类型定义)                                            │
  │                                                              │
  ├─► BHV-002 (EventBus) ◄──────────────────────────────────────┘
  │     ├─► BHV-003 (Gateway 校验)
  │     │     └─► BHV-004 (幂等记录)
  │     ├─► BHV-010 (Event Log)
  │     └─► MUL-002 (按 domain 路由)
  │
  ├─► BHV-005 (规则引擎)
  │     ├─► BHV-006 (映射表配置)
  │     ├─► BHV-007 (LLM 归约)
  │     ├─► BHV-008 (路由判断)
  │     └─► BHV-009 (事件拆分)
  │
  └─► INF-002 (主循环串联) ◄── LAW-010 + INT-009 + RSN-013

INT-001 (IntentTensor 定义)
  ├─► INT-002 (自主计算) ◄── RSN-012
  ├─► INT-003 (注入存储)
  │     ├─► INT-004 (TTL 衰减)
  │     └─► INT-005 (注入模式)
  ├─► INT-006 (α 计算) ◄── INT-002 + INT-003
  │     └─► INT-007 (融合流程)
  └─► LAW-009 (演化评估读 Intent)

RSN-011 (ReasoningReport 定义)
  └─► RSN-012 (summary_signals) ◄── RSN-001~008

MUL-001 (WorldInstance 管理器)
  ├─► MUL-003 (CrossWorldEdge)
  │     └─► MUL-004 (全局扫描)
  └─► API-002 (世界管理路由)

HUM-001 (Escalation 存储)
  ├─► HUM-002 (ValueJudgmentDetector)
  ├─► HUM-003 (决策执行)
  └─► HUM-004 (超时 Fallback)
```

## 五、排期计划

### Phase 1：基础骨架 + 共享模块（Week 1-3）

| Sprint | 需求 | 工作量 |
|--------|------|--------|
| W1 | INF-001, OBJ-001, OBJ-002, OBJ-003, OBJ-004 | 8d |
| W2 | BHV-001, BHV-002, BHV-005, OBJ-005, OBJ-006 | 7.5d |
| W3 | SHR-001, SHR-002, OBJ-009 | 8.5d |

交付物：WorldGraph 可用 + EventBus 可用 + 规则引擎基础版 + IOMatchEngine + LLMService

### Phase 2：行为层 + 规律层（Week 4-6）

| Sprint | 需求 | 工作量 |
|--------|------|--------|
| W4 | BHV-003, BHV-004, BHV-006, BHV-009, BHV-012 | 9d |
| W5 | LAW-001, LAW-002, LAW-003, INT-001 | 8d |
| W6 | LAW-005, LAW-006, LAW-010 | 6d |

交付物：行为解释完整链路（含原子事务 + 死信队列）+ Pre/Post Check 可用（含三级 Schema + 类型兼容矩阵）

### Phase 3：推理层 + 意向层（Week 7-9）

| Sprint | 需求 | 工作量 |
|--------|------|--------|
| W7 | RSN-001, RSN-002, RSN-005, RSN-007, RSN-011 | 8d |
| W8 | RSN-003, RSN-004, RSN-006, RSN-008, RSN-012, RSN-013 | 5d |
| W9 | INT-002, INT-003, INT-006, INT-007, INT-009 | 10d |

交付物：推理报告可生成 + IntentTensor 可计算（含策略插拔 + α 速率限制）+ 主循环完整串联

### Phase 4：LLM 集成 + API（Week 10-12）

| Sprint | 需求 | 工作量 |
|--------|------|--------|
| W10 | BHV-007, BHV-008, RSN-009, RSN-010 | 8.5d |
| W11 | API-001, API-002, API-003, API-004, API-008, API-009 | 7d |
| W12 | API-005, API-006, API-007, API-010, INF-002 | 8d |

交付物：LLM 双通道可用（含双跑对比 + 三重防护）+ API 全路由可用（含推理报告查询/触发）+ 主循环串联（含回调 + 性能监控）

### Phase 5：多世界 + 人类接口（Week 13-14）

| Sprint | 需求 | 工作量 |
|--------|------|--------|
| W13 | MUL-001, MUL-002, INT-004, INT-005, INT-008 | 8d |
| W14 | HUM-001, HUM-002, HUM-003, HUM-005 | 8d |

交付物：多世界隔离可用 + 人类接口可用（含加权评分 + 静默期）+ organ_nail_world 试点跑通

### Phase 6：生产化 + 收尾（Week 15-16）

| Sprint | 需求 | 工作量 |
|--------|------|--------|
| W15 | OBJ-007, OBJ-008, OBJ-010, BHV-010, BHV-011, LAW-004, INF-006 | 7.5d |
| W16 | LAW-007, LAW-008, LAW-009, MUL-003, MUL-004, HUM-004, INF-003, INF-004, INF-005 | 12.5d |

交付物：全功能可用 + 级联回滚 + 持久化 + 可观测性

## 六、风险清单

| 风险 | 影响 | 概率 | 缓解措施 |
|------|------|------|----------|
| LLM 归约质量不稳定 | 行为层误判导致世界状态污染 | 高 | 规则引擎优先；LLM 结果需 confidence 阈值过滤；初期人工抽检 |
| 推理层计算开销大 | 事件处理延迟 | 中 | Gap/Composition/Evolution 增量计算；Emergence 仅定时触发 |
| 跨世界引用 stale 堆积 | 全局一致性下降 | 低 | 定时扫描 + 告警；v0 不做强一致 |
| IntentTensor 维度含义漂移 | 执行中台误解意图 | 中 | 每个维度挂钩 ReasoningReport 可解释来源；定期人类校准 |
| 单进程瓶颈 | 多世界并发处理受限 | 低 | v0 单进程够用；预留 Redis Stream 扩展接口 |
