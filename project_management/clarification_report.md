# 需求澄清报告（Clarification Report）

> 执行技能：requirement_clarifier S0.1-E0-A0-L1
> 输入：project_management/requirements.md（42 条需求）
> 生成时间：2026-02-24

---

## Step 1：歧义检测（detect_ambiguity）

### 统计

| 指标 | 数值 |
|------|------|
| 总需求数 | 42 |
| 歧义需求（置信度 < 0.7） | 11 |
| 清晰需求 | 31 |
| 歧义率 | 26% |

### 歧义需求列表

#### AMB-01 | BHV-007 LLM 归约通道
- 歧义度：0.65
- 原因：
  - `unclear_scope` (high)：未定义 LLM 归约失败时的降级策略。归约结果 confidence 低于多少算失败？失败后是 reject 事件还是标记为 unresolved？
  - `missing_acceptance_criteria` (medium)：未定义 LLM 归约的质量基线。什么样的归约结果算"正确"？如何验证？
  - `undefined_terms` (low)：`结构化 BehaviorRecord` 的"结构化"程度未定义——LLM 输出需要匹配到多精确？

#### AMB-02 | BHV-009 事件拆分为多条 BehaviorRecord
- 歧义度：0.45
- 原因：
  - `unclear_scope` (high)：拆分后的多条 BehaviorRecord "按序处理，共享事务边界"——事务边界具体指什么？其中一条失败，其余是否回滚？
  - `missing_acceptance_criteria` (medium)：拆分规则表的初始覆盖范围未定义。v0 需要覆盖多少种拆分模式？

#### AMB-03 | LAW-001 Schema 一致性校验
- 歧义度：0.50
- 原因：
  - `unclear_scope` (high)：Structure 变更"不破坏已有引用"——"破坏"的定义是什么？字段重命名算不算？字段类型从 string 变为 string|null 算不算？
  - `missing_acceptance_criteria` (medium)：需要定义 Schema 兼容性规则（向前兼容 / 向后兼容 / 严格相等）

#### AMB-04 | LAW-005 IO 规范兼容性校验
- 歧义度：0.50
- 原因：
  - `unclear_scope` (high)：IO "类型匹配"的精确度未定义。是严格类型相等？还是子类型兼容（如 `{a,b}` 匹配 `{a,b,c}`）？
  - `undefined_terms` (medium)：适配器建议（LAW-007）与 IO 校验的边界不清——校验失败时是直接 reject 还是先查适配器？

#### AMB-05 | LAW-009 演化评估（读 IntentTensor）
- 歧义度：0.55
- 原因：
  - `unclear_scope` (high)：`retain/deprecate/proliferate/rollback/flag` 五种决策的触发阈值未定义。什么数值组合触发 rollback vs flag？
  - `missing_acceptance_criteria` (medium)：rollback 的影响范围——只回滚当前节点？还是级联回滚依赖节点？

#### AMB-06 | RSN-005 Composition Inference IO 兼容对遍历
- 歧义度：0.40
- 原因：
  - `unclear_scope` (medium)：`A.output ⊆ B.input` 的子集关系是按字段名匹配还是按语义匹配？与 LAW-005 的 IO 校验是否共用同一套匹配逻辑？
  - `missing_acceptance_criteria` (low)：候选结果数量上限未定义。全量遍历在大图上可能产出数千候选。

#### AMB-07 | RSN-010 Emergence Suggestion LLM 推理
- 歧义度：0.60
- 原因：
  - `unclear_scope` (high)：LLM 输出的 spec 草案的"质量"如何评估？是否需要人类确认才能进入 ReasoningReport？
  - `missing_acceptance_criteria` (medium)：LLM 幻觉风险——推荐了不可能实现的 skill 怎么处理？
  - `vague_description` (low)：`Prompt 模板 + 输出解析` 过于笼统

#### AMB-08 | INT-002 Autonomous Intent Engine 各维度计算
- 歧义度：0.55
- 原因：
  - `missing_acceptance_criteria` (high)：7 个维度的计算公式在文档中标注为"v0 启发式"，但未定义各公式的参数范围和边界行为。当某个输入信号缺失时（如新世界无使用数据），维度值默认多少？
  - `unclear_scope` (medium)：`每个世界实例可插拔不同的计算策略`——v0 需要实现策略插拔机制吗？还是先硬编码一套？

