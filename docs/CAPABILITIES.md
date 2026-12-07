# 能力清单与文档地图

> 最后更新：2026-12-07 · 对应代码：`647fcca` 之后的 RSN-021~026
> 用途：**先在这里找到“能做什么”和“文档在哪”**，再进具体文档。

---

## 1. 当前能力矩阵

### 1.1 世界与图谱

| 能力 | 入口 | 状态 |
|---|---|---|
| 创建 / 注册世界（结构推断 + 自动边） | `POST /api/v1/world/register` | ✅ |
| **合并演进**（`mode=merge`，upsert 节点/边） | 同上 + `mode:"merge"` | ✅ RSN-024 |
| 幂等注册（同 payload → 200 duplicate） | 同上 | ✅ RSN-021 |
| 列表（默认隐藏归档）/ 元数据 | `GET /api/v1/world`、`/:domain/meta` | ✅ |
| **软删除 / 恢复** | `DELETE /:domain`、`POST /:domain/restore` | ✅ RSN-023 |
| 节点 / 边写入（幂等 + `upsert:true`） | `POST /:domain/graph/{node,edge}` | ✅ |
| 批量写入（跳过相同项） | `POST /:domain/graph/batch` | ✅ |
| **一致性对账 / 修复** | `GET /:domain/verify`、`POST /:domain/repair` | ✅ RSN-023 |
| 图操作历史（时间维度） | `GET /:domain/events`、`/:domain/node/:id/history` | ✅ |

### 1.2 推理

| 能力 | 入口 | 备注 |
|---|---|---|
| 缺口检测（终端豁免 / 按类型定级） | `POST /:domain/reasoning/run` | RSN-014 |
| 组合推理（IO 匹配 + **结构兜底**） | 同上 | RSN-025：无 IO 时按阶段/名称推断，`basis=stage\|name` |
| 演化预测 / 涌现建议（LLM） | 同上 | 需 LLM 配置 |
| 生产指令（health / actions / insights） | `GET /:domain/guidance` | 兜底候选最多 3 条、优先级 optional |
| 意图张量 / 规则引擎 | `GET /:domain/intent`、`/world/:domain/rules` | — |
| 验证 | `POST /:domain/validate` | — |

### 1.3 持久化与可靠性

| 能力 | 入口/位置 | 状态 |
|---|---|---|
| SQLite（WAL）+ 复合主键 `(domain,id)` | `src/persistence/sqlite_store.ts` | ✅ RSN-026（修复跨世界覆盖） |
| **版本化迁移**（`schema_version`） | `src/persistence/migrations.ts` | ✅ 当前 v2 |
| 启动自动对账（漂移自愈） | `restoreAllWorlds` | ✅ 从 graph_ops 恢复 |
| 幂等（指纹） | `src/api/idempotency.ts` | ✅ |

### 1.4 观测与运维

| 能力 | 入口 | 状态 |
|---|---|---|
| Prometheus 指标 | `GET /metrics` | ✅ RSN-026 |
| 操作日志 / 审计 | `GET /:domain/events` | ✅ |
| Dashboard | `GET /dashboard` | ✅ |
| 服务托管（launchd） | `~/meme/ops/` | 本机 |
| 备份 / 回滚 | `deploy-wm.sh` + `~/.wm-backups` | 本机 |

### 1.5 身份与追踪

| 能力 | 说明 |
|---|---|
| 统一身份头 | `X-Caller-ID` / `X-Agent-Framework` / `X-Agent-Model` / `X-Trace-ID` |
| 落点 | `graph_ops.caller_id / trace_id / meta.principal` |
| 契约 | `box-model/docs/trace-contract.md` |

### 1.6 MCP

19 个工具：`list_worlds` `create_world` `get_state` `get_world_intro` `get_graph`
`add_node` `add_edge` `batch_graph` `send_event` `run_reasoning` `get_guidance`
`get_intent` `inject_intent` `list_rules` `register_rule` `register_world`
`query_graph_ops` `get_node_history` `get_manual`

