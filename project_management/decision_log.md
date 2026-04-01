# 需求澄清决策记录（Decision Log）

> 决策原则：加大工作量、提升复杂度，选择更完备的方案
> 决策时间：2026-02-24

---

## 澄清问题决策

### Q-01 | BHV-007 LLM 归约通道

| 问题 | 决策 | 理由 |
|------|------|------|
| Q-01a confidence 阈值 | **0.7**（选 C） | 高标准，低于 0.7 的归约不可信 |
| Q-01b 归约失败处理 | **B + C 组合**：标记 `unresolved` 写入死信队列，同时降级为 `remember` 类型保证事件不丢失 | 既不丢数据，又有降级兜底 |
| Q-01c 质量验证 | **B：双跑对比**，且增加 A：前 100 条人工抽检建立基线 | 双重验证，建立可量化的质量基线 |

**工作量影响**：BHV-007 从 3d → **4.5d**（+死信队列 +降级逻辑 +双跑对比框架 +抽检工具）

### Q-02 | BHV-009 事件拆分事务边界

| 问题 | 决策 | 理由 |
|------|------|------|
| Q-02a 事务语义 | **A：原子事务**，全部回滚 | 世界状态一致性是 Kernel 的核心承诺，不能妥协 |
| Q-02b 拆分规则覆盖 | **B：10 种 + 5 种常见组合**，且增加拆分规则的单元测试全覆盖 | 多覆盖，少踩坑 |

**工作量影响**：BHV-009 从 1.5d → **3d**（+事务回滚机制 +额外 5 种规则 +测试）

### Q-03 | LAW-001 Schema 一致性

| 问题 | 决策 | 理由 |
|------|------|------|
| Q-03a 兼容性策略 | **三级策略全做**：strict / backward_compatible / relaxed，每个 Structure 可配置自己的兼容级别，默认 backward_compatible | 不同场景需要不同严格度，一刀切不够 |
| Q-03b 字段重命名 | **B：支持 rename mapping**，Structure 变更时可附带 `field_renames: {old→new}` | 真实场景中重命名很常见，不支持会导致大量"破坏性变更"误报 |

**工作量影响**：LAW-001 从 2d → **4d**（+三级策略 +rename mapping +兼容性矩阵测试）

### Q-04 | LAW-005 IO 兼容性

| 问题 | 决策 | 理由 |
|------|------|------|
| Q-04a 匹配精度 | **C：字段名匹配 + 类型兼容**，实现完整的类型兼容矩阵（子类型、可选字段、union 类型） | 真实 IO 场景复杂，纯严格相等太脆弱 |
| Q-04b 适配器查询 | **B：自动查适配器**，有可用适配器则 pass with warning，无适配器则 reject | 提升可组合性，减少人工干预 |

**工作量影响**：LAW-005 从 2d → **3.5d**（+类型兼容矩阵 +适配器自动查询集成）
LAW-007 从 2d → **1d**（适配器逻辑部分前移到 LAW-005）

### Q-05 | LAW-009 演化评估阈值

| 问题 | 决策 | 理由 |
|------|------|------|
| Q-05a rollback 触发 | **C：可配置阈值**，默认 `coherence_delta < -0.3 AND composability_delta < -0.2`，支持按世界实例自定义 | 不同世界容忍度不同 |
| Q-05b rollback 范围 | **B+C 组合**：回滚当前节点 + 对直接下游节点执行影响评估，coherence_delta 超阈值的下游也级联回滚，其余标记 `stale` | 不能只回滚一个点而忽略级联影响 |

**工作量影响**：LAW-009 从 2d → **4d**（+可配置阈值 +级联影响评估 +下游回滚逻辑）

### Q-06 | RSN-005 组合推理匹配

| 问题 | 决策 | 理由 |
|------|------|------|
| Q-06a 匹配逻辑复用 | **A：共享 IOMatchEngine**，Law 和 Reasoning 共用，但 Reasoning 可传入 `loose: true` 参数放宽匹配 | 一套核心逻辑 + 可调严格度 |
| Q-06b 候选上限 | **B：Top 50**，但增加分页和按维度（跨域/同域）分组输出 | 结果可消费性更好 |

