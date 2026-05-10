# 世界模型 · 符号学升级理论（v0.3）

> **状态**：理论草案 v0.3 · 已吸收 deepseek-v4-pro 两轮审核 + 用户 6 条针对性修正
> **作者**：trine777 / Claude (Opus 4.7)
> **日期**：2026-05-10
> **范围**：World Kernel 内核演进的理论基础与升级清单

## v0.3 Changelog（相对 v0.2 · 触发：用户 6 条针对性修正）

| 编号 | 类型 | 修正点 | 触发条目 |
|---|---|---|---|
| D1 | 校正 | 源码行号全部核对：`nodes.ts:7` (NodeType) / `nodes.ts:16` (NodeCore) / `nodes.ts:74` (StructureNode.schema) / `edges.ts:5` (EdgeRelation) / `morphisms.ts:122` (resolveKind) / `composition_inference.ts:98` / `autonomous_engine.ts:24` / `clanguage/types.ts:76` / `clanguage/interpreter.ts:229`。`CrossWorldEdge` 已在 `edges.ts:28-37` 存在，v0.2 错把它当"新增"，UPGRADE-05 改为"扩字段"。 | 用户 #1 / 实地核对 |
| D2 | 收紧 | UPGRADE-02：删除"30 天迁完 100k"承诺，改为"先单 domain 双读实验作为门槛 → 通过后再谈大规模迁移"。Phase 1-5 重新定义为"门槛 → 滚动"两阶段。 | 用户 #2 |
| D3 | 加强 | UPGRADE-01：新增 `semantic_hash` 字段（dedup 主键）+ `drift_score` 字段（量化漂移）+ 写入阈值显式表 + 归档策略层级化 + § 基准测试方案。 | 用户 #3 |
| D4 | 重设 | UPGRADE-03：边的符号分类从单标签 `sign_type` 改为多模态 `sign_modes: SignType[]` + `dominant_sign_type` + `evidence`，**不替代** MorphismKind，正交并存。删除 `sign_subtype: pure/hybrid` 二元划分。 | 用户 #4 |
| D5 | 移出主线 | UPGRADE-04B（C-Language 中间表示）从 Wave 5.4 主线移出 → 标 EXPERIMENTAL 项。4A（SymbolNode 注册 + 标注 + 查询）完全独立交付，不被 4B 阻塞。 | 用户 #5 |
| D6 | 进一步降级 | UPGRADE-06（Greimas）方案 B（contradictions 字段）也降级为可选观察期；主推方案 A（UI 侧分组），**不重构核心 IntentTensor**。 | 用户 #6 |
| D7 | 路线图 | 主线削减为：5.1（02 + 04A 并行）/ 5.2（01）/ 5.3（03 + 09）/ 6.1（05）/ 7.1（07）/ 7.2（08）；实验项：04B / 06。 | 用户 #5 + #6 联动 |

## v0.2 Changelog（相对 v0.1）

| 编号 | 类型 | 修正点 | 触发审核条目 |
|---|---|---|---|
| C1 | 硬修正 | §2.6 新增"最终节点类型枚举"，定死 6 类（含 concept/symbol 本体关系） | rigor #1 + GO 条件 1 |
| C2 | 硬修正 | UPGRADE-04 拆为 4A（SymbolNode 注册，P0 与 01/02 并行）+ 4B（中间表示，P1） | priority #1 + GO 条件 4 |
| C3 | 硬修正 | UPGRADE-06（Greimas）降为 P3 实验项 + 替代设计（UI 侧分组） | feasibility #2 + priority #2 + GO 条件 5 |
| C4 | 硬修正 | UPGRADE-01 增 §收敛与终止条件（dedup / drift damping / 归档），回应致命一问 | killer_question + GO 条件 3 |
| C5 | 硬修正 | UPGRADE-02 增 §迁移工具链 + §回滚开关 + §人工审工作量预估 | feasibility #1 + GO 条件 2 |
| C6 | 软修正 | UPGRADE-03 icon 归类细化为 `pure_icon` vs `icon_index_hybrid` | rigor #2 |
| C7 | 软修正 | UPGRADE-08 加注 Barthes 工程化简化，并补"节点生命周期阶段理论" | rigor #3 + missing #3 |
| C8 | 新增 | UPGRADE-09：Saussure 差异性边（synonym/antonym/contrast） | missing #1 |
| C9 | 新增 | §7 工程安全性（feature flag / 降级开关 / 版本控制 / 灰度） | missing #4 |
| C10 | 新增 | §8 性能影响评估表（每个升级的写放大 / 读放大 / 存储增量） | feasibility #4 |
| C11 | 软修正 | UPGRADE-07 补"语义场形式化定义"（embedding 距离 + 概念覆盖 + 边界规则） | missing #2 |
| C12 | 软修正 | UPGRADE-04 (4B) 加 C-Language BNF 文法 + 分阶段 LLM 遵循度验证 | feasibility #3 |

---

## 0. 摘要 (TL;DR)

世界模型本质上**已经是一个符号系统**：节点是符号载体、边是符号关系、行为类型是符号化解释、意图张量是解释项的数值化。但当前实现里许多符号学结构被坍缩或隐藏。

本文档以 **Saussure / Peirce / Hjelmslev / Lotman / Greimas / Eco / Barthes** 七大理论为支柱，给出 **9 个升级点** 与 **4 阶段路线图**。建议从 **P0 · Hjelmslev 双层 schema** 与 **P0 · Peirce 三元节点** 起步，并行做 **P0 · UPGRADE-04A · SymbolNode 注册**，预计 2 sprint 见到首个理论 → 工程的可验证收益。

**v0.2 关键调整**：UPGRADE-04 拆 4A/4B（4A 升 P0 与 01/02 并行）；UPGRADE-06（Greimas）降为 P3 实验项；新增 UPGRADE-09（Saussure 差异性）；补迁移工具链 / 收敛终止条件 / 工程安全性 / 性能评估四章。

---

## 1. 为什么用符号学

### 1.1 三个动机

**1. 世界模型不是数据模型**
数据模型回答"怎么存"，世界模型回答"怎么意指"（how things mean）。后者就是符号学的核心问题。当前 5 层架构的每一层都涉及"指代 / 解释 / 区分 / 转换"——这是符号学的基本词汇表，不是工程词汇表。

**2. 范畴论已用，符号学缺位**
项目已用范畴论（`MorphismKind` / 态射组合）来组织"关系的关系"。但范畴论只看**形式**（箭头怎么合成），不看**意义**（箭头指什么）。符号学是范畴论之外、必要的语义补集。

**3. LLM 时代的真问题是符号问题**
LLM 把"含义"塞进向量空间。但世界模型作为 Kernel 不能依赖向量黑盒做权威判断——必须有可解释的符号系统。

### 1.2 七大理论支柱

| 理论家 | 核心贡献 | 在世界模型中的角色 |
|---|---|---|
| Saussure | 能指 / 所指；差异性 | 节点的"标识 vs 含义"分离；UPGRADE-09 差异性边 |
| Peirce | 三元符号；三类符号 | 节点解释项链；边三类化 |
| Hjelmslev | 表达层 / 内容层 | Schema 双层化 |
| Lotman | 符号圈；边界翻译 | 多世界跨域协议 |
| Greimas | 符号方阵 | 意图张量的对立组织（P3 实验） |
| Eco | 语义场；过度解释 | 行为归约的合法性约束 |
| Barthes | 二级符号 | 节点的修辞角色层（工程化简化） |

---

## 2. 当前世界模型的符号学诊断

### 2.1 显式符号系统

| 维度 | 当前形态 | 数量 |
|---|---|---|
| 节点类型 | `structure / flow / artifact / intent_snapshot` | 4（扁平） |
| 边关系 | `depends_on / produces / references / evolves_from / evaluated_by / feedback_to / cross_ref / cross_depends / identity` | 9（全是 index） |
| 态射类别 | `structural / dependency / production / evolution / identity / adapter` | 6 |
| 行为类型 | `interpret / plan / generate / act / evaluate / remember` | 6（固定） |
| 意图维度 | `stability / exploration / completeness / coherence / expression / expansion / importance` | 7（独立向量） |
| C-Language 符号 | 6 动力 + 6 基础指带 + 7 系统指带 | 19（孤岛） |

### 2.2 语义解释链（事件 → 意图）

