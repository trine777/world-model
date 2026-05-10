# 天眼 Phase 1+2 · 开发工作流编排（v0.1）

> **状态**：开发工作流 v0.1 · 用户决策版
> **作者**：trine777 / Claude (Opus 4.7)
> **日期**：2026-05-10
> **角色**：把 9 个 Sprint 编排到 NailForge 已有 SOP 家族 + 加上 4 层验收标准
> **前置**：`docs/skyeye_implementation_roadmap.md` v0.1（路线决策）
> **关联 SOP 家族**：NailForge `warehouse/saas_builder/` + `warehouse/quality_assurance/` + `warehouse/matrix_iteration/` + `warehouse/backend_forge/`

---

## 0. 决策原则

**开发流程不重新发明**——直接用 NailForge 已有的 SOP 家族编排：

- ✓ **顶层路由**：`saas_builder/simple_iteration_orchestrator` 选 workflow
- ✓ **主链路**：`api_extension.workflow.yaml` 5 atom（feature_contract → backend_eng_spec → tdd → code_forge → test_forge）
- ✓ **PR 收尾**：`matrix_iteration/pr_assembler`
- ✓ **每 Sprint 内 TDD 循环**：`quality_assurance/tdd_cycle_orchestrator` Red-Green-Refactor

每个 Sprint 走相同 SOP，验收标准统一——**减少认知开销**。

---

## 1. 选用的 6 个 SOP 家族（清单）

### 1.1 顶层路由

| 家族 | 角色 | atom 数 | 来源 |
|---|---|---|---|
| `simple_iteration_orchestrator` | 工作流路由（按 iteration intent 选 workflow） | 6 | `warehouse/saas_builder/` |

它的 `api_extension.workflow.yaml` 模板正好覆盖天眼 Phase 1+2 的迭代类型（schema 扩展 + 字段加 + 加 endpoint）。

### 1.2 主链路（5 atom workflow）

| 家族 | 角色 | atom 数 | 来源 |
|---|---|---|---|
| `feature_contract_forge` | API 契约更新（DTO / error codes / state machine） | 9 | `warehouse/saas_builder/` |
| `backend_eng_spec_forge` | 工程规格（DB 迁移 / 服务层 / o11y / 测试上线计划） | 9 | `warehouse/backend_forge/` |
| `tdd_cycle_orchestrator` | Red-Green-Refactor 循环 | 6 | `warehouse/quality_assurance/` |
| `backend_code_forge` | 实施代码（endpoint / DTO / service） | - | `warehouse/backend_forge/` |
| `test_forge` | 测试套件（unit / integration / e2e / uat） | 9 | `warehouse/quality_assurance/` |

### 1.3 PR 收尾

| 家族 | 角色 | atom 数 | 来源 |
|---|---|---|---|
| `pr_assembler` | PR description + changelog + migration notes + checklist | 5 | `warehouse/matrix_iteration/` |

### 1.4 总链路（每 Sprint 走完整链路）

```
simple_iteration_orchestrator (1)        ← 路由：识别 Sprint 为 api_extension
        │
        ▼
feature_contract_forge (9 atom)          ← 更新 API 契约（如果有）
        │
        ▼
backend_eng_spec_forge (9 atom)          ← 工程规格（DB / 服务层 / o11y / rollout）
        │
        ▼
tdd_cycle_orchestrator (6 atom)          ← Red 测试先于实现
        │
        ▼
backend_code_forge                       ← 实施代码
        │
        ▼
test_forge (9 atom)                      ← 测试套件 + 自审
        │
        ▼
pr_assembler (5 atom)                    ← PR + changelog + migration
        │
        ▼
   PR review → CI → merge
```

---

## 2. 9 个 Sprint 编排矩阵

### 2.1 总表

