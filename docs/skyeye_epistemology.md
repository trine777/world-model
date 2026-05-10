# 世界模型 · 天眼认识论（v0.1）

> **副标题**：符号学 + 观察论 + 征兆论 + 时间论 + 因果论 + 行动论
> **状态**：理论顶层文档 v0.1 · 待 deepseek-v4-pro 审核
> **作者**：trine777 / Claude (Opus 4.7)
> **日期**：2026-05-10
> **范围**：World Kernel 升级为天眼所需的**完整认识论**框架
> **关联子文档**：
> - `docs/semiotic_theory_upgrade.md` v0.3 → 本文 Layer 1-2 详细规范
> - `docs/skyeye_evolution.md` v0.3 → 本文的工程蓝图（GO 92/100）

---

## 0. 摘要 (TL;DR)

当前 v0.3 符号学理论可以解释**世界模型如何意指**，但还不足以支撑**天眼如何看见**。

它现在是一套不错的 **语义本体理论**，不是完整的 **观测认识论**。

天眼需要回答 **5 个不同问题**，每个问题对应一个理论支柱：

| 问题 | 理论支柱 | 已有 / 缺失 |
|---|---|---|
| 这是什么意思？ | 符号学 | ✓（v0.3 已成熟） |
| 我看见了什么？什么没看见？ | **观察论** | ✗ 缺位 |
| 哪些符号是征兆？ | **征兆论** | ✗ 缺位 |
| 意义如何随时间演化？ | **时间论** | △（Barthes 附属项，未升为核心） |
| 一个原因如何传播为后果？ | **因果论** | ✗ 缺位 |
| 在所有信号中如何分配注意力？ | 行动论 | △（SkyEye evolution 已有工程，缺理论根） |

升级方向：从单一**符号学升级理论**重定位为 **天眼认识论**——**6 层结构**：

```
Layer 6 · 行动判断（Practical Judgment）              ← 实践论
Layer 5 · 因果与预警（Causal Semiotics）               ← 因果论
Layer 4 · 征兆与时间（Symptomatology + Temporal）      ← 征兆论 + 时间论
Layer 3 · 观察认识论（Observation Epistemology）       ← 观察论
Layer 2 · 世界边界与翻译（World Boundary）             ← 边界论
Layer 1 · 符号本体论（Symbolic Ontology）              ← 本体论 (符号学)
```

**符号学不被推翻，被重新定位为 Layer 1-2 的底座**。新增 Layer 3-5 三个理论支柱填补观察 / 征兆 / 因果三个缺位；Layer 6 给行动论补理论根。

---

## 1. 为什么单纯符号学不够（核心论证）

### 1.1 符号学能回答什么

| 问题 | 回答 |
|---|---|
| 一个节点是什么符号？ | Peirce 三元组（representamen / object / interpretant） |
| 一个结构如何分表达 / 内容？ | Hjelmslev 双层 |
| 一个边如何承载相似 / 指向 / 约定？ | Peirce icon / index / symbol |
| 一个世界和另一个世界如何翻译？ | Lotman 符号圈 |
| 一个概念如何由差异产生意义？ | Saussure 差异性 |
| 一个解释何时越界？ | Eco 语义场 |
| 一个节点如何成为范例 / 反例 / 经典？ | Barthes 工程化简化（修辞角色） |

这些足以支撑**世界模型从数据图升级为意义图**。

### 1.2 符号学不答的三类问题

**1. "什么算被看见？"**

符号学讨论"符号如何意指"，但天眼首先要回答"什么算被看见"。

- 符号学假设符号已经在那里——但事件本身是被采样、抽取、定义出来的
- 没有观察论，系统只能解释已有节点，**不能定义视野**
- 需要：观察者 / 被观察对象 / 观测介质 / 观测误差 / 观测盲区 / 观测粒度

**2. "哪些符号是征兆？"**

天眼看的不是静态意义，而是**征兆**——早期信号、漂移、趋势、异常、将成未成之事。

- 符号学的 Peirce interpretant chain 有时间顺序，但还**不是征兆理论**
- 需要把 index 从"指向关系"提升为"症候 / 迹象 / 预兆"理论
- 预警来自征兆，不来自完整事实

**3. "一个原因如何传播为后果？"**

天眼不能只说"这两个东西相关"或"语义越界"，它要说"**这可能导致什么**"。

- 符号学本身不提供足够的因果推理框架
- Peirce abduction 是从结果到假说，但不是**因果传播**
- 需要：因果图 / 反事实 / 风险传播 / 影响半径

### 1.3 三个缺位是认识论缺口，不是工程缺口

