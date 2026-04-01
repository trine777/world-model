# architecture_designer 按步骤执行记录

> 执行日期：2026-02-24
> 执行对象：风隐世界模型内核（World Kernel）
> 执行方式：按 `skills/architecture_designer/versions/architecture_designer.S0.1-E0-A0-L1.yaml` 工作流手动执行
> 说明：本记录基于仓库现有文档（`docs/*`、`project_management/*`）推导，未调用外部设计工具插槽

## 0. 输入准备

### 0.1 requirements（摘要）
- 来源：`project_management/requirements.md`
- 总需求：47（P0=8, P1=17, P2=13, P3=9）
- 关键模块：Object / Behavior / Law / Reasoning / Intent / API / Multi-World / Human Interface / Infra
- 关键性能约束：主循环不含 LLM `<50ms`，含 LLM `<3s`

### 0.2 constraints（假设）
- budget：中等（以工程可交付优先，不追求最前沿技术）
- timeline：16 周（含 3 周缓冲）
- team_skills：TypeScript、Node.js、事件驱动架构、基础数据库设计
- existing_systems：Execution OS（外部执行中台）、未来可接入 LLM 服务

### 0.3 preferences（从文档提取）
- tech_stack_preference：TypeScript / Hono / Zod / Vitest / SQLite(v0)-to-PostgreSQL(v1)
- architecture_style_preference：event-driven + layered（可演进到 hexagonal 边界）

---

## Step 1: analyze_system_boundary

### 1.1 system_boundary

#### core_domain
- name: World Kernel Core
- responsibilities:
  - 世界状态建模与图管理（Object Layer）
  - 执行事件归约与行为语义化（Behavior Layer）
  - 约束校验与演化治理（Law Layer）
  - 推理信号生成与意图融合（Reasoning + Intent）
- modules:
  - object_layer
  - behavior_layer
  - law_layer
  - reasoning_layer
  - intent_layer

#### supporting_domains
- Event & Runtime Orchestration
  - responsibilities: Event Gateway、EventBus、主循环、幂等与死信
  - modules: event_system, event_loop, dead_letter_queue
- API & Access
  - responsibilities: 对外 HTTP 接口、请求校验、错误模型
  - modules: api_server, route_handlers, validation
- Human Governance
  - responsibilities: 升级、价值判断检测、人类决策回写
  - modules: escalation_center, value_judgment_detector
- Multi-World Management
  - responsibilities: 世界生命周期、隔离路由、跨世界弱引用
  - modules: world_instance_manager, cross_world_ref

#### generic_domains
- logging/metrics/tracing
- schema validation
- persistence adapters
- retry/backoff utilities

#### external_systems
- Execution OS
  - integration_type: api
  - data_flow: bidirectional
- LLM Provider / LLMService adapter
  - integration_type: api
  - data_flow: bidirectional
- Optional DB tools / API tools
  - integration_type: api
  - data_flow: outbound

#### module_dependencies（简化）
- Behavior -> Object -> Law(pre) -> Reasoning -> Intent -> Law(post)
- Event System -> Behavior/Law/Intent orchestration
- API -> Event System / Query Services
- Human Interface -> Intent & Law (escalation path)

### 1.2 architecture_style_recommendation
- recommendation: `event_driven`（主）+ `layered`（实现组织）
- reason:
  - 与 `ExecutionEvent` 输入模型天然匹配
  - 支持多世界并行（按 domain 隔离）
  - 便于后续渐进式拆分（先模块化单体，再服务化）

---

## Step 2: select_tech_stack

### 2.1 tech_stack

#### frontend
- framework: React + Vite（仅管理面板/调试端需要）
- ui_library: Tailwind + Headless UI
- state_management: Zustand
- build_tool: Vite
- reasoning: 面板需求轻，优先开发效率

#### backend
- language: TypeScript (Node.js 20+)
- framework: Hono
- api_style: REST
- reasoning: 与现有文档一致，轻量高效，适合 v0 快速落地

