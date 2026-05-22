# 天眼工程落地路线（v0.1）

> **状态**：工程路线 v0.1 · 用户决策版
> **作者**：trine777 / Claude (Opus 4.7)
> **日期**：2026-05-10
> **角色**：把 3 份理论文档（认识论 / 符号学 / 进化）翻译为可执行的工程顺序
> **关联**：
> - `docs/skyeye_epistemology.md` v0.1（理论顶层）
> - `docs/skyeye_evolution.md` v0.3（GO 92 · 进化蓝图）
> - `docs/semiotic_theory_upgrade.md` v0.3（CG 82 · 符号学详细规范）

---

## 0. 总判断（决策原则）

**不一次性把"天眼"做成大系统。**

先把 World Model 从"状态图"升级成"可观测的语义图"，再做预警和因果。

```
阶段 1：看得见（Observation Layer 轻量）         ← 现在做
阶段 2 上半：看得懂（语义图升级）                ← 现在做
阶段 2 下半：会输出报告（不动作）                 ← 现在做
阶段 3：看得出征兆（征兆论激活）                  ← 暂缓
阶段 4：看得出因果与风险（因果引擎 + 反事实）     ← 暂缓
```

**当前最该做的是：阶段 1 + 阶段 2 全部。**
本路线文档**只规划阶段 1+2**——阶段 3+4 的触发条件见 §10。

---

## 1. 七条必须做（用户决策清单）

### 1.1 保留原始五层架构（不推翻）

```
Behavior → Object → Law → Reasoning → Intent
```

这条链路仍然是**状态写入与安全边界**。

天眼作为**增强能力**，**横切**在 Object / Reasoning 之上，**不替换**任何一层。

**实施含义**：
- ✗ 不引入 Observation Layer 作为独立 5 层之外的新层
- ✗ 不引入 Attention Layer 单独成层
- ✓ 通过 NodeType 扩展 + Reasoning 报告增强承载新能力

### 1.2 新增三类节点：observation / signal / incident（作为 NodeType 扩展）

**关键设计选择**：不做独立子系统，而是扩展现有 NodeType 联合。

```typescript
// src/object_layer/nodes.ts:7
type NodeType =
  | "structure"
  | "flow"
  | "artifact"
  | "intent_snapshot"
  | "concept"           // ★ Layer 1 底层物种
  | "symbol"            // ★ Layer 1 底层物种
  | "observation"       // ★ 阶段 1 · Layer 3
  | "signal"            // ★ 阶段 1 · Layer 4A
  | "incident";         // ★ 阶段 1 · Layer 4A
```

**为什么不加 hypothesis**：
> "暂时不要加 hypothesis，否则会过早进入因果推理复杂区。"

hypothesis 留给阶段 4。当前阶段，所有"为什么"的追问通过 Incident 的备注字段承载，不形式化。

**为什么作为 NodeType 而不是独立表**：
- 享受 5 层架构全部能力（Coherence / Composition / Evolution / Reasoning）
- 可被 EdgeRelation 连接到其他节点（如 SignalNode --references--> StructureNode）
- 共享 `withNodeCoreDefaults()` 等工具函数
- MCP 工具 `add_node` / `get_graph` 自动覆盖新类型

### 1.3 Hjelmslev 双层 schema（最稳的工程收益）

```typescript
// 改造 src/object_layer/nodes.ts:74 StructureNode
interface StructureNode extends WorldNode, NodeWithChildren {
  type: "structure";
  structure_type: string;

  // ─── v0.4 双层 ───
  expression: {                  // 表达层：字段 / 类型 / 格式
    format: 'json' | 'protobuf' | 'sql_table' | 'graphql';
    fields: Record<string, TypeRef>;
  };
  content: {                     // 内容层：概念 / 不变量 / 领域语义
    domain: string;
    concept_refs: ConceptRef[];
    invariants: Invariant[];
  };

  // ─── 兼容期保留 ───
  schema?: Record<string, any>;  // legacy，迁移过渡期保留
}
```

**实施纪律**：先做单 domain 双读实验（见 §3.2），不大规模迁移。

### 1.4 SymbolNode / ConceptNode（语义图基本材料）

**没有它们，后面的语义场、差异性边、C-Language、跨世界翻译都挂不住。**

