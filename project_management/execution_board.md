# 项目执行看板（digital_infrastructure_organs）

> 更新时间：2026-02-25
> 执行模式：边推进边确认（有模糊点及时向你确认）

## 1. 当前阶段

- 已完成：Phase 1（Object + Behavior + Law + Runtime 骨架）、Phase 2（Law Pipeline + IO Match + LLM Service）、Phase 3（Reasoning Layer + Intent Layer）、Phase 4（LLM Integration + API Layer + Main Loop）、Phase 5（IntentSnapshot + Human Interface + SQLite + LLM 连通）、Phase 6（Evolution Engine + CrossWorld + 生产加固）、Phase 7（端到端集成 + 性能基线 + 全系统接线）
- 当前目标：Phase 7 完成 ✓
- 当前状态：`Phase 7 完成，全量 218/218 测试通过`

## 2. 任务看板（需求 ID 对齐）

| ID | 任务 | 来源 skill | 状态 | 输出 |
|---|---|---|---|---|
| T-001 | 建立执行看板与确认清单 | project_management | 完成 | 本文件 |
| T-002 | 初始化 TypeScript + Vitest 工程骨架 | dev_environment_bootstrapper | 完成 | INF-001 / `package.json` / `tsconfig.json` / `vitest.config.ts` |
| T-003 | 实现 Object Layer 图核心（内存版） | code_forge | 完成 | OBJ-001 / `src/object_layer/world_graph.ts` |
| T-004 | 添加运行时类型校验 | code_forge | 完成 | OBJ-004 / `src/object_layer/validators.ts` |
| T-005 | 节点与边 CRUD 能力补齐 + 约束校验 | code_forge | 完成 | OBJ-002 + OBJ-003 |
| T-006 | 编写对象层单元测试 | test_automation_engine | 完成 | OBJ-001~004 对应测试（4/4 通过） |
| T-007 | Phase 1 下一步：BHV-001/BHV-002/BHV-005 | architecture_designer | 完成 | 事件模型 + 事件总线 + 规则引擎基础 |
| T-008 | 补充行为层/事件系统测试 | test_automation_engine | 完成 | 10 条单测全通过 |
| T-009 | Phase 1 继续：OBJ-005/OBJ-006 + BHV-006 | architecture_designer | 完成 | 图查询增强 + 规则表配置化 |
| T-010 | Phase 1 下一段：BHV-003/BHV-004（Gateway + 幂等） | architecture_designer | 完成 | 输入校验与去重记录 |
| T-011 | Phase 1 收束：BHV-001~006 小结 + 进入 INF-002 组装 | architecture_designer | 完成 | 事件主循环编排入口 |
| T-012 | INF-002 最小主循环（Gateway→Rule→Check→State→Callback） | architecture_designer | 完成 | `src/runtime/event_loop.ts` + event_log + dead_letter_queue |
| T-013 | Phase 2 前置：BHV-009 原子事务骨架 | architecture_designer | 完成 | 拆分行为记录事务边界（失败回滚 hook） |
| T-014 | 下一段：LAW-002 引用完整性检查（先最小版本） | architecture_designer + code_forge + test_automation_engine | 完成 | `coherence_engine.ts` + preCheck 集成测试 |
| T-015 | 下一段：LAW-003 流程一致性（DAG 校验）最小实现 | architecture_designer + code_forge + test_automation_engine | 完成 | Flow 拓扑环检测 |
| T-016 | 下一段：LAW-004 + LAW-006 最小实现 | architecture_designer + code_forge + test_automation_engine | 完成 | 语义一致性 + depends_on 环检测 |
| T-017 | 下一段：LAW-001（Schema 一致性三级策略）骨架 | architecture_designer + code_forge + test_automation_engine | 完成 | strict/backward/relaxed + rename mapping |
| T-018 | 下一段：Law PreCheck Pipeline 统一组装 | architecture_designer + code_forge + test_automation_engine | 完成 | LAW-001/002/003/004/006 统一调用 |
| T-019 | 下一段：EventLoop 接入 PreCheck Pipeline 适配 | architecture_designer + code_forge + test_automation_engine | 完成 | 主循环默认 Law pre-check 接口 |
| T-020 | 下一段：SHR-001 IOMatchEngine 最小实现 | architecture_designer + code_forge + test_automation_engine | 完成 | strict/loose 兼容匹配 |
| T-021 | 下一段：LAW-005 Composition Engine 最小实现 | architecture_designer + code_forge + test_automation_engine | 完成 | IO 兼容 + 适配器查询 warning |
| T-022 | 下一段：SHR-002 + BHV-007 最小实现 | architecture_designer + code_forge + test_automation_engine | 完成 | Mock LLMService + LLM 归约降级逻辑 |
| T-023 | OBJ-009 运行时统计收集器 | code_forge + test_automation_engine | 完成 | `src/object_layer/statistics.ts` — 节点/边统计 + 使用量追踪 |
| T-024 | RSN-011 推理层类型定义 | code_forge | 完成 | `src/reasoning_layer/types.ts` — GapSignal / CompositionCandidate / EvolutionCandidate / ReasoningReport |
| T-025 | RSN-001~004 Gap Detection | code_forge + test_automation_engine | 完成 | `src/reasoning_layer/gap_detection.ts` — 孤立节点 / 域空白 / 无消费者输出 / 无生产者输入 |
| T-026 | RSN-005~006 Composition Inference | code_forge + test_automation_engine | 完成 | `src/reasoning_layer/composition_inference.ts` — IO 兼容对遍历 + 价值估算 |
| T-027 | RSN-007~008 Evolution Prediction | code_forge + test_automation_engine | 完成 | `src/reasoning_layer/evolution_prediction.ts` — 演化评分 + 紧迫度分级 |
| T-028 | RSN-009~010 Emergence Suggestion 骨架 | code_forge + test_automation_engine | 完成 | `src/reasoning_layer/emergence_suggestion.ts` — LLM 摘要构建 + 三重保护（IO 签名 / 置信度 / review） |
| T-029 | RSN-012~013 Reasoning Engine 编排器 | code_forge + test_automation_engine | 完成 | `src/reasoning_layer/reasoning_engine.ts` — run/runIncremental/缓存/模块过滤/summary_signals |
| T-030 | INT-001 IntentTensor 类型定义 | code_forge | 完成 | `src/intent/types.ts` — 7 维张量 + 维度键 + clamp + createEmpty |
| T-031 | INT-002 Autonomous Intent Engine | code_forge + test_automation_engine | 完成 | `src/intent/autonomous_engine.ts` — DefaultStrategy + ExplorationFirstStrategy |
| T-032 | INT-003~005 Injected Intent Store | code_forge + test_automation_engine | 完成 | `src/intent/injected_store.ts` — CRUD + TTL 衰减 + override/nudge/lock 三模式 |
| T-033 | INT-006~007 Intent Blender | code_forge + test_automation_engine | 完成 | `src/intent/blender.ts` — 动态 α 计算 + lock 旁路 + 融合公式 |
| T-034 | INT-009 Intent Engine 主编排器 | code_forge + test_automation_engine | 完成 | `src/intent/intent_engine.ts` — 集成 Autonomous + Injected + Blender + Reasoning |
| T-035 | Phase 3 集成测试 | test_automation_engine | 完成 | 33 条新测试全通过，全量 79/79 零回归 |
| T-036 | BHV-007 双跑对比框架 | code_forge + test_automation_engine | 完成 | `src/behavior_layer/dual_run.ts` — DualRunComparator + 统计 + maxRecords 限制 |
| T-037 | RSN-010 LLM 路径测试覆盖 | test_automation_engine | 完成 | MockLlmClient 测试：解析/低置信度过滤/IO 签名校验/错误降级/畸形响应 |
| T-038 | API-001 Hono Server 搭建 | code_forge | 完成 | `src/api/server.ts` — 路由组装 + 全局错误处理 + /health |
| T-039 | API-008 统一错误格式 | code_forge | 完成 | `src/api/errors.ts` — ApiError + Errors 工厂 + errorHandler 中间件 |
| T-040 | API-009 Zod 请求校验 | code_forge | 完成 | `src/api/schemas.ts` — Zod v4 schemas（World/Event/Intent/Reasoning/Validate） |
| T-041 | WorldManager 多世界实例管理 | code_forge | 完成 | `src/api/world_manager.ts` — 每 domain 独立 Graph+Stats+EventLoop+Intent+Reasoning |
| T-042 | API-002 世界管理路由 | code_forge | 完成 | `src/api/routes/world.ts` — POST/GET/DELETE /world |
| T-043 | API-003 状态查询路由 | code_forge | 完成 | `src/api/routes/state.ts` — /state + /graph + /node/:id |
| T-044 | API-004 事件接收路由 | code_forge | 完成 | `src/api/routes/event.ts` — POST /event + /event/batch |
| T-045 | API-005+010 意图路由 | code_forge | 完成 | `src/api/routes/intent.ts` — GET /intent + POST inject + POST unlock |
| T-046 | API-006 推理报告路由 | code_forge | 完成 | `src/api/routes/reasoning.ts` — GET cached + POST /run |
| T-047 | API-007 约束预校验路由 | code_forge | 完成 | `src/api/routes/validate.ts` — POST /validate |
| T-048 | INF-002 性能监控 | code_forge + test_automation_engine | 完成 | `src/runtime/performance_monitor.ts` — 指标收集 + SLA 阈值检查 |
| T-049 | Phase 4 集成测试 | test_automation_engine | 完成 | 43 条新测试全通过，全量 122/122 零回归 |
| T-050 | INT-008 IntentSnapshot 持久化 | code_forge + test_automation_engine | 完成 | IntentEngine 快照写入对象层（周期/重大变更/注入触发） |
| T-051 | HUM-001 Escalation Store | code_forge | 完成 | `src/human/escalation_store.ts` — CRUD + TTL 超时 + 状态管理 |
| T-052 | HUM-002 ValueJudgmentDetector | code_forge | 完成 | `src/human/value_judgment_detector.ts` — 5 规则加权评分 + 24h 静默期 |
| T-053 | HUM-003 Decision Executor | code_forge | 完成 | `src/human/decision_executor.ts` — intent_update/rollback/defer/task_directive |
| T-054 | HUM-005 Escalation API 路由 | code_forge | 完成 | `src/api/routes/human.ts` — GET /escalations + POST /escalation + POST /decision |
| T-055 | INF-003 SQLite 持久化层 | code_forge + test_automation_engine | 完成 | `src/persistence/sqlite_store.ts` — 5 表 + WAL + 图导入导出 |
| T-056 | LLM 真实连通性配置 | code_forge | 完成 | `src/shared/config.ts` + `src/shared/anthropic_client.ts` + `.env` |
| T-057 | Phase 5 集成测试 | test_automation_engine | 完成 | 33 条新测试全通过，全量 155/155 零回归 |
| T-058 | OBJ-008 版本链追踪 | code_forge | 完成 | `world_graph.ts` — getVersionChain（前后遍历 evolves_from） |
| T-059 | LAW-008 版本树完整性检查 | code_forge + test_automation_engine | 完成 | `src/law_layer/evolution_engine.ts` — 断链检测 + 环检测 |
| T-060 | LAW-009 演化影响评估 | code_forge + test_automation_engine | 完成 | EvolutionAssessmentEngine — 可配置阈值 + 级联 stale 标记 + rollback 判定 |
| T-061 | MUL-003 跨世界边存储 | code_forge + test_automation_engine | 完成 | `src/multi_world/cross_world.ts` — CrossWorldEdgeStore CRUD + stale 标记 |
| T-062 | MUL-004 全局一致性扫描 | code_forge + test_automation_engine | 完成 | CrossWorldConsistencyScanner — 源/目标世界+节点存在性检查 + 告警生成 |
| T-063 | INF-005 结构化日志 | code_forge | 完成 | `src/shared/logger.ts` — 分级日志 + JSON 输出 + child context + 测试工具 |
| T-064 | BHV-010 事件日志持久化 | code_forge | 完成 | SqliteStore 扩展 event_log 表 + 查询/计数 |
| T-065 | BHV-011 背压控制 | code_forge | 完成 | `src/runtime/backpressure.ts` — BackpressureGuard + 429 错误工厂 |
| T-066 | HUM-004 超时回退 | code_forge | 完成 | EscalationStore — 自动选择保守选项（defer > rollback > first）+ sweepTimeouts |
| T-067 | INF-004 图快照恢复 | code_forge | 完成 | `src/persistence/snapshot_recovery.ts` — 保存/恢复/按 ID 恢复 + SqliteStore graph_snapshots 表 |
| T-068 | Phase 6 集成测试 | test_automation_engine | 完成 | 40 条新测试全通过，全量 195/195 零回归 |
| T-069 | Full Stack Builder | code_forge | 完成 | `src/runtime/full_stack.ts` — buildFullStack + processWithFullStack（复用 WorldManager 模式，增加持久化+日志+背压+性能监控） |
| T-070 | organ_nail_world 试点场景 | test_automation_engine | 完成 | `tests/phase7/organ_nail_world.test.ts` — 9 条测试：完整 SDLC 生命周期（结构注入→事件序列→行为记录→法则→意图→推理→持久化） |
| T-071 | 性能基线测试 | test_automation_engine | 完成 | `tests/phase7/performance_baseline.test.ts` — 5 条测试：rule p99<50ms + LLM p99<3s + 背压 429 + 批量吞吐 + 内存稳定性 |
| T-072 | 全系统接线测试 | test_automation_engine | 完成 | `tests/phase7/full_wiring.test.ts` — 9 条测试：API E2E（世界/事件/状态/意图/推理/校验/升级/跨世界/演化/快照恢复） |
| T-073 | Phase 7 集成测试 | test_automation_engine | 完成 | 23 条新测试全通过，全量 218/218 零回归 |

