# 世界模型 · C-Language 中心化补缺规划（v0.1）

> **状态**：补缺总规划 v0.1 · 用户决策版
> **作者**：trine777 / Claude (Opus 4.7)
> **日期**：2026-05-10
> **角色**：把当前 9 个能力缺位补全，**以 C-Language（澄界语言）为骨干**
> **替代关系**：本文档替代 `skyeye_implementation_roadmap.md` 的 §1-§3，作为新的 Sprint 主线
> **保留关系**：原路线的 4 阶段划分 / SOP 编排 / 验收标准（`skyeye_phase1_dev_workflow.md`）继续有效

---

## 0. 总判断

C-Language（澄界语言）**不是注释系统，是天眼六层的统一元语言**。

19 个 Unicode 符号（6 动力 + 6 基础指带 + 7 系统指带）在 `clanguage/` 模块中已经实现了**三向映射**：

```
behavior_type (6 类)  ←→  generation_factor  ⟐ ⟡ ≈◇ ⬒· ↟ ⊶⊷
node_type      (4 类)  ←→  directive_base     〔〕 ⤳ ⚓ 〽️
intent (7 维)         ←→  symbols 组合       〽️→主导维度3 个
```

**当前问题**：完整但孤岛——能解读 + 能生成，但**不参与世界模型的语义流通**。

> 翻译官从不进会议厅。

补缺 = 让 C-Language **进入系统中心**，成为天眼六层的元语言骨干。

---

## 1. C-Language 当前状态分析

### 1.1 已完成（重要资产）

| 模块 | 状态 | 文件 |
|---|---|---|
| 类型定义（19 符号 + CExpression / CGraph / CInterpretation） | ✓ | `src/clanguage/types.ts` |
| 解释器（线性 / 嵌套 / 图三种解读 + 世界模型反向映射） | ✓ | `src/clanguage/interpreter.ts` |
| 生成器（从 BehaviorRecord / Node / IntentTensor 生成 C-Expression） | ✓ | `src/clanguage/generator.ts` |
| 双向映射类型（WorldToCMapping / CToWorldMapping） | △ 仅类型 | `src/clanguage/types.ts:76-88` |

### 1.2 缺失（核心问题）

| 缺失 | 后果 |
|---|---|
| 不持久化（不在 World Graph 里） | 一切 C-Expression 都是临时计算，无法引用、无法复用 |
| 不参与归约（Behavior 不输出 C-Expression） | LLM 归约的稳定输出空间没用上 |
| 不参与意图（IntentTensor 不带 C-Summary） | 人审看 7 维数字，看不到符号 |
| 不参与推理（Reasoning 不输出 C-Graph） | 涌现建议只有自然语言 + JSON，没有结构化符号 |
| 不参与跨世界（cross_ref.loss 不用 C-Language） | Lotman 翻译损失无标准表达 |
| 双向映射只有类型声明，无注册表 | mapToWorldModel 是 hardcoded switch |

---

## 2. C-Language 极其重要 · 五个论证

### 2.1 它是 Saussure 意义上的 langue

C-Language 19 符号是**约定符号系统**——所有用户、agent、LLM 共享的有限差异性网络。这正是 Saussure 的 langue（语言系统）的工程实例化。

世界模型已有 parole（具体的节点 / 边 / 事件），但缺乏 langue（共享的约定符号系统）。**C-Language 填补这个缺口**。

### 2.2 它是天眼六层的统一表达

| 天眼层 | C-Language 中对应 |
|---|---|
| Layer 1 符号本体 | 19 符号本身就是符号本体的工程实例 |
| Layer 2 边界翻译 | C-Expression 作为跨域统一表达 |
| Layer 3 观察 | ⟐（清空看见的偏见）/ 〔〕（observation frame） |
| Layer 4A 征兆 | ⥴（因源征兆）/ ✦（条件触发）/ ⥵（果落征兆） |
| Layer 4B 时间 | ⟡（生成）→ ⚓（稳定）→ ⟲（衰老循环）→ ↺（复活闭环） |
| Layer 5 因果 | ⥴ ⥵ ✦ ⤱ ⟲ 五个系统级指带正是因果论的核心算子 |
| Layer 6 行动 | 〽️（意图锚定）/ ◎（枢纽决策）/ ↟（决断跳跃） |