这三个问题的缺失**不能靠多写几行 TypeScript 解决**——它们是天眼认识论的**理论根**问题。如果不在理论层面给出答案，工程上就只能靠 ad-hoc 规则与启发式拼凑，最终系统的"为什么这么判断"将无法追溯。

---

## 2. 六层认识论架构

### 2.1 总图

```
┌────────────────────────────────────────────────────────────────┐
│ Layer 6 · 行动判断（Practical Judgment）                       │
│   Simon / Kahneman / Gigerenzer / Kierkegaard                  │
│   核心问题：如何在无限信号中分配有限注意力？                    │
└────────────────────────┬───────────────────────────────────────┘
                         ▲ 决策边界 / 升级阈值
┌────────────────────────┴───────────────────────────────────────┐
│ Layer 5 · 因果与预警（Causal Semiotics）                       │
│   Hume / Pearl / Lewis / Mackie / Salmon                       │
│   核心问题：一个符号如何指示原因 / 预示后果？                   │
└────────────────────────┬───────────────────────────────────────┘
                         ▲ 因果链 / 反事实
┌────────────────────────┴───────────────────────────────────────┐
│ Layer 4 · 征兆与时间（Symptomatology + Temporal Semiosis）     │
│   4A 征兆论：Hippocrates / Ginzburg / Peirce abduction / Sebeok│
│   4B 时间论：Bergson / Husserl / Heidegger / Bakhtin           │
│   核心问题：哪些符号是征兆？意义如何随时间演化？                │
└────────────────────────┬───────────────────────────────────────┘
                         ▲ 征兆 + 演化
┌────────────────────────┴───────────────────────────────────────┐
│ Layer 3 · 观察认识论（Observation Epistemology）               │
│   Heisenberg / Bohr / Hoffman / Maturana-Varela / Luhmann      │
│   核心问题：观察者如何介入被观察？什么算被看见？                │
└────────────────────────┬───────────────────────────────────────┘
                         ▲ 视野 / 盲区 / 噪声
┌────────────────────────┴───────────────────────────────────────┐
│ Layer 2 · 世界边界与翻译（World Boundary & Translation）       │
│   Lotman / Saussure differential                                │
│   核心问题：意义如何跨边界传递？跨界损失什么？                  │
└────────────────────────┬───────────────────────────────────────┘
                         ▲ 边界 / 翻译协议
┌────────────────────────┴───────────────────────────────────────┐
│ Layer 1 · 符号本体论（Symbolic Ontology）                      │
│   Saussure / Peirce / Hjelmslev / Eco                          │
│   核心问题：什么是符号？什么算同义？                            │
└────────────────────────────────────────────────────────────────┘
```

### 2.2 自下而上 vs 自上而下

每层既被下层支撑（自下而上），又被上层规范（自上而下）：

| 关系 | 例子 |
|---|---|
| 自下而上 | 符号本体（L1）支撑观察（L3）：观察事件本身是符号 |
| 自上而下 | 行动（L6）规范观察（L3）：当前任务决定看哪里 |
| 跨层闭环 | 行动（L6）→ 新观察（L3）→ 新征兆（L4）→ 新因果（L5）→ 新行动（L6） |

### 2.3 与 Peirce 三元的横向映射

Peirce 三元（representamen / object / interpretant）在六层认识论中并不限于 Layer 1，而是**贯穿全部 6 层**：

| Layer | representamen | object | interpretant |
|---|---|---|---|
| 1 符号本体 | 节点 / 边 | 业务概念 | description / status |
| 2 边界翻译 | cross_ref | 跨域所指 | translation protocol |
| 3 观察 | ObservationEvent | 被观察的"那件事" | observer 的 frame |
| 4A 征兆 | Signal | 隐藏事实（疾病 / 故障 / 漂移） | 症候解读 |
| 4B 时间 | lifecycle_stage 转换 | 节点演化 | 阶段诠释 |
| 5 因果 | CausalEdge | 真实因果机制 | 归因解释 |
| 6 行动 | Salience score | 价值判断 | 优先级解读 |

**这是 Peirce 三元的完整工程化展开**：每层都涉及"载体—对象—解释"的三元结构，符号学不止是"Layer 1 的事"。

---

## 3. Layer 1 · 符号本体论（保留）

### 3.1 主要理论家

| 理论家 | 核心贡献 | 关键概念 |
|---|---|---|
| Saussure | 二元符号 + 差异性 | 能指 / 所指；语言系统中只有差异 |
| Peirce | 三元符号 + 三类符号 | representamen / object / interpretant；icon / index / symbol；abduction |
| Hjelmslev | 表达层 / 内容层；形式 / 实质 | 四象限本体论 |
| Eco | 语义场；过度解释 | semantic field 的合法边界 |

