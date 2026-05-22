# MCP 远程接入指南

World Model Kernel 暴露 **Streamable HTTP MCP** 端点，任何支持 MCP 协议的客户端（Claude Code / Cursor / VS Code / 自定义 agent）都能远程接入，调用 18 个工具操作世界图谱。

## 服务端 URL

```
POST/GET/DELETE  https://<your-host>/mcp
```

- 单端口同进程暴露 REST `/api/v1/*` 和 MCP `/mcp`
- 默认端口 `3001`（由 `PORT` env 控制）
- HTTPS 由反代终端处理（Caddy / Nginx / Cloudflare）

## 认证

复用 REST 的 `API_KEY` Bearer，**不另起 OAuth**（单租户场景）。

```
Authorization: Bearer <API_KEY>
```

环境变量见 `.env.example`。

## 接入示例

### Claude Code (`~/.claude.json` 或项目 `.mcp.json`)

```json
{
  "mcpServers": {
    "world-model-remote": {
      "type": "http",
      "url": "https://world-model.your-domain.com/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_API_KEY"
      }
    }
  }
}
```

### Cursor (`~/.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "world-model": {
      "url": "https://world-model.your-domain.com/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_API_KEY"
      }
    }
  }
}
```

### 自定义 agent（curl 探活）

```bash
# 1) initialize（无 session id · 服务端会返回 mcp-session-id header）
curl -i -X POST https://your-host/mcp \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
      "protocolVersion": "2025-03-26",
      "capabilities": {},
      "clientInfo": { "name": "curl-test", "version": "1.0" }
    }
  }'

# 2) 用返回的 mcp-session-id 调工具
curl -X POST https://your-host/mcp \
  -H "Authorization: Bearer $API_KEY" \
  -H "Mcp-Session-Id: <从上一步取>" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc": "2.0",
    "id": 2,
    "method": "tools/call",
    "params": { "name": "get_manual", "arguments": {} }
  }'
```

## 可用工具（18 个）

agent 接入后调 `get_manual` 即可获取完整字段/枚举/工作流。摘要：

| 类别 | 工具 |
|---|---|
| 世界管理 | `list_worlds` · `create_world` · `register_world` |
| 图谱 | `get_state` · `get_graph` · `add_node` · `add_edge` · `batch_graph` |
| 事件 | `send_event` |
| 推理 | `run_reasoning` · `get_guidance` |
| 意图 | `get_intent` · `inject_intent` |
| 规则 | `list_rules` · `register_rule` |
| 时间维度 | `query_graph_ops` · `get_node_history` |
| 自描述 | ★ `get_manual` |

## Session 模型

- **Stateful**：服务端每个 session 生成 UUID，存活 30 分钟（30min 闲置自动 GC）
- 客户端首次 `initialize` 请求 → 服务端返回 `Mcp-Session-Id` header
- 后续所有请求带 `Mcp-Session-Id` header
- 客户端可发 `DELETE /mcp` 显式关闭
- 进程级 session 表 · 单租户够用 · 不持久化（重启清空）

## Rate Limit

- 默认 60 req/min per IP
- `RATE_LIMIT_PER_MIN=0` 关闭
- `/health` 端点不限流（监控/healthcheck）
- 返回 `429 RATE_LIMITED` JSON

## 部署快速开始

```bash
# 用预构建镜像
docker run -d \
  -p 3001:3001 \
  -v world-model-data:/app/data \
  -e API_KEY="$(openssl rand -hex 32)" \
  -e LLM_PROVIDER=kimi \
  -e LLM_API_KEY=your-kimi-key \
  -e RATE_LIMIT_PER_MIN=60 \
  --name world-model \
  ghcr.io/trine777/world-model:latest

# 验证
curl http://localhost:3001/health
curl -H "Authorization: Bearer $API_KEY" http://localhost:3001/api/v1/manual
```

放反代后即可远程接入：

```nginx
location /mcp {
    proxy_pass http://world-model:3001/mcp;
    proxy_http_version 1.1;
    proxy_buffering off;            # SSE 必须
    proxy_set_header Connection '';
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 1h;          # 长 session
}
```

## 故障排查

| 现象 | 可能原因 |
|---|---|
| `401 Unauthorized` | API_KEY 未带 / 格式不是 `Bearer xxx` |
| `400 Bad Request · session id` | 非 initialize 请求没带 `Mcp-Session-Id` |
| `404 Not Found · session` | session 已过期或不存在，重新 `initialize` |
| `429 RATE_LIMITED` | 超过 60 req/min，降低速率或调 `RATE_LIMIT_PER_MIN` |
| SSE 卡住 | 反代未禁 buffering · 加 `proxy_buffering off` |