```
ExecutionEvent
   │  BehaviorRuleEngine.route() ← 双路：规则快速 / LLM 归约
   ▼
BehaviorRecord (6 类)             ← confidence < 0.7 直接 degrade 到 remember
   │  Object Layer 状态更新
   ▼
ReasoningEngine                   ← gap / composition / evolution / emergence
   │  SummarySignals (4 维)
   ▼
AutonomousIntentEngine.compute()  ← DefaultStrategy 4→7 维硬映射
   │                                 ⚠ coherence/expression/importance 直接给 0.5
   ▼
IntentBlender.blend()             ← 动态 α 融合 injected
   │  IntentTensor (7 维)
   ▼
[周期 / 重大变更] → IntentSnapshotNode 写回对象层
```

### 2.3 未规约 typing 的集中点（v0.3 行号校正）

| 文件:行 | 类型 | 含义漏洞 |
|---|---|---|
| `nodes.ts:7` | `NodeType` 4 类（structure / flow / artifact / intent_snapshot） | 当前仅 4 类，concept / symbol 待新增 |
| `nodes.ts:16` | `NodeCore` 字段（`id` / `name` / `description` / `status` / `meta` 压在一起） | 能指 / 所指 / 解释项混居 |
| `nodes.ts:28` | `meta: Record<string, any>` | 自由元数据区，name/desc fallback 都在这 |
| `nodes.ts:74` | `StructureNode.schema: Record<string, any>` | 所有 IO signature 在此 |
| `nodes.ts:39` | `NodeChild.relation: string` | 子关系无枚举 |
| `nodes.ts:76` | `StructureNode.structure_type: string` | 判别字段是字符串 |
| `edges.ts:5-14` | `EdgeRelation` 9 类（全是 index） | 无 icon / symbol 边 |
| `edges.ts:23` | `WorldEdge.meta?: Record<string, any>` | 边语义无承载 |
| `edges.ts:28-37` | `CrossWorldEdge` 已存在但**无翻译协议字段** | UPGRADE-05 改为扩字段，非新增 |
| `behavior_layer/types.ts:13` | `ExecutionEvent.payload: unknown` | 事件原始内容 |
| `behavior_layer/types.ts:33` | `BehaviorRecord.payload: unknown` | 归约后载荷仍 unknown |
| `clanguage/types.ts:41` | `CExpression.metadata?: Record<string, unknown>` | C-表达式自由槽 |

### 2.4 差异性评估

- **几乎没有**。`edges.ts:62 RELATION_TO_KIND` 是单一全局映射，不随 domain 变化。
- `morphisms.ts:122 resolveKind` 异质组合一律退化为 `structural`——**语义合成丢失**（"否则退化为 structural（最宽泛的语义类）" 见源码注释 :120）。
- 同一 BehaviorType 在不同 domain 下含义无区分。
- 唯一例外：`composition_inference.ts:46` 的 loose/strict 模式切换。

### 2.5 元符号评估

**部分存在但未系统化**：`MorphismKind`（关系的关系）；`IntentSnapshotNode`（意图反身写回）；`WorldToCMapping` / `CToWorldMapping`（仅类型声明，无实现）；`EmergentSkillSpec.review_status`（弱形式 metasign）。

**缺失**：没有 `SymbolNode` / `ConceptNode` 作为一等节点。

### 2.6 ★ 最终节点类型枚举（v0.2 新增 · 解决 v0.1 类型冲突）

升级完成后的节点类型为 **6 类**，按 Peirce 三元的角色划分：

```typescript
type NodeType =
  // ─── representamen 角色（符号载体侧）───
  | 'structure'        // 结构定义（schema / 接口 / 形式规范）
  | 'flow'             // 过程定义（流程 / 拓扑）
  | 'artifact'         // 可消费产物（文档 / 数据 / 配置）
  | 'intent_snapshot'  // 意图历史快照
  | 'symbol'           // ★ 新增 · 约定符号载体（如 C-Language 字符）

  // ─── object 角色（所指对象侧）───
  | 'concept';         // ★ 新增 · 领域本体里的概念（所指）
```

**concept vs symbol 的本体关系**（关键）：

| | `concept`（概念节点） | `symbol`（符号节点） |
|---|---|---|
| Peirce 三元中的角色 | **object**（所指对象） | **representamen 的 surface form**（符号载体） |
| 例子 | `search_intent` 这个 SEO 概念 | `⟁` 这个 C-Language 字符 |
| 谁引用谁 | structure 的 `content.concept_refs[]` 引用 concept | 任意节点通过 `c_annotated_as` 边引用 symbol |
| 是否可"实例化" | 否（concept 是抽象） | 否（symbol 是约定载体） |
| 与现实世界的关系 | concept 的 substance（实质）是真实概念 | symbol 的 substance 是字符的视觉形态 |

**差异**：`concept` 与 `symbol` 不互斥共存——一个 `structure` 节点可以既引用 `concept`（说"这是关于什么"），又被 `symbol` 标注（说"这在 C-Language 里是什么形式"）。Peirce 三元的全部三个角色都有了对应的节点类型：

- `representamen` = `structure / flow / artifact / intent_snapshot / symbol`（不同形式的符号载体）
- `object` = `concept`（或外部业务对象的引用）
- `interpretant` = 不是节点，是 `Interpretant` 表里的记录（见 UPGRADE-01）

---

## 3. 九大升级点（按优先级）

### P0 · UPGRADE-01 · Peirce 三元节点：representamen / object / interpretant

#### 理论依据

Peirce 的符号 = ⟨representamen, object, interpretant⟩。**解释项是动态的**——同一符号在不同认知者 / 时刻产生不同解释，解释项本身又可被解释（Peirce 的 unlimited semiosis）。

#### 当前问题

`NodeCore`（`nodes.ts:16-29`）把三元组压成一元：`id` 既是指针又是 name fallback（`nodes.ts:60`：`name: node.name || metaName || id`）；`description` 是当前理解；状态散落各处。`withNodeCoreDefaults()` 在缺 name 时 `name = id`——**能指坍缩到所指**。

#### 升级设计

```typescript
interface SignTriad {
  representamen: Representamen;
  object_ref: string | null;             // 指向 concept 节点或 null（纯符号）
  interpretants: Interpretant[];         // 解释项链表（独立表存储，节点上仅做最近 N 条 cache）
}

interface Representamen {
  id: string;
  form: NodeType;                        // 见 §2.6 6 类
  surface_label: string;
  created_at: number;
}

interface Interpretant {
  id: string;
  node_id: string;
  ts: number;
  source: NodeSource;
  understanding: string;                 // 当前理解文本
  semantic_hash: string;                 // ★ v0.3 · understanding 的 SimHash / MinHash（128bit）
  embedding_id?: string;                 // 向量在外部 store 的 id（可空：未做向量化）
  drift_score: number;                   // ★ v0.3 · 0..1 · 与 derived_from 的语义距离
  derived_from?: string;                 // 上一个 interpretant 的 id
  confidence: number;
  domain_context?: string;
  is_archived: boolean;
  archive_tier?: 'hot' | 'warm' | 'cold';// ★ v0.3 · 归档层级
}
```

#### ★ 收敛与终止条件（v0.3 加强）

回应"unlimited semiosis 工程化"问题：Peirce 命题是哲学的，工程上不要求穷尽——以下 4 重机制 + 显式阈值表保证收敛。

#### 写入阈值表（v0.3 显式化）

| 守门员 | 阈值 | 命中后行为 |
|---|---|---|
| **hash dedup** | `semantic_hash == latest.semantic_hash` | 不写，increment `latest.repeat_count` |
| **vector dedup**（如有 embedding） | `cosine_distance(emb, latest.emb) < 0.05` | 不写 |
| **频率衰减** | 同 `source` 写入间隔 < 60s 且 `confidence` 提升 < 0.05 | 不写 |
| **drift_score 软阈** | `drift_score > 0.30` | 写但标 `requires_review: true` |
| **drift_score 硬阈** | `drift_score > 0.60` | reject 并触发概念澄清任务 |
| **链长硬上限** | `chain.length > 100` | 触发 `interpretant_compaction`（强制） |
| **30 天链长 + 未收敛** | `chain.length(30d) > 50 && !is_converged` | 暂停 LLM 自动改写，转人审 |

