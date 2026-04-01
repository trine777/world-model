# 6. Content Strategy

> 风隐品牌手册 · 第六章
> Version: v0.1 · 2026-03-18

---

## 6.1 Content Mission

**风隐内容的任务，不是制造 AI 热闹感，而是把复杂 AI 生产工作解释清楚、证明清楚、沉淀清楚。**

展开来说，内容系统承担三个不可替代的职能：

| 职能 | 对应品牌链路 | 核心问题 |
|------|------------|----------|
| **品类教育** | 让人理解你 | "AI 生产系统"是什么？为什么 bot / workflow 不够？ |
| **信任建立** | 让人相信你 | 你说的"可治理、可交付"，证据在哪？ |
| **体验预演** | 让人感受到你 | 不用产品就能感受到 Room 的运行方式和交付质量 |

这三个职能对应品牌的 **Build. Govern. Deliver.** 三词框架：

- **Build** 相关内容：教会用户如何搭建 Room、组合器官钉、定义任务契约
- **Govern** 相关内容：展示治理机制如何工作——审计、回退、人审、状态追踪
- **Deliver** 相关内容：呈现交付物是什么样、质量如何保证、如何复用和演化

### 内容不是 marketing 的附属品

对于风隐，内容系统的定位不是"做完产品后的宣传层"，而是品牌的**运行时输出**。

原因：风隐卖的是"让 AI 工作可治理"，而内容本身就是这套治理能力的外显——如果风隐自己的文档混乱、案例模糊、迭代不透明，品牌承诺就不成立。

**一句话：风隐的内容质量就是风隐品牌质量的直接证据。**

---

## 6.2 Audience Layers

风隐的内容不是一锅端。三类受众看不同内容、关心不同问题、在不同渠道。

### Layer 1: Builder / Founder

**画像**：一人公司或极小团队创始人，已经在用 AI 做业务，正在找"从 demo 到生产"的方案。

| 维度 | 偏好 |
|------|------|
| 关心什么 | 这东西能不能帮我少雇人但多做事？能不能把我的经验沉淀下来？ |
| 技术深度 | 中等。不怕看代码，但不想从底层搭起 |
| 信任路径 | 看到跟我相似的人用它跑起了真实业务 |
| 内容偏好 | Case Study > Room Spec > System Essay |
| 触达渠道 | X / 独立开发者社区 / 博客 / Product Hunt |

### Layer 2: Operator / Service Team Lead

**画像**：带 5-15 人团队做内容/研究/方案/数据工作，痛点是"AI 能出活但管不住质量"。

| 维度 | 偏好 |
|------|------|
| 关心什么 | 任务质量能不能稳定？能不能追溯？团队能不能复用？ |
| 技术深度 | 偏低。关心流程、指标、管理界面，不想看底层架构 |
| 信任路径 | 看到具体的治理仪表盘、审计记录、质量指标 |
| 内容偏好 | Governance Note > Failure Review > Case Study |
| 触达渠道 | 博客 / 行业社区 / 微信公众号 / 线下活动 |

### Layer 3: Technical Evaluator

**画像**：技术负责人或架构师，在评估是否把风隐引入团队技术栈。

| 维度 | 偏好 |
|------|------|
| 关心什么 | 架构是否合理？能不能跟现有系统集成？会不会锁死？ |
| 技术深度 | 高。要看架构设计、API 文档、性能数据、故障恢复机制 |
| 信任路径 | 文档深度 + 代码质量 + 架构透明度 |
| 内容偏好 | Room Spec > System Essay > Docs / API Reference |
| 触达渠道 | GitHub / 技术博客 / 文档站 / Hacker News |

### 内容标注规则

每篇内容发布时必须标注主要受众层，确保不会"用给 Builder 的语言去说服 Evaluator"。

标注格式：`audience: builder | operator | evaluator | all`

---

## 6.3 Core Content Pillars

四根内容支柱。所有内容必须归属到至少一根柱子，不允许产出"无柱内容"。

### Pillar 1: Category Education — "什么是 AI 生产系统"

**目标**：让市场理解"AI 生产系统"这个品类，理解为什么 bot/workflow/agent 框架不够。

风隐要拥有"AI 生产系统"这个品类词。这根柱子是品类教育的主阵地。

**核心叙事线**：

```
AI 能回答 → AI 能执行 → AI 能稳定地做成事
     ↑            ↑              ↑
  聊天产品     Agent 框架     AI 生产系统（风隐）
```

**典型内容**：

| 内容标题方向 | 格式 | 受众 |
|------------|------|------|
| 为什么你的 AI workflow 跑不稳 | System Essay | builder, operator |
| AI 生产系统 vs Agent 框架：区别在哪 | System Essay | evaluator, builder |
| 从 demo 到日常运行，中间差了什么 | System Essay | builder |
| 你的 AI 工具链缺了"治理层" | System Essay | evaluator |

