// ============================================================
// C-Language Generator
// 世界模型 → 澄界语言的生成器
// ============================================================

import type {
  CSymbol,
  CExpression,
  CGraph,
  CGraphNode,
  CGraphEdge,
  CGenerationFactor,
  CDirectiveBase,
  CDirectivePlus,
} from "./types.js";
import type { BehaviorRecord } from "../behavior_layer/types.js";
import type { AnyWorldNode } from "../object_layer/nodes.js";
import type { IntentTensor } from "../intent/types.js";

export class CLanguageGenerator {
  // ── 行为类型 → 动力符号 ──
  private readonly behaviorToFactor: Record<string, CGenerationFactor> = {
    interpret: "⟐", // 解释 = 澈空重置
    generate: "⟡", // 生成 = 成形显现
    act: "≈◇", // 执行 = 流转变形
    evaluate: "⬒·", // 评估 = 深探本质
    plan: "↟", // 规划 = 跃迁突破
    remember: "⊶⊷", // 记忆 = 联网共振
  };

  // ── 节点类型 → 指带符号 ──
  private readonly nodeToDirective: Record<string, CDirectiveBase | CDirectivePlus> = {
    structure: "〔〕", // 结构 = 容器
    flow: "⤳", // 流 = 路径
    artifact: "⚓", // 产物 = 锚定
    intent_snapshot: "〽️", // 意图快照 = 意图
  };

  // ── 从行为记录生成澄界表达式 ──
  fromBehaviorRecord(record: BehaviorRecord): CExpression {
    const symbols: CSymbol[] = [];

    // 1. 行为类型 → 动力符号
    const factor = this.behaviorToFactor[record.behavior_type];
    if (factor) {
      symbols.push(factor);
    }

    // 2. 如果有因果关系，添加因果符号
    if (record.payload && typeof record.payload === "object") {
      const payload = record.payload as Record<string, unknown>;

      if (payload.trigger) {
        symbols.unshift("✦"); // 条件触发
      }

      if (payload.cause_id) {
        symbols.unshift("⥴"); // 因源
      }

      if (payload.effect_id) {
        symbols.push("⥵"); // 果落
      }

      if (payload.loop) {
        symbols.push("⟲"); // 循环
      }

      if (payload.branch) {
        symbols.push("⤱"); // 分支
      }
    }

    // 3. 如果是闭环完成
    if (record.interpretation_path === "rule" && record.behavior_type === "remember") {
      symbols.push("↺"); // 回归闭环
    }

    return {
      symbols,
      structure: "linear",
      metadata: {
        record_id: record.id,
        event_id: record.event_id,
        domain: record.domain,
        timestamp: record.timestamp,
      },
    };
  }

  // ── 从节点生成澄界符号 ──
  fromNode(node: AnyWorldNode): CSymbol {
    return this.nodeToDirective[node.type] || "〔〕";
  }

  // ── 从意图张量生成澄界表达式 ──
  fromIntentTensor(intent: IntentTensor): CExpression {
    const symbols: CSymbol[] = [];

    // 意图起点
    symbols.push("〽️");

    // 根据意图向量的主导维度选择符号
    const dimensions = [
      { key: "stability", value: intent.stability, symbol: "⚓" as CSymbol },
      { key: "exploration", value: intent.exploration, symbol: "≈◇" as CSymbol },
      { key: "completeness", value: intent.completeness, symbol: "↺" as CSymbol },
      { key: "coherence", value: intent.coherence, symbol: "⬒·" as CSymbol },
      { key: "expression", value: intent.expression, symbol: "⟡" as CSymbol },
      { key: "expansion", value: intent.expansion, symbol: "⊶⊷" as CSymbol },
      { key: "importance", value: intent.importance, symbol: "↟" as CSymbol },
    ];

    // 按值排序，取前3个主导维度
    dimensions.sort((a, b) => b.value - a.value);
    const dominant = dimensions.slice(0, 3);

    for (const dim of dominant) {
      if (dim.value > 0.6) {
        symbols.push(dim.symbol);
      }
    }

    // 如果有注入意图，添加牵引符号
    if (intent.source === "injected") {
      symbols.push("↣");
    }

    return {
      symbols,
      structure: "linear",
      metadata: {
        domain: intent.domain,
        source: intent.source,
        confidence: intent.confidence,
        computed_at: intent.computed_at,
      },
    };
  }