#### AMB-09 | INT-006 动态 α 计算
- 歧义度：0.45
- 原因：
  - `undefined_terms` (high)：`领域成熟度 (domain_maturity)` 如何量化？基于什么指标？节点数量？运行时长？使用频率？
  - `missing_acceptance_criteria` (medium)：α 的合理范围——是否需要设置 min/max 边界防止极端值？

#### AMB-10 | HUM-002 ValueJudgmentDetector
- 歧义度：0.60
- 原因：
  - `unclear_scope` (high)：启发式检测规则列了 5 条，但未定义权重和组合逻辑。满足几条算"疑似价值判断"？是 OR 还是加权评分？
  - `missing_acceptance_criteria` (high)：误报率容忍度未定义。过于敏感会导致大量升级请求淹没人类；过于迟钝会漏掉关键决策。

#### AMB-11 | INF-002 事件驱动主循环串联
- 歧义度：0.40
- 原因：
  - `unclear_scope` (medium)：7 步主循环中，某一步失败时的整体行为未定义。Pre-Check reject 后是丢弃事件还是进死信队列？Post-Check rollback 后是否需要通知事件来源？
  - `missing_acceptance_criteria` (low)：主循环的性能基线未定义（单事件处理延迟目标）

## Step 2：澄清问题生成（generate_clarification）

针对 11 条歧义需求，生成结构化澄清问题，等待决策。

---

### Q-01 | BHV-007 LLM 归约通道

**Q-01a**：LLM 归约结果的 confidence 阈值设为多少以下算失败？
- 建议选项：A) 0.5  B) 0.6  C) 0.7
- 默认降级：0.6

**Q-01b**：归约失败时的处理策略？
- A) reject 事件，返回错误给来源
- B) 标记为 `unresolved`，写入死信队列，人工后续处理
- C) 降级为 `remember` 类型（最保守的行为），附带低置信度标记
- 建议：B

**Q-01c**：v0 阶段 LLM 归约质量如何验证？
- A) 人工抽检前 100 条归约结果，建立基线
- B) 与规则引擎双跑对比（已知类型同时走两条路径，比对结果）
- C) 不验证，先跑起来再说
- 建议：B

---

### Q-02 | BHV-009 事件拆分事务边界

**Q-02a**：拆分后多条 BehaviorRecord 中某一条 Law Check 失败，如何处理？
- A) 全部回滚（原子事务）
- B) 失败的那条 reject，其余继续（尽力而为）
- C) 全部暂停，标记为 `partial_failure`，等待人工决策
- 建议：A（v0 简单可靠）

**Q-02b**：v0 拆分规则表需要覆盖多少种模式？
- A) 仅覆盖文档中已列出的 10 种事件类型映射
- B) 覆盖 10 种 + 预留 5 种常见组合模式
- 建议：A

---

### Q-03 | LAW-001 Schema 一致性

**Q-03a**：Schema 兼容性采用什么策略？
- A) 严格相等：任何字段变更都算破坏
- B) 向后兼容：允许新增字段，不允许删除/改类型
- C) 宽松兼容：允许新增字段 + 类型放宽（如 string → string|null）
- 建议：B（与 API 版本管理惯例一致）

**Q-03b**：字段重命名算不算破坏？
- A) 算（重命名 = 删旧 + 加新，破坏引用）
- B) 不算（如果提供了 rename mapping）
- 建议：A（v0 不做 rename mapping，简单处理）

---

### Q-04 | LAW-005 IO 兼容性

**Q-04a**：IO 类型匹配精度？
- A) 严格相等：输出类型必须与输入类型完全一致
- B) 子类型兼容：输出是输入的超集即可（`{a,b,c}` 匹配 `{a,b}`）
- C) 字段名匹配 + 类型兼容
- 建议：B

**Q-04b**：校验失败时是否先查适配器再 reject？
- A) 直接 reject，适配器建议作为 suggestion 返回
- B) 自动查适配器，有可用适配器则 pass with warning
- 建议：A（v0 不自动适配，只建议）

---

### Q-05 | LAW-009 演化评估阈值

**Q-05a**：rollback 触发条件？
- A) coherence_delta < -0.3 且 composability_delta < -0.2
- B) coherence_delta < -0.5（仅看连贯性）
- C) 可配置阈值，默认 coherence_delta < -0.3
- 建议：C

**Q-05b**：rollback 影响范围？
- A) 仅回滚当前节点版本
- B) 级联回滚所有 `depends_on` 当前节点的下游节点
- C) 仅回滚当前节点，下游节点标记为 `stale` 待检查
- 建议：C（v0 不做级联，降低复杂度）