**产出节奏**：每月 1-2 篇。这是慢内容，但每篇都是品类词的锚点。

---

### Pillar 2: Room as Proof — "用真实 Room 展示 Build / Govern / Deliver"

**目标**：用具体的 Room 实例证明品牌承诺不是空话。

这是风隐最独特的内容形式——其他品牌发 case study，风隐发 **Room**。每个公开的 Room 本身就是品牌证据。

**核心叙事线**：

```
任务定义 → Room 搭建 → 运行过程（含治理） → 交付结果 → 复用/演化
```

**典型内容**：

| 内容标题方向 | 格式 | 受众 |
|------------|------|------|
| SEO 内容生产 Room：从选题到发布的全链路 | Room Case Study | builder, operator |
| 如何用 3 个器官钉搭一个竞品分析 Room | Room Spec | builder |
| 这个 Room 跑了 30 天，这是它的运行数据 | Room Case Study | operator, evaluator |
| 从单个 Room 长成 Room 矩阵：一个真实案例 | Room Case Study | builder |

**产出节奏**：每月 2-3 篇。这是风隐的核心内容引擎。

**重要规则**：Room 内容不允许只展示"搭建过程"。必须包含运行数据、治理节点、最终交付物。否则跟普通 tutorial 无异。

---

### Pillar 3: Governance & Reliability — "治理不是口号"

**目标**：用透明的治理记录和可靠性数据建立信任。

这根柱子直接服务于第 7 章（Brand Governance & Trust），是信任内容的素材池。

**核心叙事线**：

```
承诺可治理 → 展示治理机制 → 公开治理数据 → 复盘治理失败
```

**典型内容**：

| 内容标题方向 | 格式 | 受众 |
|------------|------|------|
| Room 任务失败了怎么办：一个真实的回退案例 | Failure Review | operator, evaluator |
| 什么叫"可审计的 AI 工作"：以 SEO Room 为例 | Governance Note | operator |
| 风隐治理仪表盘：你能看到什么 | Governance Note | operator, evaluator |
| 这个 Room 第 3 步总是漂——我们怎么修的 | Failure Review | builder, evaluator |

**产出节奏**：每月 1-2 篇。

**品牌纪律**：
- Failure Review 必须真实，不允许编造"假失败"
- 治理指标如果还不完善，可以说"我们还在建设"，不允许暗示已经完美
- 每篇 Governance 内容必须包含至少一个可验证的数据点

---

### Pillar 4: System Thinking — "房间、治理、资产、演化如何组成长期系统"

**目标**：帮用户建立"AI 生产系统思维"，而不只是学会一个工具。

这是最"深层"的柱子，连接品牌层和文明层。不直接讲风隐文明体系，而是把系统思维转译为可商业理解的语言。

**核心叙事线**：

```
单次任务 → 可复用 Room → Room 矩阵 → AI 生产系统 → 持续演化的业务能力
```

**典型内容**：

| 内容标题方向 | 格式 | 受众 |
|------------|------|------|
| AI 生产系统的 5 层架构 | System Essay | evaluator, builder |
| 为什么你的 AI 能力无法积累 | System Essay | builder, operator |
| 从"一次执行"到"持续经营"：思维模型转换 | System Essay | builder |
| 器官钉设计哲学：可组合 AI 能力的最小单元 | System Essay | evaluator |

**产出节奏**：每月 1 篇。慢、重、长半衰期。

---

### 四柱比重

```
Pillar 2: Room as Proof     ████████████  40%   ← 主引擎
Pillar 1: Category Education ██████        20%   ← 品类锚点
Pillar 3: Governance         ██████        20%   ← 信任基建
Pillar 4: System Thinking    █████         20%   ← 深度壁垒
```

---

## 6.4 Signature Formats

风隐不是"发文章"。风隐有自己的品牌内容格式，每种格式都有固定结构，用户看到格式就知道是风隐出品。

### Format 1: Room Spec

**一句话**：一个 Room 的完整规格说明，包含任务定义、输入输出契约、技能组合、治理规则。

**固定结构**：

```
# [Room 名称]

## What this Room does
一句话说明这个 Room 承接什么任务。

## Input Contract
这个 Room 需要什么输入，格式是什么，质量要求是什么。

## Skill Composition
用了哪些器官钉 / 技能，如何编排。

## Governance Rules
哪些节点有人审？什么条件触发回退？异常怎么处理？

## Output Contract
交付物是什么，质量标准是什么。

## Reuse Guide
这个 Room 可以如何复用、适配到其他场景。
```

**归属柱子**：Pillar 2 (Room as Proof)
**主要受众**：builder, evaluator

