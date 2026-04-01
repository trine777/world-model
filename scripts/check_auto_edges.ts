// 检查注册时是否自动创建了边
import { createApp } from "../src/api/server.js";

const BASE = "http://localhost";
function json(body: unknown) {
  return { method: "POST" as const, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

async function main() {
  const { app, manager } = createApp();
  await app.request(`${BASE}/api/v1/world/register`, json({
    domain: "test",
    items: [
      { id: "api_world_list", name: "GET /world", type_hint: "structure", structure_type: "api_endpoint",
        outputs: [{ name: "world_list", type: "json" }] },
      { id: "page_home", name: "首页", type_hint: "structure", structure_type: "page",
        inputs: [{ name: "world_list", type: "json" }] },
    ],
  }));

  const world = manager.get("test")!;
  const snap = world.graph.snapshot();

  console.log("节点:", snap.nodes.map(n => n.id));
  console.log("边:", snap.edges.map(e => `${e.from_node_id} → ${e.to_node_id} (${e.relation})`));

  // 检查 api_world_list 的 out neighbors
  const neighbors = world.graph.getNeighbors("api_world_list", "out");
  console.log("\napi_world_list 的 out neighbors:", neighbors.map(n => n.id));

  if (neighbors.some(n => n.id === "page_home")) {
    console.log("\n⚠️  发现问题：api_world_list 和 page_home 已经连接了！");
    console.log("   Composition 会跳过已连接的节点对，所以没有产生候选。");
  }
}

main().catch(console.error);
