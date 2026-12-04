// ============================================================
// RSN-005~006: Composition Inference
// 005: IO 兼容对遍历  006: 价值估算
// RSN-025: 无 IO 时的结构兜底（阶段顺序 / 名称相似）
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { StructureNode } from "../object_layer/nodes.js";
import type { StatisticsCollector } from "../object_layer/statistics.js";
import { IOMatchEngine, type IOSignature } from "../shared/io_match_engine.js";
import type { CompositionCandidate } from "./types.js";

/** 结构兜底的候选上限，避免无 IO 世界刷屏 */
const FALLBACK_LIMIT = 10;

const CONTAINER_TYPES = new Set(["pipeline_stage", "domain_group", "category"]);

const STOPWORDS = new Set([
  "nail", "organ", "stage", "action", "the", "from", "to", "for", "and",
  "with", "of", "multi", "source", "org", "generic",
]);

export class CompositionInference {
  private readonly matcher = new IOMatchEngine();

  infer(
    graph: WorldGraph,
    domain: string,
    stats?: StatisticsCollector,
    limit = 50
  ): CompositionCandidate[] {
    const structures = graph.queryNodes({ type: "structure", domain }) as StructureNode[];

    // Extract IO signatures from structure schemas
    const withIO: Array<{ node: StructureNode; input?: IOSignature; output?: IOSignature }> = [];
    const withoutIO: StructureNode[] = [];
    for (const s of structures) {
      const input = this.extractIOSignature(s, "input");
      const output = this.extractIOSignature(s, "output");
      if (input || output) {
        withIO.push({ node: s, input, output });
      } else if (!CONTAINER_TYPES.has(s.structure_type)) {
        // 容器型节点（阶段/分组）不参与兜底配对
        withoutIO.push(s);
      }
    }

    // Find compatible pairs: A.output ⊆ B.input (loose mode)
    const candidates: CompositionCandidate[] = [];
    for (const producer of withIO) {
      if (!producer.output) continue;
      for (const consumer of withIO) {
        if (!consumer.input) continue;
        if (producer.node.id === consumer.node.id) continue;

        // Skip already-connected pairs
        const neighbors = graph.getNeighbors(producer.node.id, "out");
        if (neighbors.some((n) => n.id === consumer.node.id)) continue;

        const result = this.matcher.match(producer.output, consumer.input, "loose");
        if (result.compatible && result.match_score > 0) {
          const crossDomain = producer.node.domain !== consumer.node.domain;
          const value = this.estimateValue(
            result.match_score,
            crossDomain,
            producer.node.id,
            consumer.node.id,
            stats
          );
          candidates.push({
            producer_node_id: producer.node.id,
            consumer_node_id: consumer.node.id,
            match_score: result.match_score,
            matched_fields: result.field_matches
              .filter((m) => m.compatible)
              .map((m) => m.field),
            estimated_value: value,
            cross_domain: crossDomain,
            basis: "io",
          });
        }
      }
    }

    // RSN-025: 没有 IO 的节点用结构兜底，避免导入世界恒为 0
    candidates.push(...this.structuralCandidates(graph, withoutIO, stats));

    // Sort by estimated_value descending, take top N
    candidates.sort((a, b) => b.estimated_value - a.estimated_value);
    return candidates.slice(0, limit);
  }

