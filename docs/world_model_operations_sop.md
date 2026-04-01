# 世界模型操作 SOP 手册

## 概述

本手册记录世界模型（World Model）从创建、灌入、推理、迭代到日常维护的完整操作流程。所有操作基于 HTTP API（默认 `http://localhost:3001`）。

---

## 前置条件

```bash
# 启动服务
npx tsx src/main.ts

# 确认服务可用
curl -s http://localhost:3001/api/v1/world | jq
```

---

## 1. 创建世界

```bash
curl -s -X POST http://localhost:3001/api/v1/world \
  -H "Content-Type: application/json" \
  -d '{
    "domain": "world_model",
    "meta": {
      "name": "世界模型自身架构",
      "description": "世界模型代码库的分层架构建模",
      "source": "seed_world_model_self.ts"
    }
  }' | jq
```

如需重建，先删除旧世界：

```bash
curl -s -X DELETE http://localhost:3001/api/v1/world/world_model
```

---

## 2. 种子灌入

使用种子脚本将架构节点和边批量写入世界图谱。

```bash
npx tsx scripts/seed_world_model_self.ts
```

预期输出：
- 46 个节点（7 层 + 13 模块 + 6 基础设施 + 8 API + 4 流 + 5 产物 + 3 人机）
- 78 条边（depends_on / references / produces / feedback_to / evaluated_by / cross_ref）

验证：

```bash
curl -s http://localhost:3001/api/v1/world/world_model/state | jq '{node_count, edge_count}'
```

---

## 3. 触发推理

推理引擎对图谱执行四模块分析：gap 检测、composition 推断、evolution 预测、emergence 涌现。

```bash
curl -s -X POST http://localhost:3001/api/v1/world/world_model/reasoning/run \
  -H "Content-Type: application/json" \
  -d '{"modules": ["gap", "composition", "evolution", "emergence"]}' | jq
```

返回 `ReasoningReport`，包含：
- `gaps` — 结构断裂信号（output_no_consumer / input_no_producer / isolated_node）
- `composition_candidates` — IO 签名匹配发现的潜在组合关系
- `evolution_candidates` — 演化压力评估
- `emergent_skills` — 涌现能力建议
- `summary_signals` — 四维汇总信号（completeness / exploration / expansion / evolution）

查看缓存报告（不触发重新计算）：

```bash
curl -s http://localhost:3001/api/v1/world/world_model/reasoning | jq '.report.summary_signals'
```

---

## 4. 自举迭代

迭代脚本读取推理报告，自动补边、补节点，再重新推理，形成闭环。

### 单轮迭代

```bash
npx tsx scripts/iterate_world_model.ts
```

### 多轮迭代

```bash
npx tsx scripts/iterate_world_model.ts --rounds 3
```

每轮执行 3 步：

| 步骤 | 操作 | 筛选条件 |
|------|------|----------|
| Step 1 | 补 composition 边 | `estimated_value >= 0.7` |
| Step 2 | 补 emergent skill 节点 + 连接边 | `confidence >= 0.7` |
| Step 3 | 重新推理 + 打印 delta | — |

收敛条件：某轮无新增节点/边时自动停止。

典型首轮结果：
- 新增 ~12 条 composition 边（produces 关系）
- 新增 3 个 emergent 节点 + ~7 条 depends_on 边
- exploration_space 信号下降（候选被消化）

---

## 5. 图谱查询

### 查看完整图谱

```bash
curl -s "http://localhost:3001/api/v1/world/world_model/graph?limit=200" | jq '{total_nodes, total_edges}'
```

### 查看单个节点及邻居

```bash
curl -s http://localhost:3001/api/v1/world/world_model/node/<node_id> | jq
```

### 查看世界状态摘要

```bash
curl -s http://localhost:3001/api/v1/world/world_model/state | jq
```

---

## 6. 手动写入节点/边

### 单个节点

```bash
curl -s -X POST http://localhost:3001/api/v1/world/world_model/graph/node \
  -H "Content-Type: application/json" \
  -d '{
    "id": "my_node",
    "type": "structure",
    "structure_type": "module",
    "schema": {"input": {}, "output": {}},
    "meta": {"name": "示例节点"}
  }' | jq
```

