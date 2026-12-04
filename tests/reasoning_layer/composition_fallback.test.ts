// ============================================================
// RSN-025: 组合推理的结构兜底（无 IO 世界）
// ============================================================

import { describe, it, expect } from "vitest";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { CompositionInference } from "../../src/reasoning_layer/composition_inference.js";
import { GuidanceTranslator } from "../../src/api/guidance.js";
import type { ReasoningReport } from "../../src/reasoning_layer/types.js";
import { createTestStructureNode } from "../helpers/test_nodes.js";

const DOMAIN = "compose_fallback";

function stage(id: string, name: string, order: number) {
  return createTestStructureNode({
    id, domain: DOMAIN, structure_type: "pipeline_stage",
    meta: { stage: name }, schema: { order },
  });
}

function organ(id: string, name: string, stageName: string) {
  return createTestStructureNode({
    id, domain: DOMAIN, structure_type: "organ",
    name, schema: { stage: stageName },
  });
}

describe("composition fallback", () => {
  it("uses stage order when nodes have no IO", () => {
    const g = new WorldGraph();
    g.addNode(stage("stage_1", "requirement", 0));
    g.addNode(stage("stage_2", "design", 1));
    g.addNode(organ("organ_harvester", "需求收割器", "requirement"));
    g.addNode(organ("organ_designer", "方案设计器", "design"));

    const candidates = new CompositionInference().infer(g, DOMAIN);
    const hit = candidates.find(
      (c) => c.producer_node_id === "organ_harvester" && c.consumer_node_id === "organ_designer"
    );
    expect(hit).toBeDefined();
    expect(hit!.basis).toBe("stage");
    expect(hit!.matched_fields).toEqual([]);
  });

  it("falls back to name similarity without stages", () => {
    const g = new WorldGraph();
    g.addNode(createTestStructureNode({
      id: "nail_requirement_harvester", domain: DOMAIN, structure_type: "action_nail",
      name: "requirement_harvester",
    }));
    g.addNode(createTestStructureNode({
      id: "organ_requirement_baseline", domain: DOMAIN, structure_type: "organ",
      name: "requirement_baseline",
    }));

    const candidates = new CompositionInference().infer(g, DOMAIN);
    const hit = candidates.find((c) => c.basis === "name");
    expect(hit).toBeDefined();
  });

  it("keeps IO matches first and marks basis=io", () => {
    const g = new WorldGraph();
    g.addNode(createTestStructureNode({
      id: "p1", domain: DOMAIN, structure_type: "component",
      schema: { outputs: { user_id: "string" } },
    }));
    g.addNode(createTestStructureNode({
      id: "c1", domain: DOMAIN, structure_type: "component",
      schema: { inputs: { user_id: "string" } },
    }));

    const candidates = new CompositionInference().infer(g, DOMAIN);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates[0].basis).toBe("io");
    expect(candidates[0].estimated_value).toBeGreaterThan(0.5);
  });

  it("surfaces fallback candidates in guidance as optional", () => {
    const g = new WorldGraph();
    g.addNode(stage("stage_1", "requirement", 0));
    g.addNode(stage("stage_2", "design", 1));
    g.addNode(organ("organ_harvester", "需求收割器", "requirement"));
    g.addNode(organ("organ_designer", "方案设计器", "design"));

    const candidates = new CompositionInference().infer(g, DOMAIN);
    const report: ReasoningReport = {
      domain: DOMAIN,
      computed_at: Date.now(),
      gaps: [],
      composition_candidates: candidates,
      evolution_candidates: [],
      emergent_skills: [],
      summary_signals: {
        completeness_signal: 1,
        exploration_space: 0,
        expansion_potential: 0,
        evolution_pressure: 0,
      },
    };
    const guidance = new GuidanceTranslator().translate(report, g, DOMAIN);
    const action = guidance.actions.find((a) => a.source === "composition");
    expect(action).toBeDefined();
    expect(action!.priority).toBe("optional");
    expect(action!.title).toContain("阶段顺序推断");
  });
});