### 3.2 核心问题

- 什么是符号？
- 什么算同义？
- 意义如何被建构、解释、流通？

### 3.3 与 SkyEye 工程蓝图的对应

→ 详细规范见 `docs/semiotic_theory_upgrade.md` v0.3 的 UPGRADE-01 / 02 / 03 / 04A / 09。

工程实例化：6 类节点（structure / flow / artifact / intent_snapshot / concept / symbol）+ 多模态边 + Interpretant 链 + 双层 schema。

---

## 4. Layer 2 · 世界边界与翻译

### 4.1 主要理论家

| 理论家 | 核心贡献 |
|---|---|
| Lotman | 符号圈（semiosphere）；边界翻译总是有损 |
| Saussure | 差异性网络（synonym / antonym / contrast / paradigmatic） |

### 4.2 核心问题

- 意义如何跨边界传递？
- 跨界损失了什么？
- 同一所指在不同世界如何被仿造？

### 4.3 与符号学 v0.3 对应

→ UPGRADE-05（CrossWorldEdge 翻译协议）+ UPGRADE-09（差异性边）。

---

## 5. Layer 3 · 观察认识论 ★ 新增

### 5.1 哲学根：观察的非透明性

#### Heisenberg 测不准原理

经典物理假设观察是透明的——观察者站在被观察对象之外，不影响它。Heisenberg 第一次让物理学承认：**观察行为本身改变了被观察的状态**。

→ 工程映射：每个 ObservationEvent 都改变系统状态（至少改变了"它被观察过"这件事）；trace 采样本身消耗 CPU、影响 latency 分布。

#### Bohr 互补性

同一现象有不同观测面（粒子 / 波动），不能同时用同一仪器抓住所有面。

→ 工程映射：metric / log / trace 三柱是互补观测面；指标揭示总量但隐藏个例，trace 揭示路径但隐藏聚合。

#### Donald Hoffman 界面理论（Interface Theory of Perception）

感知不是真相，是**有用的界面**。生物演化偏好"有助于生存的认知界面"，不是"接近真理的界面"。

→ 工程映射：天眼的 ObservationFrame 不是为了"看见真相"，是为了"看见对决策有用的"。

#### Maturana-Varela 自创生（autopoiesis）

观察者从系统中**浮现**——观察者不是站在系统外的上帝视角，自己就是系统的一部分。

→ 工程映射：天眼自身的运行也产生 ObservationEvent；系统观察自己。

#### Luhmann 系统理论

观察就是**分辨**——画一条边，把世界分为"this side / other side"。每个观察都是带框的。

→ 工程映射：每个 ObservationEvent 必带 ObservationFrame（domain / world_id / observer_id / scope）。

### 5.2 五个核心概念

| 概念 | 含义 | 工程对应 |
|---|---|---|
| **observer** | 谁在看 | observer_id（agent / system component / human） |
| **observation frame** | 看的视角 | domain / world_id / scope / time window |
| **blind spot** | 看不见的区域 | 未被观察 / 被显式忽略 / 在 frame 之外 |
| **resolution** | 分辨率 | sampling rate / aggregation level |
| **noise** | 干扰信号 | 与目标信号无关的混入 |
| **confidence** | 观察可信度 | source 可信度 + frame 完整度 + sampling 完整度 |
| **observer interference** | 观察改变被观察 | 观察成本（CPU / latency / 概率扰动） |

### 5.3 ObservationFrame 一等地位

观察论的工程化必然要求：**ObservationFrame 是一等对象**，与 ObservationEvent 同等地位。

```
传统观点：观察 = 数据点（一等对象是数据点）
天眼观点：观察 = 数据点 + 视角（一等对象是 (data, frame) 对）
```

没有 frame 的数据点是**非透明的**——你不知道它是怎么来的、看了哪里、漏了哪里。

### 5.4 盲区可见化（理论必要性）

观察论的关键洞见：**盲区必须被显式表达**——否则系统会以为"没看见 = 不存在"。

工程含义：
- 每个 ObservationFrame 必须声明它**不**覆盖什么
- 每个查询必须能区分"未发生" vs "未观察"
- 每个 metric 必须配套 coverage_percentage

### 5.5 与符号学的整合

观察论与符号学的对接点：**Peirce interpretant 是观察者的解释**。

- Peirce interpretant 已经隐含了观察者，但符号学传统不强调这一点
- 加上观察论后，每个 interpretant 必须配 observer + frame
- 这让"同一符号在不同观察者眼中不同义"成为一等表达

### 5.6 与 SkyEye evolution 的对应

