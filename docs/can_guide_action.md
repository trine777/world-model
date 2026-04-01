# 世界模型能否指导 Agent 行动？— 深度分析

## 问题本质

**如果我（Agent）想影响现实世界，这个世界模型能否指导我的行动？**

这不是技术问题，而是**认知闭环**问题：
- 世界模型告诉我"架构有 3 个缺口"
- 我能否基于这个信息，决定"下一步该做什么"？
- 我做完后，世界模型能否反馈"你的行动是否有效"？

---

## 当前能力评估

### ✅ 世界模型能提供的

#### 1. **诊断能力** — 告诉我"现状是什么"
```json
{
  "health": { "score": 84, "label": "健康" },
  "gaps": [
    { "type": "output_no_consumer", "node_id": "page_home",
      "suggested_targets": ["api_delete_world", "page_dashboard"] }
  ],
  "composition_candidates": [
    { "producer": "page_home", "consumer": "api_delete_world",
      "matched_fields": ["selected_domain"] }
  ]
}
```

**我能用它做什么：**
- ✅ 知道系统有 3 个缺口
- ✅ 知道有 3 个潜在连接可以建立
- ✅ 知道健康度 84 分

**我不能用它做什么：**
- ❌ 不知道"为什么 page_home 没有消费者"（业务原因）
- ❌ 不知道"建立 page_home → api_delete_world 连接是否合理"（业务语义）
- ❌ 不知道"84 分在我的业务场景下是好是坏"（业务标准）

---

#### 2. **修复能力** — 告诉我"可以做什么"
```json
{
  "actions": [
    {
      "priority": "critical",
      "title": "给 世界列表首页 添加数据出口",
      "action": {
        "type": "add_edge",
        "payload": {
          "edges": [{
            "from_node_id": "page_home",
            "to_node_id": "api_delete_world",
            "relation": "produces"
          }]
        }
      }
    }
  ]
}
```

**我能用它做什么：**
- ✅ 拿到可执行的修复指令（add_edge payload）
- ✅ 知道优先级（critical > recommended > optional）
- ✅ 可以调用 `POST /graph/edge` 或 `POST /guidance/apply` 执行

**我不能用它做什么：**
- ❌ 不知道"添加这条边后，实际代码要怎么改"（代码生成）
- ❌ 不知道"这条边对应的业务逻辑是什么"（业务语义）
- ❌ 不知道"这个修复会不会引入新问题"（副作用预测）

---

#### 3. **反馈能力** — 告诉我"行动是否有效"
```json
{
  "iterations": [
    {
      "iteration": 1,
      "applied": 5,
      "health": { "score": 95 }  // ← 从 84 提升到 95
    }
  ]
}
```

**我能用它做什么：**
- ✅ 知道修复成功了（5 个 applied，0 个 errors）
- ✅ 知道健康度提升了（84 → 95）
- ✅ 知道还剩 1 个问题（page_register 无消费者）

**我不能用它做什么：**
- ❌ 不知道"95 分是否达到业务目标"（业务标准）
- ❌ 不知道"剩下的 1 个问题是否需要修"（业务优先级）
- ❌ 不知道"这次修复对用户体验有什么影响"（业务价值）

---

### ❌ 世界模型缺失的

#### 1. **业务语义理解**
- 世界模型知道 `page_home` 有输出 `selected_domain`
- 但不知道 `selected_domain` 在业务上是"用户选择要删除的世界"
- 所以不知道 `page_home → api_delete_world` 这条边是"删除操作"，需要二次确认

**影响：**
- 我无法判断"这个修复是否符合业务逻辑"
- 我无法解释"为什么要建立这条连接"

---

#### 2. **代码生成能力**
- 世界模型告诉我"添加 page_home → api_delete_world 边"
- 但不知道实际代码要怎么写：
  ```typescript
  // 在 page_home 组件里加什么代码？
  const handleDelete = (domain: string) => {
    fetch(`/api/v1/world/${domain}`, { method: "DELETE" });
  };
  ```

**影响：**
- 我无法"自动修复代码"
- 我只能"建议人类开发者去改代码"

---

#### 3. **副作用预测**
- 世界模型告诉我"添加这条边后 health 84 → 95"
- 但不知道：
  - 这条边会不会引入新的 gap？（比如 api_delete_world 的输出没人消费）
  - 这条边会不会破坏现有逻辑？（比如删除操作没有权限检查）
  - 这条边会不会影响性能？（比如删除操作触发级联查询）

