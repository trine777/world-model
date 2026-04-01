// 调试脚本：检查 Composition 为什么只发现 selected_domain
import { createApp } from "../src/api/server.js";
import type { RegisterItem } from "../src/api/schemas.js";

const BASE = "http://localhost";
function json(body: unknown) {
  return { method: "POST" as const, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

const items: RegisterItem[] = [
  { id: "page_home", name: "世界列表首页", type_hint: "structure", structure_type: "page",
    inputs: [{ name: "world_list", type: "json" }],
    outputs: [{ name: "selected_domain", type: "string" }] },
  { id: "api_world_list", name: "GET /world", type_hint: "structure", structure_type: "api_endpoint",
    outputs: [{ name: "world_list", type: "json" }] },
  { id: "api_viz_graph", name: "GET /viz/graph", type_hint: "structure", structure_type: "api_endpoint",
    outputs: [{ name: "graph_data", type: "json" }] },
  { id: "comp_graph_viz", name: "D3 力导向图", type_hint: "structure", structure_type: "component",
    inputs: [{ name: "graph_data", type: "json" }] },
];

async function main() {
  const { app, manager } = createApp();
  await app.request(`${BASE}/api/v1/world/register`, json({ domain: "test", items }));

  const world = manager.get("test")!;
  const structures = world.graph.queryNodes({ type: "structure", domain: "test" });

  console.log("=== 节点 Schema 检查 ===\n");
  for (const node of structures) {
    console.log(`${node.id}:`);
    console.log(`  type: ${node.type}`);
    console.log(`  structure_type: ${(node as any).structure_type}`);
    console.log(`  schema:`, JSON.stringify((node as any).schema, null, 2));
    console.log();
  }

  // 运行 Composition
  const rr = await app.request(`${BASE}/api/v1/world/test/reasoning/run`, json({}));
  const report = (await rr.json() as any).report;

  console.log("=== Composition 结果 ===\n");
  console.log(`发现 ${report.composition_candidates.length} 个候选连接：`);
  for (const c of report.composition_candidates) {
    console.log(`  ${c.producer_node_id} → ${c.consumer_node_id}`);
    console.log(`    matched_fields: [${c.matched_fields.join(", ")}]`);
    console.log(`    value: ${c.estimated_value}`);
  }

  if (report.composition_candidates.length === 0) {
    console.log("\n⚠️  没有发现任何 composition 候选！");
  }

  // 预期应该发现：
  console.log("\n=== 预期应该发现 ===");
  console.log("  api_world_list → page_home (world_list 匹配)");
  console.log("  api_viz_graph → comp_graph_viz (graph_data 匹配)");
}

main().catch(console.error);