→ Observation Layer + ObservationEvent + TraceSpan + sampling policy + ObservationFrame（v0.3 evolution 缺这个一等对象，应补充）。

---

## 6. Layer 4 · 征兆与时间 ★ 新增

### 6.1 4A 征兆论（Semiotic Symptomatology）

#### 哲学根：医学的征兆传统

##### Hippocratic medicine 医学征兆

希波克拉底医学的核心方法：医生**观察症状**（symptoms）来推断隐藏的疾病。征兆不是疾病本身，是疾病的可见痕迹。

- 症状 ≠ 疾病
- 征兆需要被**阅读**（不是被直接感知）
- 不同症状可能指向同一疾病（degenerate signs）
- 同一症状可能指向不同疾病（ambiguous signs）

→ 工程映射：Signal 不是 Incident；Signal 是 Incident 的可见痕迹，需要被阅读。

##### Carlo Ginzburg 的征候范式（evidential paradigm）

历史学家 Ginzburg 在《Clues, Myths, and the Historical Method》中指出：**整个现代知识中有一条隐藏的"征候范式"**——猎人读足迹、福尔摩斯破案、弗洛伊德解梦、艺术鉴定家辨真伪，都是从**碎片、痕迹、反常**推断**隐藏整体**。

征候范式的三个特征：
1. 关注**反常**而非平均
2. 从**痕迹**推断**生成它的过程**
3. 个体化、不可重复、依赖经验直觉

→ 工程映射：天眼不是统计学家，是侦探。从异常 trace 推断隐藏故障。

##### Peirce abduction（溯因推理）

Peirce 的三种推理：
- **deduction**（演绎）：从规则到结论
- **induction**（归纳）：从样本到规律
- **abduction**（溯因）：从结果到最佳解释假说

abduction 是侦探推理的形式化——征兆论的认识论形式。

→ 工程映射：Hypothesis 是 abduction 的结果。`Hypothesis.causal_claim` 就是"对观察到的征兆的最佳解释假说"。

##### Sebeok 生物符号学

Thomas Sebeok 把符号学扩展到所有生命体——所有有机体都在做"征兆解释"，从蚁群到细胞通讯。

→ 工程映射：天眼是有机体——它持续从征兆推断系统状态。

#### Peirce 的 index 升级

经典符号学：index = 指向（烟指代火）。

天眼升级：**index 是征兆的最一般形式**，进一步细分：

| 子类型 | 含义 | 例子 |
|---|---|---|
| **trace** | 已发生事件留下的痕迹 | log entry / span / commit |
| **symptom** | 隐藏状态的可见表现 | 高 latency 是高负载的 symptom |
| **signal** | 显著事件 | 异常被抽出后变 Signal |
| **omen**（兆） | 未来事件的预兆 | error rate 上升 5min → outage 兆 |
| **anomaly** | 偏离基线的事件 | z-score > 3 |

这五种**都是 Peirce 的 index**，但承担不同认识论角色。

#### 征兆的可读性

Hippocrates 强调：**征兆不会自动告诉你它意味着什么**——征兆需要被**训练有素的眼睛**阅读。

→ 工程含义：天眼的"训练有素的眼睛"由三部分组成：
1. **规则库**（Hippocrates 的医学知识）
2. **历史 baseline**（Ginzburg 的反常对照）
3. **LLM**（Peirce abduction 的可计算近似）

### 6.2 4B 时间符号过程（Temporal Semiosis）

#### 哲学根：时间不是空间化的点序列

##### Bergson durée（绵延）

Bergson 反对把时间当作"一连串瞬时点"——时间是**绵延（durée）**，是质的连续，不是量的累积。

→ 工程映射：interpretant chain 不是离散事件序列，是连续的语义流；EventLog 的"时间"不只是时间戳。

##### Husserl 内时间意识：retention-protention

Husserl 现象学的核心洞见：**当下意识 = retention（刚过去的滞留）+ primal impression（当下印象）+ protention（即将到来的预期）**。

意识从来不是孤立的当下——它总是带着**过去的尾巴**与**未来的探针**。

→ 工程映射：每个 ObservationEvent 的解读必须考虑：
- 之前几秒的相关 events（retention）
- 期待之后会发生什么（protention）
- 单点观察永远不够

##### Heidegger 时间性（Zeitlichkeit）

Heidegger《存在与时间》：存在的根本结构是**时间性**——曾在（gewesen）+ 将在（zukunft）+ 当下（gegenwart）的统一。

存在不是"在时间中存在"，存在**就是时间性的展开**。