**19 个符号几乎覆盖天眼六层每一层的核心算子**——这不是巧合，是 C-Language 在设计之初就是按"认知元过程"组织的。

### 2.3 它是 LLM 输出的稳定空间

deepseek 在审 evolution v0.3 时质疑：LLM 自由 JSON 输出不稳定。C-Language **19 符号组合**是天然的有限输出空间——LLM 用 C-Expression 输出比自由 JSON 稳定 10×。

### 2.4 它是人审的可读语言

7 维浮点向量人看不懂；19 符号 + 中文释义人能秒懂。意图、推理、征兆都用 C-Language 表达后，人审接口的认知负荷大幅下降。

### 2.5 它是跨世界翻译的天然媒介

Lotman 符号圈：跨边界翻译总有损失。C-Language 给"损失"以**有限符号词典**——`loss_descriptor` 不再是任意字符串，而是 19 符号组合。

---

## 3. C-Language 七项升级（C-1 ~ C-7）

### C-1 · SymbolNode 一等公民（★ P0 · 起点）

**目标**：19 符号注册为 World Graph 的 SymbolNode 节点，可 lookup / 引用。

**改动**：
1. `nodes.ts:7` NodeType 联合加 `"symbol"`
2. 新增 `SymbolNode` 接口
3. 启动时 seed 19 符号
4. MCP 工具：`lookup_symbol(surface)` / `list_symbols(class)`

**新增字段**（关键）：
```typescript
interface SymbolNode extends NodeCore {
  type: "symbol";
  symbol_form: 'c_language';
  surface: CSymbol;                  // ⟐ / ⟡ / ≈◇ / ...
  paradigmatic_class: 'generation_factor' | 'directive_base' | 'directive_plus';
  stipulated_semantics: string;      // 来自 factorSemantics / directiveSemantics
  human_readable_name: string;       // "澈" / "形" / "流" / ...
}
```

**与现有代码集成**：
- `clanguage/interpreter.ts:18-41` 的 `factorSemantics` / `directiveSemantics` 作为 seed 数据源
- `withNodeCoreDefaults` 自动填充

### C-2 · CExpression 节点化（P1）

**目标**：CExpression 作为可持久化的 Artifact 子类型——agent / 用户可创建表达式节点，被引用、被搜索。

**改动**：
- `ArtifactNode.artifact_type` 加 `'c_expression'` 选项
- ArtifactNode 的 `content_ref` 指向 `CExpression` 序列化
- 新 API：`add_c_expression(symbols, structure)` / `get_c_expression(id)`

**用例**：
```typescript
// agent 创建一个 C-Expression
add_c_expression({
  symbols: ['⟐', '⟡', '⊶⊷'],   // 澈 → 形 → 联
  structure: 'linear',
  metadata: { intent: '探索新结构' }
});
// 返回 ArtifactNode id，可被其他节点引用
```

### C-3 · C-Annotation 边（★ P0 · 与 C-1 同期）

**目标**：任意节点可被 C-Symbol 或 CExpression 标注。

**改动**：
- `EdgeRelation` 加 `"c_annotated_as"`
- 该边 `sign_modes = ['symbol']`（与 sign_modes 多模态升级配合）
- 多重标注允许（一个节点多个 C-symbol 标注）

**用例**：
```typescript
// SEO 文章 Article-X 被标注为"流转"语义
add_edge({
  from: 'article-x',
  to: 'csymbol-≈◇',
  relation: 'c_annotated_as',
  sign_modes: ['symbol'],
  evidence: 'human_stipulated'
});
```

**重要性**：这是 C-Language 进入图的"挂载点"——任何节点都能挂上 C-Symbol 标签。

### C-4 · Behavior 归约输出 C-Expression（P1）

**目标**：BehaviorRecord 携带 C-Expression 字段——LLM 归约时同时输出 C-Expression。

**改动**：
- `BehaviorRecord` 加 `c_expression?: CExpression` 字段
- 现有 `CLanguageGenerator.fromBehaviorRecord` 在归约后**自动调用**
- LLM Reducer 的 prompt 加 instruction："同时输出 C-Expression"

**对低置信度归约的特殊价值**（关键）：

当前 `confidence < 0.7` 直接 degrade 到 `remember`——含义被吞掉。

