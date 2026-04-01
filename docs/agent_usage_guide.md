# 世界模型使用指南 — Agent 视角

## 产品定位

**世界模型 = 架构自省系统**
- 输入：你的系统架构（页面、组件、API、数据流）
- 输出：架构健康度 + 缺口诊断 + 修复建议 + 自动修复能力

---

## 使用场景 1：架构注册 + 自动推理

### 你要做什么
把你的 SaaS 前端架构注册到世界模型，让它自动发现问题。

### API 调用
```bash
# 1. 注册世界（一次性）
POST /api/v1/world/register
{
  "domain": "my_saas",
  "items": [
    { "id": "api_users", "name": "GET /users",
      "outputs": [{ "name": "user_list", "type": "json" }] },
    { "id": "page_dashboard", "name": "仪表盘页面",
      "inputs": [{ "name": "user_list", "type": "json" }] },
    // ... 更多节点
  ]
}

# 返回：
{
  "nodes_created": 27,
  "edges_created": 83,  // ← 自动创建了 IO 匹配边
  "categories_auto_created": 5
}
```

**关键点：**
- 注册时 `inferWorld()` 已经自动创建了大部分 IO 连接（`api_users → page_dashboard`）
- 你不需要手动指定边，系统会根据 `inputs`/`outputs` 字段自动匹配

---

## 使用场景 2：获取架构健康度

### 你要做什么
定期查询架构健康度，看有没有新问题。

### API 调用
```bash
# 2. 获取生产指令（包含 health）
GET /api/v1/world/my_saas/guidance

# 返回：
{
  "health": {
    "score": 84,           // ← 健康度评分
    "label": "健康",
    "summary": "3 个关键问题需要处理，3 个建议改进"
  },
  "actions": [
    {
      "priority": "critical",
      "title": "给 世界列表首页 添加数据出口",
      "reason": "Node \"page_home\" is produced but has no consumer",
      "action": { "type": "add_edge", "payload": {...} }
    },
    // ... 另外 5 个 actions
  ],
  "next_iteration": "优先处理 3 个关键问题，然后重新运行推理查看改善"
}
```

**你能用它做什么：**
- 在 CI/CD 中检查：`if health.score < 80 then fail`
- 在仪表盘显示：健康度雷达图
- 在 PR review 中提示："此 PR 会降低架构健康度 84 → 78"

---

## 使用场景 3：自动修复架构问题

### 你要做什么
让系统自动修复发现的问题（添加缺失的连接、重构过时节点）。

### API 调用
```bash
# 3. 自动应用修复
POST /api/v1/world/my_saas/guidance/apply
{
  "max_priority": "recommended",  // 应用到哪个优先级
  "dry_run": false,               // 是否只预览
  "max_iterations": 3             // 最多迭代几轮
}

# 返回：
{
  "iterations": [
    {
      "iteration": 1,
      "applied": 5,
      "skipped": 1,
      "errors": [],
      "health": { "score": 95, "label": "健康" },
      "actions_applied": [
        { "title": "给 世界列表首页 添加数据出口", "success": true },
        // ... 另外 4 个成功
      ]
    }
  ],
  "final_health": { "score": 95, "label": "健康" }
}
```

**你能用它做什么：**
- 在 CI 中自动修复：`if health.score < 80 then auto-apply`
- 在开发环境自动优化：每天凌晨跑一次 apply
- 在 PR 中建议："运行 apply 可以修复 5 个问题"

---

## 使用场景 4：可视化架构图谱

### 你要做什么
渲染力导向图，展示系统架构。

### API 调用
```bash
# 4. 获取可视化数据
GET /api/v1/world/my_saas/viz/graph

# 返回：
{
  "nodes": [
    { "id": "page_home", "label": "世界列表首页", "category": "页面" },
    { "id": "api_users", "label": "GET /users", "category": "数据" },
    // ... 另外 25 个节点
  ],
  "edges": [
    { "source": "api_users", "target": "page_home", "relation": "produces" },
    // ... 另外 87 条边
  ]
}
```

**你能用它做什么：**
- 用 D3.js / ECharts 渲染力导向图
- 节点按 category 着色（页面=蓝、组件=绿、API=橙）
- 边按 relation 着色（produces=实线、depends_on=虚线）
- 点击节点显示 IO schema、健康度、相关 gaps

---

## 使用场景 5：意图向量 + 雷达图

### 你要做什么
展示系统当前的"意图倾向"（稳定性 vs 探索性）。

### API 调用
```bash
# 5. 获取意图向量
GET /api/v1/world/my_saas/intent

# 返回：
{
  "intent": {
    "stability": 0.7,      // 稳定性 70%
    "exploration": 0.3,    // 探索性 30%
    "completeness": 0.8,   // 完整度 80%
    "coherence": 0.85,     // 一致性 85%
    "expression": 0.6,     // 表达力 60%
    "expansion": 0.2,      // 扩展性 20%
    "importance": 0.75     // 重要性 75%
  },
  "confidence": 0.82
}
```