```typescript
function shouldAppendInterpretant(latest: Interpretant, candidate: Interpretant): WriteDecision {
  // (a) Hash dedup（最便宜，先做）
  if (candidate.semantic_hash === latest.semantic_hash) {
    return { decision: 'skip', reason: 'hash_dedup' };
  }
  // (b) Vector dedup（如有 embedding）
  if (latest.embedding_id && candidate.embedding_id) {
    const dist = vectorDistance(candidate.embedding_id, latest.embedding_id);
    if (dist < 0.05) return { decision: 'skip', reason: 'vector_dedup' };
    candidate.drift_score = dist;
  } else {
    candidate.drift_score = 1 - jaccardOnHash(candidate.semantic_hash, latest.semantic_hash);
  }
  // (c) 频率衰减
  if (candidate.source === latest.source &&
      candidate.ts - latest.ts < 60_000 &&
      candidate.confidence - latest.confidence < 0.05) {
    return { decision: 'skip', reason: 'frequency_damping' };
  }
  // (d) drift_score 守门
  if (candidate.drift_score > 0.60) {
    return { decision: 'reject', reason: 'drift_too_high', triggers: ['concept_clarification'] };
  }
  if (candidate.drift_score > 0.30) {
    candidate.requires_review = true;
  }
  // (e) 强制 derived_from
  candidate.derived_from = candidate.derived_from ?? latest.id;
  return { decision: 'append' };
}
```

#### 读取与归档（v0.3 层级化）

| 层级 | 范围 | 存储 | 查询延迟 SLA |
|---|---|---|---|
| **hot** | 最近 5 条 + 状态切换关键 | 节点对象上 cache | < 5 ms |
| **warm** | hot 之外的最近 1 年 | 主表 `interpretants` | < 50 ms |
| **cold** | 1 年以上 + 链长压缩残留 | 归档表 `interpretants_archive`（按月分表） | < 500 ms（接受） |

链长 > 100 时触发 `interpretant_compaction`：
- 保留：首条（创世）+ 所有 `derived_from` 跨度 > 30 天的关键节点 + 最近 10 条
- 其余压为单条 `archived_summary`（包含被压条数、起止时间、平均 drift_score、典型 understanding）

#### 收敛态判定

```typescript
function isConverged(chain: Interpretant[], window: number = 10): boolean {
  if (chain.length < window) return false;
  const recent = chain.slice(-window);
  // 收敛 = 最近 N 条 drift_score 都 < 0.05 且 confidence 单调不减
  const allLowDrift = recent.every(i => i.drift_score < 0.05);
  const monotone = recent.every((i, idx) =>
    idx === 0 || i.confidence >= recent[idx - 1].confidence - 0.02);
  return allLowDrift && monotone;
}
```

收敛态节点的 description 字段被锁定（除非 source=human 强制覆盖），`is_converged: true` 成为 reasoning 层的稳定锚点。

#### ★ 基准测试方案（v0.3 新增 · 用户 #3）

落地前必跑的 5 项基准：

| 基准 | 输入 | 测什么 | 通过线 |
|---|---|---|---|
| **B1 写吞吐** | 10k 节点 × 100 次更新（共 1M 写入候选） | 实际写入率 / dedup 命中率 / p99 写延迟 | dedup ≥ 30% / p99 < 20 ms |
| **B2 读混合负载** | 同时 1k QPS read（hot）+ 100 QPS write | hot 读 p99 / warm 读 p99 / write 不阻塞 read | hot < 10 ms / warm < 80 ms |
| **B3 链长压力** | 单节点强制 chain.length 到 1k | compaction 触发是否正确 + 压缩比 | 链 ≤ 100 / 压缩比 ≥ 10× |
| **B4 漂移检测** | 注入 100 个 drift_score > 0.6 的 candidate | reject 率 / 概念澄清任务生成率 | reject ≥ 95% |
| **B5 多世界** | 5 个 world × 5 万节点 | 总存储 / index 选择性 / 跨世界查询不退化 | 存储 < 200 MB / 跨世界查询 < 2× 单世界 |

不通过任何 1 项 → UPGRADE-01 退回 shadow 模式。

#### 收益

- 同一所指可被多个能指引用（共享 `object_ref`）
- 同一能指可有多个解释（链表追踪）
- Reasoning 层可做 interpretant_drift_detection
- 价值校准争议可追溯到具体的 interpretant
- **收敛与归档机制保证可持续运行**

#### 实施路径

1. 新增 `interpretants` 表（独立 SQLite 表，外键 `node_id`，索引 `(node_id, ts DESC)`）
2. `NodeCore` 保留 `id / name / description` 作为最新 interpretant 的 cache
3. 写入路径加 `shouldAppendInterpretant` 守门员
4. 新增 API：`GET /api/nodes/:id/interpretants`、`POST /api/nodes/:id/interpretants/compact`
5. Reasoning 层加 `interpretant_drift_detection`

#### 性能预估（v0.2 新增）

| 指标 | 估算 |
|---|---|
| 写放大 | 每次 node update 多 1 条 interpretant 写入（dedup 后约 0.6×） |
| 存储增量 | 每节点平均 12 条 interpretant × ~200 bytes ≈ 2.4 KB（10 万节点 ≈ 240 MB） |
| 读放大 | 默认 GET node 不读 interpretant 表（仅返 cache 5 条） |
| 索引 | `(node_id, ts DESC)` + `(source, ts)` |

---

### P0 · UPGRADE-02 · Hjelmslev 双层 schema：expression form / content form

#### 理论依据

Hjelmslev 把符号分**表达层 / 内容层**，每层再分**形式 / 实质**。世界模型只关心两个 form 单元，但**这两个 form 必须显式分层**。

#### 当前问题

`StructureNode.schema: Record<string, any>`（`nodes.ts:74-77`）一锅煮：

```typescript
// 源码：StructureNode 当前形态
export interface StructureNode extends WorldNode, NodeWithChildren {
  type: "structure";
  structure_type: string;        // e.g. "schema", "metric_def", "organ_nail_io", "page_layout"
  schema: Record<string, any>;   // 结构定义内容 ← 一锅煮
}
```

`composition_inference.ts:98-119 extractIOSignature` 必须穿透 `input | inputs | io_input` 多种形状（源码 `:105`：`schema[direction] ?? schema[\`${direction}s\`] ?? schema[\`io_${direction}\`]`）——表达层无固定形式，内容层更是漂移。

#### 升级设计

```typescript
interface StructureNode {
  expression: {
    format: 'json' | 'protobuf' | 'sql_table' | 'graphql' | ...;
    fields: Record<string, TypeRef>;
    serialization?: SerializationSpec;
  };
  content: {
    domain: string;
    concept_refs: ConceptRef[];          // 引用 concept 节点
    invariants: Invariant[];
    business_semantics?: string;
  };
}

interface ConceptRef {
  concept_id: string;                    // 指向 §2.6 中的 concept 节点
  role_in_structure: string;
}

interface Invariant {
  id: string;
  expression: string;                    // JSONLogic 或 CEL
  severity: 'hard' | 'soft' | 'advisory';
}
```

#### ★ 双阶段迁移（v0.3 收紧 · 触发用户 #2）

v0.2 承诺"100k 节点 30 天迁完"过乐观。v0.3 改为**两阶段制**：先单 domain 双读实验作为硬门槛，通过后才谈大规模迁移。**门槛不通过即终止 UPGRADE-02**。

##### 阶段 0 · Feature flag

```typescript
SCHEMA_DUAL_LAYER_MODE: 'off' | 'shadow' | 'dual_read' | 'dual_write' | 'cutover'
// off:        完全不动
// shadow:     仅在内存计算双层（不落盘）
// dual_read:  ★ v0.3 新增 · 旧字段权威，新字段同时计算并对比一致性
// dual_write: 同时写新旧字段
// cutover:    新字段权威
```

##### 阶段 A · 单 domain 双读实验（硬门槛 · 1-2 sprint）

**范围**：`seo` 域内的 `Article` 这 1 类 structure（典型样本，规模 ≤ 5k 节点）。

**做法**：
1. 写启发式分类器 + 手工标注 200 条 truth set
2. `dual_read` 模式跑 7 天：旧引擎仍权威，新双层结构同步计算
3. 收集真实 composition_inference 调用，对比新旧引擎输出

**门槛指标**（5 项全部通过才进阶段 B）：

| 指标 | 目标 | 通过线 |
|---|---|---|
| 启发式 confidence ≥ 0.6 的字段比例 | ≥ 90% | ≥ 80% |
| 与人工标注一致率（confidence ≥ 0.6 部分） | ≥ 95% | ≥ 90% |
| Composition Engine 新旧引擎一致率 | ≥ 99% | ≥ 95% |
| 新引擎额外发现 gap 数 | ≥ 1 类 | ≥ 1 类 |
| 性能：dual_read 模式 p99 延迟变化 | < +20% | < +50% |

**不通过的处理**：
- 1-2 项不通过 → 调整启发式规则，再跑 1 sprint
- ≥ 3 项不通过 → **终止 UPGRADE-02**，重审"双层 schema 是不是真问题"

