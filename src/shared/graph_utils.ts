// ============================================================
// 共享图工具函数
// ============================================================

/**
 * 检测有向图中是否存在环路（DFS）。
 * @param adjacency 邻接表：nodeId → Set<neighborId>
 * @returns true 表示存在环
 */
export function hasCycle(adjacency: Map<string, Iterable<string>>): boolean {
  const visited = new Set<string>();
  const stack = new Set<string>();

  for (const node of adjacency.keys()) {
    if (!visited.has(node) && dfs(node, adjacency, visited, stack)) {
      return true;
    }
  }
  return false;
}

function dfs(
  node: string,
  adjacency: Map<string, Iterable<string>>,
  visited: Set<string>,
  stack: Set<string>
): boolean {
  visited.add(node);
  stack.add(node);
  for (const next of adjacency.get(node) ?? []) {
    if (!visited.has(next) && dfs(next, adjacency, visited, stack)) {
      return true;
    }
    if (stack.has(next)) {
      return true;
    }
  }
  stack.delete(node);
  return false;
}
