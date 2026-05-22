# World Model · 使用文档

给 **agent** 和 **agent 的人类作者** 看：什么能力、怎么连、18 个工具能干什么、典型场景示例。

---

## TL;DR · 30 秒认知

World Model 是一个**多世界图谱内核**：

- 你创建一个 "world"（命名空间），里面装节点 + 边 + 规则 + 意图
- 你 push 事件 → 内核走 5 层架构（Behavior → Object → Law → Reasoning → Intent）→ 改图谱
- 你随时 query 图谱、查推理报告、读操作指导
- 全部能力通过 **REST + MCP** 双协议暴露 · 一个 `API_KEY` Bearer

它**不是**通用 KV 数据库，**不是**通用知识图谱，**是**为 agent 设计的"状态机 + 决策辅助"内核——agent 把外部世界投射进来，让内核帮它检测缺口、推理演化、约束意图。

---

## 谁应该用

| 你是 | 怎么用 |
|---|---|
| Claude Code / Cursor 用户 | `.mcp.json` 加远程 URL · 让 Claude 自己调 |
| Python / TS agent 作者 | REST 直调 `/api/v1/*` · 或用 MCP SDK 连 |
| 团队工具链 | 跑 Docker · 给团队共享一个内核 + 一份图谱 |

---

## 连接（3 选 1）

### 1. 本地 stdio（开发场景）

`~/.claude.json` 或 `.mcp.json`：

```json
{
  "mcpServers": {
    "world-model": {
      "command": "node",
      "args": ["--import", "tsx/esm", "/path/to/world_model/src/mcp_server.ts"],
      "env": {
        "WORLD_MODEL_URL": "http://localhost:3001",
        "API_KEY": "your-api-key"
      }
    }
  }
}
```

### 2. 远程 HTTP（生产场景 ★）

```json
{
  "mcpServers": {
    "world-model": {
      "type": "http",
      "url": "https://world-model.fly.dev/mcp",
      "headers": { "Authorization": "Bearer your-api-key" }
    }
  }
}
```

### 3. REST 直调（无 MCP 客户端时）

```bash
# 任何 HTTP client 都能用 · agent 用 fetch/curl 直接调
curl -H "Authorization: Bearer xxx" \
  https://world-model.fly.dev/api/v1/manual
```

---

## 能力地图（18 MCP 工具 + 5 关键 REST）

| 类别 | 能干什么 | MCP 工具 | REST 等价 |
|---|---|---|---|
| **自描述** | 「我能干什么」 | `get_manual` | `GET /api/v1/manual` |
| **世界管理** | 列 / 建世界 | `list_worlds` · `create_world` · `register_world` | `GET/POST /api/v1/world` |
| **图谱读** | 看节点边 / 状态快照 | `get_state` · `get_graph` | `GET /api/v1/world/:d/state` · `.../graph` |
| **图谱写** | 加节点 / 加边 / 批量 | `add_node` · `add_edge` · `batch_graph` | `POST .../graph/node` 等 |
| **事件** | 触发行为层处理 | `send_event` | `POST /api/v1/event` |
| **推理** | 跑推理引擎 / 取建议 | `run_reasoning` · `get_guidance` | `POST .../reasoning/run` |
| **意图** | 读 / 注入意图张量 | `get_intent` · `inject_intent` | `GET/POST .../intent` |
| **规则** | 列 / 注册事件→行为映射 | `list_rules` · `register_rule` | `GET/POST .../rules` |
| **时间维度** | 查图操作历史 / 节点变更链 | `query_graph_ops` · `get_node_history` | `GET .../events` 等 |

---

## 9 类节点（NodeType）

| 层 | 类型 | 用途 | 关键字段 |
|---|---|---|---|
| 结构 | `structure` | 类目 / pipeline_stage / 组织 | `structure_type`, `schema` |
| 结构 | `flow` | 流程 / 工作流节点 | `step_no`, `branches` |
| 结构 | `artifact` | 产出物 / 文档 / 代码 | `format`, `location` |
| 结构 | `intent_snapshot` | 意图快照（决策点） | `dimensions`, `reason` |
| 语义 | `concept` | 概念定义 | `definition`, `related_concepts` |
| 语义 | `symbol` | 符号（如 C-Language 单字符） | `surface`, `paradigmatic_class` |
| 观测 | `observation` | 一次具体观测 | `event_time`, `payload`, `trace_id` |
| 观测 | `signal` | 抽象信号 / 度量 | `signal_type`, `severity`, `confidence` |
| 观测 | `incident` | 事故 / 异常事件 | `category`, `incident_status`, `opened_at` |

> ★ 任何节点都需含 NodeCore：`id`, `name`, `short_label`, `description`, `status`, `source`

---

## 18 EdgeRelation（部分）

| 关系 | 语义 | 用途 |
|---|---|---|
| `depends_on` | 依赖 | 拓扑序 |
| `produces` | 产出 | 流程→产物 |
| `references` | 引用 | 弱关联 |
| `derives_from` | 派生于 | 版本演化 |
| `affects` / `caused_by` | 影响 / 因果 | 推理链 |
| `composes` / `decomposes_to` | 组成 / 分解 | 层级 |
| `responds_to` / `triggers` | 响应 / 触发 | 反应链 |
| ...全部见 `get_manual` ||

---

## 典型场景示例

### 场景 1 · agent 首次接入（自我引导）