##### 阶段 B · 大规模滚动（仅在阶段 A 通过后启动）

**前提**：阶段 A 5/5 通过 + 工作量重新评估。

**滚动单元**：按 domain，每 domain 内按 structure_type。每单元独立走 `shadow → dual_read → dual_write → cutover`，每阶段最少 7 天观察。

**工作量重新评估（v0.3 收紧）**：

v0.2 估算 250 人时基于乐观假设。v0.3 改为：
- 阶段 A 通过后才能给真实估算（基于 1 个 domain 的实测）
- **不在 v0.3 文档中给总人时承诺**——避免 v0.2 同样的过度承诺
- 估算公式：`真实人时 = (阶段 A 实测人时 / 阶段 A 节点数) × 待迁节点数 × 1.3 (复杂度上浮)`
- 单 domain 工作量超出预算 2× → 降级为"新建强制双层 + 旧节点 lazy 按访问频率迁移"

##### 启发式分类器（不变 · 用于阶段 A）

```typescript
function heuristicClassify(field: { name: string; type: string }, context: SchemaContext): {
  layer: 'expression' | 'content' | 'mixed';
  confidence: number;
  rationale: string;
} {
  // 规则 1：基础类型字段（id, created_at, version, ...）→ pure expression
  if (STANDARD_INFRA_FIELDS.has(field.name)) return { layer: 'expression', confidence: 1.0, rationale: 'infra_field' };
  // 规则 2：domain 词典命中 → content
  if (context.domainVocabulary.has(field.name)) return { layer: 'content', confidence: 0.85, rationale: 'domain_vocabulary' };
  // 规则 3：_id / _ref 后缀 → expression
  if (field.type === 'string' && (field.name.endsWith('_id') || field.name.endsWith('_ref'))) {
    return { layer: 'expression', confidence: 0.9, rationale: 'reference_field' };
  }
  // 规则 4：未知 → mixed
  return { layer: 'mixed', confidence: 0.4, rationale: 'unknown_no_rule' };
}
```

##### 回滚（不变）

```typescript
async function rollbackDomainToV1(domain: string): Promise<RollbackReport> {
  // (a) feature flag → off
  // (b) 新字段标记 stale（不删除）
  // (c) 重建旧字段（反向序列化，失败的列出）
  // (d) Coherence Engine 切回旧规则
  // (e) 输出 RollbackReport
}
```

##### Mixed 节点长期债务防控（v0.3 新增 · deepseek 二审 #1）

每周巡检 `legacy_unmigrated` 节点比例，超过 5% 触发告警。Lazy 迁移按访问频率排序，月度强推 top 100 进入 mixed 队列重审。

#### 性能预估

| 指标 | 估算 |
|---|---|
| 写放大 | 每 structure 写入多 1 次 expression + content 序列化（~10% 开销） |
| 存储增量 | 每 structure 节点 +30%（双层冗余 + invariants） |
| 读放大 | composition_inference 不再做多形状穿透，**减少 ~30% CPU** |
| 索引 | `content.domain` + `content.concept_refs[*].concept_id` |

---

### P0 · UPGRADE-04A · SymbolNode 注册（轻量先行 · v0.2 拆分）

> v0.1 的 UPGRADE-04 整体依赖 SignType 三类边，deepseek priority #1 指出此依赖不必要。v0.2 拆为 4A（轻量，P0 与 01/02 并行）+ 4B（中间表示，P1）。

#### 理论依据

Saussure 强调 langue（语言系统）是约定符号的差异性网络。C-Language 的 19 个 Unicode 符号是项目里**唯一显式存在的 langue**——必须先升格为一等节点，后续所有 symbol 相关功能才能挂载。

#### 升级设计（轻量版）

**1. 新增 SymbolNode 类型**（见 §2.6）

```typescript
interface SymbolNode extends NodeCore {
  type: 'symbol';
  symbol_form: 'c_language' | 'unicode' | 'ascii_token';
  surface: string;                       // 实际字符
  stipulated_semantics: string;          // 约定语义
  paradigmatic_class: string;            // 在差异性网络中的位置
}
```

**2. C-Language 19 符号 seed 进 SymbolNode**

启动时从 `clanguage/types.ts` 读出全部 symbol，调用 `add_node({ type: 'symbol', ... })`。

**3. 任意节点可被 symbol 标注（用普通 `references` 边即可，meta 加 tag）**

```typescript
// 不需要等 SignType 维度，先用普通 references 边 + meta.tag
add_edge({
  source_id: 'article-x',
  target_id: 'csymbol-⟁',
  relation: 'references',
  meta: { tag: 'c_annotated_as' }
});
```

待 UPGRADE-03（SignType）落地后，迁移为 `c_annotated_as` symbol 类边。

#### 收益（4A 单独）

- C-Language 不再是孤岛，进入对象层
- `WorldToCMapping` 类型声明从 v0.1 的"空类型"变为有数据支撑
- 后续 4B / UPGRADE-07 (Eco 语义场) 可以挂载

#### 不依赖（v0.2 解耦）

- ✗ 不依赖 UPGRADE-03（SignType 三类边）
- ✗ 不依赖 UPGRADE-01（SignTriad）——SymbolNode 与 NodeCore 同 schema 即可

#### 实施路径

1. 新增 `'symbol'` 节点类型（动 NodeType union）
2. seed script：启动时检查 19 符号是否已注册，未注册则插入
3. Coherence Engine：SymbolNode 的 `surface` 字段全局唯一
4. MCP 工具新增 `lookup_symbol(surface: string)` 查询接口

#### 性能预估

| 指标 | 估算 |
|---|---|
| 节点数增量 | +19（一次性） |
| 写放大 | 仅启动时一次 seed |
| 存储 | 可忽略（< 10 KB） |

---

### P1 · UPGRADE-03 · Peirce 边的符号模态（v0.3 改为多模态）

#### 理论依据

Peirce 三类符号：icon（相似）/ index（指向）/ symbol（约定）。**三类不互斥**——Peirce 自己强调大多数符号是混合的（《Collected Papers》 2.265）。

#### 当前问题

9 类 EdgeRelation 全是 index（`edges.ts:5-14`）。系统无法表达"同构"（icon）和"约定别名"（symbol）。`morphisms.ts:122 resolveKind` 异质组合一律退化为 `structural`。

#### v0.3 关键定位 · 不替代 MorphismKind

用户 #4 明确：边的符号分类**与现有 MorphismKind 正交并存**，不能替代。两者管不同维度：

| 维度 | 关注的问题 | 当前实现 |
|---|---|---|
| `MorphismKind` | 路径合成（**形式**）：两条边能否串成一个态射 | 已实现，按依赖 / 生产 / 演化 / 结构 6 类 |
| `sign_modes` | 符号性质（**意义**）：这条边在指什么意义上指 | UPGRADE-03 新增 |

合成时两个维度独立计算：
- `morphismKind` 仍按现有规则（identity 退化 / 异质退化为 structural）
- `sign_modes` 按下文符号合成规则独立得出

#### 升级设计（v0.3 多模态版）

```typescript
type SignMode = 'icon' | 'index' | 'symbol';

interface WorldEdge {
  // ... 现有字段（relation / domain / weight / meta / ...）

  // ★ v0.3 · 多模态符号性
  sign_modes: SignMode[];                // 一条边可同时具有多种符号性
  dominant_sign_mode: SignMode;          // 主导模态（用于路径合成的快速判定）
  evidence?: SignEvidence;               // 各模态的证据 + 置信
}

interface SignEvidence {
  icon?: {
    confidence: number;                  // 0..1
    basis: 'structural_isomorphism' | 'shape_match' | 'pattern_inferred' | string;
    similarity_score?: number;           // 如有量化的相似度
  };
  index?: {
    confidence: number;
    basis: 'direct_pointer' | 'causal' | 'temporal_adjacency' | string;
  };
  symbol?: {
    confidence: number;
    basis: 'human_stipulated' | 'contract_ref' | 'convention' | string;
    stipulation_ref?: string;            // 约定来源（如 contract id）
  };
}
```

**关键设计原则**（用户 #4 明确）：

1. **不强行单分类**：v0.2 的 `sign_subtype: 'pure' | 'hybrid'` 二元划分被取代为多模态数组
2. **`pattern_match` / `analogous_to`** 这类边天然是多模态的：
   ```typescript
   // 例：pattern_match 边
   {
     relation: 'references',
     sign_modes: ['icon', 'index'],
     dominant_sign_mode: 'icon',
     evidence: {
       icon: { confidence: 0.8, basis: 'structural_isomorphism', similarity_score: 0.92 },
       index: { confidence: 0.6, basis: 'direct_pointer' }
     }
   }
   ```
