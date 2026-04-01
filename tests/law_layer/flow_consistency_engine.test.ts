import { describe, expect, it } from "vitest";
import { FlowConsistencyEngine } from "../../src/law_layer/flow_consistency_engine.js";
import type { FlowNode } from "../../src/object_layer/nodes.js";

function makeFlow(steps: FlowNode["steps"]): FlowNode {
  return {
    id: "flow-1",
    type: "flow",
    version: "1.0.0",
    domain: "world-a",
    created_at: Date.now(),
    updated_at: Date.now(),
    meta: {},
    inputs: [],
    outputs: [],
    status: "draft",
    steps
  };
}

describe("FlowConsistencyEngine LAW-003", () => {
  it("passes for DAG flow", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "A", inputs: ["i1"], outputs: ["o1"] },
      { step_id: "s2", name: "B", inputs: ["o1"], outputs: ["o2"] },
      { step_id: "s3", name: "C", inputs: ["o2"], outputs: ["o3"] }
    ]);
    const r = new FlowConsistencyEngine().checkFlowDAG(flow);
    expect(r.passed).toBe(true);
  });

  it("fails for cyclic flow", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "A", inputs: ["o3"], outputs: ["o1"] },
      { step_id: "s2", name: "B", inputs: ["o1"], outputs: ["o2"] },
      { step_id: "s3", name: "C", inputs: ["o2"], outputs: ["o3"] }
    ]);
    const r = new FlowConsistencyEngine().checkFlowDAG(flow);
    expect(r.passed).toBe(false);
    expect(r.violations[0]).toMatch(/cycle/);
  });
});