| Sprint | 类型 | 主 SOP | 简化项 | 完整链路 |
|---|---|---|---|---|
| **A1** NodeType 扩 9 类 | schema_extension | api_extension | 跳过 feature_contract（无新 API） | 6 家族 |
| **A2** Symbol/Concept seed | data_seed | api_extension（轻量） | 跳过 feature_contract / tdd | 4 家族 |
| **B1** Hjelmslev 字段定义 | schema_extension | api_extension | 跳过 feature_contract（仅内部 schema） | 5 家族 |
| **B2** 单 domain 双读实验 | shadow_run + feature_flag | api_extension（完整） | 加 canary 监控 | 6 家族 + 监控 |
| **C1** 边 sign_modes | schema_extension | api_extension | 跳过 feature_contract | 5 家族 |
| **C2** 翻译协议字段 | schema_extension | api_extension | 跳过 feature_contract | 5 家族 |
| **C3** cross_ref 迁移 | data_migration | backend_eng_spec only | 仅 backend_eng_spec + test_forge | 3 家族 |
| **D1** SkyEyeReport 接口 | new_api_surface | api_extension（完整） | 完整 5 atom + 契约 | 6 家族 |
| **D2** MCP 工具 + dashboard | tool_extension | api_extension（轻量） | 跳过 backend_eng_spec | 5 家族 |

### 2.2 单 Sprint 详细编排（以 A1 为例）

**Sprint A1 · NodeType 扩 9 类**

```
┌─────────────────────────────────────────────────────────────────┐
│ Step 1: simple_iteration_orchestrator                            │
│   accept_iteration_intent → scan_scope_and_route                 │
│   → select_workflow_template (= api_extension)                   │
│   → design_workflow_specific_spec                                │
│   → design_release_per_workflow (= feature_flag · 默认 off)      │
│   → emit_iteration_bundle                                        │
└────────────────────────┬────────────────────────────────────────┘
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Step 2: ★ 跳过 feature_contract_forge（A1 无外部 API 变更）      │
└────────────────────────┬────────────────────────────────────────┘
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Step 3: backend_eng_spec_forge (9 atom)                          │
│   accept_spec_intent → scan_codebase_inventory                   │
│   → design_db_migration_plan        ┐                           │
│     (新 NodeType 持久化兼容性)      │                           │
│   → design_service_layer_plan       │ ← 4 维并行                │
│     (5 个新 NodeType interface)     │                           │
│   → design_observability_plan       │                           │
│     (节点统计 metric)               │                           │
│   → design_test_rollout_plan        ┘                           │
│     (测试覆盖 + flag 灰度)                                       │
│   → self_audit_backend_spec                                      │
│   → assemble_backend_spec_bundle                                 │
│   → forge_backend_spec_contract                                  │
└────────────────────────┬────────────────────────────────────────┘
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Step 4: tdd_cycle_orchestrator (6 atom) · Red-Green-Refactor     │
│   accept_tdd_intent → scan_existing_test_coverage                │
│   → design_red_test_first (写新 NodeType 的失败测试)             │
│   → design_green_minimal_impl (5 个 interface 加上)              │
│   → design_refactor_strategy (withNodeCoreDefaults 兼容)         │
│   → emit_tdd_cycle_audit_report                                  │
└────────────────────────┬────────────────────────────────────────┘
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Step 5: backend_code_forge · 实施                                │
│   - 改 src/object_layer/nodes.ts                                 │
│   - NodeType 联合 4 → 9 类                                       │
│   - 新增 5 接口（含 default 值）                                 │
│   - 更新 AnyWorldNode 联合                                       │
│   - 更新 withNodeCoreDefaults                                    │
└────────────────────────┬────────────────────────────────────────┘
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Step 6: test_forge (用 a3-a4-a5 + a7-a8) · 测试                  │
│   design_unit_tests (5 节点类型 × 各 3 测试 = 15 unit)           │
│   design_integration_tests (1 个 add_node + get_graph 集成)      │
│   self_audit_test_quality                                        │
│   assemble_test_bundle                                            │
└────────────────────────┬────────────────────────────────────────┘
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│ Step 7: pr_assembler (5 atom)                                    │
│   draft_pr_description → write_changelog                         │
│   → write_migration_notes (旧节点向后兼容说明)                   │
│   → generate_pr_checklist → emit_pr_package                      │
└────────────────────────┬────────────────────────────────────────┘
                         ▼
                   PR review → CI → merge
```

### 2.3 简化版 Sprint 编排（以 A2 为例）

**Sprint A2 · Symbol/Concept Seed（最简）**

```
1. simple_iteration_orchestrator         ← 路由识别 = data_seed (子类型)
2. (跳过 feature_contract)
3. backend_eng_spec_forge (仅 design_db_migration_plan + design_test_rollout_plan)
4. (跳过 tdd · 直接写实现 · 风险低)
5. backend_code_forge · seed script
6. test_forge (仅 design_integration_tests · 验 19 符号 + N 概念已注册)
7. pr_assembler
```