3. **新关系类型**（独立于符号模态）：
   ```typescript
   // 在 EdgeRelation union 上新增（v0.3 一并落地）
   | 'isomorphic_to'        // 通常 sign_modes=['icon']
   | 'pattern_matches'      // 通常 sign_modes=['icon','index']
   | 'analogous_to'         // 通常 sign_modes=['icon','index']
   | 'aliased_as'           // 通常 sign_modes=['symbol']
   | 'canonically_named'    // 通常 sign_modes=['symbol']
   | 'translates_as'        // 通常 sign_modes=['symbol']
   ```
   注意：每条边的实际 `sign_modes` 由创建者声明（带 evidence），上面只是常见模式提示，不是强制映射。

#### 符号模态合成规则（v0.3）

合成两条边时，`sign_modes` 取**交集 + dominant 优先**：

```typescript
function composeSignModes(a: WorldEdge, b: WorldEdge): { modes: SignMode[]; dominant: SignMode } {
  const intersect = a.sign_modes.filter(m => b.sign_modes.includes(m));
  if (intersect.length > 0) {
    return { modes: intersect, dominant: intersect.includes(a.dominant_sign_mode) ? a.dominant_sign_mode : intersect[0] };
  }
  // 完全不交：合成结果取 union 但置信折半 + 标记 'composite_uncertain'
  const union = Array.from(new Set([...a.sign_modes, ...b.sign_modes]));
  return { modes: union, dominant: 'index' /* 默认最弱主张 */ };
}
```

注意：**这不替代 `morphisms.ts:122 resolveKind`**——MorphismKind 仍按原规则合成（identity / 同 kind / 异质 → structural）。`sign_modes` 是新增的正交维度。

#### 性能预估

| 指标 | 估算 |
|---|---|
| 写放大 | 每条边 +2 字段 + 可选 evidence 对象（~10% 序列化开销） |
| 读放大 | reasoning 层模式发现按 dominant_sign_mode 索引查询 |
| 索引 | `(domain, dominant_sign_mode)` |

---

### ⚠ EXPERIMENTAL · UPGRADE-04B · C-Language 中间表示（v0.3 移出主线）

> **v0.3 状态变更**：v0.2 在 Wave 5.4 主线 → v0.3 标 EXPERIMENTAL，**不进主线路线图**。
> **触发**：用户 #5 — "让 LLM 稳定输出 C-Expression 应作为实验项，不应挡住对象层符号注册"
> **依赖**：4A（已落地）+ 03（已落地）+ 阶段 A 遵循度门槛通过

#### 当前问题

行为层归约 `confidence < 0.7` → degrade `remember`，含义被吞。

#### 升级设计

LLM 归约时先输出 C-表达式（约束在 19 符号空间），再翻译为 BehaviorType。

#### ★ C-Language BNF 文法（v0.2 新增）

```bnf
<c_expression>     ::= <atomic> | <composite>
<atomic>           ::= <dynamic_symbol> | <basic_pointer> | <system_pointer>
<dynamic_symbol>   ::= "⊕" | "⊖" | "⊗" | "⊘" | "⊙" | "⊚"           ; 6 动力
<basic_pointer>    ::= "→" | "↔" | "↑" | "↓" | "↻" | "↺"           ; 6 基础指带
<system_pointer>   ::= "⟁" | "⟢" | "⟣" | "⟤" | "⟥" | "⟦" | "⟧"     ; 7 系统指带
<composite>        ::= <atomic> "::" <atomic>                       ; 串联
                     | <atomic> "||" <atomic>                       ; 并联
                     | "(" <c_expression> ")" "*" <integer>          ; 重复
```

LLM 输出受 `response_format = json_object` 约束 + 后处理校验是否符合 BNF。

#### ★ 分阶段 LLM 遵循度验证（v0.2 新增）

deepseek feasibility #3："19 符号组合空间可能爆炸 + LLM 稳定遵循依赖 fine-tuning"——这里给分阶段验证：

**阶段 A**（验证遵循度，不改归约链路）：
- 在现有 `BehaviorRecord` 基础上**额外**让 LLM 输出 C-Expression 字段
- 抽 100 条真实事件，统计：
  - LLM 输出符合 BNF 的比例（目标 ≥ 90%）
  - C-Expression → BehaviorType 翻译表覆盖率（目标 ≥ 80%）
- 不通过则**不上线** 4B

**阶段 B**（受约束采样，仍保留兜底）：
- LLM 输出受 BNF 约束（用 grammar-constrained decoding 或后处理 reject sampling）
- C-Expression 作为优先输出，BehaviorType 作为次要兜底
- 翻译失败 → `pending_translation` 队列（不 degrade 到 remember）

**阶段 C**（C-Expression 为主，BehaviorType 派生）：
- 完全切换：先出 C-Expression，再翻译

如阶段 A 不通过 → 4B 退化为"仅做标注"（不做中间表示），相当于只增 `c_annotated_as` 边。

#### 性能预估

| 指标 | 估算 |
|---|---|
| LLM 调用增量 | 每次归约 +200-400 输出 tokens（C-Expression 串） |
| 翻译延迟 | 翻译表查表 < 1ms |
| 翻译失败率 | 阶段 A 测得后定 |

---

### P2 · UPGRADE-05 · Lotman semiosphere：跨世界边界翻译协议（v0.3 校正）

#### 理论依据

Lotman 符号圈：边界翻译总是有损的，边界本身是 active translator。

#### 当前现状（v0.3 校正）

`CrossWorldEdge` **已经在源码 `edges.ts:28-37` 存在**：

```typescript
// 源码现状
export interface CrossWorldEdge {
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

UPGRADE-05 不是"新增 CrossWorldEdge"，而是**给已有的 CrossWorldEdge 扩字段**。

#### 升级设计（扩字段，非新增）

```typescript
// 在现有 CrossWorldEdge 上扩字段
export interface CrossWorldEdge {
  // ── 现有字段（不动）──
  id: string;
  from_domain: string;
  from_node_id: string;
  to_domain: string;
  to_node_id: string;
  relation: "cross_ref" | "cross_depends";
  meta?: Record<string, any>;
  created_at: number;

  // ── v0.3 新增 ──
  translation?: TranslationProtocol;     // 可选（兼容期），cutover 后必填
}

