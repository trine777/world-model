// ============================================================
// C-Language (澄界语言) 类型定义
// 高维符号与生成语法的类型系统
// ============================================================

// ── 动力符号（Generation Factors）──
export type CGenerationFactor =
  | "⟐" // 澈 Clear - 清空、脱离旧框架
  | "⟡" // 形 Form - 形成、雏形显现
  | "≈◇" // 流 Flux - 流动、变形、迁移
  | "⬒·" // 深 Depth - 深层结构、本质
  | "↟" // 跃 Leap - 跃迁、突破
  | "⊶⊷"; // 联 Link - 连接、网络化

// ── 基础指带符号（Directive Base）──
export type CDirectiveBase =
  | "〽️" // Intent - 指向、意图确立
  | "〔〕" // Carrier - 范围/容器
  | "↣" // Pull - 牵引、未来吸引点
  | "◎" // Pivot - 枢纽、转折节点
  | "⚓" // Anchor - 锚定、稳定化
  | "⤳"; // Path - 路径、导向

// ── 系统级指带符号（Directive+）──
export type CDirectivePlus =
  | "⥴" // Cause - 因、触发源
  | "⥵" // Effect - 果、结果落点
  | "✦" // Trigger - 条件成立
  | "⤱" // Branch - 分支、岔路
  | "⟲" // Loop - 循环、迭代
  | "⋄" // Mirror - 反射、内外映照
  | "↺"; // Return - 回归、闭环

export type CSymbol = CGenerationFactor | CDirectiveBase | CDirectivePlus;

// ── 澄界表达式（C-Expression）──
export interface CExpression {
  symbols: CSymbol[];
  structure?: "linear" | "graph" | "nested";
  metadata?: Record<string, unknown>;
}

// ── 澄界图结构（C-Graph）──
export interface CGraphNode {
  id: string;
  symbol: CSymbol;
  position?: { x: number; y: number };
  metadata?: Record<string, unknown>;
}

export interface CGraphEdge {
  from: string;
  to: string;
  relation?: "sequence" | "cause" | "branch" | "loop" | "mirror";
}

export interface CGraph {
  nodes: CGraphNode[];
  edges: CGraphEdge[];
  center?: string; // 中心节点 ID
}

// ── 澄界解读结果（C-Interpretation）──
export interface CInterpretation {
  structural_reading: string; // 结构解读
  emergent_meaning: string; // 意义生成
  applied_interpretation: string; // 应用解释
  world_model_mapping?: {
    behavior_types?: string[];
    node_types?: string[];
    flow_structure?: Record<string, unknown>;
    intent_vector?: Record<string, number>;
  };
}

// ── 世界模型 → 澄界语言的映射配置 ──
export interface WorldToCMapping {
  behavior_to_factor: Record<string, CGenerationFactor>;
  structure_to_directive: Record<string, CDirectiveBase | CDirectivePlus>;
  intent_to_symbol: (intent: Record<string, number>) => CSymbol[];
}

// ── 澄界语言 → 世界模型的映射配置 ──
export interface CToWorldMapping {
  factor_to_behavior: Record<CGenerationFactor, string>;
  directive_to_structure: Record<CDirectiveBase | CDirectivePlus, string>;
  expression_to_flow: (expr: CExpression) => Record<string, unknown>;
}