#### database
- primary_db: PostgreSQL（生产）
- cache: Redis（事件幂等/热点缓存）
- search_engine: optional（v0 可不引入）
- reasoning: 关系模型 + JSONB 可兼容图节点元数据和事件日志

#### infrastructure
- cloud_provider: AWS/GCP（二选一）
- container: Docker
- orchestration: K8s（v1）/ docker-compose（v0）
- ci_cd: GitHub Actions
- monitoring: OpenTelemetry + Prometheus + Grafana
- reasoning: 符合 16 周内分阶段落地

#### message_queue
- mq_system: NATS 或 Redis Streams（二选一）
- reasoning: 先保持进程内 EventBus，达到阈值后切外部总线

### 2.2 evaluation_matrix
- performance_score: 82
- cost_score: 78
- team_capability_score: 88
- ecosystem_score: 90
- learning_curve_score: 85
- overall_score: 84.6

---

## Step 3A: design_database_schema

### 3A.1 er_diagram（核心实体）
- WorldInstance
- WorldNode
- WorldEdge
- CrossWorldEdge
- ExecutionEvent
- BehaviorRecord
- EventLog
- IdempotencyRecord
- DeadLetterRecord
- IntentTensorRuntime
- IntentSnapshot
- InjectedIntent
- ReasoningReport
- Escalation
- HumanDecision

### 3A.2 tables（核心表，节选）

1) `world_instances`
- pk: `domain`
- fields: `name`, `status`, `intent_strategy`, `created_at`, `updated_at`

2) `world_nodes`
- pk: `id`
- idx: `(domain, type)`, `(domain, updated_at)`
- fields: `type`, `version`, `domain`, `meta(jsonb)`, `created_at`, `updated_at`, `archived_at`

3) `world_edges`
- pk: `id`
- idx: `(domain, relation)`, `(from_node_id)`, `(to_node_id)`
- fields: `from_node_id`, `to_node_id`, `relation`, `meta(jsonb)`, `created_at`

4) `execution_events`
- pk: `id`
- idx: `(domain, timestamp)`, `(type)`, `(source_kind, source_id)`
- fields: `payload(jsonb)`, `trace_id`, `idempotency_key`

5) `behavior_records`
- pk: `id`
- idx: `(event_id)`, `(domain, behavior_type)`
- fields: `event_id`, `behavior_type`, `target_objects(jsonb)`, `payload(jsonb)`, `interpretation_path`, `timestamp`

6) `idempotency_records`
- pk: `event_id`
- fields: `event_hash`, `processed_at`, `behavior_record_ids(jsonb)`

7) `dead_letter_records`
- pk: `id`
- idx: `(domain, status)`, `(next_retry_at)`
- fields: `event(jsonb)`, `failure_stage`, `error_code`, `retry_count`, `max_retries`, `status`

8) `intent_tensors`
- pk: `(domain)`
- fields: `source`, `confidence`, `stability`, `exploration`, `completeness`, `coherence`, `expression`, `expansion`, `importance`, `alpha`, `computed_at`, `inputs(jsonb)`

9) `intent_snapshots`
- pk: `id`
- idx: `(domain, computed_at)`
- fields: `source`, `confidence`, `tensor_values(jsonb)`, `snapshot_reason`, `created_at`

10) `injected_intents`
- pk: `id`
- idx: `(domain, status)`, `(expires_at)`
- fields: `overrides(jsonb)`, `mode`, `ttl`, `status`, `injected_by`, `injected_at`, `expires_at`

11) `reasoning_reports`
- pk: `id`
- idx: `(domain, computed_at)`
- fields: `gaps(jsonb)`, `composition_candidates(jsonb)`, `evolution_candidates(jsonb)`, `emergent_skills(jsonb)`, `summary_signals(jsonb)`

12) `escalations`
- pk: `id`
- idx: `(domain, status)`, `(type, created_at)`
- fields: `context(jsonb)`, `options(jsonb)`, `deadline`, `fallback_option_id`, `resolution(jsonb)`