```
1. agent 连上 MCP
2. agent 调 get_manual → 拿到完整字段 / 工作流 / 当前 worlds 列表
3. agent 决定要管哪个 domain · 调 create_world 或 list_worlds 找已有的
4. agent 开始 add_node / send_event
```

agent 不需要看本文档 — `get_manual` 输出比这详细。

### 场景 2 · 项目自指（dogfood）

把自己的代码库投射进 World Model，让推理引擎告诉你哪里弱：

```bash
# 1) 建一个 world 描述项目
curl -X POST $URL/api/v1/world \
  -H "Authorization: Bearer $KEY" \
  -d '{"domain": "my_project"}'

# 2) 注册所有模块 / 流程 / 决策点为节点
curl -X POST $URL/api/v1/world/my_project/graph/batch \
  -H "Authorization: Bearer $KEY" \
  -d '{"nodes": [...], "edges": [...]}'

# 3) 跑推理 · 内核找出缺口
curl -X POST $URL/api/v1/world/my_project/reasoning/run \
  -H "Authorization: Bearer $KEY"

# 4) 取操作指导（健康评分 + 具体建议）
curl $URL/api/v1/world/my_project/guidance \
  -H "Authorization: Bearer $KEY"
```

### 场景 3 · 实时事件流（接 Slack / Webhook）

```bash
# Slack 消息 → 转 send_event → 触发行为层
curl -X POST $URL/api/v1/event \
  -H "Authorization: Bearer $KEY" \
  -d '{
    "id": "evt_001",
    "domain": "team_ops",
    "type": "incident_reported",
    "source": { "kind": "slack", "id": "U123" },
    "payload": { "msg": "prod 数据库超时" },
    "timestamp": 1735000000000
  }'
```

行为层用 LLM 或规则归约成 `BehaviorRecord` → Law 层校验 → Object 层入图谱 → Intent 重算。

### 场景 4 · 时间溯源（"昨天发生了什么"）

```bash
# 拿昨天 24h 的全部图操作
SINCE=$(date -v-1d +%s)000
curl "$URL/api/v1/world/my_project/events?since=$SINCE&limit=100" \
  -H "Authorization: Bearer $KEY"

# 单一节点的完整变更链
curl "$URL/api/v1/world/my_project/node/critical_decision/history" \
  -H "Authorization: Bearer $KEY"
```

### 场景 5 · 意图注入（强制 agent 优先级）

```bash
# 把"质量"维度锁到 0.9 · 接下来所有推理都偏质量
curl -X POST $URL/api/v1/world/my_project/intent/inject \
  -H "Authorization: Bearer $KEY" \
  -d '{
    "overrides": { "quality": 0.9 },
    "mode": "lock",
    "reason": "production hotfix · 不准为速度妥协",
    "ttl": 86400000
  }'
```

---

## 5 层架构（agent 不用懂 · 但调试时要知道）

```
事件 → [Behavior 层]   规则 + LLM 归约成 BehaviorRecord
       [Law 层]        校验 schema / 一致性 / 依赖完整
       [Object 层]     执行图谱变更（含 before/after 快照）
       [Reasoning 层]  跑缺口检测 / 组合推理 / 演化预测
       [Intent 层]     根据图变更重算 9 维意图张量
```

故障时按此链路定位：发了事件没反应 → 看 `query_graph_ops` 有无记录 → 没记录 → Law 层拒了或规则没匹配。

---

## C-Language（19 Unicode 符号 · 紧凑表达）

世界模型支持把行为压缩成单字符表达，例：

```
生(observe, L→K)         # 用 6 个 ASCII 字符表达 "生成观测，从 L 态到 K 态"
↓ 等价压缩
🜂⟨👁L⇒K⟩                 # 用 4 个 Unicode 符号
```

适合 LLM 推理时减 token / 加密 / 跨 agent 紧凑传递决策。完整 19 符号见 `get_manual` 的 `c_language` 段。

---

## 限制 / 红线

| 限制 | 数值 | 说明 |
|---|---|---|
| 请求体最大 | 1MB | 防 OOM |
| 批量事件 | 100 条 | `/event/batch` 上限 |
| Rate limit | 60 req/min/IP | `RATE_LIMIT_PER_MIN=0` 关闭 |
| MCP session idle | 30 min | 30min 未活动自动 GC |
| DELETE world | 禁用 | 等权限系统 · 当前手动改 SQLite |

---

## 错误码

| HTTP | code | 含义 |
|---|---|---|
| 400 | INVALID_JSON | 请求体不是合法 JSON |
| 400 | VALIDATION_FAILED | Schema 校验失败（详见 message） |
| 401 | UNAUTHORIZED | Bearer 缺失 / 错 |
| 404 | NOT_FOUND | world / node / rule 不存在 |
| 409 | CONFLICT | id 重复 / 状态冲突 |
| 411 | LENGTH_REQUIRED | 外部 POST 没带 Content-Length |
| 413 | PAYLOAD_TOO_LARGE | body > 1MB |
| 429 | RATE_LIMITED | 超 rate limit |
| 500 | INTERNAL | 内核 bug · 看 server log |

---

## 进阶

- 自部署：`docs/cloud_deploy.md`
- MCP 详细：`docs/mcp_remote.md`
- 架构原理：`docs/architecture.md`
- 操作手册（动态 · 含当前 worlds 状态）：`GET /api/v1/manual`
