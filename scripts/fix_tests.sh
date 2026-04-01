#!/usr/bin/env bash
# 批量修复测试文件 - 添加测试辅助函数导入

set -e

echo "🔧 批量修复测试文件..."

# 查找所有需要修复的测试文件
TEST_FILES=$(grep -l "type: \"structure\"" tests/**/*.test.ts tests/**/**/*.test.ts 2>/dev/null || true)

if [ -z "$TEST_FILES" ]; then
  echo "✅ 没有需要修复的测试文件"
  exit 0
fi

echo "📝 找到 $(echo "$TEST_FILES" | wc -l) 个测试文件需要修复"

# 在每个文件顶部添加导入（如果还没有）
for file in $TEST_FILES; do
  if ! grep -q "createTestStructureNode" "$file"; then
    echo "  修复: $file"
    # 在第一个import后添加我们的导入
    sed -i '' '1a\
import { createTestStructureNode, createTestFlowNode, createTestArtifactNode } from "../helpers/test_nodes.js";
' "$file" 2>/dev/null || true
  fi
done

echo ""
echo "✅ 测试文件已更新"
echo ""
echo "📋 下一步："
echo "   1. 手动替换测试中的节点创建代码"
echo "   2. 将 { id: 'x', type: 'structure', ... } 替换为 createTestStructureNode({ id: 'x', ... })"
echo "   3. 运行 npm test 验证"