### 3A.3 sharding_strategy
- enabled: false（v0）
- plan: 按 `domain` 预留逻辑分片键，v1 在高负载域启用水平分片

### 3A.4 migration_plan
- step1: SQLite 开发与单机验证
- step2: PostgreSQL 落地（schema + 索引 + 回放验证）
- step3: 灰度切换（双写可选）
- rollback: 保留事件日志回放能力，支持重建状态

---

## Step 3B: design_api_contract

### 3B.1 api_style
- REST（OpenAPI 3.0）

### 3B.2 api_endpoints（与现有文档对齐，节选）
- `POST /api/v1/world`
- `GET /api/v1/world`
- `GET /api/v1/world/:domain/state`
- `GET /api/v1/world/:domain/graph`
- `GET /api/v1/world/:domain/node/:id`
- `POST /api/v1/event`
- `POST /api/v1/event/batch`
- `GET /api/v1/world/:domain/intent`
- `POST /api/v1/world/:domain/intent/inject`
- `POST /api/v1/world/:domain/intent/injections/:id/unlock`
- `GET /api/v1/world/:domain/reasoning`
- `POST /api/v1/world/:domain/reasoning/run`
- `GET /api/v1/human/escalations`
- `POST /api/v1/human/decision`

### 3B.3 api_versioning
- strategy: `url_path`
- current_version: `v1`
- deprecation_policy: 保留一个大版本窗口，提前 90 天公告

### 3B.4 authentication
- type: JWT（服务到服务可用 API Key）
- notes: 内部路由先网关鉴权，管理端增加 RBAC

### 3B.5 error_handling
- format:
  - `code`: string
  - `message`: string
  - `request_id`: string
  - `details`: object|null
- common_codes:
  - `INVALID_FORMAT` `UNKNOWN_DOMAIN` `DUPLICATE_EVENT`
  - `LAW_PRECHECK_FAILED` `LAW_POSTCHECK_ROLLBACK`
  - `RATE_LIMITED` `INTERNAL_ERROR`

---

## Step 3C: design_nfr_strategy

### 3C.1 performance
- targets:
  - response_time: 事件主循环（不含 LLM）P95 < 50ms
  - response_time_llm: 含 LLM 路径 P95 < 3s
  - throughput: 单实例 500 events/s（不含 LLM）
  - concurrent_users: 管理 API 500 并发请求
- strategies:
  - EventBus 分域队列 + 背压（429）
  - 热路径规则引擎优先，LLM 异步化与限流
  - 关键查询索引 + 批处理写入

### 3C.2 security
- authentication: JWT + 短期 token
- authorization: RBAC（admin/operator/viewer）
- data_protection: 传输 TLS、静态加密、敏感字段脱敏
- measures: 输入校验（Zod）、审计日志、防重放、速率限制

### 3C.3 scalability
- horizontal_scaling: 按 domain 分片部署 worker
- load_balancing: least_connections
- database_scaling: 读写分离（v1），分片（按域热点启用）

### 3C.4 availability
- target_sla: 99.9%（v0）
- redundancy: multi_az=true, multi_region=false(v0)
- disaster_recovery:
  - rpo: <= 5 min
  - rto: <= 30 min
  - backup: WAL + 每日快照

### 3C.5 migration
- migration_type: phased
- steps:
  - 建立旁路写入与事件回放
  - 子域灰度切换
  - 全域切换
- cutover_plan: 夜间低峰 + 回退开关

---

## Step 4: compose_candidate_solutions

### 4.1 candidate_solutions

#### S1 保守方案：模块化单体 + 进程内事件总线
- name: Modular Monolith Kernel
- pros:
  - 开发速度快，16 周达成概率最高
  - 运维复杂度低
  - 便于快速验证 Law/Reasoning/Intent 主循环
- cons:
  - 单点扩展上限较低
  - 跨团队并行开发隔离一般
- cost_estimate:
  - development_cost: 8 人月
  - infrastructure_cost: 1.2（单位：相对月成本）
  - maintenance_cost: 1.0
  - total_first_year: 22.4
