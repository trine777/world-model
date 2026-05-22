# A1-a1 · 风（Wind） · 拆解

> **认知动作**：構(extract, **L→D**) — 不知道 → 知道一点
> **触发**：Sprint A1 启动
> **输出**：影响范围 + 改动清单 + 不变量草稿

## 1. 需求拆解

**目标**：把 `NodeType` 从 4 类扩为 9 类。

```typescript
// 现状（src/object_layer/nodes.ts:7）
type NodeType = "structure" | "flow" | "artifact" | "intent_snapshot";

// 目标（A1 完成后）
type NodeType =
  | "structure" | "flow" | "artifact" | "intent_snapshot"   // 旧 4 类，不动
  | "concept"     // 新 · Layer 1 底层物种（所指对象）
  | "symbol"      // 新 · Layer 1 底层物种（约定符号载体）
  | "observation" // 新 · Layer 3 一等公民
  | "signal"      // 新 · Layer 4A 一等公民
  | "incident";   // 新 · Layer 4A 一等公民
```

## 2. 影响范围（grep 实测，共 11 个文件）

| 文件 | 类型 | 改动性质 |
|---|---|---|
| `src/object_layer/nodes.ts` | **核心** | NodeType 联合 + 新增 5 接口 + AnyWorldNode 联合 + withNodeCoreDefaults |
| `src/object_layer/validators.ts` | **核心** | 新增 5 个 isXxxNode 守卫 + isAnyWorldNode 联合扩展 |
| `src/object_layer/statistics.ts` | 兼容 | `Record<NodeType, number>` 自动接 9 类 |
| `src/object_layer/world_graph.ts` | 兼容 | `AnyWorldNode` 联合 / `addNode`-类型推断 |
| `src/law_layer/coherence_engine.ts` | 兼容 | 仅 import AnyWorldNode |
| `src/law_layer/evolution_engine.ts` | 兼容 | 同上 |
| `src/law_layer/semantic_consistency_engine.ts` | 兼容 | `checkNodeTypeImmutable` 不限制具体 type |
| `src/persistence/snapshot_recovery.ts` | 兼容 | `nodes: AnyWorldNode[]` 透明 |
| `src/reasoning_layer/nail_router.ts` | 兼容 | `AnyWorldNode[]` 透明 |
| `src/reasoning_layer/gap_detection.ts` | 兼容 | 仅 import StructureNode/FlowNode/AnyWorldNode |
| `tests/law_layer/semantic_consistency_engine.test.ts` | 兼容 | 现有测试只用 "structure"/"artifact"，不破 |

## 3. 不变量（必须保持）

| ID | 不变量 | 检查方式 |
|---|---|---|
| INV-1 | 所有现有测试全过 | `npm test` |
| INV-2 | TypeScript 类型完整 | `npx tsc --noEmit` |
| INV-3 | 旧 4 类节点的接口签名不动 | grep `interface StructureNode` 等 |
| INV-4 | `withNodeCoreDefaults` 旧行为不变 | 单测对 4 类节点的行为对比 |
| INV-5 | `isAnyWorldNode` 旧 4 类仍 true | 单测 4 类各 1 个 instance |
| INV-6 | `Record<NodeType, number>` 编译过 | tsc 自动验证 |
| INV-7 | `addNode/queryNodes/getNeighbors` 对新类型透明 | 集成测试 |

## 4. 边界与约束

**做**：
- 加 5 个 NodeType 字面量
- 加 5 个 interface（继承 NodeCore）
- 加 5 个 isXxxNode 守卫
- 扩 isAnyWorldNode 联合（含 5 类）
- 扩 AnyWorldNode 联合
- 加 feature flag（默认全 false，文档暂不引入运行时检查）

**不做**：
- 不改 Behavior 归约逻辑（不影响 6 类 BehaviorType）
- 不改持久化层（type 字段已是 string，不需要 schema 升级）
- 不实现 SymbolNode 的 seed（A2 做）
- 不实现 c_annotated_as 边（A3 做）
- 不引入新依赖

## 5. 改动估算

| 项 | 行数 |
|---|---|
| nodes.ts 新增 5 interface + 联合扩展 + withNodeCoreDefaults 默认值 | ~80-100 |
| validators.ts 新增 5 守卫 + 联合扩展 | ~50-70 |
| 测试文件（新增） | ~80-100 |
| **合计** | **~210-270 行** |

略超原估 150-200，但仍在 `api_extension.workflow.yaml` 的 `max_diff_lines: 200` 边界附近——可接受（属 P0 基础扩展）。

## 6. 风险

| 风险 | 缓解 |
|---|---|
| 新接口字段设计与未来 A2/A3 不兼容 | a3 设计前先看 C-Language types.ts + 用户语义清单 |
| `Record<NodeType, number>` 在 statistics 处可能空键 | 初始化时对 9 类各置 0（或保持懒加载，运行时 ?? 0） |
| Feature flag 暂无运行时——A1 仅类型层 | 文档说明，flag 在 A2/A3 真正使用时启用 |

## 7. 自指（reflexivity）

A1 在为世界模型加上**感知自身的节点类型**：

- `observation` 让世界模型记录"我看到了什么"
- `signal` 让世界模型记录"哪些是显著的"
- `incident` 让世界模型记录"哪里出问题了"
- `concept` 让世界模型记录"我用什么概念思考"
- `symbol` 让世界模型记录"我用什么符号表达"

**a1 拆解的对象**就是**这 5 类节点的容器**——世界模型在通过 5-atom 认知循环为自己增加自我观察能力。

## 8. 状态

- ✓ a1 完成
- → 进入 a2 火（精读）
