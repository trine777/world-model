// ============================================================
// SaaS Frontend 世界 — 动态效果测试（查询 → 推理 → 改动 → 观察）
// npx tsx scripts/case_study_saas.ts
// ============================================================

import * as fs from "fs";

const BASE = "http://localhost:3001/api/v1";
const DOMAIN = "saas_frontend";

interface LogEntry {
  timestamp: string;
  phase: string;
  step: string;
  data: any;
}

const log: LogEntry[] = [];

function record(phase: string, step: string, data: any) {
  log.push({ timestamp: new Date().toISOString(), phase, step, data });
  console.log(`  [${phase}] ${step}`);
}

async function api(method: string, path: string, body?: any) {
  const opts: RequestInit = { method, headers: { "Content-Type": "application/json" } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, opts);
  return res.json() as any;
}

// ── Phase 1: 查询 — 当前 SaaS 前端世界全貌 ─────────────────

async function phaseQuery() {
  const P = "QUERY";
  console.log("\n═══ Phase 1: 查询 SaaS 前端世界现状 ═══\n");

  const state = await api("GET", `/world/${DOMAIN}/state`);
  record(P, "1_state", {
    node_count: state.node_count,
    edge_count: state.edge_count,
    node_by_type: state.stats.node_stats.by_type,
    edge_by_relation: state.stats.edge_stats.by_relation,
  });

  const intent = await api("GET", `/world/${DOMAIN}/intent`);
  record(P, "2_intent", {
    source: intent.source,
    alpha: intent.alpha,
    dimensions: {
      stability: intent.stability,
      exploration: intent.exploration,
      completeness: intent.completeness,
      coherence: intent.coherence,
    },
  });

  const graph = await api("GET", `/world/${DOMAIN}/graph?limit=500`);
  const nodes = graph.nodes as any[];
  const edges = graph.edges as any[];

  const pages = nodes.filter((n) => n.id.startsWith("page_"));
  const components = nodes.filter((n) => n.id.startsWith("comp_"));
  const apis = nodes.filter((n) => n.id.startsWith("api_"));
  const flows = nodes.filter((n) => n.type === "flow");
  const assets = nodes.filter((n) => n.id.startsWith("asset_"));
  const artifacts = nodes.filter((n) => n.type === "artifact");

  record(P, "3_business_inventory", {
    pages: pages.map((n) => n.id),
    components: components.map((n) => n.id),
    api_endpoints: apis.map((n) => n.id),
    flows: flows.map((n) => ({ id: n.id, status: n.status, steps: n.steps?.length ?? 0 })),
    assets: assets.map((n) => n.id),
    artifacts: artifacts.map((n) => n.id),
  });

  // 找出弱连接节点
  const weakNodes = nodes.filter((n) => {
    const outCount = edges.filter((e: any) => e.from_node_id === n.id).length;
    const inCount = edges.filter((e: any) => e.to_node_id === n.id).length;
    return outCount + inCount <= 1;
  });

  record(P, "4_connectivity_analysis", {
    total_edges: edges.length,
    weak_nodes: weakNodes.map((n) => ({
      id: n.id,
      type: n.type,
      out_edges: edges.filter((e: any) => e.from_node_id === n.id).length,
      in_edges: edges.filter((e: any) => e.to_node_id === n.id).length,
    })),
  });

  console.log(`\n  现状: ${state.node_count} 节点, ${state.edge_count} 边, ${pages.length} 页面, ${components.length} 组件, ${flows.length} 流程\n`);
  return { state, graph, nodes, edges };
}

// ── Phase 2: 推理 — 首次推理，发现问题 ──────────────────────

async function phaseReasoning() {
  const P = "REASONING";
  console.log("\n═══ Phase 2: 首次推理 — 发现架构问题 ═══\n");

  const result = await api("POST", `/world/${DOMAIN}/reasoning/run`, {
    modules: ["gap", "composition", "evolution", "emergence"],
  });
  const report = result.report;

  record(P, "1_gaps", {
    count: report.gaps.length,
    details: report.gaps.map((g: any) => ({
      node: g.node_id,
      type: g.type,
      description: g.description,
    })),
  });

  record(P, "2_composition_candidates", {
    count: report.composition_candidates.length,
    top5: report.composition_candidates.slice(0, 5).map((c: any) => ({
      producer: c.producer_node_id,
      consumer: c.consumer_node_id,
      score: c.match_score,
      value: c.estimated_value,
      fields: c.matched_fields,
    })),
  });

  record(P, "3_emergent_skills", {
    count: report.emergent_skills.length,
    skills: report.emergent_skills.map((s: any) => ({
      name: s.name,
      confidence: s.confidence,
      description: s.description,
    })),
  });

  record(P, "4_signals_before", {
    completeness: report.summary_signals.completeness_signal,
    exploration: report.summary_signals.exploration_space,
    expansion: report.summary_signals.expansion_potential,
    evolution: report.summary_signals.evolution_pressure,
  });

  console.log(`\n  推理完成: ${report.gaps.length} gaps, ${report.composition_candidates.length} composition, ${report.emergent_skills.length} emergent\n`);
  return report;
}