---

## 2. 已知边界（诚实清单）

| 限制 | 说明 |
|---|---|
| 单 API key | 无 per-agent 权限；身份头只做归属 |
| 硬删除禁用 | 只有软删除（归档）；硬删等权限系统 |
| 组合兜底是启发式 | `stage/name` 候选置信度低（0.5~0.65），guidance 标注 optional |
| 归档世界仍参与指标 | `/metrics` 的 node/edge gauge 含归档世界（另有 `wm_worlds_archived`） |
| 未接治理运行时 | wm 的 guidance 尚未进入 Matrix 的 gate |
| 大图未压测 | 当前最大 101 节点；万级节点性能未验证 |
| 跨世界查询 | 仅 `cross_ref` 单向引用，无聚合 API |

---

## 3. 文档地图

### 入门（先读这三篇）

| 文档 | 内容 |
|---|---|
| [USAGE.md](./USAGE.md) | 安装、启动、基本用法 |
| [architecture.md](./architecture.md) | 五层架构与数据流 |
| [agent_usage_guide.md](./agent_usage_guide.md) | agent 视角的使用场景 |

### API / 接入

| 文档 | 内容 |
|---|---|
| [api/](./api/) | HTTP API 参考 |
| [mcp_remote.md](./mcp_remote.md) | 远程 MCP 接入 |
| `src/mcp_tools.ts` | MCP 工具定义（代码即文档） |

### 分层设计

| 目录 | 层 |
|---|---|
| [object_layer/](./object_layer/) | 对象层：节点/边/图谱 |
| [behavior_layer/](./behavior_layer/) | 行为层：事件归约 |
| [law_layer/](./law_layer/) | 规律层：一致性/组合/演化 |
| [reasoning_layer/](./reasoning_layer/) | 推理层：缺口/组合/演化/涌现 |
| [intent_layer/](./intent_layer/) | 意向层：意图张量 |
| [event_system/](./event_system/) | 事件系统 |
| [human_interface/](./human_interface/) | 人机接口 |
| [multi_world/](./multi_world/) | 多世界 |

### 运维

| 文档 | 内容 |
|---|---|
| [world_model_operations_sop.md](./world_model_operations_sop.md) | 运维 SOP |
| [cloud_deploy.md](./cloud_deploy.md) | 云端部署 |
| [delete_disabled.md](./delete_disabled.md) | 删除/归档策略 |
| `~/meme/ops/README.md` | 本机 launchd + 部署脚本 |

### 设计与研究（较长，按需读）

| 文档 | 主题 |
|---|---|
| [category_theory_foundation.md](./category_theory_foundation.md) | 范畴论基础 |
| [semiotic_theory_upgrade.md](./semiotic_theory_upgrade.md) | 符号学升级 |
| [skyeye_epistemology.md](./skyeye_epistemology.md) | 观察认识论 |
| [skyeye_evolution.md](./skyeye_evolution.md) | 演化 |
| [clanguage_centric_completion_plan.md](./clanguage_centric_completion_plan.md) | C 语言中心计划 |

### 报告 / 历史（低优先级）

`nail_gap_analysis_report.md` · `node_core_extension_report.md` ·
`persistence_fix_report.md` · `ci_fix_recommendations.md` ·
`seo_ecosystem_analysis_report.md` · `business_case_example.md` ·
`production_agent_knowledge.md` · `production_agent_world_guide.md`

---

## 4. 常用命令

```bash
# 服务
~/meme/ops/status.sh
~/meme/ops/deploy-wm.sh
launchctl kickstart -k gui/$(id -u)/com.trine.world-model

# 数据
curl $WM/metrics
curl -H "Authorization: Bearer $KEY" $WM/api/v1/world
curl -H "Authorization: Bearer $KEY" $WM/api/v1/world/<d>/verify

# 合并演进
curl -X POST $WM/api/v1/world/register -H "Authorization: Bearer $KEY" \
  -d '{"domain":"<d>","mode":"merge","items":[...]}'
```