```typescript
// src/object_layer/nodes.ts 新增
interface ConceptNode extends WorldNode {
  type: "concept";
  concept_id: string;          // 全局唯一概念标识
  domain: string;              // 所属本体域
  definition: string;          // 自然语言定义
  related_concepts: string[];  // 关联概念
}

interface SymbolNode extends WorldNode {
  type: "symbol";
  symbol_form: 'c_language' | 'unicode' | 'ascii_token';
  surface: string;             // 实际字符
  stipulated_semantics: string;
  paradigmatic_class: string;
}
```

**Seed 任务**：启动时把 19 个 C-Language 符号自动注册为 SymbolNode（来自 `src/clanguage/types.ts`）。

### 1.5 边增加 sign_modes（多模态，不替代 MorphismKind）

```typescript
// 改造 src/object_layer/edges.ts:16 WorldEdge
interface WorldEdge {
  // 现有字段不动
  id: string;
  from_node_id: string;
  to_node_id: string;
  relation: EdgeRelation;
  domain: string;
  weight?: number;
  meta?: Record<string, any>;
  created_at: number;

  // ─── v0.4 多模态 ───
  sign_modes: ("icon" | "index" | "symbol")[];   // 一条边可同时具备多种符号性
  dominant_sign_type?: "icon" | "index" | "symbol";
  evidence?: string;                              // 各模态的证据描述
}
```

**重要原则**：与 MorphismKind 正交并存——前者管"符号是什么样的"，后者管"路径如何合成"。

**用户原话**：
> "对天眼很重要，因为'征兆'本质上是强化版 index。"

→ 阶段 3 启动征兆论时，`dominant_sign_type='index'` 的边将进一步细分为 trace / symptom / signal / omen / anomaly。

### 1.6 Lotman 跨世界翻译协议

**天眼一定是跨世界看的。cross_ref 如果没有翻译损失声明，天眼会误判。**

```typescript
// 改造 src/object_layer/edges.ts:28 CrossWorldEdge
interface CrossWorldEdge {
  // 现有字段不动
  id: string;
  from_domain: string;
  from_node_id: string;
  to_domain: string;
  to_node_id: string;
  relation: "cross_ref" | "cross_depends";
  meta?: Record<string, any>;
  created_at: number;

  // ─── v0.4 翻译协议 ───
  translation: {
    protocol: "alias" | "projection" | "lossy_map" | "opaque" | "isomorphic";
    loss_descriptor?: string;       // lossy_map 必填
    reverse_resolvable: boolean;
    basis: "human_stipulated" | "auto_derived" | "contract";
  };
}
```

**迁移策略**：现有未声明 protocol 的 cross_ref 默认 `protocol: "opaque"`（最保守）。

### 1.7 Reasoning 层新增 SkyEyeReport（只读，不动作）

**关键设计**：天眼**只输出报告，不直接改世界**。

```typescript
// 新增 src/reasoning_layer/skyeye_report.ts
interface SkyEyeReport {
  observations: ObservationSummary[];
  signals: Signal[];
  incidents: Incident[];
  semantic_drifts: SemanticDrift[];
  cross_world_alerts: CrossWorldAlert[];
  attention_items: AttentionItem[];

  // 元信息
  generated_at: number;
  observer_frames: string[];     // 这次报告基于哪些 frame
  coverage_pct: number;          // 报告覆盖率
}
```

**输出位置**：作为 Reasoning Layer 的新输出（与现有 ReasoningReport 平行 / 联合）。

**消费方**：
- 内部 dashboard / CLI（人审）
- Intent Layer（可选消费，仅作建议）
- MCP 工具 `get_skyeye_report`

**写入纪律**：
- ✗ 不自动触发 Behavior 写入
- ✗ 不自动触发 Intent 调整
- ✗ 不自动创建/修改 Object 节点
- ✓ 仅输出 + 留 audit log

---

## 2. 不做的（明确划界）

| 项 | 不做的原因 | 何时做 |
|---|---|---|
| Hypothesis 一等对象 | 过早进入因果推理复杂区 | 阶段 4 |
| Causal Engine | 需要长期 trace 沉淀 | 阶段 4 |
| Counterfactual / 反事实模拟 | 依赖 Causal Engine | 阶段 4 |
| Attention Layer 独立成层 | 过度工程，可先放在 Reasoning Report 里 | 阶段 3-4 视情况 |
| Salience Score 复杂版（10 维） | 玄学风险 | 阶段 4 |
| 触发自动行动 | 安全边界 | 永远不在阶段 1-2 |
| C-Language 中间表示（UPGRADE-04B） | 实验项 | 阶段 3-4 视情况 |
| Greimas 方阵化 IntentTensor | 实验项 | 永远可能不做 |

