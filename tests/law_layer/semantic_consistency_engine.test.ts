import { describe, expect, it } from "vitest";
import { SemanticConsistencyEngine } from "../../src/law_layer/semantic_consistency_engine.js";
import type { AnyWorldNode, ArtifactNode, StructureNode } from "../../src/object_layer/nodes.js";
import { createTestStructureNode, createTestArtifactNode } from "../helpers/test_nodes.js";

function node(type: "structure"): StructureNode;
function node(type: "artifact"): ArtifactNode;
function node(type: "structure" | "artifact"): AnyWorldNode {
  if (type === "structure") {
    return createTestStructureNode({ id: "n1", version: "1.0.0", domain: "world-a", structure_type: "schema" });
  }
  return createTestArtifactNode({ id: "n1", version: "1.0.0", domain: "world-a", artifact_type: "report", content_ref: "memory://n1" });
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