---

## 3. 四层验收标准

每个 Sprint 必须通过 4 个层次的验收。

### 3.1 L0 · Sprint 级验收（每 Sprint 必过）

通用清单（每个 Sprint 都跑）：

| # | 验收项 | 通过线 |
|---|---|---|
| L0-1 | 现有测试套件全过 | `npm test` exit 0 |
| L0-2 | TypeScript 类型检查全过 | `npx tsc --noEmit` exit 0 |
| L0-3 | 新代码有最小测试 | 新增公共 API 测试覆盖率 ≥ 80% |
| L0-4 | CI 全绿 | GitHub Actions（test + audit + docker）全过 |
| L0-5 | PR 模板齐 | description + changelog + migration notes + checklist |
| L0-6 | 审查通过 | 至少 1 个 reviewer approved |
| L0-7 | 不直 push main | 走 feature branch + PR |

### 3.2 L1 · 阶段级验收

承接路线 §6（每阶段独立验收）：

#### 阶段 1 验收（Sprint A1 + A2 完成后）

| # | 验收项 | 通过线 |
|---|---|---|
| L1-A-1 | NodeType 联合扩展为 9 类 | typecheck + 单测全过 |
| L1-A-2 | 5 个新 Node interface 可创建 / 查询 / 删除 | `add_node` / `get_graph` 通过 5 类 |
| L1-A-3 | ObservationNode 必带 observer_id + frame | 测试 reject 缺字段 |
| L1-A-4 | SymbolNode 19 个 C-Language 符号 seed 完成 | 启动后 `lookup_symbol` 19/19 |
| L1-A-5 | ConceptNode 至少 1 个 domain 初始注册 | `lookup_concept('seo')` 返回 ≥ 5 |
| L1-A-6 | 性能：现有 Behavior 路径 p99 < +10% | benchmark 对比 baseline |

#### 阶段 2 上半验收（Sprint B1 + B2 + C1 + C2 + C3 完成后）

| # | 验收项 | 通过线 |
|---|---|---|
| L1-B-1 | seo 域 Article 完成 Hjelmslev 双层改造 | 单 domain 双读 ≥ 7 天稳定 |
| L1-B-2 | 双读实验 5 项门槛 ≥ 4/5 通过 | 见路线 §3.2 |
| L1-B-3 | 边 sign_modes 字段在新创建边上必填 | API 拒绝缺字段创建 |
| L1-B-4 | 旧边查询 `sign_modes` 默认 `['index']` | 向后兼容测试通过 |
| L1-B-5 | 跨世界 cross_ref 全声明 translation.protocol | 历史数据迁移完毕 |
| L1-B-6 | sign_modes 不破坏 MorphismKind 行为 | resolveKind 测试全过 |

#### 阶段 2 下半验收（Sprint D1 + D2 完成后）

| # | 验收项 | 通过线 |
|---|---|---|
| L1-D-1 | SkyEyeReport API 输出 6 字段 | 6 字段全可序列化 |
| L1-D-2 | 报告**只读** | audit log 显示 0 Object 写入触发 |
| L1-D-3 | MCP `get_skyeye_report` 工具可用 | Claude Code 直调返回 JSON |
| L1-D-4 | 报告生成 < 5s（10 万节点规模） | benchmark 数据 |
| L1-D-5 | Dashboard / CLI 展示 6 字段 | 至少 1 个内部观察者使用 |

### 3.3 L2 · 质量级验收（持续）

CI 与代码质量门槛（每 PR 必过）：

| # | 项 | 通过线 |
|---|---|---|
| L2-1 | 单测覆盖率 | 新增模块 ≥ 80% |
| L2-2 | 集成测试 | 5 类新节点至少各 1 个集成测试 |
| L2-3 | 类型完整性 | 无 `any` 未声明（除现有 legacy 字段） |
| L2-4 | 性能 baseline | API p99 退化 < 20% |
| L2-5 | docker build | image build 通过 |
| L2-6 | npm audit | 无 high / critical 漏洞 |
| L2-7 | Memory leak | 24h 压测无 RSS 持续增长 |

### 3.4 L3 · 理论一致性验收（阶段 1 + 2 各跑一次）

确保工程未偏离理论文档：