→ 工程映射：节点不是"有创建时间的对象"，节点的存在方式**就是它的生命周期**。lifecycle_stage 不是附属属性，是节点本体论的核心。

##### Bakhtin chronotope（时空体）

Bakhtin 文学理论的核心：每个文体都有**特定的时空体**——时间与空间不可分离地组织意义。

→ 工程映射：每个 domain 有自己的时空体；SEO domain 的"漂移"以周为单位，监控 domain 的"漂移"以秒为单位。

#### 意义的四种存在状态

把 Bergson + Husserl + Heidegger + Bakhtin 综合，意义有四种存在状态：

| 状态 | 哲学根 | 工程对应（lifecycle_stage） |
|---|---|---|
| **生成**（emerging） | Bergson 的创造性绵延 | genesis / establishing |
| **稳定**（stable） | Husserl 的 fully constituted meaning | canonical / mature |
| **腐烂**（decaying） | Heidegger 的 verfallen（沉沦） | aging |
| **复活**（resurrected） | Bakhtin 的"对话性"重启 | resurrected |

这四态的转换是**时间符号过程**的核心——从 v0.3 符号学的 UPGRADE-08 看，lifecycle_stage 7 阶段已经覆盖了这四态，但**没有理论根**。Layer 4B 给它理论根。

#### 时间论的关键洞见：意义会"腐烂"

工程系统通常假设"数据是中立的"——存了就是存了，没有时间性。

但天眼必须接受：**意义会腐烂**。

- 一个一年前的 canonical 节点今天可能 outdated
- 一个 stale 假说继续指导决策会引发系统性偏差
- 一个被 archive 的征兆模式可能因新的世界状况复活

→ 工程含义：时间不只是 TTL，时间是**意义重新评价的轴**。

### 6.3 与符号学的整合

时间论与符号学（特别是 UPGRADE-08 lifecycle_stage）的关系：

- v0.3 符号学：lifecycle_stage 是 Barthes 修辞角色的附属
- 天眼认识论：lifecycle_stage **升级为 Layer 4B 的理论核心**——它是时间符号过程的工程实例化

征兆论与符号学（特别是 UPGRADE-03 多模态边）的关系：

- v0.3 符号学：sign_modes 中 index 是 9 类边之一的归类
- 天眼认识论：index 被**展开为五种征兆类型**（trace / symptom / signal / omen / anomaly），每种是独立的认识论范畴

### 6.4 与 SkyEye evolution 的对应

- 4A 征兆论 → Signal（一等对象）+ Risk Engine（6 类风险检测）+ Hypothesis（abduction 的工程化）
- 4B 时间论 → Temporal Projection + lifecycle_stage（来自 UPGRADE-08）+ Interpretant chain 时序

---

## 7. Layer 5 · 因果与预警（Causal Semiotics）★ 新增

### 7.1 哲学根：因果的多重定义

#### Hume 因果三规则

David Hume 经典定义：因果由三个规则构成：
1. **常合**（constant conjunction）：A 之后总是 B
2. **时间次序**（temporal priority）：A 在 B 之前
3. **必然连接**（necessary connection）：A 与 B 之间有必然性

Hume 的怀疑：第三条**永远观察不到**——我们看到的只是 1 和 2。

→ 工程映射：天眼能观察到 1 和 2（trace 数据 + 时序），但不能观察到 3——3 必须用 Pearl do-calculus 或反事实推理来构造。

#### Pearl 因果阶梯（Causal Hierarchy）

Pearl 三层阶梯：
1. **Association**（关联，see）：P(Y|X)
2. **Intervention**（干预，do）：P(Y|do(X))
3. **Counterfactual**（反事实，imagine）：P(Y_x|X', Y')

每一层蕴含上一层（intervention 蕴含 association，counterfactual 蕴含 intervention），但反向不成立。

→ 工程映射：天眼现状只到 Layer 1（关联）；通过 trace + log 能到 Layer 2（干预，因为 trace 是真实发生的干预）；Layer 3（反事实）需要 CausalGraph + counterfactual 模拟（SE-06）。

#### Lewis 反事实的可能世界语义

David Lewis：反事实"如果不 X，则不 Y"对应于**可能世界中最相似的世界**——在那个最相似的、没有 X 的世界，Y 是否仍然发生？

→ 工程映射：do-simulation 是工程化的可能世界推演。

#### Mackie INUS 条件

复杂系统中的因果不是单原因 → 单结果，而是**INUS 条件**：

> An **I**nsufficient but **N**ecessary part of an **U**nnecessary but **S**ufficient condition

例：火灾的原因是"电路短路"——但短路不足以引起火灾（还需要可燃物、氧气等），且火灾不一定要短路（可以是别的）。短路是某个充分条件束的必要部分，那个充分条件束本身不是必然的。