**工作量影响**：新增共享模块 `IOMatchEngine` **2d**，RSN-005 从 2d → **2.5d**

### Q-07 | RSN-010 Emergence Suggestion

| 问题 | 决策 | 理由 |
|------|------|------|
| Q-07a 人类确认 | **A：直接进入 report**，但增加 `review_status: pending_review` 字段，执行中台消费时必须检查此字段 | 不阻塞推理流程，但下游有感知 |
| Q-07b 幻觉处理 | **C + 增强**：校验 io_signature 类型名 + confidence 过滤（< 0.3 丢弃）+ 对 LLM 输出做 Schema 校验（必须符合 EmergentSkillSpec 结构） | 三重防护 |

**工作量影响**：RSN-010 从 2d → **3d**（+Schema 校验 +类型名校验 +review_status 机制）

### Q-08 | INT-002 维度计算

| 问题 | 决策 | 理由 |
|------|------|------|
| Q-08a 信号缺失默认值 | **C：可配置的 domain 初始化模板**，预置两套模板：`new_world`（exploration=1, completeness=0）和 `mature_world`（balanced），支持自定义 | 不同世界初始状态不同 |
| Q-08b 策略插拔 | **A：定义 IntentStrategy 接口**，v0 提供 `DefaultStrategy` 和 `ExplorationFirstStrategy` 两个实现 | 接口成本低，两个实现验证插拔机制 |

**工作量影响**：INT-002 从 3d → **4.5d**（+初始化模板系统 +IntentStrategy 接口 +两个策略实现）

### Q-09 | INT-006 α 计算

| 问题 | 决策 | 理由 |
|------|------|------|
| Q-09a maturity 计算 | **C：综合公式** `0.4 * node_factor + 0.3 * age_factor + 0.3 * usage_factor`，每个 factor 独立可查 | 多维度更准确 |
| Q-09b α 边界 | **A：α ∈ [0.1, 0.95]**，且增加 α 变化速率限制（单次重算 Δα ≤ 0.1），防止剧烈跳变 | 平滑过渡，避免意图震荡 |

**工作量影响**：INT-006 从 1.5d → **2.5d**（+三因子计算 +速率限制 +边界保护）

### Q-10 | HUM-002 ValueJudgmentDetector

| 问题 | 决策 | 理由 |
|------|------|------|
| Q-10a 组合逻辑 | **B：加权评分**，5 条规则各有权重，总分 > 阈值触发，阈值可配置 | 灵活可调 |
| Q-10b 误报率 | **A：宁可多报**（误报率 < 30%），但增加"静默期"机制——同一 domain 24h 内同类升级最多触发 3 次，避免淹没人类 | 安全优先 + 防骚扰 |

**工作量影响**：HUM-002 从 2d → **3d**（+加权评分系统 +可配置阈值 +静默期机制）

### Q-11 | INF-002 主循环失败处理

| 问题 | 决策 | 理由 |
|------|------|------|
| Q-11a Pre-Check reject | **B+C 组合**：写入死信队列 + Event Log 记录，支持手动重试和自动重试（可配置） | 事件不丢失，可恢复 |
| Q-11b Post-Check 通知 | **A：回调通知**，定义 `EventResultCallback` 接口，来源方可注册回调 | 执行中台需要知道事件处理结果 |
| Q-11c 延迟目标 | **A：< 50ms**（不含 LLM），含 LLM 的 < 3s，超时告警 | 高标准，早发现性能问题 |

**工作量影响**：INF-002 从 2d → **4d**（+死信队列 +自动重试 +回调机制 +性能监控）

---

## 冲突解决决策

### CONF-01 | IOMatchEngine 共享

**决策**：抽取共享 `IOMatchEngine`，支持 strict / loose 两种模式
- Law Layer 使用 strict 模式
- Reasoning Layer 使用 loose 模式（字段交集 > 70% 即可）
- 新增独立模块 `src/shared/io-match-engine.ts`

**新增工作量**：2d