| # | 验收项 | 检查依据 |
|---|---|---|
| L3-1 | NodeType 9 类与 epistemology Layer 1+3+4A 对齐 | epistemology §3-§6 |
| L3-2 | Hjelmslev 双层与 semiotic UPGRADE-02 对齐 | semiotic v0.3 §UPGRADE-02 |
| L3-3 | sign_modes 多模态与 semiotic UPGRADE-03（v0.3 多模态版）对齐 | semiotic v0.3 §UPGRADE-03 |
| L3-4 | 翻译协议与 semiotic UPGRADE-05 对齐 | semiotic v0.3 §UPGRADE-05 |
| L3-5 | SkyEyeReport 与 evolution v0.3 Attention Layer 简化版对齐 | evolution v0.3 §SE-05 |
| L3-6 | 工程未引入暂缓项（hypothesis / causal / counterfactual） | 路线 §2 不做清单 |

L3 在阶段验收时由理论文档作者人工 review。

---

## 4. 监控信号（来自 api_extension workflow）

每个 Sprint 上线后自动监控（特别是阶段 2 上半的 schema 改动）：

| 信号 | baseline | 阈值 | 触发动作 |
|---|---|---|---|
| **latency_p95** | pre-sprint 基线 | > 1.5× | auto_rollback |
| **error_rate_endpoint** | < 0.5% | > 2% | auto_rollback |
| **contract_test_pass** | 100% | < 100% | halt_rollout |
| **node_create_failure_rate** | 0% | > 1% | halt_rollout |
| **memory_growth_24h** | 平稳 | RSS 持续上涨 > 50MB/h | auto_rollback |

监控信号来自 `simple_iteration_orchestrator/active/workflows/api_extension.workflow.yaml` 的 `monitoring_signals_default`。

---

## 5. 回滚机制

### 5.1 单 Sprint 回滚

每个 Sprint 配独立 feature flag（路线 §1.2 / §3）：

```typescript
FEATURE_FLAGS = {
  NODE_TYPE_OBSERVATION: false,    // A1
  NODE_TYPE_SIGNAL: false,         // A1
  NODE_TYPE_INCIDENT: false,       // A1
  NODE_TYPE_CONCEPT: false,        // A2
  NODE_TYPE_SYMBOL: false,         // A2
  HJELMSLEV_DUAL_LAYER: 'off',     // B1/B2
  SIGN_MODES_REQUIRED: false,      // C1
  CROSS_WORLD_TRANSLATION: 'opaque_default',  // C2/C3
  SKYEYE_REPORT_ENABLED: false,    // D1
  MCP_SKYEYE_TOOLS: false,         // D2
};
```

回滚 = 单 flag 关闭。数据不删，仅切读路径。

### 5.2 整阶段回滚

如果阶段 1 或阶段 2 上半验收 < 通过线，**暂停下一阶段**：
- 阶段 1 不过 → 不启 B1
- 阶段 2 上半双读门槛 < 4/5 → **停在阶段 1**，重审 Hjelmslev 假设
- 不强推后续 Sprint

### 5.3 紧急熔断

生产事故时单条命令禁用所有新特性：

```bash
# 紧急熔断（所有阶段 1+2 新特性回到旧行为）
SKYEYE_PHASE_1_2_ENABLED=false npm start
```

数据保留，仅行为退回 Wave 4 状态。

---

## 6. 与 PR 工作流的集成

承接 `CLAUDE.md` 已规定的 Git 工作流：

| 阶段 | 操作 |
|---|---|
| 开始 Sprint | 从 main 切 `feat/skyeye-phase1-sprint-A1-nodetype-extension` |
| 开发中 | 多次提交，commit message 跟现有规范（PR 模板） |
| Sprint 完成 | `simple_iteration_orchestrator` 经 6 atom 编排，自动产出 iteration_bundle |
| PR 创建 | `pr_assembler` 5 atom 自动生成 PR description + changelog |
| CI 通过 | test + audit + docker 全过 |
| Review | 至少 1 reviewer approved |
| Merge | squash merge 到 main |
| Sprint 验收 | L0 全过 → 标记 Sprint 完成 |
| 阶段验收 | 阶段最后一个 Sprint 完成后跑 L1 |

---

## 7. SOP 调用方式（不强制完整跑，按需简化）