升级后：
```
低置信度归约 →
  既保留 BehaviorRecord（可能不准）
  也保留 C-Expression（更稳定的元语义表达）
  → 后续可由人审 / 规则 / 其他 agent 重新解读
```

**这是 v0.3 evolution UPGRADE-04B 的轻量版**——不强制 LLM 用 C-Language 做中间表示，但让 C-Expression 作为**辅助输出**与 BehaviorRecord 共存。

### C-5 · IntentTensor 输出 C-Summary（P1）

**目标**：每个 IntentTensor 自动配 c_summary（CExpression）。

**改动**：
- `IntentTensor` 加 `c_summary?: CExpression` 字段
- `IntentEngine.compute()` 末尾调用 `generator.fromIntentTensor()`
- API 输出 IntentTensor 时同时返回 c_summary

**用例**：
```
IntentTensor:
  stability: 0.7, exploration: 0.3, ...
  c_summary: ['〽️', '⚓', '⤳', '↺']
            意图 → 锚定 → 路径 → 闭环
```

人审看 c_summary 比看 7 维向量直观 10×。

### C-6 · Reasoning 输出 C-Graph（P2）

**目标**：emergence_suggestion / gap_detection 输出 CGraph。

**改动**：
- ReasoningReport 加 `c_graph?: CGraph` 字段
- `emergence_suggestion` LLM prompt 加 "用 19 符号 + 节点关系生成 CGraph"
- `gap_detection` 用 `⥴`（缺因源）/ `⥵`（缺果落）/ `〔〕`（缺容器）符号化表达缺口

**用例**：
```
gap_detection 输出：
  CGraph {
    nodes: [{symbol: '⥴', label: 'Article-X 缺前驱'}, {symbol: '⥵', label: 'Article-Y'}],
    edges: [{from: 'gap1', to: 'article-y', relation: 'cause'}]
  }
```

跨域可读，跨 agent 可读。

### C-7 · 跨世界翻译用 C-Language（P1）

**目标**：cross_ref / cross_depends 的翻译协议中，loss_descriptor 用 CExpression。

**改动**：
- `CrossWorldEdge.translation.loss_descriptor` 类型从 `string` 改为 `CExpression | string`
- 提供标准损失模式（CExpression 模板库）：
  - `['⟐']` 表示 "完全清空（opaque）"
  - `['⟡', '⤳']` 表示 "形成投影路径（projection）"
  - `['⊶⊷', '⥵']` 表示 "网络化但有损（lossy_map）"

**意义**：Lotman semiosphere 的"损失"从自由文本变成**有限符号集**——可被推理、可被搜索、可被聚类。

---

## 4. C-Language 与其他 8 个缺位的协同

### 4.1 9 个缺位的优先级矩阵（C-Language 中心化版）

| # | 缺位 | C-Language 关系 | 优先级 |
|---|---|---|---|
| 1 | **C-Language 孤岛** | 自身（C-1 ~ C-7） | **P0 最优先** |
| 2 | 节点能指坍缩到所指 | C-1 / C-3（标注=独立的能指） | P1 |
| 3 | schema 一锅煮 | 独立（Hjelmslev 双层） | P1 |
| 4 | 9 类边全是 index | C-3 用 sign_modes=['symbol'] 拓展边的符号性 | P1 |
| 5 | 跨世界默默 swallow | C-7（loss_descriptor 用 CExpression） | P1 |
| 6 | 没 telemetry / trace | 独立（Observation Layer），未来 ObservationEvent 可被 C-Annotation | P2 |
| 7 | 没 Signal / Incident | 独立（征兆论），但 Signal 可输出 CExpression（C-4 衍生） | P2 |
| 8 | 没因果 / 反事实 | C-Language 五个系统指带（⥴⥵✦⤱⟲）正是因果算子 | P2 |
| 9 | 没注意力 / Salience | C-5 IntentTensor c_summary 是注意力的可读化 | P3 |

**关键洞察**：**C-Language 升级是其他 5 个升级的杠杆**——做完 C-1 ~ C-7，缺位 #2 / #4 / #5 / #8 / #9 都已部分缓解。

### 4.2 缺位补全的逻辑顺序

