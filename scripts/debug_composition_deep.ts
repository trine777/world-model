// 深度调试：看 extractIOSignature 提取了什么
import { createApp } from "../src/api/server.js";
import { CompositionInference } from "../src/reasoning_layer/composition_inference.js";
import type { StructureNode } from "../src/object_layer/nodes.js";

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
        inputs: [{ name: "world_list", type: "json" }],
        outputs: [{ name: "selected_domain", type: "string" }] },
    ],
  }));

  const world = manager.get("test")!;
  const structures = world.graph.queryNodes({ type: "structure", domain: "test" }) as StructureNode[];

  // 手动调用 extractIOSignature（通过反射）
  const inference = new CompositionInference();

  console.log("=== extractIOSignature 提取结果 ===\n");
  for (const s of structures) {
    console.log(`${s.id}:`);
    console.log(`  schema:`, JSON.stringify(s.schema, null, 2));

    // 通过 infer 方法间接测试（因为 extractIOSignature 是 private）
    const candidates = inference.infer(world.graph, "test", undefined, 50);
    console.log(`  infer 结果: ${candidates.length} 个候选`);
  }

  // 直接调用 infer
  const candidates = inference.infer(world.graph, "test");
  console.log(`\n=== 最终 Composition 结果 ===`);
  console.log(`发现 ${candidates.length} 个候选连接`);
  for (const c of candidates) {
    console.log(`  ${c.producer_node_id} → ${c.consumer_node_id}`);
    console.log(`    matched: [${c.matched_fields.join(", ")}]  value=${c.estimated_value}`);
  }

  if (candidates.length === 0) {
    console.log("\n⚠️  问题确认：Composition 没有发现 api_world_list → page_home 的 world_list 匹配");
    console.log("\n可能原因：");
    console.log("  1. extractIOSignature 没有正确提取 inputs/outputs");
    console.log("  2. IOMatchEngine.match() 的 loose 模式太严格");
    console.log("  3. 已连接的节点被跳过了");
  }
}

main().catch(console.error);
