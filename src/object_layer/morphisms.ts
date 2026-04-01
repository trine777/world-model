// ============================================================
// 对象层：态射组合 API
// 路径范畴 Free(WorldGraph) 的核心操作
// ============================================================

import type { WorldEdge, Morphism, MorphismKind } from "./edges.js";
import { morphismKindOf } from "./edges.js";

/**
 * 为节点创建恒等态射
 *
 * 范畴论：对每个对象 A，存在恒等态射 id_A: A → A
 * 满足 compose(id_A, f) = f 且 compose(f, id_A) = f
 */
export function identity(nodeId: string, domain: string): Morphism {
    return {
        source: nodeId,
        target: nodeId,
        kind: "identity",
        edges: [],
        domain,
        isIdentity: true,
    };
}

/**
 * 将一条 WorldEdge 包装为单步态射
 */
export function fromEdge(edge: WorldEdge): Morphism {
    return {
        source: edge.from_node_id,
        target: edge.to_node_id,
        kind: morphismKindOf(edge.relation),
        edges: [edge.id],
        domain: edge.domain,
        isIdentity: false,
    };
}

/**
 * 检查两个态射是否可组合
 *
 * 范畴论：f: A → B 和 g: B → C 可组合当且仅当 f.target === g.source
 */
export function isComposable(f: Morphism, g: Morphism): boolean {
    return f.target === g.source && f.domain === g.domain;
}

/**
 * 组合两个态射
 *
 * 范畴论：给定 f: A → B 和 g: B → C，返回 g ∘ f: A → C
 * 恒等律：compose(id_A, f) = f，compose(f, id_B) = f
 *
 * @param f 第一个态射 (先执行)
 * @param g 第二个态射 (后执行)
 * @returns 组合态射 A → C
 * @throws 若 f.target !== g.source
 */
export function compose(f: Morphism, g: Morphism): Morphism {
    if (!isComposable(f, g)) {
        throw new Error(
            `Cannot compose: f.target="${f.target}" !== g.source="${g.source}" (or domain mismatch)`
        );
    }

    // 恒等律：compose(id, f) = f
    if (f.isIdentity) return g;
    // 恒等律：compose(f, id) = f
    if (g.isIdentity) return f;

    return {
        source: f.source,
        target: g.target,
        kind: resolveKind(f.kind, g.kind),
        edges: [...f.edges, ...g.edges],
        domain: f.domain,
        isIdentity: false,
    };
}

/**
 * 组合一条态射链
 *
 * 范畴论：结合律保证了 composePath([f, g, h]) 的结果
 * 与 compose(compose(f, g), h) 和 compose(f, compose(g, h)) 一致。
 *
 * @param morphisms 有序态射列表 [f: A→B, g: B→C, h: C→D, ...]
 * @returns 组合态射 A → D
 * @throws 若链为空或任意相邻对不可组合
 */
export function composePath(morphisms: Morphism[]): Morphism {
    if (morphisms.length === 0) {
        throw new Error("Cannot compose empty morphism list");
    }

    return morphisms.reduce((acc, m) => compose(acc, m));
}

/**
 * 判断两个态射是否在路径层面语义等价
 *
 * 两个态射等价当且仅当：source、target、edges 序列完全一致
 * （或两者都是同一节点上的 identity）
 */
export function morphismEquals(f: Morphism, g: Morphism): boolean {
    if (f.source !== g.source || f.target !== g.target) return false;
    if (f.isIdentity && g.isIdentity) return true;
    if (f.edges.length !== g.edges.length) return false;
    return f.edges.every((id, i) => id === g.edges[i]);
}

// ── 内部辅助 ──

/**
 * 组合两个 MorphismKind
 *
 * 规则：若两者相同则保留；
 * 若含 identity 则取另一方；
 * 否则退化为 structural（最宽泛的语义类）
 */
function resolveKind(a: MorphismKind, b: MorphismKind): MorphismKind {
    if (a === "identity") return b;
    if (b === "identity") return a;
    if (a === b) return a;
    // 异质组合退化为 structural
    return "structural";
}