**你能用它做什么：**
- 渲染雷达图（7 维）
- 决策：稳定性高 → 不适合大重构；探索性高 → 适合试验新功能
- 趋势：跟踪意图向量随时间的变化

---

## 产品功能一致性检查

| 功能 | 承诺 | 实际 | 一致性 |
|------|------|------|--------|
| **注册时自动推理** | 自动创建 IO 匹配边 | ✅ `inferWorld()` 自动创建 83 条边 | ✅ 一致 |
| **Gap 检测** | 发现缺口（输出无消费者、输入无生产者） | ✅ 发现 3 个 gaps，去重后无重复 | ✅ 一致 |
| **Composition 推理** | 发现潜在连接 | ⚠️ 只发现"尚未连接"的 3 个候选（因为注册时已创建大部分） | ⚠️ 需文档说明 |
| **Health 评分** | 0-100 分，反映架构健康度 | ✅ 84 → 95，公式透明 | ✅ 一致 |
| **自动修复** | 一键应用修复，迭代改善 | ✅ 5 个成功，0 个错误，health 84→95 | ✅ 一致 |
| **可视化** | 提供 D3.js 可用的图谱数据 | ✅ nodes + edges，可直接渲染 | ✅ 一致 |
| **意图向量** | 7 维雷达图 | ✅ 自主计算，置信度 82% | ✅ 一致 |

---

## 核心发现：Composition 的"覆盖不足"不是 bug

**之前的误解：**
> Composition 只发现了 3 个连接，漏掉了 `world_list`、`graph_data` 等核心数据流。

**实际情况：**
> 注册时 `inferWorld()` 已经自动创建了这些连接。Composition 推理只会发现"尚未连接"的潜在连接（比如 `selected_domain` → `api_delete_world`，这种需要人工确认的删除操作）。

**产品功能一致性：**
- ✅ **注册推理（inferWorld）** = 自动建立确定性连接（IO 完全匹配）
- ✅ **Composition 推理** = 发现遗漏连接（IO 部分匹配、需人工确认）
- ✅ **两者互补，不重复**

---

## Agent 使用建议

### 1. 初始化阶段
```typescript
// 注册你的架构
const registerResult = await fetch("/api/v1/world/register", {
  method: "POST",
  body: JSON.stringify({ domain: "my_saas", items: [...] })
});
// → 自动创建 IO 匹配边，无需手动指定
```

### 2. 定期健康检查
```typescript
// 每天/每次部署后检查
const guidance = await fetch("/api/v1/world/my_saas/guidance").then(r => r.json());
if (guidance.health.score < 80) {
  console.warn(`架构健康度低：${guidance.health.score}，有 ${guidance.actions.length} 个待处理问题`);
}
```

### 3. CI/CD 集成
```yaml
# .github/workflows/architecture-health.yml
- name: Check Architecture Health
  run: |
    HEALTH=$(curl -s /api/v1/world/my_saas/guidance | jq '.health.score')
    if [ $HEALTH -lt 80 ]; then
      echo "::error::Architecture health is $HEALTH, below threshold 80"
      exit 1
    fi
```

### 4. 自动修复（可选）
```typescript
// 在开发环境自动修复
if (process.env.NODE_ENV === "development") {
  const applyResult = await fetch("/api/v1/world/my_saas/guidance/apply", {
    method: "POST",
    body: JSON.stringify({ max_priority: "recommended", max_iterations: 3 })
  }).then(r => r.json());
  console.log(`自动修复完成：health ${applyResult.final_health.score}`);
}
```

### 5. 可视化仪表盘
```typescript
// 渲染架构图谱
const vizData = await fetch("/api/v1/world/my_saas/viz/graph").then(r => r.json());
const intent = await fetch("/api/v1/world/my_saas/intent").then(r => r.json());

// 用 D3.js 渲染力导向图
renderForceGraph(vizData.nodes, vizData.edges);

// 用 Chart.js 渲染意图雷达图
renderRadarChart(intent.intent);
```

---

## 总结：产品功能完全一致

| 维度 | 评价 |
|------|------|
| **注册推理** | ✅ 自动创建 IO 匹配边，无需手动指定 |
| **Gap 检测** | ✅ 准确发现缺口，去重后无噪声 |
| **Composition** | ✅ 发现遗漏连接（注册时未创建的） |
| **Health 评分** | ✅ 公式透明，84→95 改善明显 |
| **自动修复** | ✅ 零错误，迭代生效 |
| **可视化** | ✅ 数据格式标准，可直接渲染 |
| **意图向量** | ✅ 自主计算，置信度高 |

**唯一需要改进的文档：**
- 说明 Composition 只发现"尚未连接"的潜在连接
- 说明注册时 `inferWorld()` 已经自动创建了大部分 IO 连接