---

## 3. 阶段 1+2 实施顺序

### 3.1 依赖图

```
                ┌─ Sprint A1: NodeType 扩 9 类（含 concept/symbol/observation/signal/incident）
                │
Seed 阶段 ──────┤
                │
                └─ Sprint A2: SymbolNode 19 符号 seed + ConceptNode 初始注册

                ┌─ Sprint B1: Hjelmslev 双层 schema 字段定义
                │
阶段 1 ─────────┤
                │
                └─ Sprint B2: 单 domain 双读实验（如 seo 域 Article）

                ┌─ Sprint C1: 边 sign_modes 字段
                │
阶段 2 上半 ────┤
                │
                ├─ Sprint C2: 跨世界翻译协议字段
                │
                └─ Sprint C3: 现有 cross_ref 迁移（默认 opaque）

                ┌─ Sprint D1: SkyEyeReport 接口定义 + 6 字段输出
阶段 2 下半 ────┤
                │
                └─ Sprint D2: MCP 工具 + Dashboard 展示

```

### 3.2 单 domain 双读实验作为硬门槛

承接 semiotic v0.3 UPGRADE-02 的设计：

**第一个改造对象**：`seo` 域的 `Article` 这一类 structure（典型 + 规模可控）。

**门槛 5 项**（全部通过才能扩到其他 domain）：
- 启发式分类器 confidence ≥ 0.6 的字段比例 ≥ 80%
- 与人工标注一致率 ≥ 90%
- Composition Engine 新旧引擎一致率 ≥ 95%
- 新引擎额外发现 gap ≥ 1 类
- 性能：dual_read p99 延迟变化 < +50%

**不通过的处理**：
- 1-2 项不通过 → 调整启发式
- ≥ 3 项不通过 → **暂停 Hjelmslev 改造**，重审

### 3.3 不给精确周数（避免再犯 v0.1 evolution 9 月承诺的错）

按 sprint 推进，每 sprint 验收一次。Sprint 长度由团队 capacity 决定。

主线 sprints 总数估计：8-12 sprints（不承诺）。

---

## 4. 与理论文档的对应

| 工程项 | 理论根 |
|---|---|
| NodeType 扩 9 类（concept / symbol） | epistemology Layer 1（符号本体） |
| NodeType 扩 9 类（observation） | epistemology Layer 3（观察认识论） |
| NodeType 扩 9 类（signal / incident） | epistemology Layer 4A（征兆论） |
| Hjelmslev 双层 schema | semiotic UPGRADE-02 + epistemology Layer 1 |
| SymbolNode 19 符号 seed | semiotic UPGRADE-04A |
| ConceptNode 初始注册 | semiotic UPGRADE-02 配套 |
| 边 sign_modes 多模态 | semiotic UPGRADE-03（v0.3 多模态版） |
| 跨世界翻译协议 | semiotic UPGRADE-05 + epistemology Layer 2 |
| SkyEyeReport（只读） | evolution v0.3 Attention Layer 简化版 |

**与 evolution v0.3 路线的关系**：
- 本路线 ≈ evolution v0.3 Wave A 的精简版
- 砍掉：Hypothesis / Causal Engine / Salience Score / Risk Engine v1
- 保留：Observation 一等对象 / Signal 一等对象 / Incident 一等对象 / 报告输出

---

## 5. 工程边界（什么不做才能不失控）

### 5.1 只读，不动作

SkyEyeReport 不自动触发任何：
- Intent / Behavior 写入
- Object 节点创建或修改
- 跨世界传播

### 5.2 旁路而非入路径

不影响现有 Behavior → Object → Law 主链路：
- 新增 NodeType 不改 Behavior 归约逻辑
- sign_modes 字段在旧边上为空，向后兼容
- 双层 schema 通过 `dual_read` 模式渐进迁移

### 5.3 暂不引入 LLM 新调用

阶段 1+2 仅基于：
- 现有 LLM 归约（Behavior 层）
- 规则引擎
- 历史数据统计

征兆识别 / 因果推断需要的额外 LLM 调用 → 阶段 3-4。

### 5.4 MCP 接口签名稳定

