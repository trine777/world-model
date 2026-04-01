# World Model 范畴论基础：校准版

## 定位

**范畴论不是 World Model 的"数学等价物"，而是它的结构设计语言 + 组合正确性语言 + 跨层映射语言。**

它回答三件事：
1. 什么东西可以被安全组合
2. 不同表示层之间怎样保持结构
3. 推理/演化/映射过程的哪些性质必须保持不变

> World Model 可被视为一个由世界节点与关系边生成的路径范畴；
> 其上叠加 IO 签名的可满足结构、版本演化结构与跨表示层的函子映射。
> 范畴论在该系统中的核心作用，不是替代工程实现，而是为"组合、演化、映射、局部化"提供统一的设计语言与正确性约束。
> 更高级的结构（如预层、自然变换、极限/余极限、Kan 扩展）可作为后续形式化研究方向，在局部上下文、适配链与结构补全机制被充分显式化后逐步引入。

---

## 四层范畴骨架

### 第 1 层：世界图的路径范畴（结构层）

| 概念 | 映射 | 代码 |
|------|------|------|
| 对象 | `AnyWorldNode` | [nodes.ts](file:///Users/trine/windborneos/world_model/src/object_layer/nodes.ts) |
| 生成态射 | `WorldEdge`（8 种 typed edges） | [edges.ts](file:///Users/trine/windborneos/world_model/src/object_layer/edges.ts) |
| 复合 | 路径组合（path composition） | [world_graph.ts](file:///Users/trine/windborneos/world_model/src/object_layer/world_graph.ts) |
| 恒等 | 空路径 / identity edge（**当前缺失，需显式化**） | — |

> [!IMPORTANT]
> `WorldGraph` 不是直接等于一个范畴，而是定义了一个带类型标签的有向图。在此图上可以构造出一个自由范畴 `Free(WorldGraph)`，其中对象是节点，态射是可组合路径。

**当前状态**：✅ 扎实成立。最稳的一层。

---

### 第 2 层：IO 签名的可满足范畴（组合正确性层）

| 概念 | 映射 | 代码 |
|------|------|------|
| 对象 | `IOSignature = { fields: Record<string, IOType> }` | [io_match_engine.ts](file:///Users/trine/windborneos/world_model/src/shared/io_match_engine.ts) |
| 态射 | 可满足关系（A.output ⪯ B.input） | 同上 |
| 恒等 | signature 自反性 | 隐式 |
| 复合 | 可满足关系的传递性 | [composition_engine.ts](file:///Users/trine/windborneos/world_model/src/law_layer/composition_engine.ts) |

> [!NOTE]
> `IOMatchResult` **不是态射本身**，而是"该态射是否存在/如何存在"的检查结果（proof object）。当前系统更接近一个**薄范畴（thin category）**或**拟序集**：若 A.output 可满足 B.input，记作 A ⪯ B，关系具备自反性与传递性。
>
> 若要升级为真正的类型变换范畴，态射应是显式的 schema 转换程序（字段投影、重命名、类型提升、默认值填充、adapter 应用），而非仅仅是兼容性判定。

**当前状态**：⚠️ 方向正确，但需从"兼容关系系统"升级为显式变换范畴。

---

### 第 3 层：版本演化范畴（时间层）

| 概念 | 映射 | 代码 |
|------|------|------|
| 对象 | 同一概念节点的不同版本 | [nodes.ts](file:///Users/trine/windborneos/world_model/src/object_layer/nodes.ts) `version` 字段 |
| 态射 | `evolves_from` 边 | [edges.ts](file:///Users/trine/windborneos/world_model/src/object_layer/edges.ts) |
| 复合 | `getVersionChain()` 链追踪 | [world_graph.ts](file:///Users/trine/windborneos/world_model/src/object_layer/world_graph.ts) |
| 不变量 | 无环、无断链、祖先连通 | [evolution_engine.ts](file:///Users/trine/windborneos/world_model/src/law_layer/evolution_engine.ts) |

> [!NOTE]
> 在单链场景下更接近一个**线性预序**。只有在允许多分支演化、合并、rewrite、upgrade path 对比时，才会升级为更一般的演化路径范畴。

**当前状态**：✅ 成立，但需注意不要高估复杂度。

---

### 第 4 层：表示之间的函子（跨层映射层）

| 函子 | 方向 | 代码 |
|------|------|------|
| F_wc | World → CLanguage | [interpreter.ts](file:///Users/trine/windborneos/world_model/src/clanguage/interpreter.ts) `mapToWorldModel()` |
| F_cw | CLanguage → World | [types.ts](file:///Users/trine/windborneos/world_model/src/clanguage/types.ts) `CToWorldMapping` |
| F_exec | World → 可执行工作流 | [reasoning_layer/](file:///Users/trine/windborneos/world_model/src/reasoning_layer/) |

当前只有映射的雏形，尚未验证**仿函数公理**：
- `F(id_A) = id_{F(A)}`（恒等保持）
- `F(g ∘ f) = F(g) ∘ F(f)`（组合保持）

**当前状态**：⚠️ 雏形存在，需接口化 + 公理测试。

---

## 两个附属结构的定位

### Intent 系统

**当前定位**：定义在局部 world context 上的 **valuation system**（上下文赋值系统）。

> [!WARNING]
> 不能直接称为预层（presheaf）。缺少两个关键件：
> 1. **Restriction map**：大上下文 U 缩到子上下文 V ⊆ U 时，`Intent(U)` 如何限制为 `Intent(V)`
> 2. **函子性**：连续缩两次 = 一次到位
>
> 等补上 restriction 规则后，再考虑升级。

### Emergence 系统

**当前定位**：在部分世界图上的**结构补全与候选扩张机制**。

> [!WARNING]
> 不能直接称为余极限或 Kan 扩展。当前实现（[emergence_suggestion.ts](file:///Users/trine/windborneos/world_model/src/reasoning_layer/emergence_suggestion.ts)）是启发式推理系统。需先形式化"已知子图""扩张目标域""最优延拓准则"，才能讨论 universal property。

---

## 工程落地：6 个具体机制

### 1. 定义正式的 Morphism 类型体系

当前只有一个笼统的 `WorldEdge`，应分化为：
- `structural_morphism`
- `dependency_morphism`
- `production_morphism`
- `evolution_morphism`
- `identity_morphism`
- `adapter_morphism`

### 2. 组合统一接口

```typescript
compose(f: Morphism, g: Morphism): Morphism
identity(A: WorldNode): Morphism
isComposable(f: Morphism, g: Morphism): boolean
```

### 3. 区分"边"与"路径态射"

推理的核心发生在路径层（两跳依赖、三跳生产链、adapter 链、version lineage），不提升到路径态射层，理论收益会卡死在一阶邻接表。

### 4. IO Adapter 显式化为可组合对象

每个 adapter 具有：source signature、target signature、transform semantics、cost/loss/reversibility、composition support。

### 5. Functor 测试框架

不是写接口就完事，要真测：identity preservation、composition preservation、round-trip stability（双向映射时）。

### 6. 定义"局部上下文"

什么叫一个 local world context？候选定义：subgraph、domain slice、neighborhood around node、workflow fragment、intent-relevant view。这是未来 presheaf 化的前提。

---

## 推进优先级

### 第一优先级（结构基础，直接工程收益）

| # | 机制 | 收益 |
|---|------|------|
| 1 | Path category 明确化 | 推理从邻接提升到路径级 |
| 2 | Identity morphism | 清理"空操作 / pass-through"的脏边角 |
| 3 | Composition API | 范畴论从旁白变成代码结构 |
| 4 | IO 可满足关系形式化 | 类型安全组合的基础 |
| 5 | Functor 测试框架 | 跨层映射正确性的自动保障 |

### 第二优先级（结构深化）

| # | 机制 |
|---|------|
| 6 | Adapter 组合化 |
| 7 | Version morphism 不变量 |
| 8 | Local context 定义 |

### 第三优先级（研究方向，待显式化后再引入）

| # | 方向 | 前置条件 |
|---|------|----------|
| 9 | Presheaf 化 Intent | 需先完成 #8 local context 定义 + restriction map |
| 10 | Product / Coproduct / Pullback | 需证明 universal property 成立 |
| 11 | Emergence 的 Colimit / Kan 研究化 | 需形式化子范畴嵌入与延拓准则 |
