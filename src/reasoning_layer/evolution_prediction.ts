// ============================================================
// RSN-007~008: Evolution Prediction
// 007: 候选评分模型  008: 紧急度分级
// 评分公式: usage × (1 - quality) × drift × age
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { AnyWorldNode } from "../object_layer/nodes.js";
import type { StatisticsCollector } from "../object_layer/statistics.js";
import type { EvolutionCandidate } from "./types.js";

export class EvolutionPrediction {
  predict(
    graph: WorldGraph,
    domain: string,
    stats: StatisticsCollector
  ): EvolutionCandidate[] {
    const nodes = graph.queryNodes({ domain });
    const candidates: EvolutionCandidate[] = [];

    for (const node of nodes) {
      if (node.type === "intent_snapshot") continue;

      const factors = this.computeFactors(node, stats);
      const score = factors.usage * (1 - factors.quality) * factors.drift * factors.age;

      if (score > 0.01) {
        candidates.push({
          node_id: node.id,
          node_type: node.type,
          score: Math.round(score * 1000) / 1000,
          urgency: this.classifyUrgency(score),
          factors,
          description: this.describeCandidate(node, factors),
        });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates;
  }

  private computeFactors(
    node: AnyWorldNode,
    stats: StatisticsCollector
  ): EvolutionCandidate["factors"] {
    const usage = this.computeUsageFactor(node, stats);
    const quality = this.computeQualityFactor(node);
    const drift = this.computeDriftFactor(node);
    const age = this.computeAgeFactor(node, stats);

    return { usage, quality, drift, age };
  }

  private computeUsageFactor(node: AnyWorldNode, stats: StatisticsCollector): number {
    const record = stats.getUsage(node.id);
    if (!record) return 0;
    return Math.min(1, record.access_count / 50);
  }

  private computeQualityFactor(node: AnyWorldNode): number {
    if (node.type === "artifact" && node.eval_metrics) {
      const metrics = Object.values(node.eval_metrics);
      if (metrics.length > 0) {
        return metrics.reduce((a, b) => a + b, 0) / metrics.length;
      }
    }
    // Default quality based on version
    const version = node.version ?? "0.1";
    const major = parseFloat(version) || 0.1;
    return Math.min(1, major / 5);
  }

  private computeDriftFactor(node: AnyWorldNode): number {
    const timeSinceUpdate = Date.now() - node.updated_at;
    const daysSinceUpdate = timeSinceUpdate / (1000 * 60 * 60 * 24);
    if (daysSinceUpdate < 7) return 0.2;
    if (daysSinceUpdate < 30) return 0.5;
    if (daysSinceUpdate < 90) return 0.8;
    return 1.0;
  }

  private computeAgeFactor(node: AnyWorldNode, stats: StatisticsCollector): number {
    const ageMs = stats.getNodeAge(node.id) || (Date.now() - node.created_at);
    const ageDays = ageMs / (1000 * 60 * 60 * 24);
    return Math.min(1, ageDays / 180);
  }

  // RSN-008: 紧急度分级
  private classifyUrgency(score: number): EvolutionCandidate["urgency"] {
    if (score >= 0.7) return "critical";
    if (score >= 0.4) return "high";
    if (score >= 0.15) return "medium";
    return "low";
  }

  private describeCandidate(
    node: AnyWorldNode,
    factors: EvolutionCandidate["factors"]
  ): string {
    const parts: string[] = [];
    if (factors.usage > 0.5) parts.push("high usage");
    if (factors.quality < 0.3) parts.push("low quality");
    if (factors.drift > 0.7) parts.push("stale");
    if (factors.age > 0.7) parts.push("aging");
    return `${node.type} "${node.id}": ${parts.join(", ") || "moderate evolution candidate"}`;
  }
}
