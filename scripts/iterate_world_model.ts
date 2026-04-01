// ============================================================
// 世界模型自举迭代脚本
// 读取推理报告 → 补 composition 边 → 补 emergent 节点 → 重新推理
// npx tsx scripts/iterate_world_model.ts [--rounds N]
// ============================================================

const BASE = "http://localhost:3001";
const DOMAIN = "world_model";
const API = `${BASE}/api/v1/world/${DOMAIN}`;

// ── CLI 参数 ─────────────────────────────────────────────────

function parseArgs(): { rounds: number } {
  const args = process.argv.slice(2);
  let rounds = 1;
  const idx = args.indexOf("--rounds");
  if (idx !== -1 && args[idx + 1]) {
    rounds = Math.max(1, parseInt(args[idx + 1], 10) || 1);
  }
  return { rounds };
}

// ── 类型 ─────────────────────────────────────────────────────

interface SummarySignals {
  completeness_signal: number;
  exploration_space: number;
  expansion_potential: number;
  evolution_pressure: number;
}

interface CompositionCandidate {
  producer_node_id: string;
  consumer_node_id: string;
  match_score: number;
  matched_fields: string[];
  estimated_value: number;
  cross_domain: boolean;
}

interface EmergentSkillSpec {
  name: string;
  description: string;
  io_signature: {
    inputs: Record<string, string>;
    outputs: Record<string, string>;
  };
  confidence: number;
  reasoning: string;
  review_status: string;
}

interface ReasoningReport {
  domain: string;
  computed_at: number;
  gaps: any[];
  composition_candidates: CompositionCandidate[];
  evolution_candidates: any[];
  emergent_skills: EmergentSkillSpec[];
  summary_signals: SummarySignals;
}

interface BatchNode {
  id: string;
  type: "structure";
  structure_type: string;
  schema: Record<string, unknown>;
  meta: Record<string, unknown>;
}

interface BatchEdge {
  id: string;
  from_node_id: string;
  to_node_id: string;
  relation: string;
  meta?: Record<string, unknown>;
}

interface BatchResult {
  added_nodes: number;
  added_edges: number;
  errors: { index: number; kind: string; message: string }[];
}

// ── API helpers ──────────────────────────────────────────────

async function fetchReport(): Promise<ReasoningReport | null> {
  const res = await fetch(`${API}/reasoning`);
  const data = (await res.json()) as any;
  return data.report ?? null;
}

async function runReasoning(): Promise<ReasoningReport> {
  const res = await fetch(`${API}/reasoning/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ modules: ["gap", "composition", "evolution", "emergence"] }),
  });
  const data = (await res.json()) as any;
  return data.report;
}

async function batchWrite(nodes: BatchNode[], edges: BatchEdge[]): Promise<BatchResult> {
  const res = await fetch(`${API}/graph/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nodes, edges }),
  });
  return (await res.json()) as BatchResult;
}

async function getExistingNodeIds(): Promise<Set<string>> {
  const res = await fetch(`${API}/graph?limit=1000`);
  const data = (await res.json()) as any;
  return new Set((data.nodes ?? []).map((n: any) => n.id));
}

async function getExistingEdgeIds(): Promise<Set<string>> {
  const res = await fetch(`${API}/graph?limit=1000`);
  const data = (await res.json()) as any;
  return new Set((data.edges ?? []).map((e: any) => e.id));
}

// ── Step 1: 补 composition 边 ────────────────────────────────

function buildCompositionEdges(
  candidates: CompositionCandidate[],
  existingEdgeIds: Set<string>,
  iteration: number,
): BatchEdge[] {
  const edges: BatchEdge[] = [];
  for (const c of candidates) {
    if (c.estimated_value < 0.7) continue;
    const id = `comp_${c.producer_node_id}_${c.consumer_node_id}`;
    if (existingEdgeIds.has(id)) continue;
    edges.push({
      id,
      from_node_id: c.producer_node_id,
      to_node_id: c.consumer_node_id,
      relation: "produces",
      meta: {
        source: "composition_inference",
        match_score: c.match_score,
        matched_fields: c.matched_fields,
        iteration,
      },
    });
  }
  return edges;
}

