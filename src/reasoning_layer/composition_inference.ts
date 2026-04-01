// ============================================================
// RSN-005~006: Composition Inference
// 005: IO 兼容对遍历  006: 价值估算
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { StructureNode } from "../object_layer/nodes.js";
import type { StatisticsCollector } from "../object_layer/statistics.js";
import { IOMatchEngine, type IOSignature } from "../shared/io_match_engine.js";
import type { CompositionCandidate } from "./types.js";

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
    for (const s of structures) {
      const input = this.extractIOSignature(s, "input");
      const output = this.extractIOSignature(s, "output");
      if (input || output) {
        withIO.push({ node: s, input, output });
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
          });
        }
      }
    }

    // Sort by estimated_value descending, take top N
    candidates.sort((a, b) => b.estimated_value - a.estimated_value);
    return candidates.slice(0, limit);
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
