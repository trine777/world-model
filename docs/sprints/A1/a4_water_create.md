# A1-a4 · 水（Water） · 产出

> **认知动作**：生(create, **K→L**) — 理解关系 → 产出
> **输入**：a3 设计
> **输出**：实际代码改动 + 测试 + 落盘文件

## 1. 改动文件清单

| 文件 | 改动 | 行数 |
|---|---|---|
| `src/object_layer/nodes.ts` | NodeType 联合 4→9 + 5 新 interface + AnyWorldNode 联合 | +85 |
| `src/object_layer/validators.ts` | 5 守卫 + isAnyWorldNode 扩展 + import 扩展 | +84 |
| `tests/helpers/test_nodes.ts` | 5 个 createTestXxxNode helper + import 扩展 | +145 |
| `tests/object_layer/nodes_extended.test.ts` (新) | Sprint A1 测试套件 | +186 |
| `docs/sprints/A1/*.md` (4 个 atom 切片) | 风/火/土/水/雷 | +文档 |
| **代码合计** | | **+500** |

## 2. 实施纪律遵循

- ✓ NodeType 联合扩展为 9 类（旧 4 类不动）
- ✓ 5 个新 interface 都 `extends WorldNode`
- ✓ ConceptNode / SymbolNode / ObservationNode / SignalNode / IncidentNode 各自有鉴别字段
- ✓ 5 个守卫遵循 `isBaseWorldNode + 检 type + 检子字段` 二级模式
- ✓ `isAnyWorldNode` 联合扩展含 9 类
- ✓ `withNodeCoreDefaults` 不动（type-agnostic 验证）
- ✓ 测试 helper 命名一致 `createTest{Xxx}Node`
- ✓ test source 用 "autonomous" 而非 "system"（NodeSource 枚举不含 system）

## 3. 边界确认

- ✗ 未改 Behavior 归约逻辑
- ✗ 未改持久化 schema
- ✗ 未实施 SymbolNode 19 符号 seed（A2 做）
- ✗ 未加 c_annotated_as 边（A3 做）
- ✗ 未引入新依赖

## 4. 状态

- ✓ a4 完成
- → 进入 a5 雷（验证）