// ── Step 2: 补 emergent skill 节点 + 连接边 ──────────────────

// 已知 artifact 节点 ID 列表（来自 seed）
const ARTIFACT_IDS = [
  "artifact_reasoning_report",
  "artifact_intent_snapshot",
  "artifact_behavior_record",
  "artifact_event_log",
  "artifact_graph_snapshot",
];

function buildEmergentNodesAndEdges(
  skills: EmergentSkillSpec[],
  existingNodeIds: Set<string>,
  existingEdgeIds: Set<string>,
  iteration: number,
): { nodes: BatchNode[]; edges: BatchEdge[] } {
  const nodes: BatchNode[] = [];
  const edges: BatchEdge[] = [];

  for (const skill of skills) {
    if (skill.confidence < 0.7) continue;

    const nodeId = `emergent_${skill.name}`;
    if (existingNodeIds.has(nodeId)) continue;

    nodes.push({
      id: nodeId,
      type: "structure",
      structure_type: "emergent_skill",
      schema: {
        input: skill.io_signature.inputs,
        output: skill.io_signature.outputs,
      },
      meta: {
        name: skill.name,
        description: skill.description,
        confidence: skill.confidence,
        reasoning: skill.reasoning,
        source: "emergence_suggestion",
        iteration,
      },
    });

    // 根据 IO 签名自动生成连接边
    const inputTypes = Object.values(skill.io_signature.inputs);

    for (const artifactId of ARTIFACT_IDS) {
      const edgeId = `emergent_dep_${skill.name}_${artifactId}`;
      if (existingEdgeIds.has(edgeId)) continue;

      // 匹配逻辑：检查 artifact 类型是否出现在 skill 的 input 类型中
      const artifactType = artifactId.replace("artifact_", "");
      const matches = inputTypes.some(
        (t) => t.toLowerCase().includes(artifactType.replace(/_/g, ""))
          || t.toLowerCase().includes(artifactType),
      );

      if (matches) {
        edges.push({
          id: edgeId,
          from_node_id: nodeId,
          to_node_id: artifactId,
          relation: "depends_on",
          meta: { source: "emergence_io_match", iteration },
        });
      }
    }

    // emergent 节点之间的依赖（后续 skill 消费前序 skill 的输出）
    for (const otherSkill of skills) {
      if (otherSkill.name === skill.name || otherSkill.confidence < 0.7) continue;
      const otherNodeId = `emergent_${otherSkill.name}`;
      const otherOutputTypes = Object.values(otherSkill.io_signature.outputs);

      const crossMatch = inputTypes.some((inputType) =>
        otherOutputTypes.some(
          (outType) => outType.toLowerCase() === inputType.toLowerCase(),
        ),
      );

      if (crossMatch) {
        const crossEdgeId = `emergent_dep_${skill.name}_${otherSkill.name}`;
        if (!existingEdgeIds.has(crossEdgeId)) {
          edges.push({
            id: crossEdgeId,
            from_node_id: nodeId,
            to_node_id: otherNodeId,
            relation: "depends_on",
            meta: { source: "emergence_cross_match", iteration },
          });
        }
      }
    }
  }

  return { nodes, edges };
}

// ── Delta 报告 ───────────────────────────────────────────────