- 现有 15 个工具签名不动
- 新增工具：`add_observation` / `add_signal` / `add_incident` / `get_skyeye_report` / `lookup_concept` / `lookup_symbol`
- 新工具仅扩展，不破坏既有

---

## 6. 验收标准（每阶段独立验收）

### 阶段 1 验收（Observation 轻量）

- [ ] NodeType 联合扩展为 9 类（typecheck 全过）
- [ ] ObservationNode / SignalNode / IncidentNode 可创建/查询/删除
- [ ] 每个 ObservationNode 必带 observer_id + observation_frame
- [ ] SymbolNode 19 个 C-Language 符号 seed 完成
- [ ] ConceptNode 至少 1 个 domain 的初始本体注册（如 seo）
- [ ] 性能：现有 Behavior 路径 p99 < +10%
- [ ] 测试：现有测试套件全过 + 新对象有最小测试

### 阶段 2 上半验收（语义图升级）

- [ ] `seo` 域 `Article` 完成 Hjelmslev 双层改造
- [ ] 双读实验 5 项门槛 ≥ 4/5 通过
- [ ] 边 sign_modes 字段在新创建边上必填
- [ ] 跨世界 cross_ref 全部声明 translation.protocol（默认 opaque 已迁移）
- [ ] 边 sign_modes 不破坏现有 MorphismKind 行为

### 阶段 2 下半验收（SkyEyeReport）

- [ ] SkyEyeReport API 输出 6 字段
- [ ] 报告**只读**：审计 audit log 显示无 Object 写入触发
- [ ] MCP `get_skyeye_report` 工具可用
- [ ] 报告生成耗时 < 5s（10 万节点规模下）

---

## 7. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 新增 3 类节点膨胀 Object 表 | DB 压力 | observation/signal/incident 走独立 SQLite 索引；按 domain 分区 |
| ObservationNode 写入吞吐高（trace 类） | 写放大 | 阶段 1 仅承载关键事件（不是全量 trace）；阶段 1 不做高频指标 |
| SkyEyeReport 误报泛滥 | 报告无意义 | 阶段 2 下半先跑 4 周静默期（仅生成不展示）观察分布 |
| 双层 schema 单 domain 实验失败 | UPGRADE-02 路线被否 | 接受：实验失败则停在阶段 1，不强推语义图升级 |
| sign_modes 字段在旧边上空 | 查询行为不一致 | 旧边查询时默认 `sign_modes = ['index']`（最保守） |
| 翻译协议 opaque 默认 → 跨世界推理被禁 | 现有功能受限 | 阶段 1 接受：跨世界推理在阶段 3 才需要；现在 opaque 等同于现状 |
| 新 NodeType 不被现有 Reasoning 识别 | observation/signal 不影响推理 | 现状即可——这正是"只读不动作"的实现 |

---

## 8. 与符号学 v0.3 / evolution v0.3 的边界明确

### 8.1 本路线**包含**的符号学升级

- ✓ UPGRADE-02 Hjelmslev 双层（仅单 domain 实验，不全量迁移）
- ✓ UPGRADE-03 多模态边（sign_modes 字段）
- ✓ UPGRADE-04A SymbolNode 注册
- ✓ UPGRADE-05 跨世界翻译协议
- ✓ §2.6 6 类节点扩展（concept + symbol）

### 8.2 本路线**包含**的 evolution 升级

- ✓ SE-01 部分（ObservationNode 一等对象）
- ✓ SE-03 部分（Signal / Incident 一等对象，但无自动检测）

### 8.3 本路线**不包含**的（暂缓）

- ✗ UPGRADE-01 Peirce 三元节点 / Interpretant 链（暂缓 → 阶段 3）
- ✗ UPGRADE-02 阶段 B 大规模迁移（仅阶段 A）
- ✗ UPGRADE-04B C-Language 中间表示（实验项）
- ✗ UPGRADE-06 Greimas 方阵（实验项）
- ✗ UPGRADE-07 语义场（→ 阶段 3）
- ✗ UPGRADE-08 修辞角色 + 生命周期（→ 阶段 3）
- ✗ UPGRADE-09 差异性边（→ 阶段 3）
- ✗ SE-02 EventLog + Temporal Projection（→ 阶段 3）
- ✗ SE-04 Causal Graph（→ 阶段 4）
- ✗ SE-05 Attention Layer 独立（→ 阶段 4）
- ✗ SE-06 Counterfactual（→ 阶段 4）
- ✗ SE-07 跨世界耦合度量（→ 阶段 4）

