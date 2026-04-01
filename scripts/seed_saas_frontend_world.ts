// ============================================================
// 种子脚本：注册 SaaS 前端世界
// 用 POST /world + inferWorld() + POST /graph/batch 组合
// ============================================================

import { inferWorld } from "../src/api/inference_engine.js";
import type { RegisterItem } from "../src/api/schemas.js";

const BASE = "http://localhost:3001";

// ── 页面层 ──────────────────────────────────────────────────
const pages: RegisterItem[] = [
  {
    id: "page_home",
    name: "世界列表首页",
    description: "展示所有已注册世界的卡片列表，支持搜索和排序",
    category: "页面",
    tags: ["page", "entry"],
    type_hint: "structure",
    structure_type: "page",
    inputs: [{ name: "world_list", type: "json" }],
    outputs: [{ name: "selected_domain", type: "string" }],
    schema: { route: "/", layout: "main" },
  },
  {
    id: "page_world_detail",
    name: "世界详情页",
    description: "展示单个世界的力导向图谱、统计指标和意图雷达",
    category: "页面",
    tags: ["page", "visualization"],
    type_hint: "structure",
    structure_type: "page",
    depends_on: ["page_home"],
    inputs: [
      { name: "graph_data", type: "json" },
      { name: "world_state", type: "json" },
      { name: "intent_data", type: "json" },
    ],
    schema: { route: "/world/:domain", layout: "main" },
  },
  {
    id: "page_register",
    name: "快速注册页",
    description: "JSON 编辑器 + 实时预览，一键注册新世界",
    category: "页面",
    tags: ["page", "editor"],
    type_hint: "structure",
    structure_type: "page",
    inputs: [{ name: "register_payload", type: "json" }],
    outputs: [{ name: "register_result", type: "json" }],
    schema: { route: "/register", layout: "main" },
  },
  {
    id: "page_dashboard",
    name: "运维仪表盘",
    description: "事件流实时监控、性能指标、系统健康度",
    category: "页面",
    tags: ["page", "monitoring"],
    type_hint: "structure",
    structure_type: "page",
    inputs: [{ name: "world_list", type: "json" }, { name: "world_state", type: "json" }],
    schema: { route: "/dashboard", layout: "main" },
  },
];

// ── 组件层 ──────────────────────────────────────────────────
const components: RegisterItem[] = [
  {
    id: "comp_world_card",
    name: "世界卡片",
    description: "显示单个世界的节点数、边数、创建时间，点击进入详情",
    category: "组件",
    tags: ["component", "card"],
    type_hint: "structure",
    structure_type: "component",
    inputs: [{ name: "world_list", type: "json" }],
    outputs: [{ name: "selected_domain", type: "string" }],
    produces: ["page_home"],
  },
  {
    id: "comp_graph_viz",
    name: "D3 力导向图可视化",
    description: "基于 D3.js 的交互式力导向图，支持缩放、拖拽、节点高亮",
    category: "组件",
    tags: ["component", "visualization", "d3"],
    type_hint: "structure",
    structure_type: "component",
    inputs: [{ name: "graph_data", type: "json" }],
    outputs: [{ name: "selected_node_id", type: "string" }],
    depends_on: ["asset_d3_lib"],
    produces: ["page_world_detail"],
  },
  {
    id: "comp_intent_radar",
    name: "意图雷达图",
    description: "Chart.js 雷达图展示 7 维意图向量",
    category: "组件",
    tags: ["component", "visualization", "chartjs"],
    type_hint: "structure",
    structure_type: "component",
    inputs: [{ name: "intent_data", type: "json" }],
    depends_on: ["asset_chartjs_lib"],
    produces: ["page_world_detail"],
  },
  {
    id: "comp_node_table",
    name: "节点列表表格",
    description: "可搜索、可过滤的节点列表，支持按类型/分类筛选",
    category: "组件",
    tags: ["component", "table"],
    type_hint: "structure",
    structure_type: "component",
    inputs: [{ name: "world_state", type: "json" }],
    outputs: [{ name: "selected_node_id", type: "string" }],
    produces: ["page_world_detail"],
  },
  {
    id: "comp_json_editor",
    name: "JSON 编辑器",
    description: "Monaco 风格 JSON 编辑器，带语法高亮和校验",
    category: "组件",
    tags: ["component", "editor"],
    type_hint: "structure",
    structure_type: "component",
    inputs: [{ name: "register_payload", type: "json" }],
    outputs: [{ name: "register_payload", type: "json" }],
    produces: ["page_register"],
  },
  {
    id: "comp_preview_panel",
    name: "注册预览面板",
    description: "展示推断结果预览",
    category: "组件",
    tags: ["component", "preview"],
    type_hint: "structure",
    structure_type: "component",
    inputs: [{ name: "preview_result", type: "json" }],
    produces: ["page_register"],
  },
  {
    id: "comp_stats_bar",
    name: "统计指标条",
    description: "横向指标条：节点数、边数、分类数、最近更新时间",
    category: "组件",
    tags: ["component", "stats"],
    type_hint: "structure",
    structure_type: "component",
    inputs: [{ name: "world_state", type: "json" }],
    produces: ["page_world_detail", "page_dashboard"],
  },
  {
    id: "comp_nav_bar",
    name: "顶部导航栏",
    description: "全局导航：首页、注册、仪表盘",
    category: "组件",
    tags: ["component", "navigation"],
    type_hint: "structure",
    structure_type: "component",
    outputs: [{ name: "selected_domain", type: "string" }],
  },
  {
    id: "comp_toast",
    name: "通知提示",
    description: "全局 toast 通知：成功、错误、警告",
    category: "组件",
    tags: ["component", "feedback"],
    type_hint: "structure",
    structure_type: "component",
    inputs: [{ name: "toast_message", type: "string" }],
  },
];