**影响：**
- 我无法"预测修复的副作用"
- 我只能"事后观察 health 变化"

---

#### 4. **业务目标对齐**
- 世界模型告诉我"health 95 分"
- 但不知道：
  - 我的业务目标是"快速迭代"还是"稳定运行"？
  - 95 分在我的业务场景下是"优秀"还是"及格"？
  - 我应该优先修"critical gaps"还是"recommended compositions"？

**影响：**
- 我无法"自主决策下一步做什么"
- 我只能"把所有 actions 列出来，让人类选"

---

## 能否指导行动？— 分层回答

### Level 1: **被动诊断** ✅ 可以
**场景：** 人类问我"系统有什么问题？"

**我能做什么：**
```typescript
const guidance = await fetch("/api/v1/world/my_saas/guidance").then(r => r.json());
console.log(`系统健康度 ${guidance.health.score}，有 ${guidance.actions.length} 个问题`);
for (const action of guidance.actions) {
  console.log(`[${action.priority}] ${action.title}: ${action.reason}`);
}
```

**结论：** ✅ 世界模型能指导我"诊断问题"

---

### Level 2: **半自动修复** ⚠️ 部分可以
**场景：** 人类说"帮我修复这些问题"

**我能做什么：**
```typescript
// 1. 获取修复指令
const guidance = await fetch("/api/v1/world/my_saas/guidance").then(r => r.json());

// 2. 过滤掉需要人工确认的（比如删除操作）
const safeActions = guidance.actions.filter(a =>
  a.priority !== "critical" || !a.title.includes("删除")
);

// 3. 自动应用安全的修复
const result = await fetch("/api/v1/world/my_saas/guidance/apply", {
  method: "POST",
  body: JSON.stringify({ max_priority: "recommended", max_iterations: 3 })
}).then(r => r.json());

console.log(`修复完成：health ${result.final_health.score}`);
```

**我不能做什么：**
- ❌ 无法判断"哪些修复是安全的"（需要业务语义）
- ❌ 无法生成实际代码（只能修改图谱，不能修改代码）
- ❌ 无法预测副作用（只能事后观察 health）

**结论：** ⚠️ 世界模型能指导我"半自动修复图谱"，但无法"自动修复代码"

---

### Level 3: **主动决策** ❌ 不可以
**场景：** 我想"自主决定下一步做什么"

**我需要什么：**
1. **业务目标** — 我的目标是"快速迭代"还是"稳定运行"？
2. **业务语义** — `page_home → api_delete_world` 是"删除操作"，需要二次确认
3. **代码生成** — 添加这条边后，实际代码要怎么写？
4. **副作用预测** — 这个修复会不会引入新问题？
5. **业务标准** — 95 分在我的业务场景下是"优秀"还是"及格"？

**世界模型能提供什么：**
- ✅ 诊断（3 个 gaps）
- ✅ 修复指令（add_edge payload）
- ✅ 反馈（health 84 → 95）
- ❌ 业务目标
- ❌ 业务语义
- ❌ 代码生成
- ❌ 副作用预测
- ❌ 业务标准

**结论：** ❌ 世界模型**无法**指导我"主动决策下一步做什么"

---

## 根本问题：世界模型是"架构自省"，不是"业务决策"

### 当前定位
```
世界模型 = 架构自省系统
- 输入：系统架构（节点 + 边 + IO schema）
- 输出：架构健康度 + 缺口诊断 + 修复建议
- 能力边界：图谱层面的推理，不涉及业务语义
```

### 缺失的层次
```
业务决策系统（不存在）
- 输入：业务目标 + 业务语义 + 架构状态
- 输出：下一步行动计划 + 代码生成 + 副作用预测
- 能力边界：业务层面的推理，需要理解业务逻辑
```

---

## 如果要指导行动，需要补充什么？

### 1. **业务语义层** — 理解"节点和边的业务含义"
```typescript
// 当前：只知道结构
{ "from": "page_home", "to": "api_delete_world", "relation": "produces" }

// 需要：知道业务语义
{
  "from": "page_home",
  "to": "api_delete_world",
  "relation": "produces",
  "business_semantics": {
    "action": "delete_world",
    "requires_confirmation": true,
    "risk_level": "high",
    "user_intent": "用户点击删除按钮"
  }
}
```