### CONF-02 | 演化评估 vs 演化预测

**决策**：严格区分，且在代码层面强制隔离
- `EvolutionEngine`（Law）：只接收 `GraphDiff` 输入，只输出 pass/rollback/flag
- `EvolutionPredictor`（Reasoning）：只接收 `WorldGraph` 快照输入，只输出候选列表
- 两者不共享任何内部状态，通过命名和接口设计强制区分

**新增工作量**：0.5d（接口设计 + 文档强化）

### CONF-03 | LLMService 统一

**决策**：实现统一 `LLMService`
- 内置请求队列 + 优先级（behavior > reasoning > emergence）
- 支持并发限制、超时、重试
- 支持 mock 模式（测试用）
- 新增独立模块 `src/shared/llm-service.ts`

**新增工作量**：3d

### CONF-04 | lock 模式与 TTL

**决策**：lock 模式有 TTL 但行为不同
- lock + TTL > 0：过期后自动降级为 `override` 模式（不再锁定，但注入值仍参与融合），再按 override 的 TTL 衰减
- lock + TTL = 0：永不过期，必须手动解锁
- 增加 `POST /intent/injections/:id/unlock` 接口

**新增工作量**：1d

### CONF-05 | OBJ-009 统计粒度

**决策**：OBJ-009 增加时间窗口统计
- 维护 7d / 30d / 90d 三个滑动窗口的 count
- 支持 `usage_trend` 计算：对比 7d vs 30d 的变化率
- 增加 `node_last_accessed_at` 字段

**新增工作量**：1.5d（OBJ-009 从 2d → 3.5d）

---

## 工作量影响汇总

| 需求 | 原工作量 | 新工作量 | 增量 |
|------|----------|----------|------|
| BHV-007 | 3d | 4.5d | +1.5d |
| BHV-009 | 1.5d | 3d | +1.5d |
| LAW-001 | 2d | 4d | +2d |
| LAW-005 | 2d | 3.5d | +1.5d |
| LAW-007 | 2d | 1d | -1d |
| LAW-009 | 2d | 4d | +2d |
| RSN-005 | 2d | 2.5d | +0.5d |
| RSN-010 | 2d | 3d | +1d |
| INT-002 | 3d | 4.5d | +1.5d |
| INT-006 | 1.5d | 2.5d | +1d |
| HUM-002 | 2d | 3d | +1d |
| INF-002 | 2d | 4d | +2d |
| OBJ-009 | 2d | 3.5d | +1.5d |
| 新增 IOMatchEngine | - | 2d | +2d |
| 新增 LLMService | - | 3d | +3d |
| CONF-02 接口设计 | - | 0.5d | +0.5d |
| CONF-04 lock 降级 | - | 1d | +1d |
| **总计** | | | **+21d** |

### 项目总工作量变化

| 指标 | 原值 | 新值 |
|------|------|------|
| 总工作量 | ~65d | ~86d |
| 计划周期 | 13 周 | **16 周**（增加 3 周缓冲） |
| 新增共享模块 | 0 | 2（IOMatchEngine, LLMService） |
| 新增需求条目 | 42 | **47** |

---

## 新增需求条目

| ID | 需求 | 优先级 | 复杂度 | 工作量 | 依赖 | 说明 |
|----|------|--------|--------|--------|------|------|
| SHR-001 | IOMatchEngine 共享模块 | P1 | medium | 2d | OBJ-004 | strict/loose 双模式，类型兼容矩阵 |
| SHR-002 | LLMService 统一调用层 | P1 | complex | 3d | - | 队列+优先级+并发限制+mock 模式 |
| BHV-012 | 死信队列（LLM 归约失败 + Pre-Check reject） | P1 | medium | 1.5d | BHV-002 | 存储+手动重试+自动重试 |
| API-010 | 意向注入解锁接口 | P2 | simple | 0.5d | API-005, INT-005 | POST /intent/injections/:id/unlock |
| INF-006 | 性能监控：事件处理延迟追踪 | P2 | medium | 1d | INF-002 | 50ms/3s 阈值告警 |