### 单条边

```bash
curl -s -X POST http://localhost:3001/api/v1/world/world_model/graph/edge \
  -H "Content-Type: application/json" \
  -d '{
    "id": "my_edge",
    "from_node_id": "my_node",
    "to_node_id": "layer_object",
    "relation": "references"
  }' | jq
```

### 批量写入

```bash
curl -s -X POST http://localhost:3001/api/v1/world/world_model/graph/batch \
  -H "Content-Type: application/json" \
  -d '{
    "nodes": [...],
    "edges": [...]
  }' | jq
```

节点类型：`structure` / `flow` / `artifact` / `intent_snapshot`
边关系：`depends_on` / `produces` / `references` / `evolves_from` / `evaluated_by` / `feedback_to` / `cross_ref` / `cross_depends`

---

## 7. 快照与恢复

### 保存快照到 SQLite

```bash
curl -s -X POST http://localhost:3001/api/v1/world/world_model/state/snapshot \
  -H "Content-Type: application/json" \
  -d '{"reason": "迭代后快照"}' | jq
```

### 列出历史快照

```bash
curl -s "http://localhost:3001/api/v1/world/world_model/state/snapshots?limit=10" | jq
```

### 查看特定快照

```bash
curl -s http://localhost:3001/api/v1/world/world_model/state/snapshot/<snapshot_id> | jq
```

---

## 8. 意图注入

人类可通过 API 注入意图覆盖，影响系统行为方向。

```bash
curl -s -X POST http://localhost:3001/api/v1/world/world_model/intent/inject \
  -H "Content-Type: application/json" \
  -d '{
    "overrides": {"completeness": 0.9, "exploration": 0.3},
    "mode": "nudge",
    "reason": "优先补全架构完整性"
  }' | jq
```

模式：
- `override` — 直接覆盖对应维度
- `nudge` — 微调（与自主意图混合）
- `lock` — 锁定维度值，不受自主推理影响

---

## 9. 标准操作流程（完整闭环）

```
1. 启动服务          npx tsx src/main.ts
2. 创建/重建世界      seed_world_model_self.ts
3. 首次推理          POST /reasoning/run
4. 审查推理报告       GET /reasoning → 查看 gaps / candidates / skills
5. 自举迭代          iterate_world_model.ts --rounds 3
6. 保存快照          POST /state/snapshot
7. （可选）注入意图    POST /intent/inject
8. 再次推理          POST /reasoning/run → 对比 signals 变化
9. 重复 4-8 直到满意
```

---

## 10. 常用脚本一览

| 脚本 | 用途 | 命令 |
|------|------|------|
| `seed_world_model_self.ts` | 自身架构种子灌入 | `npx tsx scripts/seed_world_model_self.ts` |
| `iterate_world_model.ts` | 自举迭代（补边/补节点/再推理） | `npx tsx scripts/iterate_world_model.ts --rounds N` |
| `seed_coze_skills.ts` | Coze skills 灌入 | `npx tsx scripts/seed_coze_skills.ts` |
| `seed_production_agent_skills.ts` | 生产 Agent skills 灌入 | `npx tsx scripts/seed_production_agent_skills.ts` |
| `create_production_agent_world.ts` | 创建生产 Agent 世界 | `npx tsx scripts/create_production_agent_world.ts` |
| `seed_saas_frontend_world.ts` | SaaS 前端世界灌入 | `npx tsx scripts/seed_saas_frontend_world.ts` |
| `demo_clanguage.ts` | C-Language DSL 演示 | `npx tsx scripts/demo_clanguage.ts` |

---

## 11. 故障排查

| 问题 | 排查 |
|------|------|
| 服务无响应 | 确认 `npx tsx src/main.ts` 正在运行，端口 3001 未被占用 |
| 种子灌入报 409 | 世界已存在，先 `DELETE /world/world_model` 再重建 |
| 推理返回空报告 | 界有节点/边（`GET /state`），然后 `POST /reasoning/run` |
| 迭代无新增 | 已收敛，所有 composition/emergent 候选已被消化 |
| 批量写入部分失败 | 检查返回的 `errors` 数组，常见原因：节点 ID 重复、引用不存在的节点 |
