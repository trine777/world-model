// ============================================================
// 风隐封装层：推理报告 → 生产指令翻译
// 把图谱内部语言翻译成开发者能直接执行的 ActionItem
// 纯函数，不调 LLM，不访问网络
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { AnyWorldNode, SignalNode } from "../object_layer/nodes.js";
import type {
  ReasoningReport,
  GapSignal,
  CompositionCandidate,
  EvolutionCandidate,
  EmergentSkillSpec,
} from "../reasoning_layer/types.js";
import { resolveGapTarget } from "../reasoning_layer/target_resolution.js";

// --- 输出类型 ---

export type HealthLabel = "健康" | "需关注" | "有风险";
export type ActionPriority = "critical" | "recommended" | "optional";
export type ActionType = "add_node" | "add_edge" | "add_flow_step" | "connect" | "refactor" | "review";
export type ActionSource = "gap" | "composition" | "evolution" | "emergence" | "signal";

export interface SignalStats {
  critical: number;
  warn: number;
  info: number;
}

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

    // 业务风险 signal 优先：它们描述的是拓扑看不见的语义缺口
    const signals = graph
      .queryNodes({ type: "signal", domain })
      .filter((n: AnyWorldNode): n is SignalNode => n.type === "signal");
    const signalStats = this.countSignals(signals);

    actions.push(...this.translateSignals(signals, graph, domain));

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

    if (signalStats.critical > 0) {
      insights.push(`${signalStats.critical} 条 critical signal：拓扑健康但业务风险未解决`);
    }
    if (signalStats.warn > 0) {
      insights.push(`${signalStats.warn} 条 warning signal 需要人工确认`);
    }

    const health = this.computeHealth(report, actions, signalStats);
    const next_iteration = this.computeNextIteration(actions, insights);

    return { domain, health, actions, insights, next_iteration };
  }

  // --- Signal → ActionItem（人工复核，不自动改图）---

  private translateSignals(
    signals: SignalNode[],
    graph: WorldGraph,
    domain: string
  ): ActionItem[] {
    return signals.map((signal) => {
      const priority: ActionPriority =
        signal.severity === "critical" ? "critical" :
        signal.severity === "warn" ? "recommended" :
        "optional";
      const subjectNames = signal.subject_node_ids
        .map((id) => this.resolveNodeName(graph, id))
        .filter(Boolean);
      const impact = subjectNames.length > 0 ? `（影响：${subjectNames.join("、")}）` : "";

      return {
        priority,
        title: `处理风险：${signal.name}`,
        reason: `${signal.description}${impact} · signal=${signal.id} · severity=${signal.severity}`,
        action: {
          type: "review" as const,
          payload: {
            signal_id: signal.id,
            severity: signal.severity,
            signal_type: signal.signal_type,
            subject_node_ids: signal.subject_node_ids,
            domain,
          },
        },
        source: "signal" as const,
      };
    });
  }

  private countSignals(signals: SignalNode[]): SignalStats {
    const stats: SignalStats = { critical: 0, warn: 0, info: 0 };
    for (const s of signals) {
      if (s.severity === "critical") stats.critical++;
      else if (s.severity === "warn") stats.warn++;
      else stats.info++;
    }
    return stats;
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
          // RSN-016 (A3): 解析真实目标；解析不出来就降级为 review，
          // 不再伪造一条指向 "__TARGET_NODE__" 的边。
          const resolution = resolveGapTarget(graph, domain, gap);
          if (resolution.target) {
            items.push({
              priority: "critical",
              title: `给 ${nodeName} 添加数据出口`,
              reason: gap.description,
              action: {
                type: "add_edge",
                payload: {
                  edges: [{
                    id: `e_${gap.node_id}_to_${resolution.target}_produces`,
                    from_node_id: gap.node_id!,
                    to_node_id: resolution.target,
                    relation: "produces",
                    domain,
                  }],
                  target_candidates: resolution.candidates,
                },
              },
              source: "gap",
            });
          } else {
            items.push({
              priority: "recommended",
              title: `为 ${nodeName} 指定数据出口`,
              reason: `${gap.description}；图中未能解析出确定的消费者，需人工指定`,
              action: {
                type: "review",
                payload: {
                  gap_type: gap.type,
                  node_id: gap.node_id!,
                  domain,
                  candidates: resolution.candidates,
                },
              },
              source: "gap",
            });
          }
          break;
        }

        case "input_no_producer": {
          // description 格式: Input "X" of flow "Y" has no producer
          const flowId = this.extractFlowId(gap.description);
          const flowName = this.resolveNodeName(graph, flowId);
          const resolution = resolveGapTarget(graph, domain, gap);
          if (resolution.target) {
            items.push({
              priority: "critical",
              title: `为 ${flowName} 的输入 ${nodeName} 找到数据源`,
              reason: gap.description,
              action: {
                type: "add_edge",
                payload: {
                  edges: [{
                    id: `e_${resolution.target}_to_${gap.node_id}_produces`,
                    from_node_id: resolution.target,
                    to_node_id: gap.node_id!,
                    relation: "produces",
                    domain,
                  }],
                  source_candidates: resolution.candidates,
                },
              },
              source: "gap",
            });
          } else {
            items.push({
              priority: "recommended",
              title: `为 ${flowName} 的输入 ${nodeName} 指定数据源`,
              reason: `${gap.description}；图中未能解析出确定的生产者，需人工指定`,
              action: {
                type: "review",
                payload: {
                  gap_type: gap.type,
                  node_id: gap.node_id!,
                  domain,
                  candidates: resolution.candidates,
                },
              },
              source: "gap",
            });
          }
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

    let fallbackCount = 0;
    for (const c of candidates) {
      if (c.estimated_value < 0.5) continue;

      const producerName = this.resolveNodeName(graph, c.producer_node_id);
      const consumerName = this.resolveNodeName(graph, c.consumer_node_id);
      const fieldsStr = c.matched_fields.join(", ");
      const isFallback = c.basis === "stage" || c.basis === "name";
      // 结构兜底只给 top 3，避免无 IO 世界刷屏
      if (isFallback) {
        if (fallbackCount >= 3) continue;
        fallbackCount++;
      }
      const basisLabel =
        c.basis === "stage" ? "阶段顺序推断"
        : c.basis === "name" ? "名称相似推断"
        : `${fieldsStr} 匹配`;
      const reasonText = isFallback
        ? `${producerName} 与 ${consumerName} 之间没有 IO 签名，依据${basisLabel}推测可能存在连接（低置信，需人工确认）`
        : `${producerName} 的输出与 ${consumerName} 的输入在 ${fieldsStr} 上高度匹配`;

      items.push({
        priority: !isFallback && c.estimated_value >= 0.9 ? "recommended" : "optional",
        title: `连接 ${producerName} → ${consumerName}（${basisLabel}）`,
        reason: reasonText,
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
    actions: ActionItem[],
    signalStats: SignalStats = { critical: 0, warn: 0, info: 0 }
  ): ProductionGuidance["health"] {
    const { completeness_signal, exploration_space, evolution_pressure } =
      report.summary_signals;

    const baseScore = Math.round(
      completeness_signal * 70 +
      (1 - exploration_space) * 20 +
      (1 - evolution_pressure) * 10
    );

    // 业务 signal 必须影响健康分：拓扑连接再好，语义风险也不能被 100 分掩盖
    const signalPenalty = Math.min(
      70,
      signalStats.critical * 10 + signalStats.warn * 4 + signalStats.info
    );
    const score = baseScore - signalPenalty;
    const clampedScore = Math.max(0, Math.min(100, score));

    let label: HealthLabel =
      clampedScore >= 80 ? "健康" :
      clampedScore >= 50 ? "需关注" :
      "有风险";

    // 有 critical signal 时，不允许显示“健康”；3 条以上直接判“有风险”
    if (signalStats.critical > 0 && label === "健康") label = "需关注";
    if (signalStats.critical >= 3) label = "有风险";

    // signal 已经单独统计，避免 summary 里重复计数
    const criticalNonSignal = actions.filter(
      (a) => a.priority === "critical" && a.source !== "signal"
    ).length;
    const recommendedNonSignal = actions.filter(
      (a) => a.priority === "recommended" && a.source !== "signal"
    ).length;

    const parts: string[] = [];
    if (signalStats.critical > 0) parts.push(`${signalStats.critical} 条严重业务风险`);
    if (signalStats.warn > 0) parts.push(`${signalStats.warn} 条警告`);
    if (criticalNonSignal > 0) parts.push(`${criticalNonSignal} 个关键架构问题`);
    if (recommendedNonSignal > 0) parts.push(`${recommendedNonSignal} 个建议改进`);
    const summary = parts.length > 0 ? parts.join("；") : "架构状态良好，无待处理事项";

    return { score: clampedScore, label, summary };
  }

  // --- Next Iteration ---

  private computeNextIteration(
    actions: ActionItem[],
    insights: string[]
  ): string | null {
    const criticalSignals = actions.filter(
      (a) => a.source === "signal" && a.priority === "critical"
    );
    if (criticalSignals.length > 0) {
      return `优先处理 ${criticalSignals.length} 条严重业务风险（signal），再重新运行推理查看改善`;
    }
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