interface TranslationProtocol {
  protocol: 'alias' | 'projection' | 'lossy_map' | 'opaque' | 'isomorphic';
  loss_descriptor?: string;              // lossy_map 必填："丢了什么"
  reverse_resolvable: boolean;
  basis: 'human_stipulated' | 'auto_derived' | 'contract';
  basis_ref?: string;
}
```

Coherence Engine 新规则：
- 创建 CrossWorldEdge 时若 `FEATURE_FLAGS.CROSS_WORLD_TRANSLATION === 'enforced'`，protocol 必填
- `lossy_map` 必填 `loss_descriptor`
- `opaque` 不允许下游 composition 推理（边界停下）

#### v0.3 依赖修订（触发 deepseek 二审 priority #1）

deepseek 二审指出：UPGRADE-05 不需要 UPGRADE-01（Peirce 三元节点）。**v0.3 解耦** — UPGRADE-05 仅依赖现有 CrossWorldEdge + 节点 ID，可独立交付。

#### 实施路径

1. 现有 CrossWorldEdge 历史数据迁移：所有未声明 protocol 的边默认 protocol = `opaque`
2. API 在 `FEATURE_FLAGS.CROSS_WORLD_TRANSLATION === 'enforced'` 时强制 protocol 必填
3. Reasoning 层 emergence_suggestion 加 hint："X / Y 疑似 isomorphic"

#### 性能预估

| 指标 | 估算 |
|---|---|
| 跨世界边数估算 | 每 world 平均 ~500 跨边（10 worlds 共 ~5k） |
| 存储增量 | 每边 +200 bytes（protocol + descriptor） |

---

### ⚠ EXPERIMENTAL · UPGRADE-06 · Greimas 方阵化（v0.3 进一步降级）

> **v0.3 状态**：方案 A（UI 分组）保留为可做项；方案 B 降级为可选观察期；方案 C 移除。**不重构核心 IntentTensor**。
> **触发**：用户 #6 — "用张力守恒把 7 维压成三组对立轴，工程上只是新一层归一化。先做 UI 分组或冲突检测，不要重构核心 IntentTensor。"

#### 降级理由

v0.1 / v0.2 的"张力守恒律"（`stability + exploration ≈ envelope`）实质是**加权归一化 + 削足适履**，引入 envelope_constraints 超参数后失去严格数学意义，理论收益不确定。**核心 IntentTensor 不动**。

#### 当前问题（不变）

`autonomous_engine.ts:24-35` 的 DefaultStrategy 把 4 个 reasoning signal 硬映射到 7 维，其中 **coherence / expression / importance 直接给 0.5**——这 3 维没有所指。但**这是 DefaultStrategy 的 bug，不是 IntentTensor 设计的根本问题**——可以通过新的 Strategy 修复，不需要重构张量。

#### ✓ 方案 A · UI 侧分组（v0.3 主推 · 唯一推荐）

**不改 IntentTensor 任何字段**。仅在 UI / API 响应中按 Greimas 方阵分组展示：

```typescript
// API 响应增强（响应包装层做，不动核心）
interface IntentTensorResponseGrouped {
  raw: IntentTensor;                     // 原始 7 维不变
  greimas_grouping?: {                   // 可选展示分组
    rhythm:      { stability: number; exploration: number };
    evolution:   { completeness: number; expansion: number };
    externality: { coherence: number; expression: number };
    pivot:       { importance: number };
  };
}
```

**0 风险**：仅展示语义，不改张量。

#### ⚠ 方案 B · 冲突观察记录（v0.3 降级为可选）

**v0.3 收紧**：方案 B 仅作为**只读观察机制**，不改 IntentTensor 结构。如果想了解"是否存在矛盾态"，独立记录到 `intent_contradictions_log` 表（不进张量字段）：

```typescript
// 独立日志表（不动 IntentTensor）
interface IntentContradictionLog {
  tensor_id: string;
  ts: number;
  pair: ['stability', 'exploration'] | ['completeness', 'expansion'] | ['coherence', 'expression'];
  sum: number;
  severity: 'flag' | 'warn';             // ★ v0.3 删除 'reject'（不强制）
  human_reviewed?: boolean;
}
```

仅做观察分析，不参与 Blender 决策。

#### ✗ 方案 C · 严格方阵（v0.3 移除）

不再保留。如未来真有信号支撑，单独立项再讨论。

#### v0.3 路径

- **如做**：仅方案 A（UI 分组），约 0.5 sprint，可独立完成
- **不进主线路线图**
- 方案 B 仅在方案 A 落地 ≥ 3 个月、积累足够数据后再考虑

#### DefaultStrategy 的 0.5 硬编码问题（v0.3 单独处理）

这是 IntentTensor 设计无关的实现 bug。修复方案（不在 UPGRADE-06 范围内）：
- 新增 `RichDefaultStrategy`：从 reasoning 层 / Coherence Engine 取 `coherence_score`、从 behavior 层取 `expression_pressure` 等真实信号
- 这是**普通 bug 修复**，不需符号学理论，约 0.3 sprint 完成
- 不挂在 UPGRADE-06 上 → 单独建 issue 修

---

### P3 · UPGRADE-07 · Eco 语义场守门员 + 涌现前移到行为层

#### 理论依据

Eco：解释必须落在 semantic field 合法点上；语义场可演化但需 community 认证。

#### ★ 语义场形式化定义（v0.2 新增 · 触发 missing #2）

deepseek missing #2："语义场缺形式化定义"——这里给完整定义。

**语义场 SemanticField**：

```typescript
interface SemanticField {
  field_id: string;                      // 例：'behavior_field'
  // ─── 几何定义（连续侧）───
  centroid_embedding: number[];          // 场中心向量
  radius: number;                        // 场半径（最大允许向量距离）
  density_threshold: number;             // 边界密度阈值
  // ─── 符号定义（离散侧）───
  registered_concepts: string[];         // 已注册的 concept 节点 id
  registered_symbols: string[];          // 已注册的 symbol 节点 id
  // ─── 演化记录 ───
  expansion_history: Array<{
    ts: number;
    new_concept: string;
    triggered_by: 'human_register' | 'auto_emergence' | 'community_consensus';
  }>;
}

interface SemanticFieldCheck {
  result: 'in_field' | 'boundary' | 'out_of_field';
  distance_to_centroid: number;
  nearest_registered: { id: string; type: 'concept' | 'symbol'; distance: number };
  recommendation: 'accept' | 'flag_fuzzy' | 'trigger_expansion';
}

function checkSemanticField(
  candidate_understanding: string,
  field: SemanticField
): SemanticFieldCheck {
  const emb = embed(candidate_understanding);
  const distance = cosineDistance(emb, field.centroid_embedding);

  if (distance < field.radius * 0.7) return { result: 'in_field', /* ... */ };
  if (distance < field.radius)       return { result: 'boundary', /* ... */ };
  return { result: 'out_of_field', /* ... */ };
}
```

**边界规则**：
- `in_field`：直接归类
- `boundary`：归类 + 标 fuzzy + 累计计数（连续 N 次 boundary 触发"概念澄清"任务）
- `out_of_field`：触发"行为类型扩张"流程，进入 `pending_field_expansion` 队列

**演化机制**：
- 自动扩张：连续 5 次 out_of_field 在同一向量簇 → 生成 `EmergentConcept` 候选
- 人审通过：注册新 concept + 更新 field.registered_concepts + 重算 centroid（EMA）
- 社区共识：3 个不同 source 标记一致 → 自动通过

#### 实施路径（v0.3 修订 · 解耦 4B）

deepseek 二审 priority #2 指出：语义场只需 embedding + concept/symbol 注册，4B（C-Language 中间表示）非必要。**v0.3 修订**：

- 强依赖：UPGRADE-04A（SymbolNode 注册）+ concept 节点（来自 UPGRADE-02 双层 schema 内嵌）
- 可选依赖：UPGRADE-04B（如果 4B 实验项落地，可作为额外输入；但 UPGRADE-07 不阻塞 4B）

1. 新增 `semantic_fields` 表
2. 启动时为 6 类 BehaviorType 各建一个 field（centroid 由历史 BehaviorRecord embedding 平均）
3. 行为层归约后追加语义场检查（输入：归约后的 understanding 文本 → embedding）
4. `out_of_field` 进入 `pending_field_expansion`，原 `remember` degrade 路径保留作为最终兜底

---

### P3 · UPGRADE-08 · Barthes 二级符号 + 节点生命周期阶段

> v0.2 加注理论简化声明（rigor #3）+ 补时间性演化阶段（missing #3）

#### 理论依据 + 简化声明

Barthes 的"神话"理论：第一层符号被整体当作第二层符号的能指，应用于意识形态构建。

**v0.2 声明**：本设计将 Barthes 二级符号工程化简化为"节点的修辞角色"——是**受 Barthes 启发**的概念迁移，**非严格神话学实施**。原 Barthes 关心意识形态如何隐藏意指，工程实现只取"元角色"层这一概念。

#### 升级设计

```typescript
type RhetoricalRole =
  | 'prototype'          // 原型：早期探索
  | 'canonical'          // 规范：模式发现锚点
  | 'exemplary'          // 范例：教学样本
  | 'boundary_case'      // 边界
  | 'counter_example';   // 反例
```

#### ★ 节点生命周期阶段理论（v0.2 新增）

deepseek missing #3："时间性演化模型缺失"——这里补。

**阶段（lifecycle stage）正交于 status**：

```typescript
type LifecycleStage =
  | 'genesis'          // 创世：刚创建，尚未被广泛引用
  | 'establishing'     // 立稳：被引用次数增加，schema 趋稳
  | 'canonical'        // 经典：被设为锚点，rhetorical_role = canonical
  | 'mature'           // 成熟：interpretant chain 已收敛
  | 'aging'            // 衰老：长期未被引用 / 被新版替代
  | 'archived'         // 归档：移出主索引但保留
  | 'resurrected';     // 复活：从 archived 被重新激活（场景演化导致）
