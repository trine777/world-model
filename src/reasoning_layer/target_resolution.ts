// ============================================================
// RSN-016 (A3): Gap → 目标节点解析
//
// 背景：guidance 以前在 suggested_targets 为空时直接写
// "__TARGET_NODE__" 占位符，产出"看起来可执行、实际不可执行"的
// add_edge 指令（guidance_applicator 还会拒绝占位符）。
//
// 本模块把"消费者/生产者是谁"落成确定性解析，按可信度排序：
//   1. IO 签名匹配（gap detection 已经算好，可信度最高）
//   2. 流水线下一阶段的器官（stage→organ 结构已知）
//   3. 词元重合（harvest / harvester 这类前缀匹配）
//
// 解析不出来时返回 candidates 供人工挑选，调用方必须降级为 review，
// 而不是伪造一条指向占位符的边。
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { AnyWorldNode, StructureNode } from "../object_layer/nodes.js";
import type { GapSignal } from "./types.js";

export interface TargetCandidate {
  node_id: string;
  score: number;
  reason: string;
}

export interface TargetResolution {
  /** 可信度 ≥ 阈值时给出唯一目标；否则 undefined（需人工指定） */
  target?: string;
  /** 按可信度降序的候选（最多 3 个） */
  candidates: TargetCandidate[];
}

/** 低于该分数不自动落边，交人工复核 */
export const TARGET_RESOLVE_THRESHOLD = 0.7;

/** 不参与词元匹配的高频噪声词 */
const TOKEN_STOPWORDS = new Set([
  "nail", "organ", "stage", "action", "the", "from", "to", "for", "and",
  "with", "of", "multi", "source", "org", "generic",
]);

/** 可以作为"消费者"的 structure_type 倾向（解析时优先） */
const CONSUMER_STRUCTURE_TYPES = new Set([
  "pipeline_stage",
  "organ",
  "organ_nail",
  "organ_nail_io",
  "component",
  "page",
  "service",
  "api_endpoint",
]);

export function resolveGapTarget(
  graph: WorldGraph,
  domain: string,
  gap: GapSignal
): TargetResolution {
  if (!gap.node_id) return { candidates: [] };
  const node = graph.getNode(gap.node_id);
  if (!node) return { candidates: [] };

  const candidates: TargetCandidate[] = [];

  // 1. IO 签名匹配（gap detection 的乘积）
  for (const id of gap.suggested_targets ?? []) {
    if (id === node.id || !graph.getNode(id)) continue;
    candidates.push({
      node_id: id,
      score: 0.9,
      reason: "输出字段与输入签名匹配",
    });
  }

  // 2. 下一阶段的器官
  candidates.push(...nextStageCandidates(graph, domain, node));

  // 3. 词元重合
  candidates.push(...tokenCandidates(graph, domain, node));

  const ranked = dedupeTop(candidates, 3);
  const best = ranked[0];
  if (best && best.score >= TARGET_RESOLVE_THRESHOLD) {
    return { target: best.node_id, candidates: ranked };
  }
  return { candidates: ranked };
}

// --- 策略 2：流水线下一阶段 ---

function nextStageCandidates(
  graph: WorldGraph,
  domain: string,
  node: AnyWorldNode
): TargetCandidate[] {
  const organ = findOwningOrgan(graph, node);
  const stageKey =
    (organ?.schema?.stage as string | undefined) ??
    (node.meta?.stage as string | undefined);
  if (!stageKey) return [];

  const structures = graph.queryNodes({ type: "structure", domain }) as StructureNode[];
  const stages = structures
    .filter((n) => n.structure_type === "pipeline_stage")
    .sort((a, b) => orderOf(a) - orderOf(b));
  if (stages.length === 0) return [];

  const current = stages.find(
    (s) => (s.meta?.stage as string | undefined) === stageKey || s.id === stageKey
  );
  const currentOrder = current ? orderOf(current) : -1;
  const next = stages.find((s) => orderOf(s) > currentOrder);
  if (!next) return [];

  const nextStageName =
    (next.meta?.stage as string | undefined) ??
    (next.schema?.stage as string | undefined) ??
    next.id;

  const targets = new Set<string>();
  // 显式声明：stage.schema.organs = ["requirement_harvester", ...]
  const declaredOrgs = next.schema?.organs;
  if (Array.isArray(declaredOrgs)) {
    for (const raw of declaredOrgs) {
      if (typeof raw !== "string") continue;
      targets.add(raw.startsWith("organ_") ? raw : `organ_${raw}`);
    }
  }
  // 隐式：schema.stage 落在下一阶段的器官
  for (const s of structures) {
    if (s.structure_type !== "organ") continue;
    if (s.schema?.stage === nextStageName) targets.add(s.id);
  }

  const results: TargetCandidate[] = [];
  for (const id of targets) {
    const target = graph.getNode(id);
    if (!target || target.id === node.id) continue;
    if (organ && target.id === organ.id) continue; // 不指回自己的器官
    results.push({
      node_id: id,
      score: 0.75,
      reason: `进入下一阶段 ${nextStageName}`,
    });
  }
  return results;
}

