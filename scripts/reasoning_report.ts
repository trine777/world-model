// 推理效果报告 — 完整输出，供人工审阅
import { createApp } from "../src/api/server.js";
import type { RegisterItem } from "../src/api/schemas.js";

const BASE = "http://localhost";
function json(body: unknown) {
  return { method: "POST" as const, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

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

  // 注册
  await app.request(`${BASE}/api/v1/world/register`, json({ domain: "saas_frontend", items }));
  const world = manager.get("saas_frontend")!;
  const snap = world.graph.snapshot();

  // 推理
  const rr = await app.request(`${BASE}/api/v1/world/saas_frontend/reasoning/run`, json({}));
  const report = (await rr.json() as any).report;

  // Guidance
  const gr = await app.request(`${BASE}/api/v1/world/saas_frontend/guidance`);
  const guidance = await gr.json() as any;

  // Apply
  const ar = await app.request(`${BASE}/api/v1/world/saas_frontend/guidance/apply`, json({ max_iterations: 3, max_priority: "optional" }));
  const apply = await ar.json() as any;

  // 迭代后
  const g2r = await app.request(`${BASE}/api/v1/world/saas_frontend/guidance`);
  const after = await g2r.json() as any;
  const snapAfter = world.graph.snapshot();

  // ── 输出 JSON 报告 ──
  const output = {
    meta: {
      domain: "saas_frontend",
      generated_at: new Date().toISOString(),
      graph_before: { nodes: snap.nodes.length, edges: snap.edges.length },
      graph_after: { nodes: snapAfter.nodes.length, edges: snapAfter.edges.length },
    },
    reasoning_report: {
      gaps: report.gaps.map((g: any) => ({
        type: g.type,
        severity: g.severity,
        node_id: g.node_id ?? null,
        description: g.description,
        suggested_targets: g.suggested_targets ?? [],
      })),
      composition_candidates: report.composition_candidates.map((c: any) => ({
        producer: c.producer_node_id,
        consumer: c.consumer_node_id,
        matched_fields: c.matched_fields,
        value: c.estimated_value,
        cross_domain: c.cross_domain,
      })),
      evolution_candidates: report.evolution_candidates.map((e: any) => ({
        node_id: e.node_id,
        urgency: e.urgency,
        score: e.score,
        description: e.description,
        factors: e.factors,
      })),
      emergent_skills: report.emergent_skills.map((s: any) => ({
        name: s.name,
        confidence: s.confidence,
        description: s.description,
        reasoning: s.reasoning,
        io_signature: s.io_signature,
      })),
      summary_signals: report.summary_signals,
    },
    guidance_before_apply: {
      health: guidance.health,
      actions: guidance.actions.map((a: any) => ({
        priority: a.priority,
        title: a.title,
        type: a.action.type,
        source: a.source,
        reason: a.reason,
        payload: a.action.payload,
      })),
      insights: guidance.insights,
      next_iteration: guidance.next_iteration,
    },
    apply_result: {
      iterations: apply.iterations.map((it: any) => ({
        iteration: it.iteration,
        applied: it.applied,
        skipped: it.skipped,
        errors: it.errors,
        health: it.health,
        actions: it.actions_applied.map((a: any) => ({
          title: a.title,
          type: a.type,
          success: a.success,
          error: a.error ?? null,
        })),
      })),
      final_health: apply.final_health,
    },
    guidance_after_apply: {
      health: after.health,
      remaining_actions: after.actions.map((a: any) => ({
        priority: a.priority,
        title: a.title,
        type: a.action.type,
        source: a.source,
        reason: a.reason,
      })),
      insights: after.insights,
      next_iteration: after.next_iteration,
    },
  };

  console.log(JSON.stringify(output, null, 2));
}

main().catch(console.error);
