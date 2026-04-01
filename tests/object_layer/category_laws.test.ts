import { describe, expect, it } from "vitest";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { createTestStructureNode, createTestArtifactNode } from "../helpers/test_nodes.js";
import {
    morphismKindOf,
    type Morphism,
} from "../../src/object_layer/edges.js";
import {
    identity,
    fromEdge,
    compose,
    composePath,
    isComposable,
    morphismEquals,
} from "../../src/object_layer/morphisms.js";
import { IOMatchEngine, type IOSignature } from "../../src/shared/io_match_engine.js";

// ── 辅助 ──

const now = () => Date.now();

function makeGraph3Chain() {
    const g = new WorldGraph();
    g.addNode(createTestStructureNode({ id: "A", domain: "d" }));
    g.addNode(createTestStructureNode({ id: "B", domain: "d" }));
    g.addNode(createTestStructureNode({ id: "C", domain: "d" }));
    g.addNode(createTestStructureNode({ id: "D", domain: "d" }));

    const e1 = { id: "e1", from_node_id: "A", to_node_id: "B", relation: "depends_on" as const, domain: "d", created_at: now() };
    const e2 = { id: "e2", from_node_id: "B", to_node_id: "C", relation: "depends_on" as const, domain: "d", created_at: now() };
    const e3 = { id: "e3", from_node_id: "C", to_node_id: "D", relation: "produces" as const, domain: "d", created_at: now() };
    g.addEdge(e1);
    g.addEdge(e2);
    g.addEdge(e3);

    return { g, e1, e2, e3 };
}

// ============================================================
// 1. 恒等律 (Identity Laws)
// ============================================================

describe("Category Laws: Identity", () => {
    it("compose(id_A, f) = f — left identity", () => {
        const f = fromEdge({
            id: "e1", from_node_id: "A", to_node_id: "B",
            relation: "depends_on", domain: "d", created_at: now()
        });
        const id_A = identity("A", "d");
        const result = compose(id_A, f);
        expect(morphismEquals(result, f)).toBe(true);
    });

    it("compose(f, id_B) = f — right identity", () => {
        const f = fromEdge({
            id: "e1", from_node_id: "A", to_node_id: "B",
            relation: "depends_on", domain: "d", created_at: now()
        });
        const id_B = identity("B", "d");
        const result = compose(f, id_B);
        expect(morphismEquals(result, f)).toBe(true);
    });

    it("identity morphism has correct shape", () => {
        const id = identity("X", "d");
        expect(id.source).toBe("X");
        expect(id.target).toBe("X");
        expect(id.isIdentity).toBe(true);
        expect(id.edges).toEqual([]);
        expect(id.kind).toBe("identity");
    });
});

// ============================================================
// 2. 结合律 (Associativity)
// ============================================================

describe("Category Laws: Associativity", () => {
    it("compose(compose(f, g), h) = compose(f, compose(g, h))", () => {
        const { e1, e2, e3 } = makeGraph3Chain();
        const f = fromEdge(e1); // A → B
        const g = fromEdge(e2); // B → C
        const h = fromEdge(e3); // C → D

        const left = compose(compose(f, g), h);   // (f ∘ g) ∘ h
        const right = compose(f, compose(g, h));   // f ∘ (g ∘ h)

        expect(morphismEquals(left, right)).toBe(true);
        expect(left.source).toBe("A");
        expect(left.target).toBe("D");
        expect(left.edges).toEqual(["e1", "e2", "e3"]);
    });

    it("composePath produces same result as nested compose", () => {
        const { e1, e2, e3 } = makeGraph3Chain();
        const morphisms = [fromEdge(e1), fromEdge(e2), fromEdge(e3)];

        const pathResult = composePath(morphisms);
        const nestedResult = compose(compose(fromEdge(e1), fromEdge(e2)), fromEdge(e3));

        expect(morphismEquals(pathResult, nestedResult)).toBe(true);
    });
});

// ============================================================
// 3. isComposable 正确性
// ============================================================

describe("Category Laws: Composability", () => {
    it("returns true when f.target === g.source", () => {
        const f = fromEdge({
            id: "e1", from_node_id: "A", to_node_id: "B",
            relation: "depends_on", domain: "d", created_at: now()
        });
        const g = fromEdge({
            id: "e2", from_node_id: "B", to_node_id: "C",
            relation: "produces", domain: "d", created_at: now()
        });
        expect(isComposable(f, g)).toBe(true);
    });

    it("returns false when f.target !== g.source", () => {
        const f = fromEdge({
            id: "e1", from_node_id: "A", to_node_id: "B",
            relation: "depends_on", domain: "d", created_at: now()
        });
        const g = fromEdge({
            id: "e2", from_node_id: "X", to_node_id: "C",
            relation: "produces", domain: "d", created_at: now()
        });
        expect(isComposable(f, g)).toBe(false);
    });

    it("returns false when domains mismatch", () => {
        const f = fromEdge({
            id: "e1", from_node_id: "A", to_node_id: "B",
            relation: "depends_on", domain: "d1", created_at: now()
        });
        const g = fromEdge({
            id: "e2", from_node_id: "B", to_node_id: "C",
            relation: "produces", domain: "d2", created_at: now()
        });
        expect(isComposable(f, g)).toBe(false);
    });

    it("compose throws on incompatible morphisms", () => {
        const f = fromEdge({
            id: "e1", from_node_id: "A", to_node_id: "B",
            relation: "depends_on", domain: "d", created_at: now()
        });
        const g = fromEdge({
            id: "e2", from_node_id: "X", to_node_id: "C",
            relation: "produces", domain: "d", created_at: now()
        });
        expect(() => compose(f, g)).toThrow(/Cannot compose/);
    });

    it("composePath throws on empty list", () => {
        expect(() => composePath([])).toThrow(/empty/);
    });
});