// ── 数据层 ──────────────────────────────────────────────────
const apiEndpoints: RegisterItem[] = [
  {
    id: "api_world_list",
    name: "GET /api/v1/world",
    description: "获取所有世界列表",
    category: "数据",
    tags: ["api", "read"],
    type_hint: "structure",
    structure_type: "api_endpoint",
    outputs: [{ name: "world_list", type: "json" }],
    schema: { method: "GET", path: "/api/v1/world" },
  },
  {
    id: "api_world_state",
    name: "GET /api/v1/world/:domain/state",
    description: "获取单个世界的状态快照",
    category: "数据",
    tags: ["api", "read"],
    type_hint: "structure",
    structure_type: "api_endpoint",
    outputs: [{ name: "world_state", type: "json" }],
    schema: { method: "GET", path: "/api/v1/world/:domain/state" },
  },
  {
    id: "api_viz_graph",
    name: "GET /api/v1/world/:domain/viz/graph",
    description: "获取世界的可视化图谱数据",
    category: "数据",
    tags: ["api", "read", "visualization"],
    type_hint: "structure",
    structure_type: "api_endpoint",
    outputs: [{ name: "graph_data", type: "json" }],
    schema: { method: "GET", path: "/api/v1/world/:domain/viz/graph" },
  },
  {
    id: "api_intent",
    name: "GET /api/v1/world/:domain/intent",
    description: "获取世界的意图向量",
    category: "数据",
    tags: ["api", "read"],
    type_hint: "structure",
    structure_type: "api_endpoint",
    outputs: [{ name: "intent_data", type: "json" }],
    schema: { method: "GET", path: "/api/v1/world/:domain/intent" },
  },
  {
    id: "api_context",
    name: "GET /api/v1/context",
    description: "获取世界模型上下文信息",
    category: "数据",
    tags: ["api", "read"],
    type_hint: "structure",
    structure_type: "api_endpoint",
    outputs: [{ name: "context_info", type: "json" }],
    schema: { method: "GET", path: "/api/v1/context" },
  },
  {
    id: "api_feedback",
    name: "POST /api/v1/feedback",
    description: "提交世界反馈",
    category: "数据",
    tags: ["api", "write"],
    type_hint: "structure",
    structure_type: "api_endpoint",
    inputs: [{ name: "feedback_payload", type: "json" }],
    outputs: [{ name: "feedback_result", type: "json" }],
    schema: { method: "POST", path: "/api/v1/feedback" },
  },
  {
    id: "api_delete_world",
    name: "DELETE /api/v1/world/:domain",
    description: "删除指定世界",
    category: "数据",
    tags: ["api", "write", "danger"],
    type_hint: "structure",
    structure_type: "api_endpoint",
    inputs: [{ name: "selected_domain", type: "string" }],
    schema: { method: "DELETE", path: "/api/v1/world/:domain" },
  },
];

// ── 资源层 ──────────────────────────────────────────────────
const assets: RegisterItem[] = [
  {
    id: "asset_d3_lib",
    name: "D3.js CDN 库",
    description: "D3.js v7 力导向图渲染引擎",
    category: "资源",
    tags: ["asset", "visualization", "d3"],
    type_hint: "artifact",
    artifact_type: "cdn_library",
    content_ref: "https://cdn.jsdelivr.net/npm/d3@7",
  },
  {
    id: "asset_chartjs_lib",
    name: "Chart.js CDN 库",
    description: "Chart.js v4 雷达图/柱状图库",
    category: "资源",
    tags: ["asset", "visualization", "chartjs"],
    type_hint: "artifact",
    artifact_type: "cdn_library",
    content_ref: "https://cdn.jsdelivr.net/npm/chart.js@4",
  },
  {
    id: "asset_theme_css",
    name: "暗色主题样式",
    description: "全局暗色主题 CSS 变量和基础样式",
    category: "资源",
    tags: ["asset", "theme", "css"],
    type_hint: "artifact",
    artifact_type: "stylesheet",
    content_ref: "/styles/dark-theme.css",
  },
];