// ── Phase 3: 改动 — 补全架构缺陷 ───────────────────────────
//
// Gap detection 逻辑: 被 produces 指向的节点，如果自身没有 OUT 边就是 gap。
// 策略: 给 gap 节点添加 produces OUT 边到下游 artifact 消费者。
//       用 references（而非 produces）做导航/通知连接，避免制造新 gap。

async function phaseMutation(report: any) {
  const P = "MUTATION";
  console.log("\n═══ Phase 3: 改动 — 补全 SaaS 前端架构 ═══\n");

  const newNodes: any[] = [];
  const newEdges: any[] = [];

  // ── 改动 1: 添加 artifact 节点（消费页面输出，解决 output_no_consumer gap）──

  newNodes.push({
    id: "artifact_user_analytics",
    type: "artifact",
    artifact_type: "analytics_report",
    content_ref: "runtime://user_analytics",
    meta: { name: "用户行为分析", description: "收集页面交互事件，生成用户行为分析报告" },
  });

  newNodes.push({
    id: "artifact_registration_result",
    type: "artifact",
    artifact_type: "registration_result",
    content_ref: "runtime://registration_result",
    meta: { name: "注册结果", description: "记录世界注册操作的结果" },
  });

  // ── 改动 2:添加 produces OUT 边 → artifact ──
  // page_home → artifact_user_analytics
  newEdges.push({
    id: "e_home_prod_analytics",
    from_node_id: "page_home",
    to_node_id: "artifact_user_analytics",
    relation: "produces",
    meta: { source: "case_study_saas", description: "首页产出用户浏览行为数据" },
  });

  // page_register → artifact_registration_result
  newEdges.push({
    id: "e_register_prod_result",
    from_node_id: "page_register",
    to_node_id: "artifact_registration_result",
    relation: "produces",
    meta: { source: "case_study_saas", description: "注册页产出注册结果" },
  });

  // page_dashboard → artifact_user_analytics
  newEdges.push({
    id: "e_dashboard_prod_analytics",
    from_node_id: "page_dashboard",
    to_node_id: "artifact_user_analytics",
    relation: "produces",
    meta: { source: "case_study_saas", description: "仪表盘产出用户分析交互数据" },
  });

  // ── 改动 3: api_delete_world 添加 OUT 边 ──
  newEdges.push({
    id: "e_delete_prod_analytics",
    from_node_id: "api_delete_world",
    to_node_id: "artifact_user_analytics",
    relation: "produces",
    meta: { source: "case_study_saas", description: "删除操作产出审计事件" },
  });

  // ── 改动 4: artifact 反馈到 dashboard 形成闭环 ──
  newEdges.push({
    id: "e_analytics_prod_dashboard",
    from_node_id: "artifact_user_analytics",
    to_node_id: "page_dashboard",
    relation: "produces",
    meta: { source: "case_study_saas", description: "分析报告反馈到仪表盘展示" },
  });

  // ── 改动 5: comp_nav_bar / comp_toast 用 references 连接页面 ──
  const pages = ["page_home", "page_world_detail", "page_register", "page_dashboard"];
  for (const pageId of pages) {
    newEdges.push({
      id: `e_navbar_ref_${pageId}`,
      from_node_id: "comp_nav_bar",
      to_node_id: pageId,
      relation: "references",
      meta: { source: "case_study_saas", description: "导航栏引用页面路由" },
    });
  }

  // ── 改动 6: 组件依赖主题样式 ──
  const components = [
    "comp_world_card", "comp_graph_viz", "comp_intent_radar", "comp_node_table",
    "comp_json_editor", "comp_preview_panel", "comp_stats_bar", "comp_nav_bar", "comp_toast",
  ];
  for (const compId of components) {
    newEdges.push({
      id: `e_${compId}_dep_theme`,
      from_node_id: compId,
      to_node_id: "asset_theme_css",
      relation: "depends_on",
      meta: { source: "case_study_saas", description: "组件依赖主题样式" },
    });
  }

  record(P, "1_planned_changes", {
    new_nodes: newNodes.map((n) => ({ id: n.id, type: n.type })),
    new_edges_count: newEdges.length,
    strategy: "给 gap 页面添加 produces OUT 边到 artifact; 用 references 做导航连接; 补主题依赖",
  });

  // 批量写入
  const batchRes = await api("POST", `/world/${DOMAIN}/graph/batch`, {
    nodes: newNodes,
    edges: newEdges,
  });

  record(P, "2_batch_result", {
    added_nodes: batchRes.added_nodes,
    added_edges: batchRes.added_edges,
    errors: batchRes.errors,
  });

  // 发送事件触发自动更新
  const eventRes = await api("POST", "/event", {
    id: `evt_saas_upgrade_${Date.now()}`,
    domain: DOMAIN,
    type: "structure_defined",
    source: { kind: "external", id: "case_study_saas" },
    payload: {
      target_objects: ["artifact_user_analytics", "artifact_registration_result"],
      description: "SaaS frontend gap resolution: artifact consumers + nav references + theme deps",
    },
    timestamp: Date.now(),
  });

  record(P, "3_event_result", {
    status: eventRes.status,
    route: eventRes.route,
    behavior_records: eventRes.behavior_record_ids,
    intent_updated: eventRes.intent_updated,
    law_check: eventRes.law_check_result,
    duration_ms: eventRes.processing_duration_ms,
  });

  console.log(`\n  改动完成: +${batchRes.added_nodes} 节点, +${batchRes.added_edges} 边\n`);
  return batchRes;
}