---

### Q-06 | RSN-005 组合推理匹配逻辑

**Q-06a**：IO 匹配是否复用 LAW-005 的匹配逻辑？
- A) 是，共用同一套 IOMatchEngine
- B) 否，推理层用宽松匹配（字段名交集 > 50% 即可），规律层用严格匹配
- 建议：A（一套逻辑，避免不一致）

**Q-06b**：候选结果数量上限？
- A) 不限，全量输出
- B) Top 50，按 estimated_value 排序
- C) Top 20
- 建议：B

---

### Q-07 | RSN-010 Emergence Suggestion 质量控制

**Q-07a**：LLM 输出的 spec 草案是否需要人类确认才进入 ReasoningReport？
- A) 不需要，直接进入 report，标记 `status: draft`
- B) 需要人类确认后才进入 report
- 建议：A（report 本身就是建议性质，不直接改世界）

**Q-07b**：LLM 幻觉风险如何处理？
- A) 对 LLM 输出的 io_signature 做基础校验（类型名是否在已知类型集合中）
- B) 不校验，全部标记 draft，由下游判断
- C) 校验 + 置信度过滤（confidence < 0.3 的丢弃）
- 建议：C

---

### Q-08 | INT-002 维度计算边界行为

**Q-08a**：输入信号缺失时（如新世界无使用数据），维度默认值？
- A) 全部默认 0.5（中性）
- B) completeness=0, exploration=1, 其余=0.5（新世界鼓励探索）
- C) 可配置的 domain 初始化模板
- 建议：B

**Q-08b**：v0 是否需要策略插拔机制？
- A) 需要，定义 IntentStrategy 接口，v0 提供一个默认实现
- B) 不需要，v0 硬编码，后续再抽象
- 建议：A（接口成本低，提前预留）

---

### Q-09 | INT-006 领域成熟度量化

**Q-09a**：domain_maturity 的计算方式？
- A) 基于节点数量：`min(1, node_count / 100)`
- B) 基于运行时长：`min(1, days_since_creation / 90)`
- C) 综合：`0.4 * node_factor + 0.3 * age_factor + 0.3 * usage_factor`
- 建议：C

**Q-09b**：α 是否需要 min/max 边界？
- A) 是，α ∈ [0.1, 0.95]（永远保留一点人类影响力 / 系统自主性）
- B) 否，α ∈ [0, 1]
- 建议：A

---

### Q-10 | HUM-002 ValueJudgmentDetector 灵敏度

**Q-10a**：检测规则的组合逻辑？
- A) 任一规则命中即触发（OR，高灵敏度）
- B) 加权评分，总分 > 阈值触发
- C) 至少 2 条规则命中（AND-2）
- 建议：B（可调参，平衡灵敏度）

**Q-10b**：v0 的误报率容忍度？
- A) 宁可多报不漏报（误报率 < 30% 可接受）
- B) 平衡（误报率 < 15%）
- C) 尽量少报（误报率 < 5%）
- 建议：A（v0 安全优先，宁可多问人类）

---

### Q-11 | INF-002 主循环失败处理

**Q-11a**：Pre-Check reject 后的事件处理？
- A) 丢弃事件，返回 reject 原因给来源
- B) 写入死信队列，定期重试
- C) 丢弃 + 写入 Event Log 记录（可审计但不重试）
- 建议：C

**Q-11b**：Post-Check rollback 后是否通知事件来源？
- A) 是，通过回调/webhook 通知
- B) 否，仅记录在 Event Log 中，来源方通过查询接口获知
- 建议：B（v0 简单，不做推送）

**Q-11c**：单事件处理延迟目标？
- A) < 50ms（不含 LLM 调用）
- B) < 100ms（不含 LLM 调用）
- C) 不设硬性目标，v0 先跑通
- 建议：B

---

## Step 3：冲突检测（detect_conflict）

对 42 条需求进行交叉冲突检测。

### 统计

| 指标 | 数值 |
|------|------|
| 冲突总数 | 5 |
| critical | 0 |
| high | 2 |
| medium | 2 |
| low | 1 |

### 冲突列表

#### CONF-01 | LAW-005 vs RSN-005（high · overlapping）

**冲突**：IO 兼容性校验（LAW-005）和组合推理 IO 匹配（RSN-005）都需要实现 IO 类型匹配逻辑，但分属不同模块，可能产生两套不一致的匹配实现。