→ 工程映射：很少有"单一根因"——天眼应给出 INUS 形式的根因（"X 是导致 Y 的某条充分路径中的必要环节"）。

#### Salmon 机制因果

Wesley Salmon：因果不是"规律性关联"，是**因果过程的机制传播**——能量与信息从原因传到结果。

→ 工程映射：CausalEdge 应该带 `mechanism` 字段（v0.3 SkyEye evolution 已有，但理论根来自 Salmon）。

### 7.2 六种因果关系（征兆论的工程展开）

把上述哲学家综合，因果不是一类关系，是**六类**：

| 关系 | 含义 | 例子 |
|---|---|---|
| **correlation** | 仅观察到关联（Pearl L1） | A 上升时 B 也上升，但谁是因不知 |
| **cause** | 真实因果（Pearl L2/L3） | A 真实导致 B（已被干预或反事实验证） |
| **condition** | 必要条件 | 没有 A，B 不能发生（INUS 中的 N） |
| **trigger** | 触发条件 | A 一旦发生，立即引发 B |
| **amplifier** | 放大器 | A 不是因，但放大某 B 的效应 |
| **inhibitor** | 抑制器 | A 不是因，但抑制某 B 的发生 |

这六类是**征兆论与因果论的接口**——每种 Signal 应该指明它对最终 Incident 是哪种关系。

### 7.3 风险传播：blast radius 的认识论根

`blast_radius` 不是一个工程指标，是一个**认识论假设**：

> 假设因果传播在调用图上是**保拓扑的**（topology-preserving）—— A 影响 B 当且仅当存在 A 到 B 的因果路径

这个假设**不一定成立**：
- 跨进程的隐性耦合（共享数据库）会绕过调用图
- 全局变量 / 单例会引入"无路径但有影响"
- 时序耦合（race condition）不在静态拓扑里

→ 工程含义：blast_radius 永远是**保守低估**——真实影响半径 ≥ 拓扑可达半径。这是天眼必须诚实承认的。

### 7.4 反事实与可能世界

天眼的最终认识论目标是 Pearl Layer 3 反事实：**"如果当时不修这个 gap，30 天后会怎样？"**

工程实现路径：
- 短期：observational counterfactual（拉历史相似情境）
- 中期：do-simulation on CausalGraph（v0.3 SkyEye SE-06）
- 长期：active counterfactual probing（反事实抽样，见 evolution v0.3 §7.3）

### 7.5 因果论与符号学的对接

因果论与符号学（特别是 UPGRADE-03 多模态边）的关系：

- v0.3 符号学：sign_modes 是边的符号性质（icon / index / symbol）
- 天眼认识论：**正交补充**因果维度——每条 CausalEdge 既有 sign_modes，又有 6 类因果关系（correlation / cause / ...）

两者**不重叠**——sign_modes 关心"是什么样的符号关系"，causal relation 关心"是什么样的因果关系"。

### 7.6 与 SkyEye evolution 的对应

→ Causal Engine + CausalGraph + Hypothesis（abduction）+ Counterfactual + Blast Radius + 6 类因果关系字段。

---

## 8. Layer 6 · 行动判断（Practical Judgment）

### 8.1 哲学根

| 理论家 | 贡献 | 关键概念 |
|---|---|---|
| Simon | 有限理性 | bounded rationality；satisficing（够用就好） |
| Kahneman | 双系统 | System 1（快、自动）vs System 2（慢、反思） |
| Gigerenzer | 启发式 | fast-and-frugal heuristics 在不确定下优于复杂模型 |
| Itti & Koch | 视觉注意力 | bottom-up（数据驱动）vs top-down（任务驱动）的合流 |
| Bordalo et al. | 经济学 salience | 显著性扭曲选择 |
| Kierkegaard | 决断时刻 | 在不确定中必须跳跃决断 |

### 8.2 核心问题

在无限信号中如何分配有限注意力？

—— 这不是工程问题，是**人类古老的认识论问题**。

### 8.3 双系统的工程对应

Kahneman System 1 vs System 2 在天眼中的对应：

| Kahneman | 天眼 | 例子 |
|---|---|---|
| System 1 | 自动 Salience 排序 | "这个 Incident 自动跑到队首" |
| System 2 | 反思性人审 | 用户点开 Incident 详情，主动调整权重 |

天眼的设计哲学：**系统给 System 1 的初判，留 System 2 的可反思接口**。

### 8.4 Bottom-up + Top-down 注意力合流

