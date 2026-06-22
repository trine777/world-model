// ============================================================
// 风隐封装层：推理报告 → 生产指令翻译
// 把图谱内部语言翻译成开发者能直接执行的 ActionItem
// 纯函数，不调 LLM，不访问网络
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type {
  ReasoningReport,
  GapSignal,
  CompositionCandidate,
  EvolutionCandidate,
  EmergentSkillSpec,
} from "../reasoning_layer/types.js";

// --- 输出类型 ---

export type HealthLabel = "健康" | "需关注" | "有风险";
export type ActionPriority = "critical" | "recommended" | "optional";
export type ActionType = "add_node" | "add_edge" | "add_flow_step" | "connect" | "refactor";
export type ActionSource = "gap" | "composition" | "evolution" | "emergence";

export interface ProductionGuidance {
  domain: string;
  health: {
    score: number;
    label: HealthLabel;
    summary: string;
  };
  actions: ActionItem[];
  insights: string[];
  next_iteration: string | null;
}

export interface ActionItem {
  priority: ActionPriority;
  title: string;
  reason: string;
  action: {
    type: ActionType;
    payload: Record<string, any>;
  };
  source: ActionSource;
}

// --- 翻译器 ---

export class GuidanceTranslator {
  translate(
    report: ReasoningReport,
    graph: WorldGraph,
    domain: string
  ): ProductionGuidance {
    const actions: ActionItem[] = [];
    const insights: string[] = [];

    // 四个模块分别翻译
    actions.push(...this.translateGaps(report.gaps, graph, domain));
    actions.push(...this.translateComposition(report.composition_candidates, graph, domain));
    actions.push(...this.translateEvolution(report.evolution_candidates, graph));
    this.translateEmergence(report.emergent_skills, domain, actions, insights);

    // 按优先级排序: critical > recommended > optional
    const priorityOrder: Record<ActionPriority, number> = {
      critical: 0,
      recommended: 1,
      optional: 2,
    };
    actions.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

    const health = this.computeHealth(report, actions);
    const next_iteration = this.computeNextIteration(actions, insights);

    return { domain, health, actions, insights, next_iteration };
  }

  // --- Gap → ActionItem ---

  private translateGaps(
    gaps: GapSignal[],
    graph: WorldGraph,
    domain: string
  ): ActionItem[] {
    const items: ActionItem[] = [];

    for (const gap of gaps) {
      const nodeName = this.resolveNodeName(graph, gap.node_id);

      switch (gap.type) {
        case "output_no_consumer": {
          const toNodeId = gap.suggested_targets?.[0] ?? "__TARGET_NODE__";
          items.push({
            priority: "critical",
            title: `给 ${nodeName} 添加数据出口`,
            reason: gap.description,
            action: {
              type: "add_edge",
              payload: {
                edges: [{
                  id: `e_${gap.node_id}_to_${toNodeId}_produces`,
                  from_node_id: gap.node_id!,
                  to_node_id: toNodeId,
                  relation: "produces",
                  domain,
                }],
              },
            },
            source: "gap",
          });
          break;
        }

        case "input_no_producer": {
          // description 格式: Input "X" of flow "Y" has no producer
          const flowId = this.extractFlowId(gap.description);
          const flowName = this.resolveNodeName(graph, flowId);
          const fromNodeId = gap.suggested_targets?.[0] ?? "__SOURCE_NODE__";
          items.push({
            priority: "critical",
            title: `为 ${flowName} 的输入 ${nodeName} 找到数据源`,
            reason: gap.description,
            action: {
              type: "add_edge",
              payload: {
                edges: [{
                  id: `e_${fromNodeId}_to_${gap.node_id}_produces`,
                  from_node_id: fromNodeId,
                  to_node_id: gap.node_id!,
                  relation: "produces",
                  domain,
                }],
              },
            },
            source: "gap",
          });
          break;
        }

        case "isolated_node": {
          items.push({
            priority: "recommended",
            title: `将 ${nodeName} 接入架构`,
            reason: gap.description,
            action: {
              type: "connect",
              payload: {
                node_id: gap.node_id!,
                domain,
              },
            },
            source: "gap",
          });
          break;
        }

        case "domain_blank": {
          // description 格式: Domain "X" has no "Y" nodes
          const missingType = this.extractMissingType(gap.description);
          items.push({
            priority: "recommended",
            title: `补充 ${missingType} 类型节点`,
            reason: gap.description,
            action: {
              type: "add_node",
              payload: {
                nodes: [{
                  type: missingType,
                  domain,
                }],
              },
            },
            source: "gap",
          });
          break;
        }

        case "gap_candidate": {
          const priority: ActionPriority =
            gap.severity === "high" ? "critical" :
            gap.severity === "low" ? "optional" :
            "recommended";
          items.push({
            priority,
            title: `处理标记的缺口：${nodeName}`,
            reason: gap.description,
            action: {
              type: "refactor",
              payload: {
                node_id: gap.node_id!,
                domain,
              },
            },
            source: "gap",
          });
          break;
        }
      }
    }

    return items;
  }

  // --- Composition → ActionItem ---

