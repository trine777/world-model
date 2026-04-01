// ============================================================
// Case Study: 一次查询 + 一次改动，完整审计日志
// npx tsx scripts/case_study.ts
// ============================================================

import * as fs from "fs";

const BASE = "http://localhost:3001/api/v1";
const DOMAIN = "world_model";

interface LogEntry {
  timestamp: string;
  case: string;
  step: string;
  data: any;
}

const log: LogEntry[] = [];

function record(caseName: string, step: string, data: any) {
  const entry = { timestamp: new Date().toISOString(), case: caseName, step, data };
  log.push(entry);
  console.log(`  [${caseName}] ${step}`);
}

async function api(method: string, path: string, body?: any) {
  const opts: RequestInit = { method, headers: { "Content-Type": "application/json" } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(`${BASE}${path}`, opts);
  return res.json() as any;
}

// ── Case 1: 查 — 查询世界模型当前状态变化 ──────────────────

async function caseQuery() {
  const C = "CASE_QUERY";
  console.log("\n═══ Case 1: 查询世界模型变化 ═══\n");

  // 1. 快照当前状态
  const state = await api("GET", `/world/${DOMAIN}/state`);
  record(C, "1_current_state", {
    node_count: state.node_count,
    edge_count: state.edge_count,
    node_by_type: state.stats.node_stats.by_type,
    edge_by_relation: state.stats.edge_stats.by_relation,
  });

  // 2. 获取意图张量
  const intent = await api("GET", `/world/${DOMAIN}/intent`);
  record(C, "2_intent_tensor", {
    source: intent.source,
    alpha: intent.alpha,
    confidence: intent.confidence,
    dimensions: {
      stability: intent.stability,
      exploration: intent.exploration,
      completeness: intent.completeness,
      coherence: intent.coherence,
      expression: intent.expression,
      expansion: intent.expansion,
      importance: intent.importance,
    },
    computed_at: new Date(intent.computed_at).toISOString(),
  });

  // 3. 获取推理报告
  const reasoning = await api("GET", `/world/${DOMAIN}/reasoning`);
  const report = reasoning.report;
  record(C, "3_reasoning_summary", {
    gaps_count: report.gaps.length,
    gaps_types: report.gaps.map((g: any) => `${g.node_id}: ${g.type}`),
    composition_candidates_count: report.composition_candidates.length,
    emergent_skills: report.emergent_skills.map((s: any) => ({
      name: s.name,
      confidence: s.confidence,
      review_status: s.review_status,
    })),
    summary_signals: report.summary_signals,
  });

  // 4. 查询关键节点的邻居关系
  const keyNodes = ["layer_reasoning", "mod_reasoning_engine", "artifact_reasoning_report"];
  for (const nodeId of keyNodes) {
    const nodeData = await api("GET", `/world/${DOMAIN}/node/${nodeId}`);
    record(C, `4_node_${nodeId}`, {
      id: nodeData.node.id,
      type: nodeData.node.type,
      neighbor_count: nodeData.neighbors.length,
      neighbors: nodeData.neighbors.map((n: any) => `${n.id} (${n.type})`),
    });
  }

  // 5. 查询 emergent 节点（迭代产生的）
  const graph = await api("GET", `/world/${DOMAIN}/graph?limit=500`);
  const emergentNodes = graph.nodes.filter((n: any) => n.id.startsWith("emergent_"));
  record(C, "5_emergent_nodes", {
    count: emergentNodes.length,
    nodes: emergentNodes.map((n: any) => ({
      id: n.id,
      structure_type: n.structure_type,
      confidence: n.meta?.confidence,
      source: n.meta?.source,
      iteration: n.meta?.iteration,
    })),
  });

  // 6. 查询 composition 边（迭代产生的）
  const compEdges = graph.edges.filter((e: any) => e.id.startsWith("comp_"));
  record(C, "6_composition_edges", {
    count: compEdges.length,
    sample: compEdges.slice(0, 5).map((e: any) => ({
      id: e.id,
      from: e.from_node_id,
      to: e.to_node_id,
      relation: e.relation,
      match_score: e.meta?.match_score,
    })),
  });

  console.log(`\n  查询完成: ${state.node_count} 节点, ${state.edge_count} 边, ${report.gaps.length} gaps, ${emergentNodes.length} emergent 节点\n`);
}

// ── Case 2: 改 — 添加 dashboard 模块，观察模型自动更新 ─────

async function caseMutation() {
  const C = "CASE_MUTATION";
  console.log("\n═══ Case 2: 改动世界模型 — 添加 Dashboard 模块 ═══\n");

  // 1. 记录改动前的基线
  const stateBefore = await api("GET", `/world/${DOMAIN}/state`);
  const intentBefore = await api("GET", `/world/${DOMAIN}/intent`);
  const reasoningBefore = await api("POST", `/world/${DOMAIN}/reasoning/run`, {
    modules: ["gap", "composition", "evolution", "emergence"],
  });
  record(C, "1_baseline", {
    node_count: stateBefore.node_count,
    edge_count: stateBefore.edge_count,
    intent_completeness: intentBefore.completeness,
    intent_exploration: intentBefore.exploration,
    signals: reasoningBefore.report.summary_signals,
    gaps_count: reasoningBefore.report.gaps.length,
    gaps: reasoningBefore.report.gaps.map((g: any) => `${g.node_id}: ${g.type}`),
    composition_count: reasoningBefore.report.composition_candidates.length,
  });

  // 2. 添加 dashboard 模块节点
  const dashboardNode = {
    id: "mod_dashboard",
    type: "structure",
    structure_type: "module",
    schema: {
      input: {
        reasoning_report: "ReasoningReport",
        intent_tensor: "IntentTensor",
        graph_snapshot: "GraphSnapshot",
        behavior_records: "BehaviorRecord[]",
        event_log: "EventLog",
      },
      output: {
        dashboard_view: "DashboardView",
        health_score: "number",
        alerts: "Alert[]",
      },
    },
    meta: {
      name: "Dashboard 可视化模块",
      description: "消费推理报告、意图张量、图谱快照、行为记录和事件日志，生成仪表盘视图",
    },
  };
  const addNodeRes = await api("POST", `/world/${DOMAIN}/graph/node`, dashboardNode);
  record(C, "2_add_dashboard_node", { result: addNodeRes });

  // 3. 添加连接边 — artifact 通过 produces 边指向 dashboard（解决 gap）
  //    gap detection 检查 artifact 的出边邻居，所以方向必须是 artifact → dashboard
  const edges = [
    { id: "e_rr_prod_dash", from_node_id: "artifact_reasoning_report", to_node_id: "mod_dashboard", relation: "produces", meta: { source: "manual_wiring" } },
    { id: "e_is_prod_dash", from_node_id: "artifact_intent_snapshot", to_node_id: "mod_dashboard", relation: "produces", meta: { source: "manual_wiring" } },
    { id: "e_gs_prod_dash", from_node_id: "artifact_graph_snapshot", to_node_id: "mod_dashboard", relation: "produces", meta: { source: "manual_wiring" } },
    { id: "e_br_prod_dash", from_node_id: "artifact_behavior_record", to_node_id: "mod_dashboard", relation: "produces", meta: { source: "manual_wiring" } },
    { id: "e_el_prod_dash", from_node_id: "artifact_event_log", to_node_id: "mod_dashboard", relation: "produces", meta: { source: "manual_wiring" } },
    { id: "e_dash_ref_run", from_node_id: "mod_dashboard", to_node_id: "layer_runtime", relation: "references", meta: { source: "manual_wiring" } },
  ];
  const batchRes = await api("POST", `/world/${DOMAIN}/graph/batch`, { nodes: [], edges });
  record(C, "3_add_edges", {
    added_edges: batchRes.added_edges,
    errors: batchRes.errors,
    edges_detail: edges.map((e) => `${e.from_node_id} → ${e.to_node_id} (${e.relation})`),
  });

  // 4. 发送事件触发自动更新
  const eventRes = await api("POST", "/event", {
    id: `evt_dashboard_added_${Date.now()}`,
    domain: DOMAIN,
    type: "structure_defined",
    source: { kind: "external", id: "case_study" },
    payload: { target_objects: ["mod_dashboard"], description: "Dashboard module added" },
    timestamp: Date.now(),
  });
  record(C, "4_event_result", {
    status: eventRes.status,
    route: eventRes.route,
    behavior_records: eventRes.behavior_record_ids,
    intent_updated: eventRes.intent_updated,
    law_check: eventRes.law_check_result,
    duration_ms: eventRes.processing_duration_ms,
  });

  // 5. 重新推理 — 观察 gap 变化
  const reasoningAfter = await api("POST", `/world/${DOMAIN}/reasoning/run`, {
    modules: ["gap", "composition", "evolution", "emergence"],
  });
  record(C, "5_reasoning_after", {
    gaps_count: reasoningAfter.report.gaps.length,
    gaps: reasoningAfter.report.gaps.map((g: any) => `${g.node_id}: ${g.type}`),
    composition_count: reasoningAfter.report.composition_candidates.length,
    emergent_skills: reasoningAfter.report.emergent_skills.map((s: any) => ({
      name: s.name,
      confidence: s.confidence,
    })),
    signals: reasoningAfter.report.summary_signals,
  });

  // 6. 获取改动后的状态和意图
  const stateAfter = await api("GET", `/world/${DOMAIN}/state`);
  const intentAfter = await api("GET", `/world/${DOMAIN}/intent`);
  record(C, "6_state_after", {
    node_count: stateAfter.node_count,
    edge_count: stateAfter.edge_count,
    node_by_type: stateAfter.stats.node_stats.by_type,
    edge_by_relation: stateAfter.stats.edge_stats.by_relation,
    intent_source: intentAfter.source,
    intent_completeness: intentAfter.completeness,
    intent_exploration: intentAfter.exploration,
    intent_computed_at: new Date(intentAfter.computed_at).toISOString(),
  });

  // 7. 计算 delta
  const sigBefore = reasoningBefore.report.summary_signals;
  const sigAfter = reasoningAfter.report.summary_signals;
  const delta = {
    nodes: `${stateBefore.node_count} → ${stateAfter.node_count} (+${stateAfter.node_count - stateBefore.node_count})`,
    edges: `${stateBefore.edge_count} → ${stateAfter.edge_count} (+${stateAfter.edge_count - stateBefore.edge_count})`,
    gaps: `${reasoningBefore.report.gaps.length} → ${reasoningAfter.report.gaps.length} (${reasoningAfter.report.gaps.length - reasoningBefore.report.gaps.length})`,
    completeness_signal: `${sigBefore.completeness_signal} → ${sigAfter.completeness_signal} (${sigAfter.completeness_signal > sigBefore.completeness_signal ? "↑" : sigAfter.completeness_signal < sigBefore.completeness_signal ? "↓" : "→"})`,
    exploration_space: `${sigBefore.exploration_space} → ${sigAfter.exploration_space} (${sigAfter.exploration_space > sigBefore.exploration_space ? "↑" : sigAfter.exploration_space < sigBefore.exploration_space ? "↓" : "→"})`,
    intent_completeness: `${intentBefore.completeness.toFixed(3)} → ${intentAfter.completeness.toFixed(3)}`,
    intent_exploration: `${intentBefore.exploration.toFixed(3)} → ${intentAfter.exploration.toFixed(3)}`,
  };
  record(C, "7_delta_summary", delta);

  console.log(`\n  改动完成: +${stateAfter.node_count - stateBefore.node_count} 节点, +${stateAfter.edge_count - stateBefore.edge_count} 边, gaps ${reasoningBefore.report.gaps.length} → ${reasoningAfter.report.gaps.length}\n`);
}

// ── Main ─────────────────────────────────────────────────────

async function main() {
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║  世界模型 Case Study — 查询 + 改动 + 审计日志          ║");
  console.log("╚══════════════════════════════════════════════════════════╝");

  await caseQuery();
  await caseMutation();

  // 写入审计日志
  const logPath = "/Users/trine/windborneos/world_model/tests/integration/case_study_audit.json";
  fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
  console.log(`\n📝 审计日志已写入: ${logPath}`);
  console.log(`   共 ${log.length} 条记录\n`);

  // 打印汇总报告
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║                    汇总报告                             ║");
  console.log("╚══════════════════════════════════════════════════════════╝\n");

  for (const entry of log) {
    const s = entry.step;
    if (s.includes("delta") || s.includes("baseline") || s.includes("after") || s.includes("emergent") || s.includes("composition_edges")) {
      console.log(`── [${entry.case}] ${entry.step} ──`);
      console.log(JSON.stringify(entry.data, null, 2));
      console.log();
    }
  }
}

main().catch(console.error);