// ============================================================
// 4. morphismKindOf 映射
// ============================================================

describe("Category Laws: MorphismKind mapping", () => {
    const expectations: Array<[string, string]> = [
        ["references", "structural"],
        ["cross_ref", "structural"],
        ["depends_on", "dependency"],
        ["cross_depends", "dependency"],
        ["produces", "production"],
        ["evaluated_by", "production"],
        ["feedback_to", "production"],
        ["evolves_from", "evolution"],
        ["identity", "identity"],
    ];

    for (const [relation, expectedKind] of expectations) {
        it(`maps "${relation}" to "${expectedKind}"`, () => {
            expect(morphismKindOf(relation as any)).toBe(expectedKind);
        });
    }
});

// ============================================================
// 5. 路径查找 (Path Finding)
// ============================================================

describe("Category Laws: Path finding", () => {
    it("finds a composable path between connected nodes", () => {
        const { g } = makeGraph3Chain();
        const path = g.findPath("A", "D");
        expect(path).not.toBeNull();
        expect(path!.length).toBe(3);
        expect(path![0].from_node_id).toBe("A");
        expect(path![2].to_node_id).toBe("D");

        // Path should be composable via morphism API
        const morphisms = path!.map(fromEdge);
        const composed = composePath(morphisms);
        expect(composed.source).toBe("A");
        expect(composed.target).toBe("D");
    });

    it("returns empty array for identity path (same node)", () => {
        const { g } = makeGraph3Chain();
        const path = g.findPath("A", "A");
        expect(path).toEqual([]);
    });

    it("returns null for disconnected nodes", () => {
        const g = new WorldGraph();
        g.addNode(createTestStructureNode({ id: "X", domain: "d" }));
        g.addNode(createTestStructureNode({ id: "Y", domain: "d" }));
        const path = g.findPath("X", "Y");
        expect(path).toBeNull();
    });

    it("filters path by relation type", () => {
        const { g } = makeGraph3Chain();
        // Path A→B→C exists via depends_on, but C→D is produces
        const depPath = g.findPath("A", "D", "depends_on");
        expect(depPath).toBeNull(); // can't reach D via depends_on only
    });

    it("getEdgesFrom returns outgoing edges", () => {
        const { g } = makeGraph3Chain();
        const edges = g.getEdgesFrom("A");
        expect(edges).toHaveLength(1);
        expect(edges[0].to_node_id).toBe("B");
    });

    it("getEdgesTo returns incoming edges", () => {
        const { g } = makeGraph3Chain();
        const edges = g.getEdgesTo("B");
        expect(edges).toHaveLength(1);
        expect(edges[0].from_node_id).toBe("A");
    });
});

// ============================================================
// 6. IO 可满足性 — 薄范畴公理
// ============================================================

describe("Category Laws: IO Satisfiability (Thin Category)", () => {
    const engine = new IOMatchEngine();

    const sigA: IOSignature = { fields: { x: "string", y: "number" } };
    const sigB: IOSignature = { fields: { x: "string", y: "number", z: "boolean" } };
    const sigC: IOSignature = { fields: { x: "string", y: "number", z: "boolean", w: "string" } };

    it("reflexivity: any signature satisfies itself", () => {
        expect(engine.satisfies(sigA, sigA)).toBe(true);
        expect(engine.satisfies(sigB, sigB)).toBe(true);
        expect(engine.satisfies(sigC, sigC)).toBe(true);
    });

    it("reflexivity holds for empty signature", () => {
        const empty: IOSignature = { fields: {} };
        expect(engine.satisfies(empty, empty)).toBe(true);
    });

    it("transitivity: if a ⪯ b and b ⪯ c then a ⪯ c", () => {
        // sigC satisfies sigB (has all of B's fields) and sigB satisfies sigA
        expect(engine.isTransitive(sigC, sigB, sigA)).toBe(true);
    });

    it("transitivity: vacuously true when premise not met", () => {
        // sigA does NOT satisfy sigB (missing z), so result is vacuously true
        expect(engine.isTransitive(sigA, sigB, sigC)).toBe(true);
    });

    it("non-satisfiability: subset does not satisfy superset", () => {
        // sigA lacks field z that sigB requires
        expect(engine.satisfies(sigA, sigB)).toBe(false);
    });
});