```
基础（必先做）：
  C-1  SymbolNode 一等公民  ────┐
  C-3  C-Annotation 边         │  ──→  P0 同期
  A1   NodeType 扩 9 类        ─┘

骨干（C-Language 流通起来）：
  C-4  Behavior 输出 C-Expression
  C-5  Intent 输出 C-Summary
  C-7  跨世界翻译用 C-Language
  缺位 #3：Hjelmslev 双层 schema       ←  独立做
  缺位 #4：sign_modes 多模态边         ←  独立做（与 C-3 互补）

天眼接入（看见 + 看懂）：
  C-2  CExpression 节点化              ←  让 agent 创建表达式
  C-6  Reasoning 输出 C-Graph
  缺位 #2：Interpretant 链              ←  Layer 1 深化
  缺位 #5：CrossWorld 翻译协议（含 C-7）

天眼上层（暂缓）：
  缺位 #6：Observation Layer
  缺位 #7：Signal / Incident
  缺位 #8：因果 / 反事实
  缺位 #9：注意力 / Salience
```

---

## 5. 调整后的 Sprint 路线（替代原 §3）

### 5.1 总览（10 个 Sprint，骨干 + 天眼接入）

| Sprint | 内容 | C-Language 角色 | 工程量 |
|---|---|---|---|
| **A1** | NodeType 扩 9 类（含 symbol / concept） | C-Language 的容器 | 小 |
| **A2** ★ 升级 | **C-1 SymbolNode 一等公民 + 19 符号 seed** | **核心** | 小-中 |
| **A3** ★ 新增 | **C-3 C-Annotation 边 + EdgeRelation 扩展** | **核心** | 小-中 |
| **B1** | Hjelmslev 双层 schema 字段 | 独立 | 中 |
| **B2** | 单 domain 双读实验 | 独立 | 中 |
| **C1** | sign_modes 多模态边（含 symbol 类） | 与 C-3 互补 | 中 |
| **C2** | 跨世界翻译协议 + **C-7 loss 用 CExpression** | C-7 内嵌 | 中 |
| **C3** | cross_ref 历史数据迁移 | 数据迁移 | 小 |
| **D1** ★ 升级 | **C-4 Behavior 输出 C-Expression + C-5 Intent c_summary** | **关键流通** | 中 |
| **D2** | SkyEyeReport（含 C-Summary）+ MCP 工具（含 c_lookup_*） | 接入 | 中 |

### 5.2 替代原 Sprint 顺序的关键变化

| 原顺序 | 调整 | 原因 |
|---|---|---|
| A2 仅 seed | **A2 升级为 C-1 完整版** | C-Language 是核心 |
| - | **A3 新 Sprint：C-3 C-Annotation 边** | C-Language 进入图必经 |
| C2 仅翻译协议 | **C2 + C-7 内嵌**（loss 用 CExpression） | C-Language 与 Lotman 整合 |
| D1 仅 SkyEyeReport | **D1 改为 C-4 + C-5 双任务** | Behavior + Intent 流通是骨干 |
| D2 仅 MCP 工具 | **D2 加 SkyEyeReport + c_summary 字段 + c_lookup_* 工具** | 收口 |

### 5.3 留给阶段 3-4 的 C-Language 升级

- **C-2** CExpression 节点化（P1，但可与 D1 同期或推迟）
- **C-6** Reasoning 输出 C-Graph（P2，依赖 emergence_suggestion 升级）

---

## 6. 验收标准（C-Language 专项追加）

承接 `skyeye_phase1_dev_workflow.md` 的 4 层验收，**C-Language 专项**追加：

### 6.1 C-1 验收（A2 完成）

- [ ] 19 个 SymbolNode 启动后自动 seed 完成（lookup 19/19）
- [ ] `lookup_symbol(surface)` MCP 工具返回正确节点
- [ ] paradigmatic_class 字段正确（generation_factor 6 / directive_base 6 / directive_plus 7）
- [ ] human_readable_name 中文释义齐（澈 / 形 / 流 / 深 / 跃 / 联 等）

### 6.2 C-3 验收（A3 完成）

- [ ] EdgeRelation 加 `c_annotated_as`
- [ ] 现有节点可被 C-symbol 标注（API 测试）
- [ ] 多重标注允许（一节点 N 个 c_annotated_as 边）
- [ ] sign_modes 字段在 c_annotated_as 边上必有 `'symbol'`

### 6.3 C-4 验收（D1 完成）

