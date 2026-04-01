// ============================================================
// C-Language Interpreter
// 澄界语言解释器 - 将符号序列解读为意义与结构
// ============================================================

import type {
  CSymbol,
  CExpression,
  CGraph,
  CInterpretation,
  CGenerationFactor,
  CDirectiveBase,
  CDirectivePlus,
} from "./types.js";

export class CLanguageInterpreter {
  // ── 符号语义映射 ──
  private readonly factorSemantics: Record<CGenerationFactor, string> = {
    "⟐": "澈空 - 清空旧框架、脱离既有模式、净化认知空间",
    "⟡": "成形 - 新形态显现、雏形生成、结构初现",
    "≈◇": "流转 - 流动变形、状态迁移、过渡演化",
    "⬒·": "深探 - 深层结构、本质机制、潜在因子",
    "↟": "跃迁 - 相位突破、维度跨越、质变飞跃",
    "⊶⊷": "联网 - 多点连接、网络共振、系统涌现",
  };

  private readonly directiveSemantics: Record<CDirectiveBase | CDirectivePlus, string> = {
    "〽️": "意图锚定 - 确立方向、设定目标",
    "〔〕": "容器界定 - 范围划分、边界确立",
    "↣": "未来牵引 - 吸引点、目标态",
    "◎": "枢纽转折 - 关键节点、决策点",
    "⚓": "稳定锚定 - 固化、持久化",
    "⤳": "路径导向 - 轨迹、流程",
    "⥴": "因源触发 - 起因、根源",
    "⥵": "果落结点 - 结果、终态",
    "✦": "条件成立 - 触发条件、门槛",
    "⤱": "分支岔路 - 多线程、并行",
    "⟲": "循环迭代 - 自我更新、递归",
    "⋄": "反射映照 - 内外对应、镜像",
    "↺": "回归闭环 - 完成、返回",
  };

  // ── 解读线性表达式 ──
  interpret(expression: CExpression): CInterpretation {
    const { symbols, structure = "linear" } = expression;

    if (structure === "linear") {
      return this.interpretLinear(symbols);
    } else if (structure === "graph") {
      throw new Error("Graph structure interpretation requires CGraph input");
    } else {
      return this.interpretNested(symbols);
    }
  }

  // ── 解读图结构 ──
  interpretGraph(graph: CGraph): CInterpretation {
    const { nodes, edges, center } = graph;

    // 从中心节点开始遍历
    const centerNode = center ? nodes.find((n) => n.id === center) : nodes[0];
    if (!centerNode) {
      throw new Error("No center node found in graph");
    }

    // 构建拓扑路径
    const paths = this.buildGraphPaths(graph, centerNode.id);

    // 解读每条路径
    const pathInterpretations = paths.map((path) => {
      const symbols = path.map((nodeId) => {
        const node = nodes.find((n) => n.id === nodeId);
        return node?.symbol;
      }).filter((s): s is CSymbol => s !== undefined);

      return this.interpretLinear(symbols);
    });

    // 合并解读
    return this.mergeInterpretations(pathInterpretations);
  }

  // ── 线性序列解读 ──
  private interpretLinear(symbols: CSymbol[]): CInterpretation {
    // 1. 结构解读
    const structural = symbols
      .map((s) => {
        const sem = this.factorSemantics[s as CGenerationFactor] || this.directiveSemantics[s as CDirectiveBase | CDirectivePlus];
        return `${s}(${sem})`;
      })
      .join(" → ");

    // 2. 意义生成（动态过程描述）
    const meaning = this.generateMeaning(symbols);

    // 3. 应用解释
    const applied = this.generateApplication(symbols);

    // 4. 世界模型映射
    const worldMapping = this.mapToWorldModel(symbols);

    return {
      structural_reading: structural,
      emergent_meaning: meaning,
      applied_interpretation: applied,
      world_model_mapping: worldMapping,
    };
  }

  // ── 嵌套结构解读 ──
  private interpretNested(symbols: CSymbol[]): CInterpretation {
    // 识别嵌套层级（通过容器符号 〔〕）
    const layers: CSymbol[][] = [];
    let currentLayer: CSymbol[] = [];

    for (const symbol of symbols) {
      if (symbol === "〔〕") {
        if (currentLayer.length > 0) {
          layers.push(currentLayer);
          currentLayer = [];
        }
      } else {
        currentLayer.push(symbol);
      }
    }
    if (currentLayer.length > 0) {
      layers.push(currentLayer);
    }

    // 逐层解读
    const layerInterpretations = layers.map((layer) => this.interpretLinear(layer));

    return this.mergeInterpretations(layerInterpretations);
  }

  // ── 意义生成（核心算法）──
  private generateMeaning(symbols: CSymbol[]): string {
    const parts: string[] = [];

    for (let i = 0; i < symbols.length; i++) {
      const symbol = symbols[i];
      const next = symbols[i + 1];

      if (symbol === "⟐") {
        parts.push("首先脱离既有框架，清空认知空间");
      } else if (symbol === "⟡") {
        parts.push("随后新形态开始显现，雏形逐渐成型");
      } else if (symbol === "≈◇") {
        parts.push("进入流动变形阶段，状态持续迁移");
      } else if (symbol === "⬒·") {
        parts.push("深入探索本质结构，触及深层机制");
      } else if (symbol === "↟") {
        parts.push("发生相位跃迁，实现维度突破");
      } else if (symbol === "⊶⊷") {
        parts.push("建立多点连接，形成网络共振");
      } else if (symbol === "⥴") {
        parts.push("识别因源触发点");
      } else if (symbol === "⥵") {
        parts.push("落实到结果终态");
      } else if (symbol === "✦") {
        parts.push("当条件成立时");
      } else if (symbol === "⤱") {
        parts.push("分支进入多条路径");
      } else if (symbol === "⟲") {
        parts.push("进入循环迭代过程");
      } else if (symbol === "⋄") {
        parts.push("产生内外反射映照");
      } else if (symbol === "↺") {
        parts.push("最终回归闭环完成");
      } else if (symbol === "〽️") {
        parts.push("确立明确意图方向");
      } else if (symbol === "◎") {
        parts.push("到达关键枢纽节点");
      } else if (symbol === "⚓") {
        parts.push("锚定稳定化");
      } else if (symbol === "⤳") {
        parts.push("沿路径导向前进");
      }
    }

    return parts.join("，") + "。";
  }

