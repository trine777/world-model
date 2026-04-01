# World Model 开发规范

## Git 工作流
- **禁止直接 push main**，所有变更走 feature branch → PR → CI 通过后 merge
- 分支命名：`feat/xxx`、`fix/xxx`、`chore/xxx`
- PR 合并前必须 CI 全绿（test + audit + docker）

## 开发命令
- `npm start` — 启动开发服务器（端口 3001）
- `npm test` — 运行测试（vitest）
- `npx tsc --noEmit` — 类型检查

## 架构约束
- 5 层架构不可绕过：Behavior → Object → Law → Reasoning → Intent
- 新增节点必须包含 NodeCore 字段（name, short_label, description, status, source）
- 测试中创建节点使用 `tests/helpers/test_nodes.ts` 中的 helper

## 部署
- Docker 部署，数据通过 volume 挂载 `data/`
- 需要设置环境变量：`LLM_PROVIDER`, `LLM_API_KEY`, `API_KEY`
- 认证：所有 `/api/*` 端点需要 `Authorization: Bearer <API_KEY>`