- risks:
  - 后期容量增长需要重构为分布式

#### S2 平衡方案：模块化单体 + 外部事件流（推荐）
- name: Event-Ready Modular Core
- pros:
  - 保持开发效率，同时预留扩展能力
  - domain 维度并行处理更容易放大
  - 可平滑演进为多实例 worker
- cons:
  - 初期设计复杂度高于 S1
  - 需要更严格的可观测性与幂等设计
- cost_estimate:
  - development_cost: 10 人月
  - infrastructure_cost: 1.8
  - maintenance_cost: 1.4
  - total_first_year: 29.6
- risks:
  - 架构边界不清时易出现“双实现”（内总线+外总线）

#### S3 激进方案：微服务拆分（Behavior/Law/Intent 分服务）
- name: Distributed Kernel Services
- pros:
  - 高扩展上限
  - 团队并行开发隔离强
- cons:
  - 16 周内交付风险高
  - 一致性、链路追踪、部署复杂度显著上升
- cost_estimate:
  - development_cost: 14 人月
  - infrastructure_cost: 3.2
  - maintenance_cost: 2.5
  - total_first_year: 50.4
- risks:
  - 早期过度工程化，吞噬需求实现速度

### 4.2 recommended_solution
- `S2`

### 4.3 recommendation_reasoning
- S2 在“交付速度 / 架构可演进 / 运行风险”三项上最平衡；既满足当前 16 周周期，也不锁死后续多世界扩展。

### 4.4 comparison_matrix（加权）
- criteria:
  - delivery_fit(0.30): S1=9, S2=8, S3=4
  - scalability(0.25): S1=5, S2=8, S3=10
  - operability(0.20): S1=8, S2=7, S3=4
  - risk(0.15): S1=8, S2=7, S3=3
  - total_cost(0.10): S1=9, S2=7, S3=4
- weighted_total:
  - S1: 7.70
  - S2: 7.75
  - S3: 5.15

---

## Step 5: generate_design_doc

### 5.1 design_document.metadata
- title: 风隐世界模型内核技术设计文档（architecture_designer 产出）
- version: v1.0-draft
- author: Codex
- date: 2026-02-24
- status: draft

### 5.2 executive_summary
- 本方案围绕 World Kernel 的七层模块（Object/Behavior/Law/Reasoning/Intent/Event/API）建设，采用事件驱动 + 分层实现，兼顾 16 周交付和后续多世界扩展。
- 推荐采用 S2（Event-Ready Modular Core）：先以模块化单体完成核心闭环，再按 domain 并行和事件外总线逐步扩展，控制前期复杂度并保留演进空间。

### 5.3 table_of_contents
1. 项目背景与目标
2. 系统边界与模块划分
3. 技术选型与评估
4. 数据库设计
5. API 合同设计
6. NFR 策略
7. 候选方案对比与推荐
8. 实施路线图
9. 风险与缓解

### 5.4 implementation_plan（与需求排期对齐）
- Phase 1（W1-W3）
  - INF-001, OBJ-001~004, SHR-001 基础落地
- Phase 2（W4-W6）
  - BHV-001~009, Event Gateway/EventBus, 幂等与拆分事务
- Phase 3（W7-W9）
  - LAW-001~006 + Pre-Check 集成
- Phase 4（W10-W12）
  - RSN-001~012 + INT-001~007
- Phase 5（W13-W14）
  - API-001~010 + HUM-001~005 + MUL-001~002
- Phase 6（W15-W16）
  - 压测、回放、演练、上线准备

### 5.5 document_structure
- total_sections: 9
- total_pages_estimate: 18
- word_count_estimate: 6200
- diagram_count: 4

---

## 输出结论

- 本次已按照 `architecture_designer` 工作流完成 7 个步骤的结构化产出。
- 推荐方案：`S2 Event-Ready Modular Core`。
- 下一步建议：基于本执行记录拆解开发任务并创建可执行骨架（INF-001 + OBJ-001~004）。
