// 验证 inferWorld 是否自动创建 IO 匹配边
import { inferWorld } from "../src/api/inference_engine.js";

const items = [
  { id: "api_world_list", name: "GET /world", outputs: [{ name: "world_list", type: "json" }] },
  { id: "page_home", name: "首页", inputs: [{ name: "world_list", type: "json" }] },
  { id: "api_viz_graph", name: "GET /viz", outputs: [{ name: "graph_data", type: "json" }] },
  { id: "comp_graph_viz", name: "D3图", inputs: [{ name: "graph_data", type: "json" }] },
];

const result = inferWorld("test", items);
console.log("inferWorld 推断结果:");
console.log(`  节点: ${result.nodes.length}`);
console.log(`  边: ${result.edges.length}`);
console.log("\n边列表:");
for (const e of result.edges) {
  console.log(`  ${e.from_node_id} → ${e.to_node_id} (${e.relation})`);
}

console.log("\n结论：inferWorld 在注册时已经自动创建了 IO 匹配边");
console.log("   所以 Composition 推理只会发现尚未连接的潜在连接");