// ── 用户流程 ────────────────────────────────────────────────
const flows: RegisterItem[] = [
  {
    id: "flow_browse_worlds",
    name: "浏览世界列表",
    description: "用户打开首页 → 浏览世界卡片 → 点击卡片 → 进入详情页",
    category: "流程",
    tags: ["flow", "navigation"],
    type_hint: "flow",
    inputs: [{ name: "world_list", type: "json" }],
    outputs: [{ name: "selected_domain", type: "string" }],
    depends_on: ["page_home", "page_world_detail", "comp_world_card", "api_world_list"],
  },
  {
    id: "flow_register_world",
    name: "注册新世界",
    description: "用户编写 JSON → 点击预览 → 查看推断结果 → 确认注册",
    category: "流程",
    tags: ["flow", "creation"],
    type_hint: "flow",
    inputs: [{ name: "register_payload", type: "json" }],
    outputs: [{ name: "register_result", type: "json" }],
    depends_on: ["page_register", "comp_json_editor", "comp_preview_panel", "api_context", "api_feedback"],
  },
  {
    id: "flow_explore_graph",
    name: "探索世界图谱",
    description: "用户选择世界 → 查看力导向图 → 点击节点查看详情 → 查看意图雷达",
    category: "流程",
    tags: ["flow", "exploration", "visualization"],
    type_hint: "flow",
    inputs: [{ name: "graph_data", type: "json" }, { name: "intent_data", type: "json" }],
    outputs: [{ name: "selected_node_id", type: "string" }],
    depends_on: ["page_world_detail", "comp_graph_viz", "comp_intent_radar", "api_viz_graph", "api_intent"],
  },
];

// ── 种子灌入 ────────────────────────────────────────────────
async function main() {
  const items: RegisterItem[] = [
    ...pages,
    ...components,
    ...apiEndpoints,
    ...assets,
    ...flows,
  ];

  console.log(`准备注册 saas_frontend 世界，共 ${items.length} 个 items`);

  // 1. 删除旧世界（忽略 404）
  const delRes = await fetch(`${BASE}/api/v1/world/saas_frontend`, { method: "DELETE" });
  if (delRes.ok) {
    console.log("已删除旧的 saas_frontend 世界");
  }

  // 2. 创建世界
  const createRes = await fetch(`${BASE}/api/v1/world`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      domain: "saas_frontend",
      meta: {
        name: "SaaS 前端展示世界",
        description: "把 SaaS 前端的页面、组件、数据流、API 调用建模为世界",
        version: "1.0",
        tech_stack: ["TypeScript", "D3.js", "Chart.js", "Hono"],
      },
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.text();
    console.error(`创建世界失败 (${createRes.status}):`, err);
    process.exit(1);
  }
  console.log("World created:", (await createRes.json() as any).domain);

  // 3. 本地推断节点和边
  const result = inferWorld("saas_frontend", items);
  console.log(`推断完成: ${result.nodes.length} 节点, ${result.edges.length} 边, ${result.categories_auto_created} 自动分类`);

  if (result.warnings.length) {
    console.log(`⚠️  推断警告 (${result.warnings.length}):`);
    for (const w of result.warnings) {
      console.log(`   - ${w}`);
    }
  }

  // 4. 批量灌入节点和边
  const batchRes = await fetch(`${BASE}/api/v1/world/saas_frontend/graph/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nodes: result.nodes,
      edges: result.edges,
    }),
  });

  if (!batchRes.ok) {
    const err = await batchRes.text();
    console.error(`批量灌入失败 (${batchRes.status}):`, err);
    process.exit(1);
  }

  const batchResult = (await batchRes.json()) as any;
  console.log(`\n✅ 灌入成功!`);
  console.log(`   节点: ${batchResult.added_nodes}`);
  console.log(`   边:   ${batchResult.added_edges}`);

  if (batchResult.errors?.length) {
    console.log(`\n⚠️  错误 (${batchResult.errors.length}):`);
    for (const e of batchResult.errors) {
      console.log(`   - ${e}`);
    }
  }

  // 验证
  console.log("\n── 验证 ──");
  const stateRes = await fetch(`${BASE}/api/v1/world/saas_frontend/state`);
  if (stateRes.ok) {
    const state = (await stateRes.json()) as any;
    console.log(`状态: ${state.node_count} 节点, ${state.edge_count} 边`);
  }

  const graphRes = await fetch(`${BASE}/api/v1/world/saas_frontend/viz/graph`);
  if (graphRes.ok) {
    const graph = (await graphRes.json()) as any;
    console.log(`图谱: ${graph.nodes?.length ?? 0} 可视化节点, ${graph.edges?.length ?? 0} 可视化边`);
  }
}

main().catch(console.error);
