# CI配置建议

## 方案1：快速修复测试（推荐）✅

### 步骤1：使用测试辅助函数
```bash
# 已创建：tests/helpers/test_nodes.ts
# 提供：createTestStructureNode, createTestFlowNode, createTestArtifactNode
```

### 步骤2：批量替换测试代码
```typescript
// 旧代码
const node = {
  id: "test",
  type: "structure",
  version: "1.0",
  domain: "test",
  structure_type: "generic",
  schema: {},
  meta: {},
  created_at: Date.now(),
  updated_at: Date.now(),
};

// 新代码（使用辅助函数）
const node = createTestStructureNode({
  id: "test",
  structure_type: "generic",
});
```

### 步骤3：运行测试
```bash
npm test
```

### 优点
- ✅ 彻底修复问题
- ✅ 测试代码更简洁
- ✅ 未来维护更容易

### 缺点
- ⏱️ 需要修改约30个测试文件（估计1-2小时）

---

## 方案2：临时跳过类型检查（快速但不推荐）⚠️

### 修改package.json
```json
{
  "scripts": {
    "test": "vitest run",
    "test:types": "tsc --noEmit",
    "ci": "npm test"  // 只运行运行时测试，跳过类型检查
  }
}
```

### 优点
- ⚡ 立即可用
- 🚀 CI快速通过

### 缺点
- ❌ 隐藏类型错误
- ❌ 技术债务累积
- ❌ 未来更难修复

---

## 方案3：渐进式修复（平衡）🎯

### 步骤1：修复核心文件（优先）
```bash
# 修复最重要的测试文件（约10个）
tests/object_layer/world_graph.test.ts
tests/api/guidance_applicator.test.ts
tests/phase7/full_wiring.test.ts
# ... 其他核心测试
```

### 步骤2：其他文件使用 @ts-expect-error
```typescript
// 临时抑制类型错误
// @ts-expect-error - TODO: 使用 createTestStructureNode 修复
const node = {
  id: "test",
  type: "structure",
  // ...
};
```

### 步骤3：创建Issue追踪
```markdown
# TODO: 修复剩余测试文件
- [ ] tests/law_layer/*.test.ts (5个文件)
- [ ] tests/phase6/*.test.ts (3个文件)
- [ ] tests/phase8/*.test.ts (2个文件)
```

### 优点
- ⚖️ 平衡速度和质量
- 📈 逐步改进
- 🎯 优先修复核心功能

---

## 我的推荐：方案3（渐进式修复）

### 立即执行（10分钟）
1. 修复最关键的5个测试文件
2. 其他文件添加 @ts-expect-error
3. CI立即可用

### 后续计划（1-2天）
1. 使用测试辅助函数逐步修复剩余文件
2. 每次修复5-10个文件
3. 最终移除所有 @ts-expect-error

### CI配置
```yaml
# .github/workflows/ci.yml
name: CI

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: npm install
      - run: npm run test:types  # 类型检查
      - run: npm test            # 运行时测试
```

### 如果类型检查失败，临时允许失败
```yaml
      - run: npm run test:types || true  # 临时允许失败
```

---

## 快速开始

### 选择方案1（彻底修复）
```bash
# 1. 使用测试辅助函数
# 2. 批量替换测试代码
# 3. 运行测试
npm test
```

### 选择方案3（渐进式）
```bash
# 1. 修复核心测试（我可以帮你）
# 2. 其他文件添加 @ts-expect-error
# 3. CI立即可用
```

你想选择哪个方案？我可以立即帮你执行。
