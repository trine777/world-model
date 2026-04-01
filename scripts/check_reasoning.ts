// 端到端推理质量检查 — 用 saas_frontend 种子数据，内存中运行
import { createApp } from "../src/api/server.js";
import { inferWorld } from "../src/api/inference_engine.js";
import type { RegisterItem } from "../src/api/schemas.js";

const BASE = "http://localhost";
function json(body: unknown) {
  return { method: "POST" as const, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

// ── 种子数据（和 seed_saas_frontend_world.ts 一致）──
const items: RegisterItem[] = [
  { id: "page_home", name: "世界列表首页", category: "页面", tags: ["page","entry"], type_hint: "structure", structure_type: "page", inputs: [{ name: "world_list", type: "json" }], outputs: [{ name: "selected_domain", type: "string" }] },
  { id: "page_world_detail", name: "世界详情页", category: "页面", tags: ["page","visualization"], type_hint: "structure", structure_type: "page", depends_on: ["page_home"], inputs: [{ name: "graph_data", type: "json" }, { name: "world_state", type: "json" }, { name: "intent_data", type: "json" }] },
  { id: "page_register", name: "快速注册页", category: "页面", tags: ["page","editor"], type_hint: "structure", structure_type: "page", inputs: [{ name: "register_payload", type: "json" }], outputs: [{ name: "register_result", type: "json" }] },
  { id: "page_dashboard", name: "运维仪表盘", category: "页面", tags: ["page","monitoring"], type_hint: "structure", structure_type: "page", inputs: [{ name: "world_list", type: "json" }, { name: "world_state", type: "json" }] },
  { id: "comp_world_card", name: "世界卡片", category: "组件", tags: ["component","card"], type_hint: "structure", structure_type: "component", inputs: [{ name: "world_list", type: "json" }], outputs: [{ name: "selected_domain", type: "string" }], produces: ["page_home"] },
  { id: "comp_graph_viz", name: "D3 力导向图可视化", category: "组件", tags: ["component","visualization","d3"], type_hint: "structure", structure_type: "component", inputs: [{ name: "graph_data", type: "json" }], outputs: [{ name: "selected_node_id", type: "string" }], depends_on: ["asset_d3_lib"], produces: ["page_world_detail"] },
  { id: "comp_intent_radar", name: "意图雷达图", category: "组件", tags: ["component","visualization","chartjs"], type_hint: "structure", structure_type: "component", inputs: [{ name: "intent_data", type: "json" }], depends_on: ["asset_chartjs_lib"], produces: ["page_world_detail"] },
  { id: "comp_node_table", name: "节点列表表格", category: "组件", tags: ["component","table"], type_hint: "structure", structure_type: "component", inputs: [{ name: "world_state", type: "json" }], outputs: [{ name: "selected_node_id", type: "string" }], produces: ["page_world_detail"] },
  { id: "comp_json_editor", name: "JSON 编辑器", category: "组件", tags: ["component","editor"], type_hint: "structure", structure_type: "component", inputs: [{ name: "register_payload", type: "json" }], outputs: [{ name: "register_payload", type: "json" }], produces: ["page_register"] },
  { id: "comp_preview_panel", name: "注册预览面板", category: "组件", tags: ["component","preview"], type_hint: "structure", structure_type: "component", inputs: [{ name: "preview_result", type: "json" }], produces: ["page_register"] },
  { id: "comp_stats_bar", name: "统计指标条", category: "组件", tags: ["component","stats"], type_hint: "structure", structure_type: "component", inputs: [{ name: "world_state", type: "json" }], produces: ["page_world_detail", "page_dashboard"] },
  { id: "comp_nav_bar", name: "顶部导航栏", category: "组件", tags: ["component","navigation"], type_hint: "structure", structure_type: "component", outputs: [{ name: "selected_domain", type: "string" }] },
  { id: "comp_toast", name: "通知提示", category: "组件", tags: ["component","feedback"], type_hint: "structure", structure_type: "component", inputs: [{ name: "toast_message", type: "string" }] },
  { id: "api_world_list", name: "GET /api/v1/world", category: "数据", tags: ["api","read"], type_hint: "structure", structure_type: "api_endpoint", outputs: [{ name: "world_list", type: "json" }] },
  { id: "api_world_state", name: "GET /api/v1/world/:domain/state", category: "数据", tags: ["api","read"], type_hint: "structure", structure_type: "api_endpoint", outputs: [{ name: "world_state", type: "json" }] },
  { id: "api_viz_graph", name: "GET /api/v1/world/:domain/viz/graph", category: "数据", tags: ["api","read","visualization"], type_hint: "structure", structure_type: "api_endpoint", outputs: [{ name: "graph_data", type: "json" }] },
  { id: "api_intent", name: "GET /api/v1/world/:domain/intent", category: "数据", tags: ["api","read"], type_hint: "structure", structure_type: "api_endpoint", outputs: [{ name: "intent_data", type: "json" }] },
  { id: "api_context", name: "GET /api/v1/context", category: "数据", tags: ["api","read"], type_hint: "structure", structure_type: "api_endpoint", outputs: [{ name: "context_info", type: "json" }] },
  { id: "api_feedback", name: "POST /api/v1/feedback", category: "数据", tags: ["api","write"], type_hint: "structure", structure_type: "api_endpoint", inputs: [{ name: "feedback_payload", type: "json" }], outputs: [{ name: "feedback_result", type: "json" }] },
  { id: "api_delete_world", name: "DELETE /api/v1/world/:domain", category: "数据", tags: ["api","write","danger"], type_hint: "structure", structure_type: "api_endpoint", inputs: [{ name: "selected_domain", type: "string" }] },
  { id: "asset_d3_lib", name: "D3.js CDN 库", category: "资源", tags: ["asset","visualization","d3"], type_hint: "artifact", artifact_type: "cdn_library", content_ref: "https://cdn.jsdelivr.net/npm/d3@7" },
  { id: "asset_chartjs_lib", name: "Chart.js CDN 库", category: "资源", tags: ["asset","visualization","chartjs"], type_hint: "artifact", artifact_type: "cdn_library", content_ref: "https://cdn.jsdelivr.net/npm/chart.js@4" },
  { id: "asset_theme_css", name: "暗色主题样式", category: "资源", tags: ["asset","theme","css"], type_hint: "artifact", artifact_type: "stylesheet", content_ref: "/styles/dark-theme.css" },
  { id: "flow_browse_worlds", name: "浏览世界列表", category: "流程", tags: ["flow","navigation"], type_hint: "flow", inputs: [{ name: "world_list", type: "json" }], outputs: [{ name: "selected_domain", type: "string" }], depends_on: ["page_home", "page_world_detail", "comp_world_card", "api_world_list"] },
  { id: "flow_register_world", name: "注册新世界", category: "流程", tags: ["flow","creation"], type_hint: "flow", inputs: [{ name: "register_payload", type: "json" }], outputs: [{ name: "register_result", type: "json" }], depends_on: ["page_register", "comp_json_editor", "comp_preview_panel", "api_context", "api_feedback"] },
  { id: "flow_explore_graph", name: "探索世界图谱", category: "流程", tags: ["flow","exploration","visualization"], type_hint: "flow", inputs: [{ name: "graph_data", type: "json" }, { name: "intent_data", type: "json" }], outputs: [{ name: "selected_node_id", type: "string" }], depends_on: ["page_world_detail", "comp_graph_viz", "comp_intent_radar", "api_viz_graph", "api_intent"] },
];

async function main() {
  const { app, manager } = createApp();

  // ── 1. 注册世界 ──
  const regRes = await app.request(`${BASE}/api/v1/world/register`, json({ domain: "saas_frontend", items }));
  const reg = await regRes.json() as any;
  console.log("══════════════════════════════════════════════════");
  console.log("  1. 世界注册");
  console.log("══════════════════════════════════════════════════");
  console.log(`节点: ${reg.nodes_created}  边: ${reg.edges_created}  自动分类: ${reg.categories_auto_created}`);
  if (reg.warnings?.length) for (const w of reg.warnings) console.log(`  ⚠ ${w}`);

  // ── 2. 推理报告 ──
  console.log("\n══════════════════════════════════════════════════");
  console.log("  2. 推理报告");
  console.log("══════════════════════════════════════════════════");
  const rr = await app.request(`${BASE}/api/v1/world/saas_frontend/reasoning/run`, json({}));
  const r = (await rr.json() as any).report;

  console.log(`\n── Gaps (${r.gaps.length}) ──`);
  for (const g of r.gaps) {
    console.log(`  [${g.severity}] ${g.type}`);
    console.log(`    ${g.description}`);
    if (g.suggested_targets?.length) console.log(`    → suggested: ${g.suggested_targets.join(", ")}`);
  }

  console.log(`\n── Composition (${r.composition_candidates.length}) ──`);
  for (const c of r.composition_candidates) {
    console.log(`  ${c.producer_node_id} → ${c.consumer_node_id}  [${c.matched_fields.join(", ")}]  value=${c.estimated_value}`);
  }

  console.log(`\n── Evolution (${r.evolution_candidates.length}) ──`);
  for (const e of r.evolution_candidates) {
    console.log(`  [${e.urgency}] ${e.node_id} (score=${e.score}): ${e.description}`);
  }

  console.log(`\n── Emergence (${r.emergent_skills.length}) ──`);
  for (const s of r.emergent_skills) {
    console.log(`  ${s.name} (confidence=${s.confidence}): ${s.description}`);
    console.log(`    reasoning: ${s.reasoning}`);
  }

  console.log(`\n── Summary Signals ──`);
  const ss = r.summary_signals;
  console.log(`  completeness: ${ss.completeness_signal}  exploration: ${ss.exploration_space}  expansion: ${ss.expansion_potential}  evolution: ${ss.evolution_pressure}`);

  // ── 3. Guidance ──
  console.log("\n══════════════════════════════════════════════════");
  console.log("  3. Guidance 生产指令");
  console.log("══════════════════════════════════════════════════");
  const gr = await app.request(`${BASE}/api/v1/world/saas_frontend/guidance`);
  const g = await gr.json() as any;
  console.log(`\nHealth: score=${g.health.score}  label="${g.health.label}"`);
  console.log(`  ${g.health.summary}`);

  console.log(`\n── Actions (${g.actions.length}) ──`);
  for (const a of g.actions) {
    console.log(`  [${a.priority}] ${a.title}`);
    console.log(`    type=${a.action.type}  source=${a.source}`);
    console.log(`    reason: ${a.reason}`);
  }

  if (g.insights.length) {
    console.log(`\n── Insights (${g.insights.length}) ──`);
    for (const i of g.insights) console.log(`  - ${i}`);
  }
  console.log(`\nNext: ${g.next_iteration}`);

  // ── 4. Apply dry_run ──
  console.log("\n══════════════════════════════════════════════════");
  console.log("  4. Apply dry_run");
  console.log("══════════════════════════════════════════════════");
  const dr = await app.request(`${BASE}/api/v1/world/saas_frontend/guidance/apply`, json({ dry_run: true, max_priority: "optional" }));
  const d = (await dr.json() as any).iterations[0];
  console.log(`will_apply=${d.applied}  will_skip=${d.skipped}  health=${d.health.score}`);
  for (const a of d.actions_applied) {
    console.log(`  [${a.success ? "✓" : "✗"}] ${a.type}: ${a.title}`);
  }

  // ── 5. 实际执行 + 迭代 ──
  console.log("\n══════════════════════════════════════════════════");
  console.log("  5. Apply 实际执行 (max_iterations=3)");
  console.log("══════════════════════════════════════════════════");
  const ar = await app.request(`${BASE}/api/v1/world/saas_frontend/guidance/apply`, json({ max_iterations: 3, max_priority: "optional" }));
  const a = await ar.json() as any;
  for (const it of a.iterations) {
    console.log(`\n── Iteration ${it.iteration} ──`);
    console.log(`applied=${it.applied}  skipped=${it.skipped}  errors=${it.errors.length}  health=${it.health.score} (${it.health.label})`);
    for (const act of it.actions_applied) {
      console.log(`  [${act.success ? "✓" : "✗"}] ${act.type}: ${act.title}${act.error ? " — " + act.error : ""}`);
    }
    if (it.errors.length) for (const e of it.errors) console.log(`  ⚠ ${e}`);
  }
  console.log(`\n★ Final: score=${a.final_health.score}  label="${a.final_health.label}"`);
  console.log(`  ${a.final_health.summary}`);

  // ── 6. 迭代后 ──
  console.log("\n══════════════════════════════════════════════════");
  console.log("  6. 迭代后状态");
  console.log("══════════════════════════════════════════════════");
  const g2r = await app.request(`${BASE}/api/v1/world/saas_frontend/guidance`);
  const g2 = await g2r.json() as any;
  console.log(`Health: score=${g2.health.score}  label="${g2.health.label}"`);
  console.log(`Remaining actions: ${g2.actions.length}`);
  for (const act of g2.actions) console.log(`  [${act.priority}] ${act.title}`);
  console.log(`Next: ${g2.next_iteration}`);

  // ── 7. 图谱变化 ──
  const world = manager.get("saas_frontend")!;
  const snap = world.graph.snapshot();
  console.log(`\n图谱: ${snap.nodes.length} 节点  ${snap.edges.length} 边`);
}

main().catch(console.error);
