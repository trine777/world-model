# 生产级 Agent 世界模型 - 使用指南

## 概述

这是一个持久化的世界模型实例，包含生产级 Agent 所需的完整 5 层架构：

- **编排层** (4 个 skills): 工作流编排、条件路由、并行执行、重试处理
- **产物层** (3 个 skills): 代码/文档/数据产物管理
- **监控层** (3 个 skills): 执行监控、质量评估、成本追踪
- **人机协同层** (2 个 skills): 不确定性上报、反馈集成
- **安全合规层** (3 个 skills): 输入净化、输出验证、审计日志

**总计**: 15 个 skills + 18 条关系边，已持久化到 SQLite (`./data/windborne.db`)

---

## 快速开始

### 1. 查看世界状态

```bash
curl -s http://localhost:3001/api/v1/world/production_agent_skills/state | jq
```

返回：
```json
{
  "domain": "production_agent_skills",
  "node_count": 16,
  "edge_count": 18,
  "intent": { ... },
  "stats": { ... }
}
```

### 2. 查看完整图谱

```bash
curl -s http://localhost:3001/api/v1/world/production_agent_skills/graph | jq
```

返回所有节点和边的详细信息。

### 3. 查看特定 skill

```bash
curl -s http://localhost:3001/api/v1/world/production_agent_skills/node/workflow_composer | jq
```

返回：
```json
{
  "node": {
    "id": "workflow_composer",
    "name": "工作流编排器",
    "type": "flow",
    "description": "根据用户意图自动组合现有 skills 成端到端工作流",
    "io_signature": { ... },
    "meta": {
      "layer": "orchestration",
      "priority": "critical",
      "c_language": "⟡"
    }
  },
  "neighbors": { ... },
  "usage": { ... }
}
```

---

## 推理与分析

### 1. 触发推理引擎

```bash
curl -s -X POST http://localhost:3001/api/v1/world/production_agent_skills/reasoning/run \
  -H "Content-Type: application/json" \
  -d '{}' | jq
```

返回：
```json
{
  "domain": "production_agent_skills",
  "report": {
    "gaps": [],
    "composition_candidates": [],
    "evolution_candidates": [],
    "emergent_skills": []
  }
}
```

### 2. 查看缓存的推理报告

```bash
curl -s http://localhost:3001/api/v1/world/production_agent_skills/reasoning | jq
```

---

## C-Language 集成

### 1. 解读 C-Language 表达式

```bash
curl -s -X POST http://localhost:3001/api/v1/world/production_agent_skills/clanguage/interpret \
  -H "Content-Type: application/json" \
  -d '{
    "expression": {
      "symbols": ["〽️", "⟐", "⟡", "⬒·", "↟", "⊶⊷", "⟲", "↺"],
      "structure": "linear"
    }
  }' | jq '.interpretation.emergent_meaning'
```

返回：
```
"确立明确意图方向，首先脱离既有框架，清空认知空间，随后新形态开始显现，雏形逐渐成型，深入探索本质结构，触及深层机制，发生相位跃迁，实现维度突破，建立多点连接，形成网络共振，进入循环迭代过程，最终回归闭环完成。"
```

### 2. 从世界模型生成 C-Language

```bash
curl -s -X POST http://localhost:3001/api/v1/world/production_agent_skills/clanguage/generate \
  -H "Content-Type: application/json" \
  -d '{"source": "intent"}' | jq '.expression.symbols'
```

### 3. 应用 C-Language 调整意图

```bash
curl -s -X POST http://localhost:3001/api/v1/world/production_agent_skills/clanguage/apply \
  -H "Content-Type: application/json" \
  -d '{
    "expression": {
      "symbols": ["⟐", "⟡", "↟"],
      "structure": "linear"
    }
  }' | jq '.applied'
```

### 4. 查看世界轨迹

```bash
curl -s http://localhost:3001/api/v1/world/production_agent_skills/clanguage/trajectory?limit=20 | jq
```

---

## 持久化与快照

### 1. 保存快照