  // ── 应用解释生成 ──
  private generateApplication(symbols: CSymbol[]): string {
    const hasGeneration = symbols.some((s) => ["⟐", "⟡", "≈◇"].includes(s));
    const hasDepth = symbols.includes("⬒·");
    const hasLeap = symbols.includes("↟");
    const hasLink = symbols.includes("⊶⊷");
    const hasLoop = symbols.includes("⟲");
    const hasBranch = symbols.includes("⤱");

    const applications: string[] = [];

    if (hasGeneration) {
      applications.push("创造性思维过程");
      applications.push("系统重构与演化");
    }

    if (hasDepth) {
      applications.push("深度分析与洞察");
      applications.push("本质探索");
    }

    if (hasLeap) {
      applications.push("突破性创新");
      applications.push("范式转换");
    }

    if (hasLink) {
      applications.push("网络化协同");
      applications.push("系统涌现");
    }

    if (hasLoop) {
      applications.push("迭代优化");
      applications.push("自我进化");
    }

    if (hasBranch) {
      applications.push("并行探索");
      applications.push("多路径决策");
    }

    return `适用场景：${applications.join("、")}`;
  }

  // ── 映射到世界模型 ──
  private mapToWorldModel(symbols: CSymbol[]): CInterpretation["world_model_mapping"] {
    const behaviorTypes: string[] = [];
    const nodeTypes: string[] = [];
    const intentVector: Record<string, number> = {
      stability: 0.5,
      exploration: 0.5,
      completeness: 0.5,
      coherence: 0.5,
      expression: 0.5,
      expansion: 0.5,
      importance: 0.5,
    };

    for (const symbol of symbols) {
      switch (symbol) {
        case "⟐":
          behaviorTypes.push("interpret");
          intentVector.stability -= 0.2;
          intentVector.exploration += 0.1;
          break;
        case "⟡":
          behaviorTypes.push("generate");
          nodeTypes.push("artifact");
          intentVector.expression += 0.2;
          break;
        case "≈◇":
          behaviorTypes.push("act");
          intentVector.exploration += 0.15;
          break;
        case "⬒·":
          behaviorTypes.push("evaluate");
          intentVector.coherence += 0.2;
          break;
        case "↟":
          behaviorTypes.push("plan");
          intentVector.exploration += 0.25;
          intentVector.importance += 0.15;
          break;
        case "⊶⊷":
          behaviorTypes.push("remember");
          nodeTypes.push("structure");
          intentVector.expansion += 0.3;
          break;
        case "⟲":
          nodeTypes.push("flow");
          intentVector.completeness += 0.2;
          break;
      }
    }

    // 归一化 intentVector
    for (const key in intentVector) {
      intentVector[key] = Math.max(0, Math.min(1, intentVector[key]));
    }

    return {
      behavior_types: [...new Set(behaviorTypes)],
      node_types: [...new Set(nodeTypes)],
      intent_vector: intentVector,
    };
  }

  // ── 图路径构建 ──
  private buildGraphPaths(graph: CGraph, startId: string): string[][] {
    const { edges } = graph;
    const paths: string[][] = [];
    const visited = new Set<string>();

    const dfs = (nodeId: string, path: string[]) => {
      if (visited.has(nodeId)) {
        paths.push([...path]);
        return;
      }

      visited.add(nodeId);
      path.push(nodeId);

      const outEdges = edges.filter((e) => e.from === nodeId);
      if (outEdges.length === 0) {
        paths.push([...path]);
      } else {
        for (const edge of outEdges) {
          dfs(edge.to, [...path]);
        }
      }

      visited.delete(nodeId);
    };

    dfs(startId, []);
    return paths;
  }

  // ── 合并多个解读 ──
  private mergeInterpretations(interpretations: CInterpretation[]): CInterpretation {
    if (interpretations.length === 0) {
      throw new Error("No interpretations to merge");
    }

    if (interpretations.length === 1) {
      return interpretations[0];
    }

    const merged: CInterpretation = {
      structural_reading: interpretations.map((i) => i.structural_reading).join(" | "),
      emergent_meaning: interpretations.map((i) => i.emergent_meaning).join(" 同时，"),
      applied_interpretation: interpretations.map((i) => i.applied_interpretation).join("；"),
      world_model_mapping: {
        behavior_types: [...new Set(interpretations.flatMap((i) => i.world_model_mapping?.behavior_types || []))],
        node_types: [...new Set(interpretations.flatMap((i) => i.world_model_mapping?.node_types || []))],
        intent_vector: this.mergeIntentVectors(interpretations.map((i) => i.world_model_mapping?.intent_vector || {})),
      },
    };

    return merged;
  }

  // ── 合并意图向量 ──
  private mergeIntentVectors(vectors: Record<string, number>[]): Record<string, number> {
    const merged: Record<string, number> = {};
    const keys = new Set(vectors.flatMap((v) => Object.keys(v)));

    for (const key of keys) {
      const values = vectors.map((v) => v[key] || 0.5);
      merged[key] = values.reduce((a, b) => a + b, 0) / values.length;
    }

    return merged;
  }
}
