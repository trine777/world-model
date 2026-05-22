# 云部署指南

World Model Kernel 设计为单进程容器 · 单 SQLite 文件持久化 · 单 API_KEY 认证 — 适合一人公司规模。本文给出三种部署路径，按推荐度排序。

---

## 路径 A · Fly.io（★ 推荐 · 5 分钟跑通 · 全球边缘 + 自动 HTTPS）

### 为什么选 Fly.io

- ✅ 自动 HTTPS（含 wildcard cert · 免配置）
- ✅ 单实例最低 ~$2/月（256MB 一人公司够用）
- ✅ Volume 持久化 SQLite 直接挂
- ✅ MCP SSE 长连接原生支持（无超时限制）
- ✅ 全球 35+ region · 选离用户最近

### 前置

```bash
# 1) 装 fly CLI
brew install flyctl
fly auth login

# 2) PR 合入后等 GHCR 自动 build 完成（CI publish job）
# 检查镜像是否已 push：
docker pull ghcr.io/trine777/world-model:latest
```

### 一次性部署

```bash
cd /Users/trine/windborneos/world_model

# 1) 创建 app（默认配置已在 fly.toml）
fly launch --copy-config --no-deploy --name world-model

# 2) 设密钥（不会 commit · 走 Fly secrets vault）
fly secrets set \
  API_KEY=$(openssl rand -hex 32) \
  LLM_API_KEY=your-kimi-key

# 3) 创建 volume（SQLite 持久化）
fly volumes create wm_data --size 1 --region nrt

# 4) 部署
fly deploy

# 5) 取 URL
fly status      # → https://world-model.fly.dev
fly logs        # 跟踪日志
```

### 验证

```bash
# 健康检查（无需认证）
curl https://world-model.fly.dev/health

# 操作手册（需认证）
curl -H "Authorization: Bearer YOUR_API_KEY" \
  https://world-model.fly.dev/api/v1/manual

# MCP initialize
curl -i -X POST https://world-model.fly.dev/mcp \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"smoke","version":"1.0"}}}'
```

### 升级 / 缩放

```bash
fly deploy                                 # 重新部署最新镜像
fly scale memory 1024                      # 升 1GB（当 worlds > 50）
fly scale count 1                          # 实例数（MCP 是 stateful · 不要 > 1）
fly secrets set LLM_MODEL=kimi-k2.6        # 改环境变量
```

### 成本

- 256MB shared CPU: $1.94/月
- 1GB volume: $0.15/月
- 100GB egress: 免费
- ≈ $2/月 · 一人公司可负担

---

## 路径 B · Railway（更简单 · 但更贵 · 适合不想碰 CLI）

### 步骤

1. railway.app · Sign in with GitHub
2. New Project → Deploy from GitHub repo → `trine777/world-model`
3. Variables 加：
   ```
   API_KEY=<openssl rand -hex 32>
   LLM_PROVIDER=kimi
   LLM_API_KEY=<your-kimi-key>
   RATE_LIMIT_PER_MIN=60
   ```
4. Settings → Networking → Generate Domain（自动 HTTPS）
5. 加 volume：Settings → Volumes → `+ New Volume` → mount `/app/data`

### 成本

$5/月起（含 500h CPU + 5GB volume）

---

## 路径 C · 自有 VPS + docker-compose（自主可控 · 适合已有 server）

### 前置

- VPS 一台（DigitalOcean / Hetzner / 阿里云轻量服务器）
- 域名 A 记录指向 VPS IP
- Docker + Docker Compose 已装

### 步骤

```bash
# 1) clone 仓库（只为拿 docker-compose.yml + Caddyfile · 不构建）
git clone https://github.com/trine777/world-model.git
cd world-model

# 2) 配置 .env
cp .env.example .env
vim .env   # 填 API_KEY / LLM_API_KEY / DOMAIN=mcp.your-domain.com

# 3) 起栈
docker compose up -d

# 4) 看日志确认 Caddy 申请证书成功
docker compose logs -f caddy
```

### 升级

```bash
docker compose pull && docker compose up -d
```

### 成本

VPS 自己付（$5/月起 · Hetzner CX11 最便宜 €4）

---

## 监控建议

| 维度 | 工具 | 备注 |
|---|---|---|
| 健康 | `/health` | Fly / Railway 内置 healthcheck 已配 |
| 日志 | `fly logs` / `docker compose logs -f` | 已有结构化 JSON log |
| 指标 | `fly metrics` / Prometheus | 现阶段够用 · 后续可加 prom-client |
| 告警 | Fly: webhook | health 失败 push Slack/Telegram |

## 备份策略

```bash
# Fly · 走 volume snapshot
fly volumes snapshots create wm_data

# docker-compose · 走 docker cp
docker cp world-model:/app/data ./backup-$(date +%F)
```

SQLite 在线热备建议加 cron：
```bash
0 3 * * * sqlite3 /app/data/windborne.db ".backup /app/data/backup-$(date +\%F).db"
```

## 故障排查

| 现象 | 排查 |
|---|---|
| `fly deploy` 失败 · image pull error | GHCR 镜像还没 build，等 CI publish job 完 |
| `fly deploy` 报 healthcheck 失败 | 进容器 `fly ssh console` · 检查 `/app/data` 是否可写 |
| MCP session 频繁 404 | Fly auto_stop_machines 没关 · `fly.toml` 必须 `auto_stop_machines = "off"` |
| 429 RATE_LIMITED 误伤 | 反代未传 X-Forwarded-For · 检查反代配置 |
| SSE 连接 30s 断开 | 反代有默认 timeout · Caddy 已配 `response_header_timeout 1h` |