```bash
curl -s -X POST http://localhost:3001/api/v1/world/production_agent_skills/state/snapshot \
  -H "Content-Type: application/json" \
  -d '{"reason": "Before major changes"}' | jq
```

返回：
```json
{
  "snapshot_id": "snap-production_agent_skills-1772438956198-2",
  "node_count": 16,
  "edge_count": 18,
  "reason": "Before major changes",
  "timestamp": 1772438956198
}
```

### 2. 查看快照历史

```bash
curl -s http://localhost:3001/api/v1/world/production_agent_skills/state/snapshots | jq
```

返回：
```json
{
  "domain": "production_agent_skills",
  "snapshots": [
    {
      "id": "snap-production_agent_skills-1772438956198-2",
      "reason": "生产级 Agent 5 层架构初始化",
      "created_at": 1772438956198
    }
  ],
  "count": 1
}
```

### 3. 获取特定快照

```bash
curl -s http://localhost:3001/api/v1/world/production_agent_skills/state/snapshot/snap-production_agent_skills-1772438956198-2 | jq
```

---

## 可视化 Dashboard

访问：http://localhost:3001/dashboard/production_agent_skills

可视化展示：
- 节点关系图
- 意图张量
- 推理报告
- 事件日志

---

## 扩展世界模型

### 1. 添加新 skill

```bash
curl -s -X POST http://localhost:3001/api/v1/world/production_agent_skills/graph/node \
  -H "Content-Type: application/json" \
  -d '{
    "id": "my_new_skill",
    "name": "我的新 Skill",
    "type": "structure",
    "structure_type": "custom",
    "schema": {},
    "description": "自定义 skill",
    "io_signature": {
      "input": {"data": "string"},
      "output": {"result": "string"}
    },
    "meta": {"layer": "custom"}
  }' | jq
```

### 2. 添加关系边

```bash
curl -s -X POST http://localhost:3001/api/v1/world/production_agent_skills/graph/edge \
  -H "Content-Type: application/json" \
  -d '{
    "id": "my_edge",
    "from_node_id": "my_new_skill",
    "to_node_id": "workflow_composer",
    "relation": "depends_on",
    "domain": "production_agent_skills"
  }' | jq
```

### 3. 批量添加

```bash
curl -s -X POST http://localhost:3001/api/v1/world/production_agent_skills/graph/batch \
  -H "Content-Type: application/json" \
  -d '{
    "nodes": [ ... ],
    "edges": [ ... ]
  }' | jq
```

---

## 数据持久化位置

所有数据存储在：`./data/windborne.db` (SQLite)

包含：
- `world_nodes` - 所有节点
- `world_edges` - 所有边
- `execution_events` - 事件日志
- `injected_intents` - 注入的意图
- `escalations` - 人类上报
- `event_log` - 完整事件日志
- `graph_snapshots` - 图谱快照

---

## 5 层架构详解

### 编排层 (Orchestration)

| Skill | 功能 | C-Language |
|-------|------|------------|
| workflow_composer | 组合现有 skills 成工作流 | ⟡ (成形) |
| conditional_router | 条件分支路由 | ✦ (条件) |
| parallel_executor | 并行执行 | ⤱ (分支) |
| retry_handler | 重试与降级 | ⟲ (循环) |

### 产物层 (Artifact)

| Skill | 功能 | C-Language |
|-------|------|------------|
| code_artifact_manager | 代码产物管理 | ⚓ (锚定) |
| document_artifact_manager | 文档产物管理 | ⚓ (锚定) |
| data_artifact_manager | 数据产物管理 | ⚓ (锚定) |

### 监控层 (Observability)

| Skill | 功能 | C-Language |
|-------|------|------------|
| execution_monitor | 执行监控 | ⬒· (深探) |
| quality_evaluator | 质量评估 | ⬒· (深探) |
| cost_tracker | 成本追踪 | ⬒· (深探) |

### 人机协同层 (Human Loop)