**解决建议**：
- ✅ 方案 A：抽取共享的 `IOMatchEngine`，Law 和 Reasoning 共用
  - 优点：一致性保证，代码复用
  - 缺点：模块间耦合增加
- 方案 B：各自实现，Reasoning 用宽松版
  - 优点：模块独立
  - 缺点：匹配结果可能矛盾（推理说兼容，规律说不兼容）

#### CONF-02 | LAW-009 vs RSN-007（high · overlapping）

**冲突**：Evolution Engine（LAW-009）和 Evolution Prediction（RSN-007）都做"演化评估"，职责边界可能模糊。

**解决建议**：
- ✅ 方案 A：严格区分——LAW-009 只做已发生变更的合规校验（Post-Check），RSN-007 只做未来演化的预测建议（定期扫描）。两者输入不同、触发时机不同、输出不同。
  - 优点：职责清晰
  - 缺点：需要在文档和代码中反复强调区别
- 方案 B：合并为一个 EvolutionEngine，同时承担校验和预测
  - 优点：简单
  - 缺点：违反规律层"只做约束"的定位

#### CONF-03 | BHV-007 vs RSN-010（medium · resource_conflict）

**冲突**：行为层 LLM 归约（BHV-007）和推理层 Emergence Suggestion（RSN-010）都依赖 LLM 调用，共享 LLM 资源。高并发时可能互相抢占。

**解决建议**：
- ✅ 方案 A：LLM 调用统一走一个 LLMService，内置队列和优先级（行为层优先于推理层）
  - 优点：资源可控
  - 缺点：多一层抽象
- 方案 B：各自独立调用，不做统一管理
  - 优点：简单
  - 缺点：v0 可能没问题，但扩展时会出问题

#### CONF-04 | INT-004 vs INT-005（medium · dependency_conflict）

**冲突**：TTL 衰减（INT-004）和注入模式 lock（INT-005）存在语义冲突——如果一个 lock 模式的注入设置了 TTL，过期后是解锁还是保持锁定？

**解决建议**：
- ✅ 方案 A：lock 模式忽略 TTL，永不过期，必须手动解锁
  - 优点：语义清晰
  - 缺点：忘记解锁会永久锁定
- 方案 B：lock 也受 TTL 控制，过期后自动解锁
  - 优点：有兜底
  - 缺点：lock 的"锁定"语义被削弱

#### CONF-05 | OBJ-009 vs RSN-012（low · dependency_conflict）

**冲突**：统计指标维护（OBJ-009）是 summary_signals 计算（RSN-012）的数据源。如果 OBJ-009 的统计粒度不够（如只有 count 没有时间序列），RSN-012 的 `usage_trend: rising/stable/declining` 无法计算。

**解决建议**：
- ✅ 方案 A：OBJ-009 增加时间窗口统计（最近 7 天 / 30 天的 count），支持趋势计算
  - 优点：数据充分
  - 缺点：OBJ-009 工作量增加约 0.5d
- 方案 B：RSN-012 的 usage_trend 基于快照对比（当前 count vs 上次 ReasoningReport 的 count）
  - 优点：OBJ-009 不变
  - 缺点：精度低

---

## Step 4：澄清结果汇总

### 需要决策的问题：22 个

| 类别 | 问题数 | 紧急度 |
|------|--------|--------|
| 行为层（BHV） | 5 | Phase 1-2 需决策 |
| 规律层（LAW） | 5 | Phase 2 需决策 |
| 推理层（RSN） | 4 | Phase 3 需决策 |
| 意向层（INT） | 4 | Phase 3 需决策 |
| 人类接口（HUM） | 2 | Phase 5 需决策 |
| 基础设施（INF） | 3 | Phase 1 需决策 |

### 冲突需解决：5 个

| 冲突 | 建议方案 | 影响需求 |
|------|----------|----------|
| CONF-01 | 共享 IOMatchEngine | LAW-005, RSN-005 |
| CONF-02 | 严格区分校验 vs 预测 | LAW-009, RSN-007 |
| CONF-03 | 统一 LLMService | BHV-007, RSN-010 |
| CONF-04 | lock 忽略 TTL | INT-004, INT-005 |
| CONF-05 | OBJ-009 增加时间窗口统计 | OBJ-009, RSN-012 |

### 建议默认值（如超时未决策）

所有问题均已标注"建议"选项，如 24h 内未收到人类决策，将采用建议选项作为 fallback 继续推进。
