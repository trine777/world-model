// ============================================================
// 对象层：边类型定义
// ============================================================

export type EdgeRelation =
  | "depends_on"
  | "produces"
  | "references"
  | "evolves_from"
  | "evaluated_by"
  | "feedback_to"
  | "cross_ref"
  | "cross_depends"
  | "identity";

export interface WorldEdge {
  id: string;
  from_node_id: string;
  to_node_id: string;
  relation: EdgeRelation;
  domain: string;
  weight?: number;
  meta?: Record<string, any>;
  created_at: number;
}

// 跨世界引用边
export interface CrossWorldEdge {
  id: string;
  from_domain: string;
  from_node_id: string;
  to_domain: string;
  to_node_id: string;
  relation: "cross_ref" | "cross_depends";
  meta?: Record<string, any>;
  created_at: number;
}

// ============================================================
// 范畴论扩展：态射类型体系
// ============================================================

/**
 * MorphismKind — 态射的语义分类
 *
 * 将扁平的 EdgeRelation 映射到六种语义类别：
 * - structural: 结构引用关系 (references)
 * - dependency: 依赖关系 (depends_on, cross_depends)
 * - production: 生产关系 (produces, evaluated_by, feedback_to)
 * - evolution: 演化关系 (evolves_from)
 * - identity: 恒等态射 (identity)
 * - adapter: 适配变换（未来扩展）
 */
export type MorphismKind =
  | "structural"
  | "dependency"
  | "production"
  | "evolution"
  | "identity"
  | "adapter";

const RELATION_TO_KIND: Record<EdgeRelation, MorphismKind> = {
  references: "structural",
  cross_ref: "structural",
  depends_on: "dependency",
  cross_depends: "dependency",
  produces: "production",
  evaluated_by: "production",
  feedback_to: "production",
  evolves_from: "evolution",
  identity: "identity",
};

/**
 * 将 EdgeRelation 映射到 MorphismKind
 */
export function morphismKindOf(relation: EdgeRelation): MorphismKind {
  return RELATION_TO_KIND[relation];
}

/**
 * Morphism — 路径范畴中的态射
 *
 * 可以是单步（对应一条 WorldEdge）或多步（路径组合）。
 * source/target 标识态射的起止节点。
 * kind 反映路径中主导的语义类别。
 */
export interface Morphism {
  /** 态射的源节点 ID */
  source: string;
  /** 态射的目标节点 ID */
  target: string;
  /** 语义类别 */
  kind: MorphismKind;
  /** 该态射包含的有序边 ID 列表；identity 为空数组 */
  edges: string[];
  /** 该态射对应的域 */
  domain: string;
  /** 是否是恒等态射 */
  isIdentity: boolean;
}