// ── Phase 4: 观察 — 重新推理，对比变化 ──────────────────────

async function phaseObserve(reportBefore: any) {
  const P = "OBSERVE";
  console.log("\n═══ Phase 4: 观察 — 改动后的世界变化 ═══\n");

  const result = await api("POST", `/world/${DOMAIN}/reasoning/run`, {
    modules: ["gap", "composition", "evolution", "emergence"],
  });
  const reportAfter = result.report;

  record(P, "1_gaps_after", {
    count: reportAfter.gaps.length,
    details: reportAfter.gaps.map((g: any) => ({
      node: g.node_id,
      type: g.type,
    })),
  });

  record(P, "2_signals_after", {
    completeness: reportAfter.summary_signals.completeness_signal,
    exploration: reportAfter.summary_signals.exploration_space,
    expansion: reportAfter.summary_signals.expansion_potential,
    evolution: reportAfter.summary_signals.evolution_pressure,
  });

  record(P, "3_new_emergent_skills", {
    count: reportAfter.emergent_skills.length,
    skills: reportAfter.emergent_skills.map((s: any) => ({
      name: s.name,
      confidence: s.confidence,
    })),
  });

  const stateAfter = await api("GET", `/world/${DOMAIN}/state`);
  const intentAfter = await api("GET", `/world/${DOMAIN}/intent`);

  record(P, "4_state_after", {
    node_count: stateAfter.node_count,
    edge_count: stateAfter.edge_count,
    node_by_type: stateAfter.stats.node_stats.by_type,
    edge_by_relation: stateAfter.stats.edge_stats.by_relation,
  });

  // Delta 汇总
  const sigBefore = reportBefore.summary_signals;
  const sigAfter = reportAfter.summary_signals;
  const arrow = (a: number, b: number) => a > b ? "↑" : a < b ? "↓" : "→";

  const delta = {
    gaps: `${reportBefore.gaps.length} → ${reportAfter.gaps.length}`,
    completeness: `${sigBefore.completeness_signal.toFixed(3)} → ${sigAfter.completeness_signal.toFixed(3)} ${arrow(sigAfter.completeness_signal, sigBefore.completeness_signal)}`,
    exploration: `${sigBefore.exploration_space.toFixed(3)} → ${sigAfter.exploration_space.toFixed(3)} ${arrow(sigAfter.exploration_space, sigBefore.exploration_space)}`,
    expansion: `${sigBefore.expansion_potential.toFixed(3)} → ${sigAfter.expansion_potential.toFixed(3)} ${arrow(sigAfter.expansion_potential, sigBefore.expansion_potential)}`,
    evolution: `${sigBefore.evolution_pressure.toFixed(3)} → ${sigAfter.evolution_pressure.toFixed(3)} ${arrow(sigAfter.evolution_pressure, sigBefore.evolution_pressure)}`,
    intent_completeness: `${intentAfter.completeness?.toFixed(3) ?? "N/A"}`,
    intent_exploration: `${intentAfter.exploration?.toFixed(3) ?? "N/A"}`,
  };

  record(P, "5_delta_summary", delta);

  console.log("\n  ── 变化汇总 ──");
  console.log(`  Gaps:         ${delta.gaps}`);
  console.log(`  Completeness: ${delta.completeness}`);
  console.log(`  Exploration:  ${delta.exploration}`);
  console.log(`  Expansion:    ${delta.expansion}`);
  console.log(`  Evolution:    ${delta.evolution}`);
  console.log();
}

// ── Main ─────────────────────────────────────────────────────

async function main() {
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║  SaaS Frontend 世界 — 动态效果测试                     ║");
  console.log("║  查询 → 推理 → 改动 → 观察                            ║");
  console.log("╚══════════════════════════════════════════════════════════╝");

  await phaseQuery();
  const report = await phaseReasoning();
  await phaseMutation(report);
  await phaseObserve(report);

  // 写入审计日志
  const logPath = "/Users/trine/windborneos/world_model/tests/integration/case_study_saas_audit.json";
  fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
  console.log(`\n📝 审计日志: ${logPath}`);
  console.log(`   共 ${log.length} 条记录\n`);

  // 打印关键审计条目
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║                    审计报告摘要                         ║");
  console.log("╚══════════════════════════════════════════════════════════╝\n");

  for (const entry of log) {
    if (entry.step.includes("signal") || entry.step.includes("delta") || entry.step.includes("gaps") || entry.step.includes("batch_result") || entry.step.includes("event_result")) {
      console.log(`── [${entry.phase}] ${entry.step} ──`);
      console.log(JSON.stringify(entry.data, null, 2));
      console.log();
    }
  }
}

main().catch(console.error);