```

**阶段转换规则**：

| 当前 | 触发条件 | 下一阶段 |
|---|---|---|
| genesis | 被引用次数 ≥ 3 且年龄 > 7 天 | establishing |
| establishing | interpretant chain 收敛 + 7 天无 schema 变更 | canonical（如被人审标） / mature |
| canonical | rhetorical_role 被改 | mature |
| mature | 30 天无引用增长 | aging |
| aging | 90 天无引用 | archived |
| archived | 被新事件引用 | resurrected |
| resurrected | 引用稳定 7 天 | establishing |

**阶段在 reasoning 层的用途**：
- canonical / mature 节点是模式发现的种子
- aging 节点优先做 stale 检查
- resurrected 节点触发"场景回归"信号

#### 不依赖

仅依赖 UPGRADE-01（interpretant chain）做收敛判定。

---

### P1 · UPGRADE-09 · Saussure 差异性边（v0.3 提升 · 与 UPGRADE-03 捆绑）

> v0.2 P3 → **v0.3 提升至 P1**，与 UPGRADE-03 同 Wave 5.3 捆绑实施
> 触发：deepseek 二审 priority #3 — "实施成本极低，可与 UPGRADE-03 一起做"

#### 理论依据

Saussure《普通语言学教程》核心洞见：**意义不在符号自身，而在符号与其他符号的差异中**（"在语言里只有差异"）。一个概念是 X 因为它不是 Y 不是 Z。

#### 当前问题

世界模型几乎没有差异性建模——除了 evolves_from（时间差异）外，没有共时维度的对立 / 同义 / 对比关系。

#### 升级设计

```typescript
// 差异性边（symbol 类，因为差异是约定的）
type DifferentialRelation =
  | 'synonym_of'         // 同义（不同能指 → 同所指）
  | 'antonym_of'         // 反义
  | 'contrast_with'      // 对比（不是反义但有显著差异）
  | 'paradigmatic_with'  // 共类（同一聚合关系中的姊妹符号）
  | 'differs_from';      // 通用差异（带 dimension 字段）

interface DifferentialEdgeMeta {
  dimension?: string;    // 在哪个维度差异（如 'speed' / 'cost' / 'abstraction_level'）
  basis: 'stipulated' | 'observed' | 'computed';
  asymmetric?: boolean;  // 差异是否对称（synonym/antonym 对称，differs_from 可不对称）
}
```

#### 收益

- **Reasoning 层模式发现**：差异网络上的"对立配对"是模式（如"高 cost ↔ 低 cost"是一对范畴）
- **C-Language 19 符号的内部结构**显式：`paradigmatic_with` 边连接同 class 的符号（6 动力符号互为 paradigmatic）
- **概念聚合分析**：同义/反义边形成的子图揭示概念簇
- **错误检测**：节点 X 同时声明 `synonym_of Y` 和 `antonym_of Y` → reject

#### 实施路径

1. 边新增 5 类 DifferentialRelation（属 symbol 类，依赖 UPGRADE-03 已落地）
2. seed 19 个 C-symbol 之间的 `paradigmatic_with` 边
3. Reasoning 层加 `differential_pattern_discovery` 子模块
4. Coherence Engine 加规则：禁止同节点对的矛盾差异声明

#### 不依赖（v0.2）

- 不依赖 UPGRADE-01
- 不依赖 UPGRADE-02
- ✓ 依赖 UPGRADE-03（symbol 类边类型）

#### 性能预估

| 指标 | 估算 |
|---|---|
| 边数增量 | +5-10% |
| 写放大 | 一次性 seed（19 符号 × ~5 边 = 95 边） |

---

## 4. 实施路线图（v0.3 修订）

### 主线（12 sprints / 约 24 周）

| 阶段 | 项目 | 估算 | 风险 | 前置 |
|---|---|---|---|---|
| **Wave 5.1** | UPGRADE-02：Hjelmslev 双层（仅阶段 A 单 domain 双读实验） | 1-2 sprint | 中 | 无 |
| **Wave 5.1** ⚡并行 | UPGRADE-04A：SymbolNode 注册 + 标注 + 查询 | 0.5 sprint | 低 | 无 |
| **Wave 5.2** | UPGRADE-01：Peirce 三元节点 + Interpretant 链 + 5 项基准测试 | 1.5 sprint | 中 | 无 |
| **Wave 5.3** | UPGRADE-03：边的多模态符号性（sign_modes 数组） | 1.5 sprint | 中 | 无（与 01 无强依赖，建议 01 先稳） |
| **Wave 5.3** ⚡同捆 | UPGRADE-09：Saussure 差异性边 | 0.5 sprint | 低 | 与 03 同 Wave |
| **Wave 5.4** | UPGRADE-02 阶段 B：滚动迁移其他 domain（仅 A 通过后） | 视情况 | 中 | 5.1 阶段 A 全过 |
| **Wave 6.1** | UPGRADE-05：CrossWorldEdge 扩字段 + 翻译协议 | 1 sprint | 低 | 无（v0.3 解耦） |
| **Wave 7.1** | UPGRADE-07：Eco 语义场（4A + concept 注册即可） | 1.5 sprint | 中 | 4A + 02 阶段 A |
| **Wave 7.2** | UPGRADE-08：Barthes 修辞角色 + 生命周期阶段 | 1 sprint | 低 | 01 |

### 实验项（不进主线 · 视信号决定）

| 项目 | 状态 | 触发条件 |
|---|---|---|
| **UPGRADE-04B**：C-Language 中间表示 | EXPERIMENTAL | 4A 落地 ≥ 2 个月 + LLM 遵循度阶段 A 验证通过（500 条样本，BNF 通过率 ≥ 90%） |
| **UPGRADE-06**：Greimas 方阵 | EXPERIMENTAL | 仅方案 A（UI 分组）可独立做；方案 B 需方案 A 落地 ≥ 3 个月数据支撑 |

### 关联 bug 修复（不在升级范围）

- `autonomous_engine.ts:24-35` 硬编码 0.5 → 单独建 issue 修，不挂 UPGRADE-06

**关键变化（v0.3 vs v0.2）**：
- UPGRADE-02 拆为阶段 A（Wave 5.1，硬门槛）+ 阶段 B（Wave 5.4，仅 A 通过后）
- UPGRADE-04B 移出主线
- UPGRADE-06 大幅降级，主推方案 A
- UPGRADE-09 提升至 P1，与 UPGRADE-03 同 Wave
- UPGRADE-05 解耦 UPGRADE-01
- UPGRADE-07 解耦 UPGRADE-04B

---

## 5. 验证实验（最小可行）

**实验**：把 `Article`（SEO 域的 Structure）做 Hjelmslev 双层改造（UPGRADE-02 单点验证）。

**改造前**：
```json
{
  "schema": {
    "title": "string",
    "body": "string",
    "search_intent": "string"
  }
}
```

**改造后**：
```json
{
  "expression": {
    "format": "json",
    "fields": { "title": "string", "body": "string", "search_intent": "string" }
  },
  "content": {
    "domain": "seo",
    "concept_refs": [
      { "concept_id": "search_intent", "role_in_structure": "primary_classifier" },
      { "concept_id": "authority_signal", "role_in_structure": "ranking_factor" }
    ],
    "invariants": [
      { "id": "INV-01", "expression": "title.length >= 5", "severity": "hard" }
    ]
  }
}
```

**评估指标**（v0.2 量化）：

| 指标 | 目标 | 通过线 |
|---|---|---|
| Composition Engine IO 匹配精度提升 | ≥ +5% | ≥ +2% |
| concept_ref 引用注册率 | ≥ 95% | ≥ 80% |
| Reasoning 发现新 gap 类型 | ≥ 1 类 | ≥ 1 类 |
| API p99 延迟变化 | < +10% | < +20% |
| 改造时长 | ≤ 2h | ≤ 4h |

**通过条件**：5/5 达通过线 → 全面铺开 Wave 5.1。
**降级条件**：3/5 达通过线 → 缩小范围到单 domain 试点。
**回滚条件**：< 3/5 → feature flag → off，重审假设。

---

## 6. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 理论过度抽象，工程难落地 | 升级停滞 | 每个 P0/P1 都先做最小验证实验（§5） |
| 旧节点 / 旧边迁移成本 | 数据债务 | 详见 UPGRADE-02 迁移工具链 |
| LLM 输出更难约束（C-Language BNF） | 归约失败率上升 | UPGRADE-04B 阶段 A 验证遵循度，不通过则降级 |
| 性能：interpretant 表膨胀 | 数据库压力 | 见 UPGRADE-01 收敛与归档 |
| 团队符号学认知成本 | 协作摩擦 | 内部分享会 + 关键决策模板 |
| 致命一问：unlimited semiosis 不收敛 | 概念漂移 | UPGRADE-01 的 4 重收敛机制（dedup / damping / 收敛态判定 / drift damping） |

---

## 7. ★ 工程安全性（v0.2 新增 · 触发 missing #4）

### 7.1 Feature flag 全局清单

```typescript
// config.ts
export const FEATURE_FLAGS = {
  // UPGRADE-01
  PEIRCE_TRIAD_MODE: 'off' | 'shadow' | 'dual_write' | 'cutover',
  // UPGRADE-02
  SCHEMA_DUAL_LAYER_MODE: 'off' | 'shadow' | 'dual_write' | 'cutover',
  // UPGRADE-03
  EDGE_SIGN_TYPE: 'off' | 'on',
  // UPGRADE-04A / 4B
  SYMBOL_NODE_ENABLED: boolean,
  C_LANGUAGE_INTERMEDIATE: 'off' | 'shadow' | 'phase_a' | 'phase_b' | 'phase_c',
  // UPGRADE-05
  CROSS_WORLD_TRANSLATION: 'opaque_default' | 'enforced',
  // UPGRADE-06
  GREIMAS_SQUARE: 'off' | 'ui_grouping' | 'observation_only' | 'strict',
  // UPGRADE-07
  SEMANTIC_FIELD_GUARD: 'off' | 'observe' | 'enforce',
  // UPGRADE-08
  RHETORICAL_ROLE: 'off' | 'on',
  LIFECYCLE_STAGE: 'off' | 'on',
  // UPGRADE-09
  DIFFERENTIAL_EDGES: 'off' | 'on',
};
```

### 7.2 降级开关（紧急止血）

每个升级必须支持：
- **单 domain 关闭**：`FEATURE_FLAGS.X = 'off' for domain Y`（覆盖式）
- **单 API 关闭**：路由级降级（返回 v1 行为）
- **数据保留**：关闭不删数据，只切读路径

### 7.3 API 版本控制

```
/api/v1/...                            ← 现有
/api/v2/...                            ← 新增（含 Peirce / Hjelmslev 字段）
/api/v1/nodes/:id?version=v2           ← 兼容期：v1 路由可选返回 v2 字段
```

v1 维持 90 天后下线（v2 稳定上线后）。

### 7.4 灰度策略

每个 P0/P1 升级遵循 5 阶段：

```
shadow（仅计算不落盘）
   ↓ 7 天 + 一致性 99%