- [ ] BehaviorRecord 在 LLM 归约后**自动**带 c_expression 字段
- [ ] 低置信度归约（< 0.7）保留 c_expression 不被吞
- [ ] `CLanguageGenerator.fromBehaviorRecord` 100% 成功率

### 6.4 C-5 验收（D1 完成）

- [ ] IntentTensor 在每次计算后带 c_summary
- [ ] 主导维度 ≥ 0.6 时输出符号
- [ ] API `get_intent` 返回 c_summary 字段

### 6.5 C-7 验收（C2 完成）

- [ ] CrossWorldEdge.translation.loss_descriptor 类型支持 CExpression
- [ ] 提供 5 个标准模板（opaque / projection / lossy_map / isomorphic / alias）
- [ ] 验证：lossy_map 边的 loss_descriptor 是 CExpression（非自由字符串）

### 6.6 系统级验收（阶段 2 末）

- [ ] 端到端：一个 ExecutionEvent → 归约 → BehaviorRecord 带 c_expression → 写入 Object → IntentTensor 带 c_summary → 全链路 c_expression 不丢
- [ ] 跨世界：一个 cross_ref 创建时强制要求 CExpression loss
- [ ] 人审接口：CLI / Dashboard 显示节点的 C-Annotation 标签
- [ ] LLM 调用：Behavior Reducer prompt 包含 C-Language symbol 表

---

## 7. C-Language 在天眼六层的完整覆盖（新增章节）

### 7.1 六层 × 19 符号矩阵

| 天眼层 | 主导 C-Symbol | 工程接入点 |
|---|---|---|
| **Layer 1 符号本体** | 19 符号自身 | C-1 SymbolNode |
| **Layer 2 边界翻译** | ⟐（清空进入新世界） | C-7 跨世界 loss |
| **Layer 3 观察** | 〔〕（observation frame）/ ⟐（清空偏见） | 未来 ObservationEvent.frame 用 C-Symbol |
| **Layer 4A 征兆** | ⥴（因源征兆）/ ✦（条件）/ ⥵（果落） | 未来 Signal.c_marker |
| **Layer 4B 时间** | ⟡→⚓→⟲→↺（生成→稳定→衰老→复活） | lifecycle_stage 转换的 C-Expression 链 |
| **Layer 5 因果** | ⥴ ⥵ ✦ ⤱ ⟲（5 个系统指带） | CausalEdge.mechanism 用 C-Symbol |
| **Layer 6 行动** | 〽️（意图）/ ◎（决策）/ ↟（跳跃） | C-5 Intent c_summary |

### 7.2 C-Language 是六层的"普通话"

每层都有自己的概念词汇（Layer 3 用 trace / Layer 4 用 signal / Layer 5 用 cause），**C-Language 提供跨层统一表达**：

```
ObservationEvent (Layer 3)
    └─[c_annotated]─→ ⟐  （清空旧框架）

Signal (Layer 4A)
    └─[c_annotated]─→ ⥴  （因源征兆）

CausalEdge (Layer 5)
    └─[c_annotated]─→ ✦  （触发条件）

IntentTensor (Layer 6)
    └─ c_summary ─→ 〽️ ⚓ ⤳ ↺
```

**这意味着天眼六层的所有数据都可以被同一套符号表达**——这是 19 符号"极其重要"的真正原因。

---

## 8. 与 3 份理论文档的关系（更新）

| 理论文档 | 与 C-Language 的关系 |
|---|---|
| `semiotic_theory_upgrade.md` v0.3 | UPGRADE-04A 升级版 = 本文档 C-1（SymbolNode 一等）；UPGRADE-04B（中间表示）轻量版 = 本文档 C-4 |
| `skyeye_epistemology.md` v0.1 | C-Language 是六层的统一元语言（§7 新章节论证） |
| `skyeye_evolution.md` v0.3 | C-Annotation 边 = 工程化的"语义标注层"，sign_modes ['symbol'] 维度 |

**用户洞察的理论根**：C-Language **不只是符号学 Layer 1 的实例**，它跨越天眼六层——这超出了原 v0.3 文档的覆盖。如有时间应考虑写**符号学 v0.4**或**认识论 v0.2**专门讨论"统一元语言"问题。

---

## 9. 风险与对策（C-Language 专项）

