import { describe, expect, it } from "vitest";
import { SemanticConsistencyEngine } from "../../src/law_layer/semantic_consistency_engine.js";
import type { AnyWorldNode, ArtifactNode, StructureNode } from "../../src/object_layer/nodes.js";

function node(type: "structure"): StructureNode;
function node(type: "artifact"): ArtifactNode;
function node(type: "structure" | "artifact"): AnyWorldNode {
  const base = {
    id: "n1",
    version: "1.0.0",
    domain: "world-a",
    created_at: Date.now(),
    updated_at: Date.now(),
    meta: {}
  };
  if (type === "structure") {
    return { ...base, type: "structure" as const, structure_type: "schema", schema: {} };
  }
  return { ...base, type: "artifact" as const, artifact_type: "report", content_ref: "memory://n1", eval_metrics: {} };
}

describe("SemanticConsistencyEngine LAW-004", () => {
  it("passes when id and type are unchanged", () => {
    const eng = new SemanticConsistencyEngine();
    const r = eng.checkNodeTypeImmutable(node("structure"), {
      ...node("structure"),
      version: "1.0.1"
    });
    expect(r.passed).toBe(true);
  });

  it("fails when type changes", () => {
    const eng = new SemanticConsistencyEngine();
    const r = eng.checkNodeTypeImmutable(node("structure"), node("artifact"));
    expect(r.passed).toBe(false);
    expect(r.violations[0]).toMatch(/type changed/);
  });
});