function printDelta(
  round: number,
  before: SummarySignals,
  after: SummarySignals,
  addedNodes: number,
  addedEdges: number,
  gapsBefore: number,
  gapsAfter: number,
) {
  console.log(`\n${"═".repeat(60)}`);
  console.log(`  Round ${round} 完成`);
  console.log(`${"═".repeat(60)}`);
  console.log(`  新增节点: ${addedNodes}`);
  console.log(`  新增边:   ${addedEdges}`);
  console.log(`  Gaps:     ${gapsBefore} → ${gapsAfter} (${gapsAfter - gapsBefore >= 0 ? "+" : ""}${gapsAfter - gapsBefore})`);
  console.log(`  Signals:`);

  const keys: (keyof SummarySignals)[] = [
    "completeness_signal",
    "exploration_space",
    "expansion_potential",
    "evolution_pressure",
  ];
  for (const k of keys) {
    const b = before[k];
    const a = after[k];
    const delta = a - b;
    const arrow = delta > 0 ? "↑" : delta < 0 ? "↓" : "→";
    console.log(`    ${k}: ${b.toFixed(3)} → ${a.toFixed(3)} ${arrow} ${delta >= 0 ? "+" : ""}${delta.toFixed(3)}`);
  }
  console.log();
}

// ── Main ─────────────────────────────────────────────────────

async function main() {
  const { rounds } = parseArgs();
  console.log(`世界模型自举迭代 — 最多 ${rounds} 轮\n`);

  for (let round = 1; round <= rounds; round++) {
    console.log(`── Round ${round}/${rounds} ──────────────────────────────`);

    // 1. 获取当前推理报告
    console.log("  [1/5] 获取推理报告...");
    let report = await fetchReport();
    if (!report) {
      console.log("  无缓存报告，触发首次推理...");
      report = await runReasoning();
    }

    const signalsBefore = { ...report.summary_signals };
    const gapsBefore = report.gaps.length;

    // 获取已有节点/边 ID（避免重复写入）
    const existingNodeIds = await getExistingNodeIds();
    const existingEdgeIds = await getExistingEdgeIds();

    // 2. 补 composition 边
    console.log("  [2/5] 补 composition 边...");
    const compEdges = buildCompositionEdges(
      report.composition_candidates,
      existingEdgeIds,
      round,
    );
    console.log(`    候选: ${report.composition_candidates.length}, 新增: ${compEdges.length}`);

    // 3. 补 emergent skill 节点 + 连接边
    console.log("  [3/5] 补 emergent skill 节点...");
    const { nodes: emergentNodes, edges: emergentEdges } = buildEmergentNodesAndEdges(
      report.emergent_skills,
      existingNodeIds,
      existingEdgeIds,
      round,
    );
    console.log(`    候选: ${report.emergent_skills.length}, 新增节点: ${emergentNodes.length}, 新增边: ${emergentEdges.length}`);

    // 4. 批量写入
    const allNewEdges = [...compEdges, ...emergentEdges];
    const totalNew = emergentNodes.length + allNewEdges.length;

    if (totalNew === 0) {
      console.log("\n  ✓ 无新增节点/边 — 已收敛，停止迭代");
      break;
    }

    console.log("  [4/5] 批量写入...");
    const batchResult = await batchWrite(emergentNodes, allNewEdges);
    console.log(`    写入: ${batchResult.added_nodes} 节点, ${batchResult.added_edges} 边`);
    if (batchResult.errors.length > 0) {
      console.log(`    错误: ${batchResult.errors.length}`);
      for (const err of batchResult.errors.slice(0, 5)) {
        console.log(`      [${err.kind}#${err.index}] ${err.message}`);
      }
    }

    // 5. 重新推理
    console.log("  [5/5] 重新推理...");
    const newReport = await runReasoning();

    printDelta(
      round,
      signalsBefore,
      newReport.summary_signals,
      batchResult.added_nodes,
      batchResult.added_edges,
      gapsBefore,
      newReport.gaps.length,
    );
  }

  // 最终状态
  const stateRes = await fetch(`${API}/state`);
  const state = (await stateRes.json()) as any;
  console.log(`最终状态: ${state.node_count} 节点, ${state.edge_count} 边`);
}

main().catch((err) => {
  console.error("迭代失败:", err);
  process.exit(1);
});