---

## 9. 实施工作流

### 9.1 Git 分支策略

承接现有 PR 工作流（`CLAUDE.md` 已规定）：
- 每个 Sprint 一个 feature branch（`feat/skyeye-phase1-sprint-A1`）
- CI 全绿才能 merge（test + audit + docker）
- 不直 push main

### 9.2 文档同步

每个 Sprint 完成后更新：
- `docs/architecture.md` 增加新 NodeType / EdgeField 描述
- `docs/api/` 增加新 MCP 工具 / API 端点
- `tests/helpers/test_nodes.ts` 增加新节点 helper

### 9.3 Memory 更新

按用户偏好（`memory/MEMORY.md`）更新关键里程碑：
- 阶段 1 完成 → memory 加 "skyeye_phase1_done"
- 阶段 2 完成 → memory 加 "skyeye_phase2_done"

---

## 10. 阶段 3-4 触发条件

### 阶段 3 启动条件（看得出征兆）

- 阶段 1+2 至少 4 周稳定运行
- SignalNode 累计数量 ≥ 100
- IncidentNode 累计数量 ≥ 10
- 团队对"什么是征兆"形成内部共识（至少 3 类规则化的征兆模式）
- SkyEyeReport 误报率 < 30%（阶段 2 下半静默期统计）

### 阶段 3 范围（届时再细化）

- UPGRADE-01 Interpretant 链
- UPGRADE-08 lifecycle_stage（4 态：生成 / 稳定 / 腐烂 / 复活）
- UPGRADE-09 差异性边
- SE-02 EventLog + Temporal Projection
- 5 类征兆细分（trace / symptom / signal / omen / anomaly）

### 阶段 4 启动条件（看得出因果与风险）

- 阶段 3 至少 2 个月运行
- EventLog 数据量 ≥ 30 天 × 1k events/day
- 至少 5 个 Incident 由人手动连成因果链（用作训练数据）
- 反事实需求被多个 agent 提出

### 阶段 4 范围（届时再细化）

- Hypothesis 一等对象
- Causal Engine + CausalGraph
- Salience Score 升级
- Counterfactual 模拟（do-simulation）
- 葫芦画瓢方法论的具体落地（v0.3 evolution §6）

---

## 11. 决策记录（用户原话）

> "总判断：不要把'天眼'一次性做成大系统。先把 World Model 从'状态图'升级成'可观测的语义图'，再做预警和因果。"
>
> "保留原始五层架构。不推翻：Behavior → Object → Law → Reasoning → Intent。这条链路仍然是状态写入和安全边界。天眼作为增强能力，应该横切在 Object / Reasoning 之上，而不是替换它。"
>
> "新增 Observation Layer，但先轻量化。先加 3 个一等对象即可。暂时不要加 hypothesis，否则会过早进入因果推理复杂区。"
>
> "Hjelmslev 双层 schema 要做。这是最稳的工程收益。"
>
> "SymbolNode / ConceptNode 要做。没有它们，后面的语义场、差异性边、C-Language、跨世界翻译都挂不住。"
>
> "边增加 sign_modes，但不替代 MorphismKind。这对天眼很重要，因为'征兆'本质上是强化版 index。"
>
> "Lotman 跨世界翻译协议要做。天眼一定是跨世界看的。cross_ref 如果没有翻译损失声明，天眼会误判。"
>
> "Reasoning 层新增 SkyEyeReport，但先只读。不要让天眼直接改世界。先输出报告：只读、只报、只建议，不自动执行。"

---

## 12. 下一步

1. **Sprint A1 启动**：扩展 NodeType 到 9 类
   - 改造文件：`src/object_layer/nodes.ts`
   - 增加 `ObservationNode` / `SignalNode` / `IncidentNode` / `ConceptNode` / `SymbolNode` 接口
   - 更新 `AnyWorldNode` 联合
   - 更新 `withNodeCoreDefaults`
2. **测试套件**：现有测试不破 + 新节点最小测试
3. **CI 通过**：PR review → merge

**实施第一行代码前**：建议把 `nodes.ts` 改造写成第一个 PR，验证团队 review 节奏与 CI 工作流，再决定后续 Sprint 速度。

---

> **本文档定位**：路线决策已定，工程开始。后续每个 Sprint 应有独立 design doc（如 `docs/sprint_A1_node_type_extension.md`）。本文档**不再修订**——除非阶段范围被推翻。