function orderOf(stage: StructureNode): number {
  const raw = stage.schema?.order;
  return typeof raw === "number" ? raw : Number.MAX_SAFE_INTEGER;
}

/** 找到产出该节点的器官（produces 边的源，或 meta.organ） */
function findOwningOrgan(
  graph: WorldGraph,
  node: AnyWorldNode
): StructureNode | undefined {
  const metaOrgan = node.meta?.organ;
  if (typeof metaOrgan === "string" && metaOrgan.length > 0) {
    const id = metaOrgan.startsWith("organ_") ? metaOrgan : `organ_${metaOrgan}`;
    const byMeta = graph.getNode(id);
    if (byMeta?.type === "structure") return byMeta as StructureNode;
  }
  for (const edge of graph.getEdgesTo(node.id, "produces")) {
    const src = graph.getNode(edge.from_node_id);
    if (src?.type === "structure" && (src as StructureNode).structure_type === "organ") {
      return src as StructureNode;
    }
  }
  return undefined;
}

// --- 策略 3：词元重合 ---

function tokenCandidates(
  graph: WorldGraph,
  domain: string,
  node: AnyWorldNode
): TargetCandidate[] {
  const sourceTokens = tokenize(`${node.id} ${node.name ?? ""}`);
  if (sourceTokens.length === 0) return [];

  const organ = findOwningOrgan(graph, node);
  const results: TargetCandidate[] = [];
  const structures = graph.queryNodes({ type: "structure", domain }) as StructureNode[];

  for (const candidate of structures) {
    if (candidate.id === node.id) continue;
    if (organ && candidate.id === organ.id) continue;
    // 终端节点不作为消费者候选
    if (candidate.meta?.terminal === true) continue;
    if (
      candidate.structure_type !== "organ" &&
      candidate.structure_type !== "pipeline_stage" &&
      !CONSUMER_STRUCTURE_TYPES.has(candidate.structure_type)
    ) {
      continue;
    }

    const candTokens = tokenize(`${candidate.id} ${candidate.name ?? ""}`);
    const overlap = matchCount(sourceTokens, candTokens);
    if (overlap === 0) continue;

    results.push({
      node_id: candidate.id,
      score: Math.min(0.65, 0.35 + overlap * 0.1),
      reason: `词元重合：${sharedTokens(sourceTokens, candTokens).join(", ")}`,
    });
  }
  return results;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9\u4e00-\u9fa5]+/)
    .filter((t) => t.length >= 3 && !TOKEN_STOPWORDS.has(t));
}

/** harvest 与 harvester 视为同一词元（前缀包含） */
function matchCount(a: string[], b: string[]): number {
  let count = 0;
  for (const x of new Set(a)) {
    if (b.some((y) => x === y || (x.length >= 4 && y.startsWith(x)) || (y.length >= 4 && x.startsWith(y)))) {
      count++;
    }
  }
  return count;
}

function sharedTokens(a: string[], b: string[]): string[] {
  return [...new Set(a)].filter((x) =>
    b.some((y) => x === y || (x.length >= 4 && y.startsWith(x)) || (y.length >= 4 && x.startsWith(y)))
  );
}

function dedupeTop(candidates: TargetCandidate[], limit: number): TargetCandidate[] {
  const best = new Map<string, TargetCandidate>();
  for (const c of candidates) {
    const prev = best.get(c.node_id);
    if (!prev || c.score > prev.score) best.set(c.node_id, c);
  }
  return [...best.values()]
    .sort((a, b) => b.score - a.score || a.node_id.localeCompare(b.node_id))
    .slice(0, limit);
}