## 3. 确认项（需要你拍板）

| C-ID | 事项 | 当前默认值 | 影响 | 状态 |
|---|---|---|---|---|
| C-001 | 包管理器 | `npm` | 影响命令和锁文件 | 已确认 |
| C-002 | v0 持久化策略 | `内存实现先行，SQLite 下一步` | 影响 INF-003 排期切入点 | 已确认 |
| C-003 | API 框架 | `Hono` | 影响后续 API 层脚手架 | 已确认 |
| C-004 | 请求校验 | `Zod v4` | 影响 API 请求体校验 | 已确认 |
| C-005 | 持久化引擎 | `better-sqlite3` | 影响数据存储与恢复 | 已确认 |

## 4. 风险与应对

- R-001：当前仓库无依赖文件，首次安装依赖可能出现版本冲突  
  - 应对：先固定最小依赖并加 `npm scripts`
- R-003：Emergence Suggestion 依赖真实 LLM，当前为骨架实现
  - 应对：Phase 4a 优先接入，Mock 保证测试不阻塞

## 5. 执行规则（锁定）

1. 先做 `P0`，再做 `P1`；未确认项不阻塞 P0 基础实现。  
2. 每次提交都标注对应需求 ID。  
3. 出现歧义立即向你确认，不自行扩展范围。  

## 6. 下一步

Phase 7 全部完成。可选后续方向：

1. **生产部署**：Hono serve 启动 + SQLite 文件持久化 + 环境变量配置
2. **LLM 真实路径**：接入 Anthropic API 的 BHV-007 双跑对比 + RSN-010 涌现建议
3. **技能索引生成**：`skills/skill_index.yaml` 结构化索引供 AI 快速定位
4. **监控仪表盘**：PerformanceMonitor 指标暴露为 API 端点 + 告警规则