---

### Format 2: Room Case Study

**一句话**：一个 Room 的真实运行故事，从搭建到运行到交付，含数据。

**固定结构**：

```
# [Case Title]

## Context
谁用它、做什么、为什么选风隐。

## Room Design
Room 结构概览（可引用 Room Spec）。

## Run Data
运行了多久、处理了多少任务、成功率、平均耗时、
人审触发次数、回退次数。

## Delivery
最终交付了什么、质量如何衡量。

## Learnings
什么有效、什么需要调整、Room 如何演化。
```

**归属柱子**：Pillar 2
**主要受众**：builder, operator

---

### Format 3: Failure Review

**一句话**：一次任务失败或治理介入的完整复盘。

**固定结构**：

```
# [Failure Title]

## What happened
事实描述：哪个 Room、哪一步、什么输入、什么结果。

## Why it failed
根因分析。不允许写"AI 幻觉"了事，必须分析到
上下文、输入、技能、治理规则哪一层出了问题。

## How we caught it
治理机制哪个环节发现的？人审？自动检查？指标告警？

## How we fixed it
修改了什么：Room 配置 / 技能调整 / 治理规则更新 / 输入契约收紧。

## Prevention
这个失败模式以后如何预防。
```

**归属柱子**：Pillar 3 (Governance)
**主要受众**：operator, evaluator
**品牌价值**：这是风隐最独特的内容格式。没有其他 AI 品牌系统性地公开失败复盘。

---

### Format 4: Governance Note

**一句话**：解释一个治理机制是什么、为什么存在、如何工作。

**固定结构**：

```
# [Governance Topic]

## What it is
一句话定义。

## Why it exists
这个机制解决什么问题。没有它会怎样。

## How it works
机制的运行逻辑，含示意图。

## Example
一个真实场景中的运行实例。

## Limits
这个机制不能做什么、边界在哪。
```

**归属柱子**：Pillar 3
**主要受众**：operator, evaluator

---

### Format 5: System Essay

**一句话**：关于 AI 生产系统的深度思考，半衰期长，不追热点。

**固定结构**：无固定模板。但有写作纪律：

- 必须有一个清晰的论点（不是综述）
- 必须落到一个"可运行的对象"（不能纯理论）
- 篇幅 1500-3000 字
- 允许引用风隐文明层概念，但必须转译为商业语言

**归属柱子**：Pillar 1 (Category Education) + Pillar 4 (System Thinking)
**主要受众**：builder, evaluator

---

### Format 6: Changelog

**一句话**：产品变更记录，但不只是功能清单，而是带品牌叙事。

**写作纪律**：

- 每条变更说明"为什么改"，不只说"改了什么"
- 重大变更配一段 System Essay 级的解释
- 语气参照 Linear：简洁、自信、不废话

**归属柱子**：跨柱
**主要受众**：all

---

### 格式 × 品牌职能矩阵

| 格式 | 品类教育 | 信任建立 | 体验预演 | 主要受众 |
|------|---------|---------|---------|---------|
| Room Spec | 强 | 中 | 中 | builder, evaluator |
| Room Case Study | 强 | 强 | 强 | builder, operator |
| Failure Review | 中 | **极强** | 中 | operator, evaluator |
| Governance Note | 中 | **极强** | 弱 | operator, evaluator |
| System Essay | **极强** | 中 | 弱 | builder, evaluator |
| Changelog | 中 | 中 | 强 | all |

---

## 6.5 Channels

分层分发，不平均用力。

### Tier 1: Authority Layer — 权威层

**载体**：官网文档站 / 品牌手册 / Room 市场

**内容**：Room Spec、Governance Note、品牌手册章节、API 文档

**更新节奏**：随产品更新

**品牌作用**：这是风隐的"地基"。用户深入评估时来这里找答案。文档质量直接决定品牌可信度（学 Stripe）。

**标准**：
- 所有文档必须有版本号
- 所有文档必须可通过搜索找到
- 文档中的代码示例必须可运行

---

### Tier 2: Evolution Layer — 演化层

**载体**：博客 / Changelog

**内容**：System Essay、Room Case Study、Failure Review、Changelog

**更新节奏**：每周 1-2 篇

**品牌作用**：展示风隐在持续演化、持续学习。Changelog 是品牌的心跳（学 Linear）。

**标准**：
- 每篇标注归属 Pillar
- 每篇标注目标受众
- System Essay 必须有明确论点

---

### Tier 3: Reach Layer — 外扩层

**载体**：X (Twitter) / 社交媒体 / 社区

**内容**：博客摘要、Room 运行数据片段、品类观点、Failure Review 精华

**更新节奏**：每天 1-2 条