### 7.1 完整版（推荐用于 A1 / B2 / D1）

走 7 步全链路：simple_iteration → feature_contract → backend_eng_spec → tdd → code_forge → test_forge → pr_assembler。

### 7.2 简化版（A2 / C3）

跳过非必要家族（如 A2 跳过 feature_contract + tdd）。

### 7.3 SOP 不强制 Matrix room 编译

`simple_iteration_orchestrator` 是 NailForge 的家族产出，本身可以走 Matrix room 编译为可执行编排。但**当前 Phase 1+2 不强制**——可手工按 atom 顺序操作，关键是覆盖每个 atom 的检查点。

未来如果团队希望自动化整链路，再考虑：
```bash
cd ~/windborneos/Matrix && go run cmd/compile-room/main.go \
    -manifest ../NailForge/manifests/skyeye_phase1.yaml
```

---

## 8. 例外与边界

### 8.1 不需要 Matrix 编译的 Sprint

A2（seed）/ C3（数据迁移）/ D2（MCP 工具）—— 这些是机械性改动，按 SOP 检查点走，不必上 Matrix。

### 8.2 需要人工干预的 Sprint

B2（双读实验）—— Hjelmslev 启发式分类器对 mixed 字段的判定**必须人工标注 ≥ 200 条 truth set**，无法自动化。

### 8.3 SOP 家族版本固化

天眼 Phase 1+2 期间锁定如下版本：
- `simple_iteration_orchestrator` S0.1-E0-A0-L1
- `feature_contract_forge` S0.1-E0-A0-L1
- `backend_eng_spec_forge` S0.1-E0-A0-L1
- `tdd_cycle_orchestrator` S0.1-E0-A0-L1
- `test_forge` S0.1-E0-A0-L1
- `pr_assembler` S0.1-E0-A0-L1

如 NailForge 升级新版（如 S0.2），评估后才切换。

---

## 9. 启动：第一个 Sprint A1 的 SOP 实操

立即可执行的步骤：

### Step 1 · 切分支

```bash
cd /Users/trine/windborneos/world_model
git checkout main && git pull
git checkout -b feat/skyeye-phase1-sprint-A1-nodetype-extension
```

### Step 2 · 走 simple_iteration_orchestrator atom 1（intake）

把 Sprint A1 的需求写成结构化 intent：

```yaml
iteration_intent:
  caller_business_family: world_model
  iteration_type: schema_extension
  description: |
    扩展 NodeType 联合 4 → 9 类，新增 observation/signal/incident/concept/symbol。
    新节点不进入 Behavior 归约，仅持久化 + Reasoning 可见。
    feature flags 默认 false（允许逐个 enable）。
  affected_files:
    - src/object_layer/nodes.ts
    - tests/object_layer/nodes.test.ts
  expected_diff_lines: 150-200
```

### Step 3 · 走 backend_eng_spec_forge 9 atom

逐 atom 输出 design 切片：
1. `accept_backend_spec_intent` - 上述 intent
2. `scan_codebase_inventory` - 列出需改的文件 + 现有 NodeType 调用方
3. `design_db_migration_plan` - SQLite 持久化兼容性（type 字段是 string 已可存新值）
4. `design_service_layer_plan` - 5 个新 interface 字段定义
5. `design_observability_plan` - 节点统计 metric（按 type 分组）
6. `design_test_rollout_plan` - 测试 + flag 灰度策略
7. `self_audit_backend_spec` - 7 维自审
8. `assemble_backend_spec_bundle` - 输出 spec.md
9. `forge_backend_spec_contract` - 治理合同

### Step 4-7 · TDD + Code + Test + PR

按 §2.2 的链路依次执行。

### Step 8 · 验收

跑 L0 + L1-A-1/2/3。

---

## 10. 已不在范围（明确）

- ✗ 不写 Hypothesis / Causal Engine / Salience Score 工程
- ✗ 不引入 EventBus / CQRS 旁路（当前规模不需要）
- ✗ 不修改 5 层架构主链
- ✗ 不替换 Behavior Layer LLM 归约
- ✗ 不引入 ClickHouse / TimescaleDB（仍用 SQLite）

---

> **下一步**：Sprint A1 启动 PR。`simple_iteration_orchestrator.atom_1.accept_iteration_intent` 输出落到 `docs/sprints/A1.intent.yaml`。