| 风险 | 影响 | 对策 |
|---|---|---|
| 19 符号扩展难（如未来需要新符号） | 系统受限 | C-Language 设计本身允许扩展（langue 演化），但每次扩展需评审；阶段 1+2 锁定 19 |
| LLM 输出 C-Expression 不稳定 | C-4 失败 | 阶段 1 先用 generator.fromBehaviorRecord（确定性）；LLM 输出仅 hint，不替代 generator |
| 多人对同一符号语义理解不同 | 标注混乱 | stipulated_semantics 字段强制中文释义；MCP 工具暴露符号词典 |
| C-Annotation 边数量爆炸 | DB 压力 | 标注是可选的（不强制），按需使用 |
| C-Language 进入归约后行为变化 | 回归风险 | C-4 设计为辅助输出（不替代 BehaviorRecord），通过 feature flag 渐进启用 |

---

## 10. 即将启动：A2 Sprint（C-1 SymbolNode 一等公民）

A2 是**真正的起点**——A1 仅扩 NodeType 联合（机械），A2 才让 C-Language 进入系统。

### 10.1 A2 的具体改动

```typescript
// src/object_layer/nodes.ts
interface SymbolNode extends NodeCore {
  type: "symbol";
  symbol_form: 'c_language' | 'unicode' | 'ascii_token';
  surface: string;                              // 实际字符
  paradigmatic_class: string;                   // 类别
  stipulated_semantics: string;                 // 约定语义（中文释义）
  human_readable_name: string;                  // 单字短名
}

// src/clanguage/seed.ts (新)
export async function seedCLanguageSymbols(graph: WorldGraph): Promise<void> {
  // 从 interpreter.ts 的 factorSemantics / directiveSemantics 提取
  for (const [surface, semantics] of Object.entries(FACTOR_SEMANTICS)) {
    await graph.addNode({
      type: 'symbol',
      symbol_form: 'c_language',
      surface,
      paradigmatic_class: 'generation_factor',
      stipulated_semantics: semantics,
      human_readable_name: extractName(semantics),
    });
  }
  // ... directive_base + directive_plus
}

// src/main.ts 启动时调用 seed
```

### 10.2 A2 验收

- 启动后 `lookup_symbol('⟐')` 返回 SymbolNode
- 启动后总共 19 个 SymbolNode 存在
- 现有测试 + A2 新测试全过

### 10.3 A2 估算

`src/clanguage/types.ts` + `src/clanguage/interpreter.ts` 已有所有 seed 数据 → A2 主要工作是 SymbolNode interface 定义 + seed 脚本 + 测试，约 100-150 行改动 + 50 行测试 + 启动 hook。一天可完成。

---

## 11. 路线决策：用户确认点

**关键决策**（v0.1 草案，等待用户确认）：

1. ✓ **C-Language 升级是 P0 最优先**（已确认：用户原话"极其重要"）
2. **Sprint 顺序调整**：A1 → A2(C-1) → A3(C-3) → B1 → B2 → C1 → C2(含 C-7) → C3 → D1(C-4+C-5) → D2 ✓
3. **C-2 CExpression 节点化**：放阶段 2 末（D2 后）还是阶段 3？建议**放阶段 2 末**——agent 创建表达式是 C-Language 流通的最后一环
4. **C-6 Reasoning 输出 C-Graph**：放阶段 3（依赖 reasoning 升级）

---

## 12. 总结

### 核心洞察

> **C-Language 不是孤岛要变成大陆，是大陆本身一直缺一种通用语**。

世界模型已有 5 层架构、9 类边、4 类节点、6 类行为、7 维意图——这是 parole（具体表达）。它一直缺的是 langue（约定符号系统）。19 符号正是这 langue。

补 C-Language ≠ 加新功能；**补 C-Language = 让世界模型获得它本应有的元语言**。

### 一句话路线

> **A1 扩容器 → A2 让 C-Symbol 进图 → A3 让节点可被 C-标注 → 然后所有缺位都有了通用表达**。

### 下一步

立即启动 **Sprint A1**（NodeType 扩 9 类）—— 这是 A2 的前置。

A1 完成后立即启动 **Sprint A2（C-1 SymbolNode 一等公民）**——**真正的起点**。

---

> **本文档定位**：补缺总规划，C-Language 中心化。完整覆盖原 9 个缺位 + 7 项 C-Language 升级。后续每个 Sprint 应有独立 design doc。