| Skill | 功能 | C-Language |
|-------|------|------------|
| uncertainty_escalator | 不确定性上报 | ◎ (枢纽) |
| feedback_integrator | 反馈集成 | ↺ (闭环) |

### 安全合规层 (Safety)

| Skill | 功能 | C-Language |
|-------|------|------------|
| input_sanitizer | 输入净化 | 〔〕 (容器) |
| output_validator | 输出验证 | 〔〕 (容器) |
| audit_logger | 审计日志 | ⚓ (锚定) |

---

## 关系图谱

```
编排层:
  conditional_router ──depends_on──> workflow_composer
  parallel_executor ──depends_on──> workflow_composer
  retry_handler ──depends_on──> workflow_composer

编排层 → 产物层:
  workflow_composer ──produces──> code_artifact_manager
  workflow_composer ──produces──> document_artifact_manager
  workflow_composer ──produces──> data_artifact_manager

监控层 → 编排层/产物层:
  execution_monitor ──evaluated_by──> workflow_composer
  execution_monitor ──evaluated_by──> parallel_executor
  quality_evaluator ──evaluated_by──> code_artifact_manager
  quality_evaluator ──evaluated_by──> document_artifact_manager
  cost_tracker ──evaluated_by──> workflow_composer

人机协同层 → 编排层:
  uncertainty_escalator ──feedback_to──> workflow_composer
  feedback_integrator ──feedback_to──> workflow_composer

安全层 → 所有层:
  input_sanitizer ──depends_on──> workflow_composer
  output_validator ──evaluated_by──> code_artifact_manager
  output_validator ──evaluated_by──> document_artifact_manager
  audit_logger ──evaluated_by──> workflow_composer
  audit_logger ──evaluated_by──> uncertainty_escalator
```

---

## 其他人如何使用

1. **启动服务器**（如果未运行）：
   ```bash
   PORT=3001 npx tsx src/main.ts
   ```

2. **访问 API**：所有 API 都是 RESTful，无需认证（本地开发）

3. **查看文档**：
   - API 文档：本文件
   - Dashboard：http://localhost:3001/dashboard/production_agent_skills

4. **数据持久化**：所有操作自动保存到 SQLite，重启服务器后数据仍然存在

5. **推理与分析**：调用 `/reasoning/run` 触发 LLM 推理，获取缺口分析和涌现建议

6. **C-Language 交互**：使用符号语言表达意图，调整世界模型行为

---

## 常见问题

### Q: 如何重置世界模型？

```bash
curl -s -X DELETE http://localhost:3001/api/v1/world/production_agent_skills
```

然后重新运行：
```bash
npx tsx scripts/create_production_agent_world.ts
```

### Q: 如何备份数据？

```bash
cp ./data/windborne.db ./data/windborne.db.backup
```

### Q: 如何查看所有世界？

```bash
curl -s http://localhost:3001/api/v1/world | jq
```

### Q: 推理引擎需要 LLM 吗？

是的，涌现建议（emergent_skills）需要 LLM。确保 `.env` 中配置了 `ANTHROPIC_API_KEY`。

### Q: 如何添加自定义规则？

```bash
curl -s -X POST http://localhost:3001/api/v1/world/production_agent_skills/rules \
  -H "Content-Type: application/json" \
  -d '{
    "id": "my_rule",
    "name": "我的规则",
    "pattern": { ... },
    "action": { ... }
  }' | jq
```

---

## 总结

这个世界模型提供了生产级 Agent 的完整基础设施：

✅ **15 个核心 skills** 覆盖编排、产物、监控、人机、安全 5 层
✅ **18 条关系边** 定义 skills 之间的依赖和协作
✅ **SQLite 持久化** 数据永久保存，支持快照和恢复
✅ **推理引擎** 自动检测缺口、组合候选、演化路径
✅ **C-Language 集成** 符号语言表达意图和轨迹
✅ **RESTful API** 完整的 CRUD 和查询接口
✅ **可视化 Dashboard** 图形化展示世界状态

其他人可以直接使用这个世界模型进行推理、扩展、分析，无需重新构建。
