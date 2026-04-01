import { describe, expect, it } from "vitest";
import { DependencyEngine } from "../../src/law_layer/dependency_engine.js";

describe("DependencyEngine LAW-006", () => {
  it("passes for acyclic depends_on graph", () => {
    const eng = new DependencyEngine();
    const r = eng.checkDependsOnAcyclic([
      {
        id: "e1",
        from_node_id: "a",
        to_node_id: "b",
        relation: "depends_on",
        domain: "world-a",
        created_at: Date.now()
      },
      {
        id: "e2",
        from_node_id: "b",
        to_node_id: "c",
        relation: "depends_on",
        domain: "world-a",
        created_at: Date.now()
      }
    ]);
    expect(r.passed).toBe(true);
  });

  it("fails for cyclic depends_on graph", () => {
    const eng = new DependencyEngine();
    const r = eng.checkDependsOnAcyclic([
      {
        id: "e1",
        from_node_id: "a",
        to_node_id: "b",
        relation: "depends_on",
        domain: "world-a",
        created_at: Date.now()
      },
      {
        id: "e2",
        from_node_id: "b",
        to_node_id: "a",
        relation: "depends_on",
        domain: "world-a",
        created_at: Date.now()
      }
    ]);
    expect(r.passed).toBe(false);
    expect(r.violations[0]).toMatch(/cycle/);
  });
});