  private translateComposition(
    candidates: CompositionCandidate[],
    graph: WorldGraph,
    domain: string
  ): ActionItem[] {
    const items: ActionItem[] = [];

    for (const c of candidates) {
      if (c.estimated_value < 0.7) continue;

      const producerName = this.resolveNodeName(graph, c.producer_node_id);
      const consumerName = this.resolveNodeName(graph, c.consumer_node_id);
      const fieldsStr = c.matched_fields.join(", ");

      items.push({
        priority: c.estimated_value >= 0.9 ? "recommended" : "optional",
        title: `连接 ${producerName} → ${consumerName}（${fieldsStr} 匹配）`,
        reason: `${producerName} 的输出与 ${consumerName} 的输入在 ${fieldsStr} 上高度匹配`,
        action: {
          type: "add_edge",
          payload: {
            edges: [{
              id: `e_${c.producer_node_id}_to_${c.consumer_node_id}`,
              from_node_id: c.producer_node_id,
              to_node_id: c.consumer_node_id,
              relation: "produces",
              domain,
            }],
          },
        },
        source: "composition",
      });
    }

    return items;
  }

  // --- Evolution → ActionItem ---

  private translateEvolution(
    candidates: EvolutionCandidate[],
    graph: WorldGraph
  ): ActionItem[] {
    const items: ActionItem[] = [];

    for (const c of candidates) {
      if (c.urgency === "low") continue;

      const nodeName = this.resolveNodeName(graph, c.node_id);

      if (c.urgency === "critical" || c.urgency === "high") {
        items.push({
          priority: "critical",
          title: `${nodeName} 需要升级（使用频繁但质量低/过时）`,
          reason: c.description,
          action: {
            type: "refactor",
            payload: {
              node_id: c.node_id,
              factors: c.factors,
            },
          },
          source: "evolution",
        });
      } else {
        // medium
        items.push({
          priority: "recommended",
          title: `${nodeName} 可以考虑优化`,
          reason: c.description,
          action: {
            type: "refactor",
            payload: {
              node_id: c.node_id,
              factors: c.factors,
            },
          },
          source: "evolution",
        });
      }
    }

    return items;
  }

  // --- Emergence → ActionItem | insight ---

  private translateEmergence(
    skills: EmergentSkillSpec[],
    domain: string,
    actions: ActionItem[],
    insights: string[]
  ): void {
    for (const s of skills) {
      if (s.confidence >= 0.85) {
        actions.push({
          priority: "recommended",
          title: `建议新增：${s.name} — ${s.description}`,
          reason: s.reasoning,
          action: {
            type: "add_node",
            payload: {
              nodes: [{
                type: "structure",
                domain,
                structure_type: "organ_nail_io",
                schema: s.io_signature,
                meta: { name: s.name, description: s.description },
              }],
            },
          },
          source: "emergence",
        });
      } else if (s.confidence >= 0.7) {
        actions.push({
          priority: "optional",
          title: `建议新增：${s.name} — ${s.description}`,
          reason: s.reasoning,
          action: {
            type: "add_node",
            payload: {
              nodes: [{
                type: "structure",
                domain,
                structure_type: "organ_nail_io",
                schema: s.io_signature,
                meta: { name: s.name, description: s.description },
              }],
            },
          },
          source: "emergence",
        });
      } else {
        // confidence < 0.7 → insight only
        insights.push(`${s.name}：${s.description}（置信度 ${Math.round(s.confidence * 100)}%）`);
      }
    }
  }

  // --- Health Score ---

  private computeHealth(
    report: ReasoningReport,
    actions: ActionItem[]
  ): ProductionGuidance["health"] {
    const { completeness_signal, exploration_space, evolution_pressure } =
      report.summary_signals;

    const score = Math.round(
      completeness_signal * 70 +
      (1 - exploration_space) * 20 +
      (1 - evolution_pressure) * 10
    );

    const clampedScore = Math.max(0, Math.min(100, score));

    const label: HealthLabel =
      clampedScore >= 80 ? "健康" :
      clampedScore >= 50 ? "需关注" :
      "有风险";

    const criticalCount = actions.filter((a) => a.priority === "critical").length;
    const recommendedCount = actions.filter((a) => a.priority === "recommended").length;

    const parts: string[] = [];
    if (criticalCount > 0) parts.push(`${criticalCount} 个关键问题需要处理`);
    if (recommendedCount > 0) parts.push(`${recommendedCount} 个建议改进`);
    const summary = parts.length > 0 ? parts.join("，") : "架构状态良好，无待处理事项";

    return { score: clampedScore, label, summary };
  }

  // --- Next Iteration ---

  private computeNextIteration(
    actions: ActionItem[],
    insights: string[]
  ): string | null {
    const critical = actions.filter((a) => a.priority === "critical");
    if (critical.length > 0) {
      return `优先处理 ${critical.length} 个关键问题，然后重新运行推理查看改善`;
    }
    const recommended = actions.filter((a) => a.priority === "recommended");
    if (recommended.length > 0) {
      return `考虑处理 ${recommended.length} 个建议项，可进一步提升架构健康度`;
    }
    if (insights.length > 0) {
      return `关注 ${insights.length} 个观察发现，评估是否需要行动`;
    }
    return null;
  }

  // --- Helpers ---

  private resolveNodeName(graph: WorldGraph, nodeId?: string): string {
    if (!nodeId) return "未知节点";
    const node = graph.getNode(nodeId);
    if (!node) return nodeId;
    // 优先用 meta.name，其次用 id
    return (node.meta?.name as string) || node.id;
  }

  private extractFlowId(description: string): string | undefined {
    // "Input "X" of flow "Y" has no producer"
    const match = description.match(/flow "([^"]+)"/);
    return match?.[1];
  }

  private extractMissingType(description: string): string {
    // 'Domain "X" has no "Y" nodes'
    const match = description.match(/no "([^"]+)" nodes/);
    return match?.[1] ?? "unknown";
  }
}