  /**
   * 无 IO 节点的结构兜底：
   *   1. 阶段顺序：producer 的阶段早于 consumer → 0.6
   *   2. 名称相似：id/name 共享词元 → 0.5
   * 只用于"提示可能存在连接"，不当作字段级匹配。
   */
  private structuralCandidates(
    graph: WorldGraph,
    nodes: StructureNode[],
    stats?: StatisticsCollector
  ): CompositionCandidate[] {
    if (nodes.length === 0) return [];
    const stageOrder = this.buildStageOrder(graph);

    const out: CompositionCandidate[] = [];
    const seen = new Set<string>();
    for (const producer of nodes) {
      for (const consumer of nodes) {
        if (producer.id === consumer.id) continue;
        const key = `${producer.id}->${consumer.id}`;
        if (seen.has(key)) continue;
        seen.add(key);

        // 已经直接相连的跳过
        if (graph.getNeighbors(producer.id, "out").some((n) => n.id === consumer.id)) continue;

        const pStage = this.stageOf(graph, producer);
        const cStage = this.stageOf(graph, consumer);
        let value = 0;
        let basis: "stage" | "name" | undefined;

        const bothOrgans = producer.structure_type === "organ" && consumer.structure_type === "organ";
        if (bothOrgans && pStage && cStage && pStage !== cStage) {
          const pOrder = stageOrder.get(pStage) ?? 0;
          const cOrder = stageOrder.get(cStage) ?? 0;
          if (pOrder < cOrder) {
            // 相邻阶段的器官更可能是直接上下游
            value = cOrder - pOrder === 1 ? 0.65 : 0.55;
            basis = "stage";
          }
        } else if (this.sharedTokens(producer, consumer) > 0) {
          value = 0.5;
          basis = "name";
        }
        if (!basis) continue;

        const crossDomain = producer.domain !== consumer.domain;
        out.push({
          producer_node_id: producer.id,
          consumer_node_id: consumer.id,
          match_score: value,
          matched_fields: [],
          estimated_value: this.estimateValue(value, crossDomain, producer.id, consumer.id, stats),
          cross_domain: crossDomain,
          basis,
        });
      }
    }

    out.sort((a, b) => b.estimated_value - a.estimated_value);
    return out.slice(0, FALLBACK_LIMIT);
  }

  private buildStageOrder(graph: WorldGraph): Map<string, number> {
    const map = new Map<string, number>();
    const stages = graph
      .queryNodes({ type: "structure" })
      .filter((n) => (n as StructureNode).structure_type === "pipeline_stage") as StructureNode[];
    for (const s of stages) {
      const name = (s.meta?.stage as string) ?? (s.schema?.stage as string) ?? s.id;
      const order = typeof s.schema?.order === "number" ? s.schema.order : Number.MAX_SAFE_INTEGER;
      map.set(name, order);
    }
    return map;
  }

  /** 节点的阶段名：自身 schema/meta，或所属器官的 schema.stage */
  private stageOf(graph: WorldGraph, node: StructureNode): string | undefined {
    const direct = (node.schema?.stage as string) ?? (node.meta?.stage as string);
    if (direct) return direct;
    const organ = node.meta?.organ as string | undefined;
    if (!organ) return undefined;
    for (const id of [`organ_${organ}`, organ]) {
      const target = graph.getNode(id) as StructureNode | undefined;
      const stage = target?.schema?.stage as string | undefined;
      if (stage) return stage;
    }
    return undefined;
  }

  private sharedTokens(a: StructureNode, b: StructureNode): number {
    const ta = this.tokens(a);
    const tb = this.tokens(b);
    let n = 0;
    for (const x of ta) {
      if (tb.some((y) => x === y || (x.length >= 4 && y.startsWith(x)) || (y.length >= 4 && x.startsWith(y)))) n++;
    }
    return n;
  }

  private tokens(node: StructureNode): string[] {
    return `${node.id} ${node.name ?? ""}`
      .toLowerCase()
      .split(/[^a-z0-9\u4e00-\u9fa5]+/)
      .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
  }

  // RSN-006: 价值估算
  private estimateValue(
    matchScore: number,
    crossDomain: boolean,
    producerId: string,
    consumerId: string,
    stats?: StatisticsCollector
  ): number {
    let value = matchScore;

    // Cross-domain bonus
    if (crossDomain) value *= 1.3;

    // Usage frequency bonus
    if (stats) {
      const pUsage = stats.getUsage(producerId)?.access_count ?? 0;
      const cUsage = stats.getUsage(consumerId)?.access_count ?? 0;
      const usageBonus = Math.min(1, (pUsage + cUsage) / 100);
      value += usageBonus * 0.2;
    }

    return Math.round(value * 1000) / 1000;
  }

  private extractIOSignature(
    structure: StructureNode,
    direction: "input" | "output"
  ): IOSignature | undefined {
    const schema = structure.schema;
    if (!schema) return undefined;

    const fields = schema[direction] ?? schema[`${direction}s`] ?? schema[`io_${direction}`];
    if (!fields || typeof fields !== "object") return undefined;

    const ioFields: Record<string, string | string[]> = {};
    for (const [key, val] of Object.entries(fields)) {
      if (typeof val === "string") {
        ioFields[key] = val;
      } else if (Array.isArray(val)) {
        ioFields[key] = val as string[];
      } else if (typeof val === "object" && val !== null && "type" in (val as any)) {
        ioFields[key] = (val as any).type;
      }
    }

    return Object.keys(ioFields).length > 0 ? { fields: ioFields } : undefined;
  }
}