Itti & Koch 视觉注意力理论：
- bottom-up：数据驱动（突然出现的红色）
- top-down：任务驱动（找钥匙时关注金属反光）

两者合流为最终注意力分配。

→ 工程映射：Salience score 必须**同时反映**两类信号：
- bottom-up：novelty / magnitude / velocity（数据驱动）
- top-down：business_priority / current_intent_alignment（任务驱动）

### 8.5 决断的不可还原性

Kierkegaard 强调：**决断（决定）是不可还原的跳跃**——在不确定中你必须跳，没有完整信息能让你不跳。

→ 工程含义：天眼最终输出 Salience ranking，但 ranking 不替代决断——人或 agent 必须在 ranking 之上做出真正的决定。

天眼的承诺**不是消除不确定**，是**让不确定可见**：
- 每个 Salience 必带 confidence
- 每个 ranking 必带 explanation
- 每个不一致必被暴露（v0.3 evolution §7.1）

### 8.6 与 SkyEye evolution 的对应

→ Attention Layer + Salience Score（4 维 + 葫芦画瓢因果维度）+ IncidentQueue + Hypothesis + 人审接口。

---

## 9. 六层间的认识论闭环

### 9.1 闭环结构

```
        ┌──────── Layer 6: 行动 ────────┐
        │  决策 → 触发新观察请求         │
        ▼                                ▲
   Layer 3: 观察                        │
        │  捕捉事件                     │
        ▼                                │
   Layer 1+2: 符号化 + 翻译             │
        │  事件成为符号                  │
        ▼                                │
   Layer 4: 征兆 + 时间                 │
        │  符号被读为征兆，时序化       │
        ▼                                │
   Layer 5: 因果                       │
        │  征兆指向原因 / 后果           │
        └────────────► Layer 6 ─────────┘
```

每一轮：**行动 → 观察 → 符号化 → 征兆 → 因果 → 行动**。

### 9.2 与 6 步循环的对应

| 6 步循环 (SkyEye evolution) | 6 层认识论 (本文档) |
|---|---|
| ① 全域观测 | Layer 3 |
| ② 语义解释 | Layer 1 + 2 |
| ③ 时间演化 | Layer 4B |
| ④ 因果归因 | Layer 5 |
| ⑤ 风险预警 | Layer 4A + 5 |
| ⑥ 行动建议 | Layer 6 |

**两者不是同一物的两种描述**——6 步循环是**过程**，6 层是**深度结构**。一个事件经历 6 步循环时，每一步都触及 6 层中的多层。

### 9.3 闭环的关键性质

- **可降级**：高层失败回退到低层（Layer 5 因果不可信 → 仅做 Layer 4 征兆）
- **可分层验证**：每层有独立验证标准（Layer 3 验证视野完整 / Layer 5 验证因果可证伪）
- **跨层一致性**：高层不能矛盾低层（Layer 6 不能选择 Layer 3 没看见的事件）

---

## 10. 与现有文档的关系

### 10.1 三份文档的角色分工

| 文档 | 角色 | Layer 覆盖 | 状态 |
|---|---|---|---|
| **本文档** `skyeye_epistemology.md` v0.1 | **顶层认识论** | 全部 6 层 | 待审 |
| `semiotic_theory_upgrade.md` v0.3 | **Layer 1-2 详细规范** | 1, 2 | CONDITIONAL_GO 82 |
| `skyeye_evolution.md` v0.3 | **工程蓝图** | 全部 6 层的工程实例化 | GO 92 |

### 10.2 文档间的导航

| 你想了解 | 看哪份 |
|---|---|
| 天眼背后的认识论根据 | 本文档 |
| 符号学如何具体落地（节点 / 边 / Interpretant 链） | semiotic_theory_upgrade.md |
| 如何分阶段把天眼造出来（升级清单 / 路线图 / 一等对象） | skyeye_evolution.md |
| 鸡蛋问题（葫芦画瓢）的方法论 | skyeye_evolution.md §6 + 本文档 §11.3 |

### 10.3 后续待补的中介文档

| 文档（暂未写） | 角色 |
|---|---|
| `observation_layer_design.md` | Layer 3 → 工程的具体翻译 |
| `symptomatology_design.md` | Layer 4A → 工程 |
| `temporal_semiosis_design.md` | Layer 4B → 工程 |
| `causal_semiotics_design.md` | Layer 5 → 工程 |

---

## 11. 关键判断（v0.1）

### 11.1 七问七答

> **问 1**：符号学是不是被推翻了？
> **答**：没有。符号学被**重新定位**为 Layer 1-2 底座。它仍然是天眼认识论的根，但不是全部。