dual_write（双写）
   ↓ 7 天 + 一致性 100%
read_v2（v2 为主，v1 fallback）
   ↓ 7 天 + 错误率 < 0.1%
cutover（v2 权威）
   ↓ 30 天观察期
deprecate_v1（v1 字段标记 deprecated）
```

### 7.5 监控指标（按升级）

| 升级 | 关键指标 | 告警阈值 |
|---|---|---|
| UPGRADE-01 | interpretant 写入 QPS / 链平均长度 / 收敛率 | 链 > 100 / 收敛率 < 50% |
| UPGRADE-02 | composition 精度差异 / migration 进度 | 精度 v2 < v1 |
| UPGRADE-04B | LLM C-Expression BNF 通过率 | < 90% |
| UPGRADE-05 | 跨世界翻译失败率 | > 5% |
| UPGRADE-07 | out_of_field 比例 / field 扩张速度 | 扩张 > 10/day |

---

## 8. ★ 性能影响评估表（v0.2 新增 · 触发 feasibility #4）

| 升级 | 写放大 | 读放大 | 存储增量 | 索引增量 | 备注 |
|---|---|---|---|---|---|
| UPGRADE-01 | +0.6×（dedup） | 默认不读 | +2.4 KB/节点 | +2 索引 | 见性能预估 |
| UPGRADE-02 | +10% | **-30%**（穿透消除） | +30%/structure 节点 | +2 索引 | 读路径净收益 |
| UPGRADE-03 | +5% | +1 索引查询 | +1 字段/边 | +1 索引 | 收益视 reasoning 用量 |
| UPGRADE-04A | 一次性 | < 0.1 ms（symbol 查表） | +10 KB | +1 索引 | 几乎免费 |
| UPGRADE-04B | LLM +200-400 tokens | 翻译表 < 1ms | C-Expression 字段 | - | LLM cost 增 |
| UPGRADE-05 | +200 bytes/边 | - | 5k × 200 = 1 MB | +1 索引 | 几乎免费 |
| UPGRADE-06（A） | 0 | UI 侧 | 0 | 0 | 纯展示 |
| UPGRADE-06（B） | +100 bytes/tensor | - | < 1 MB | 0 | 仅观察 |
| UPGRADE-07 | embedding 计算 | field check < 5ms | +1 KB/field | +1 索引 | 依赖 embedding 服务 |
| UPGRADE-08 | +2 字段/节点 | +5% | +50 bytes/节点 | +1 索引 | 几乎免费 |
| UPGRADE-09 | +5-10% 边数 | +1 索引查询 | +5-10% 边表 | +1 索引 | 视用量 |

**全部启用估算**：节点表 +35%；边表 +15-20%；新增 interpretants/concepts/symbols/semantic_fields 4 张表共 ~300 MB（10 万节点规模）；读路径在 UPGRADE-02 净收益 -30% 的带动下整体 **持平或更快**。

---

## 9. 与现有架构的兼容性

- **5 层架构不破**：所有升级在层内做，不引入跨层新依赖
- **范畴论保留**：MorphismKind 与 SignType 正交，可共存
- **API 向后兼容**：旧字段保留作为派生 cache，新字段可选（v1 维持 90 天）
- **MCP 工具兼容**：现有 15 个工具不动，新增 6-8 个：
  - `add_interpretant` / `get_interpretants` / `compact_interpretants`
  - `register_concept` / `lookup_concept`
  - `lookup_symbol`（UPGRADE-04A）
  - `cross_translate` / `check_field_membership`

---

## 10. 附录：理论速查表

### Saussure
- **能指 / 所指**：符号载体 vs 概念
- **差异性**：意义来自系统内部的差异（v0.2 落地：UPGRADE-09）

### Peirce
- **三元符号**：representamen / object / interpretant
- **三类符号**：icon（相似）/ index（指向）/ symbol（约定）
- **无限符号过程**：解释项可被进一步解释（**工程对策**：UPGRADE-01 收敛与终止）

### Hjelmslev
- **表达层 / 内容层** × **形式 / 实质** = 4 象限（v0.2 实施：UPGRADE-02）

### Lotman
- **符号圈**：文化作为符号系统的整体
- **边界翻译**：符号穿过边界必经翻译（v0.2 实施：UPGRADE-05）

### Greimas
- **符号方阵**：对立 + 矛盾 + 蕴含 4 项关系（v0.2：降为实验项 UPGRADE-06）

### Eco
- **语义场**：意义的局部区域（v0.2 形式化：UPGRADE-07）
- **过度解释**：解释超出语义场合法范围

### Barthes
- **二级符号**：第一层符号整体作为第二层的能指（v0.2：工程化简化 UPGRADE-08）

---

## 11. v0.3 vs v0.2 vs v0.1 关键差异速查

| 项 | v0.1 | v0.2 | v0.3 |
|---|---|---|---|
| 升级点数量 | 8 | 9 | 9（同） |
| UPGRADE-02 迁移 | 30 天迁完 100k（口号） | 灰度 5 阶段 + 250 人时估算 | 阶段 A 单 domain 双读实验作为硬门槛；阶段 B 仅 A 过后 |
| UPGRADE-03 边分类 | 单 sign_type | sign_type + sign_subtype (pure/hybrid) | **多模态 sign_modes[] + dominant + evidence**；与 MorphismKind 正交 |
| UPGRADE-04 | 一体（依赖 03） | 4A（P0 并行）+ 4B（P1 主线） | 4A 主线 / **4B 移出主线（EXPERIMENTAL）** |
| UPGRADE-05 | 新增 CrossWorldEdge | 新增 CrossWorldEdge | **校正：源码已存在，改为扩字段**；解耦 UPGRADE-01 |
| UPGRADE-06 (Greimas) | Wave 6.2（主线） | P3 实验项（A/B/C 三方案） | EXPERIMENTAL（仅方案 A 可做）；方案 C 移除；不重构核心 IntentTensor |
| UPGRADE-07 | 依赖 04B | 依赖 04B + 4A | **解耦 04B**，仅强依赖 4A + concept |
| UPGRADE-09 | - | P3 | **P1，与 03 同 Wave 5.3 捆绑** |
| 节点类型枚举 | 冲突 | 6 类 + 本体关系 | 同 v0.2 |
| 致命一问回应 | 无 | 4 重机制 | **加 semantic_hash + drift_score 字段；显式阈值表；归档 hot/warm/cold 3 层；5 项基准测试** |
| 工程安全性 | 散落 | §7 集中 | 同 v0.2 |
| 性能评估 | 缺 | §8 全表 | 同 v0.2 |
| 源码行号 | 估的 | 估的 | **核对一致** |

---

> **下一步**：本文档 v0.3 提交 deepseek-v4-pro 第三轮复审，目标 GO（≥85）。
