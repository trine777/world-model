# World Model（世界模型）

> 结构化的世界状态引擎：把系统/业务建模成图，做缺口检测、组合推理、健康诊断，
> 并给 agent 提供可查询的结构上下文。

当前版本：`v0.6+`（RSN-021~026：幂等、统一身份/trace、软删除、合并、IO 兜底、迁移与指标）

## 快速开始

```bash
# 依赖：Node 22（/opt/homebrew/opt/node@22）、SQLite
npm ci
npm test                 # 693+ 测试
npm start                # 监听 :3001（.env 提供 API_KEY）

curl -H "Authorization: Bearer $API_KEY" localhost:3001/api/v1/world
curl localhost:3001/metrics            # Prometheus 指标
```

部署与更新（本机 launchd，运维脚本在 `~/meme/ops/`）：

```bash
~/meme/ops/deploy-wm.sh
~/meme/ops/status.sh
```

## 核心能力

| 能力 | 入口 |
|---|---|
| 世界管理（创建/注册/归档/恢复/对账） | `POST /api/v1/world/register`、`DELETE /:domain`、`POST /:domain/restore`、`GET /:domain/verify` |
| 图谱写入（幂等 + upsert） | `POST /:domain/graph/{node,edge,batch}` |
| 推理（缺口/组合/演化/涌现） | `POST /:domain/reasoning/run`、`GET /:domain/guidance` |
| 意图与验证 | `GET /:domain/intent`、`POST /:domain/validate` |
| MCP（19 个工具） | `npx tsx src/mcp_server.ts` |
| 观测 | `GET /metrics`、`GET /:domain/events`、`/dashboard` |

## 文档入口

- **[docs/CAPABILITIES.md](./docs/CAPABILITIES.md)** — 能力清单 + 文档地图（先看这个）
- [docs/USAGE.md](./docs/USAGE.md) — 使用说明
- [docs/architecture.md](./docs/architecture.md) — 五层架构
- [docs/agent_usage_guide.md](./docs/agent_usage_guide.md) — agent 视角
- [docs/mcp_remote.md](./docs/mcp_remote.md) — 远程 MCP 接入

## 与其它系统的关系

| 系统 | 关系 |
|---|---|
| box-model | 证据层：`register` 的 artifact 自动落 box；`box://` 引用 |
| Matrix | 治理层：契约/门/状态机；wm 作为结构诊断（尚未接入 gate） |
| 追踪契约 | `box-model/docs/trace-contract.md`（X-Trace-ID / caller / agent） |