> **问 2**：为什么需要 6 层而不是更少？
> **答**：5 个不同认知问题（看见 / 意义 / 演化 / 归因 / 行动）需要 5 套不同理论；加上"边界翻译"独立一层，共 6 层。每层削掉都会有认识论缺位。

> **问 3**：四个新支柱（观察论 / 征兆论 / 时间论 / 因果论）会不会重叠？
> **答**：不会。观察论关心"看见 / 没看见"；征兆论关心"看见的是不是隐藏事实的痕迹"；时间论关心"意义如何随时间变质"；因果论关心"原因如何传播"。这是四个独立的认识论范畴，前者不蕴含后者。

> **问 4**：为什么把征兆论和时间论合并为 Layer 4？
> **答**：因为征兆只有在时间维度才有意义——单时间点没有"前兆"概念。征兆论需要时间论作为基础，两者**不可分离**。

> **问 5**：行动论是 Simon / Kahneman 一套，跟前 5 层有什么关系？
> **答**：行动论是**收口**——前 5 层提供尽可能完整的认识论基础，但最终系统必须在不完整信息下决断。Kierkegaard 的"跳跃"是工程系统永恒的事实。

> **问 6**：这个 6 层是 Bertrand Russell 的"层级理论"吗？
> **答**：不是。Russell 的层级是为了避免悖论的形式约束；天眼 6 层是认识论分工，每层针对不同问题。形式上类似，本质不同。

> **问 7**：deepseek 之前给葫芦画瓢方法论 92/100，新加四个支柱后会不会更复杂？
> **答**：会更长，但不会更复杂——因为每个新支柱都对应一个独立的认识论问题，不是叠床架屋。复杂度增长是**线性**而非指数。

### 11.2 何时需要这份文档

| 场景 | 推荐看这份的章节 |
|---|---|
| 团队新成员入职，理解天眼为什么这么设计 | 全文 |
| 写 design doc 时需要认识论引用 | 对应层 + §10 |
| 用户/合作者质疑某个工程决策的理论根 | 对应层 |
| 设计新一等对象（如 ObservationFrame） | 对应层 |

### 11.3 葫芦画瓢方法论在认识论中的位置

葫芦画瓢方法论（SkyEye evolution v0.3 §6）在认识论上属于 **Layer 5 因果论与 Layer 3 观察论之间的桥接策略**——当 Layer 5（CausalGraph）尚未成熟时，用 Layer 3（trace / observation 数据）的拓扑作为因果维度的结构同构仿造。

它不是一个新支柱，是**层间的实用智慧**。

---

## 12. v0.1 待解决问题

### 12.1 理论自身的开放问题

1. **观察论与因果论的耦合**：观察行为本身是因果链中的一环（Heisenberg）—— Layer 3 与 Layer 5 之间需要更细的接口规范
2. **征兆论的可量化性**：Ginzburg 的征候范式强调"个体化、不可重复、依赖直觉"，与天眼追求的"可观测可审计"如何调和？
3. **时间论的非空间化要求**：Bergson 拒绝把时间空间化，但工程系统不可避免地把时间存为时间戳——这是不是"误用"了 Bergson？
4. **行动论的不可还原性 vs 系统的可解释性承诺**：Kierkegaard 的跳跃不可还原，但 Salience 必须给 explanation——两者如何兼容？

### 12.2 工程实例化待补

- ObservationFrame 一等对象 schema（v0.3 evolution 缺）
- 6 类因果关系字段在 CausalEdge 上的细化
- lifecycle_stage 的"四态"理论根（生成 / 稳定 / 腐烂 / 复活）写入 UPGRADE-08
- 五种征兆类型（trace / symptom / signal / omen / anomaly）在 Signal 一等对象上的细化

---

## 13. 结论

> 当前符号学理论适合做"语义底座"，但天眼的目标是更完整的认识论。
>
> 不是推翻，而是扩展：
> - 符号学让世界模型知道"这是什么意思"
> - 观察论让它知道"我看见了什么 / 没看见什么"
> - 征兆论让它知道"这可能预示什么"
> - 时间论让它知道"意义如何变质"
> - 因果论让它知道"这会导致什么"
> - 行动论让它知道"现在最该盯哪里"
>
> 六层合一，世界模型从**意义图**升级为**天眼**。

---

> **下一步**：v0.1 提交 deepseek-v4-pro 审核。重点验证：
> 1. 6 层结构是否真互补不重叠
> 2. 4 个新支柱的理论根（Heisenberg / Ginzburg / Bergson / Pearl 等）是否准确
> 3. 与 v0.3 符号学 / v0.3 evolution 的关系是否清楚
> 4. 12.1 四个开放问题是否触及真正的理论张力