**品牌作用**：扩大品类词触达面。不在社媒做深度教育，只做"钩子"——把人引向博客和文档。

**写作纪律**：
- 社媒帖不超过 280 字
- 必须包含一个具体事实或数据点（不允许纯观点）
- 不追 AI 热点情绪
- 不发"我们很厉害"类自夸

---

### Tier 4: Trust Layer — 可信层

**载体**：GitHub / 产品文档 / 治理仪表盘（公开页）

**内容**：源代码、Issue 讨论、治理指标公开页、运行状态

**更新节奏**：随开发进度

**品牌作用**：Technical Evaluator 的信任锚点。代码和数据不说谎。

---

### Tier 5: Conversion Layer — 转化层

**载体**：Room 市场 / 着陆页 / Onboarding

**内容**：Room 模板、快速开始指南、互动式 Room 体验

**更新节奏**：随产品更新

**品牌作用**：从"理解"到"使用"的临门一脚。Room 市场是风隐的"Notion 模板库"——用户自发创建和分享 Room 模板。

---

### Channel × Pillar 映射

| Channel | Category Ed. | Room Proof | Governance | System Think |
|---------|-------------|------------|------------|-------------|
| 文档站 | - | Room Spec | Gov Note | - |
| 博客 | System Essay | Case Study | Failure Rev | System Essay |
| 社媒 | 观点片段 | 数据片段 | - | 观点片段 |
| GitHub | - | - | Issue 讨论 | 架构文档 |
| Room 市场 | - | Room 模板 | - | - |

---

## 6.6 Editorial Rules

这些规则直接决定风隐内容的品牌味道。违反任何一条，内容不发。

### 写什么

1. **每篇内容必须落到一个"可运行对象"。** 可以是一个 Room、一个器官钉、一个治理规则、一个运行数据。不允许纯理论、纯观点、纯情绪。

2. **案例优先于观点。** 先展示事实（这个 Room 跑了 30 天、处理了 200 个任务、成功率 94%），再讲道理。

3. **结构优先于修辞。** 风隐内容的说服力来自清晰的结构，不来自华丽的文笔。用表格、流程图、数据，少用排比、反问、感叹号。

4. **文档本身即品牌资产。** 每一份文档都应该有版本号、有更新日期、有归属 Pillar、有目标受众标注。内容不是用完就扔的消耗品。

### 不写什么

5. **不追热点情绪。** 不发"GPT-X 来了，世界要变了"类文章。

6. **不夸大 AGI 叙事。** 不暗示风隐在通往 AGI。风隐解决的是当下的 AI 生产问题。

7. **不空谈未来。** 不写"我们相信未来 AI 将会..."。如果要谈方向，必须附带"我们现在在做什么"。

8. **不用风隐文明层术语直面市场。** "五器官""三循环""隐界"不出现在面向市场的内容中。它们是品牌的深层基因，不是外显语言。如需引用，转译为商业可理解的概念。

### 怎么写

9. **调性锚定**：每篇内容写完后，对照声音矩阵自查——正式度 5、技术深度 5、权威感 7（同行语气）、情感温度 4（克制）。偏差超过 2 个点，回炉修改。

10. **术语一致**：使用命名体系中的标准术语。是"Room"不是"房间应用"，是"器官钉"不是"AI 技能插件"，是"治理"不是"监控"。

11. **一篇一论点**：System Essay 只论证一个观点。如果有两个论点，拆成两篇。

12. **信任标注**：如果内容中包含可作为信任证据的元素（运行数据、治理记录、失败复盘），标注 `trust-proof: true`，方便后续第 7 章（Brand Governance）提取。

---

## 附录：首月内容排期建议

基于当前品牌阶段（品类词尚未建立、产品尚在早期），首月内容聚焦"品类教育 + 第一个 Room 展示"。

| 周 | 内容 | 格式 | Pillar | 受众 |
|----|------|------|--------|------|
| W1 | 为什么 AI workflow 不是 AI 生产系统 | System Essay | Category Ed. | builder, evaluator |
| W1 | 风隐是什么：30 秒版 / 2 分钟版 / 5 分钟版 | 着陆页 | Category Ed. | all |
| W2 | SEO 内容生产 Room Spec | Room Spec | Room Proof | builder |
| W2 | Build. Govern. Deliver. — 风隐的三个词 | System Essay | Category Ed. | all |
| W3 | SEO Room 首周运行数据 | Room Case Study | Room Proof | builder, operator |
| W3 | 什么叫"可审计的 AI 工作" | Governance Note | Governance | operator, evaluator |
| W4 | 这个 Room 第 3 步总是漂——复盘 | Failure Review | Governance | builder, evaluator |
| W4 | 从"一次执行"到"持续经营" | System Essay | System Think | builder |