**如何获取：**
- 注册时让开发者标注业务语义
- 或者用 LLM 从节点名称推断（`api_delete_world` → "删除操作"）

---

### 2. **代码生成层** — 把"图谱修复"翻译成"代码修复"
```typescript
// 当前：只能修改图谱
POST /graph/edge { from: "page_home", to: "api_delete_world" }

// 需要：生成实际代码
{
  "file": "src/pages/Home.tsx",
  "patch": `
    const handleDelete = (domain: string) => {
      if (confirm('确定删除？')) {
        fetch(\`/api/v1/world/\${domain}\`, { method: "DELETE" });
      }
    };
  `
}
```

**如何实现：**
- 用 LLM 根据 edge payload 生成代码 patch
- 或者用模板引擎（edge type → code template）

---

### 3. **副作用预测层** — 预测"修复会引入什么新问题"
```typescript
// 当前：只能事后观察
apply() → health 84 → 95

// 需要：事前预测
predictSideEffects({
  action: { type: "add_edge", from: "page_home", to: "api_delete_world" }
}) → {
  "new_gaps": [
    { "type": "output_no_consumer", "node_id": "api_delete_world" }
  ],
  "new_risks": [
    { "type": "no_permission_check", "severity": "high" }
  ],
  "estimated_health_change": +11  // 84 → 95
}
```

**如何实现：**
- 在 apply 前先 dry_run，模拟修复后的图谱状态
- 重跑推理，看会不会产生新 gaps
- 用规则引擎检查常见风险（删除操作无权限检查）

---

### 4. **业务目标对齐层** — 根据"业务目标"决定"优先级"
```typescript
// 当前：固定优先级
{ "priority": "critical" }

// 需要：根据业务目标动态调整
{
  "priority": "critical",
  "business_priority": {
    "if_goal_is_stability": "high",      // 稳定性目标 → 优先修 critical
    "if_goal_is_iteration": "medium",    // 迭代目标 → 可以延后修
    "if_goal_is_exploration": "low"      // 探索目标 → 不修也行
  }
}
```

**如何实现：**
- 让用户设置业务目标（stability / iteration / exploration）
- 根据目标调整 action 优先级
- 或者用 Intent 向量（stability=0.7 → 优先修 critical gaps）

---

## 结论：当前世界模型**不能**完全指导行动

### 能做什么 ✅
1. **被动诊断** — 告诉我"系统有什么问题"
2. **半自动修复** — 修改图谱（但不修改代码）
3. **反馈观察** — 告诉我"修复是否有效"（health 变化）

### 不能做什么 ❌
1. **主动决策** — 自主决定"下一步做什么"
2. **代码生成** — 把"图谱修复"翻译成"代码修复"
3. **副作用预测** — 预测"修复会引入什么新问题"
4. **业务对齐** — 根据"业务目标"调整优先级

### 要完全指导行动，需要补充 4 层
1. **业务语义层** — 理解节点和边的业务含义
2. **代码生成层** — 把图谱修复翻译成代码修复
3. **副作用预测层** — 预测修复的副作用
4. **业务目标对齐层** — 根据业务目标调整优先级

---

## 实际使用建议

### 当前最佳实践：**人机协作**
```typescript
// 1. Agent 诊断问题
const guidance = await fetch("/api/v1/world/my_saas/guidance").then(r => r.json());

// 2. Agent 过滤出"安全的修复"（不涉及删除、权限等高风险操作）
const safeActions = guidance.actions.filter(a =>
  a.source === "composition" && a.priority === "recommended"
);

// 3. Agent 自动应用安全修复
await fetch("/api/v1/world/my_saas/guidance/apply", {
  method: "POST",
  body: JSON.stringify({ max_priority: "recommended" })
});

// 4. Agent 把"需要人工确认的修复"提交给人类
const riskyActions = guidance.actions.filter(a =>
  a.priority === "critical" || a.title.includes("删除")
);
console.log("以下修复需要人工确认：", riskyActions);
```

**结论：** 世界模型是**辅助决策工具**，不是**自主决策系统**。它能大幅提升 Agent 的诊断和修复能力，但最终决策仍需人类参与。