  // ── 从工作流生成澄界图 ──
  fromWorkflow(flowNode: AnyWorldNode): CGraph {
    if (flowNode.type !== "flow") {
      throw new Error("Node must be of type 'flow'");
    }

    const flow = flowNode as any;
    const nodes: CGraphNode[] = [];
    const edges: CGraphEdge[] = [];

    // 起点：意图
    nodes.push({
      id: "start",
      symbol: "〽️",
      position: { x: 0, y: 0 },
    });

    // 为每个 step 创建节点
    for (let i = 0; i < flow.steps.length; i++) {
      const step = flow.steps[i];
      const stepId = step.step_id;

      // 根据 step 的特征选择符号
      let symbol: CSymbol = "⤳"; // 默认路径

      if (step.condition) {
        symbol = "✦"; // 条件
      } else if (step.loop) {
        symbol = "⟲"; // 循环
      } else if (step.next_if_pass && step.next_if_fail) {
        symbol = "⤱"; // 分支
      } else if (step.executor) {
        symbol = "≈◇"; // 执行
      }

      nodes.push({
        id: stepId,
        symbol,
        position: { x: i * 100, y: 100 },
        metadata: { step },
      });

      // 连接边
      if (i === 0) {
        edges.push({ from: "start", to: stepId, relation: "sequence" });
      } else {
        edges.push({ from: flow.steps[i - 1].step_id, to: stepId, relation: "sequence" });
      }

      // 分支边
      if (step.next_if_pass) {
        edges.push({ from: stepId, to: step.next_if_pass, relation: "branch" });
      }
      if (step.next_if_fail) {
        edges.push({ from: stepId, to: step.next_if_fail, relation: "branch" });
      }

      // 循环边
      if (step.loop) {
        for (const loopStep of step.loop.actions) {
          edges.push({ from: stepId, to: loopStep, relation: "loop" });
        }
      }
    }

    // 终点：回归
    nodes.push({
      id: "end",
      symbol: "↺",
      position: { x: flow.steps.length * 100, y: 100 },
    });

    if (flow.steps.length > 0) {
      edges.push({
        from: flow.steps[flow.steps.length - 1].step_id,
        to: "end",
        relation: "sequence",
      });
    }

    return {
      nodes,
      edges,
      center: "start",
    };
  }

  // ── 从推理报告生成澄界表达式 ──
  fromReasoningReport(report: {
    gaps: unknown[];
    composition_candidates: unknown[];
    evolution_candidates: unknown[];
    emergent_skills: unknown[];
  }): CExpression {
    const symbols: CSymbol[] = [];

    // 1. 缺口检测 → 澈空
    if (report.gaps.length > 0) {
      symbols.push("⟐");
    }

    // 2. 组合候选 → 联网
    if (report.composition_candidates.length > 0) {
      symbols.push("⊶⊷");
    }

    // 3. 演化候选 → 流转
    if (report.evolution_candidates.length > 0) {
      symbols.push("≈◇");
    }

    // 4. 涌现技能 → 跃迁
    if (report.emergent_skills.length > 0) {
      symbols.push("↟");
      symbols.push("⟡"); // 新形态生成
    }

    // 5. 推理完成 → 深探 + 回归
    symbols.push("⬒·");
    symbols.push("↺");

    return {
      symbols,
      structure: "linear",
      metadata: {
        gap_count: report.gaps.length,
        composition_count: report.composition_candidates.length,
        evolution_count: report.evolution_candidates.length,
        emergence_count: report.emergent_skills.length,
      },
    };
  }

  // ── 生成完整的澄界轨迹（从事件序列）──
  fromEventSequence(records: BehaviorRecord[]): CExpression {
    const symbols: CSymbol[] = [];

    for (const record of records) {
      const expr = this.fromBehaviorRecord(record);
      symbols.push(...expr.symbols);
    }

    // 去重连续相同符号
    const deduplicated: CSymbol[] = [];
    for (let i = 0; i < symbols.length; i++) {
      if (i === 0 || symbols[i] !== symbols[i - 1]) {
        deduplicated.push(symbols[i]);
      }
    }

    return {
      symbols: deduplicated,
      structure: "linear",
      metadata: {
        event_count: records.length,
        domains: [...new Set(records.map((r) => r.domain))],
      },
    };
  }
}
