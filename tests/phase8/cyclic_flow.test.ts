import { describe, expect, it } from "vitest";
import { FlowConsistencyEngine } from "../../src/law_layer/flow_consistency_engine.js";
import { DependencyEngine } from "../../src/law_layer/dependency_engine.js";
import type { FlowNode } from "../../src/object_layer/nodes.js";
import type { WorldEdge } from "../../src/object_layer/edges.js";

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
    steps,
  };
}

describe("Phase 8 — Cyclic Flow Support", () => {
  const engine = new FlowConsistencyEngine();

  // 1. 创建带 next_if_pass/fail 的 FlowNode → 成功
  it("accepts flow with next_if_pass and next_if_fail", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "Generate", inputs: [], outputs: ["o1"] },
      { step_id: "s2", name: "Review", inputs: ["o1"], outputs: ["o2"], next_if_pass: "s3", next_if_fail: "s1" },
      { step_id: "s3", name: "Publish", inputs: ["o2"], outputs: ["o3"] },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(true);
    expect(r.violations).toHaveLength(0);
  });

  // 2. 创建带 loop 的 FlowNode → 成功
  it("accepts flow with loop and max_iterations", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "Init", inputs: [], outputs: ["o1"] },
      {
        step_id: "s2", name: "Iterate", inputs: ["o1"], outputs: ["o2"],
        loop: { actions: ["s1"], max_iterations: 3, exit_condition: "${s2.done}" },
      },
      { step_id: "s3", name: "Finish", inputs: ["o2"], outputs: ["o3"] },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(true);
  });

  // 3. 创建带 condition 的 FlowStep → 成功
  it("accepts flow with condition expression", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "Check", inputs: [], outputs: ["o1"], condition: "${input.needs_review}" },
      { step_id: "s2", name: "Process", inputs: ["o1"], outputs: ["o2"] },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(true);
  });

  // 4. next_if_fail 引用不存在的 step → 法则层拒绝
  it("rejects next_if_fail referencing unknown step", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "A", inputs: [], outputs: ["o1"], next_if_fail: "s_nonexistent" },
      { step_id: "s2", name: "B", inputs: ["o1"], outputs: ["o2"] },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(false);
    expect(r.violations[0]).toMatch(/next_if_fail references unknown step/);
  });

  // 5. loop 没有 max_iterations → 法则层拒绝
  it("rejects loop without valid max_iterations", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "A", inputs: [], outputs: ["o1"] },
      {
        step_id: "s2", name: "B", inputs: ["o1"], outputs: ["o2"],
        loop: { actions: ["s1"], max_iterations: 0 },
      },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(false);
    expect(r.violations.some((v) => v.includes("max_iterations"))).toBe(true);
  });

  // 6. loop.actions 引用不存在的 step → 法则层拒绝
  it("rejects loop referencing unknown step in actions", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "A", inputs: [], outputs: ["o1"] },
      {
        step_id: "s2", name: "B", inputs: ["o1"], outputs: ["o2"],
        loop: { actions: ["s_ghost"], max_iterations: 2 },
      },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(false);
    expect(r.violations.some((v) => v.includes("loop references unknown step"))).toBe(true);
  });

  // 7. 正向边有环 → 法则层拒绝
  it("rejects cycle in forward (data-flow) edges", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "A", inputs: ["o3"], outputs: ["o1"] },
      { step_id: "s2", name: "B", inputs: ["o1"], outputs: ["o2"] },
      { step_id: "s3", name: "C", inputs: ["o2"], outputs: ["o3"] },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(false);
    expect(r.violations.some((v) => v.includes("cycle in forward step graph"))).toBe(true);
  });

  // 8. 反馈边（next_if_fail 回退）形成环 → 法则层允许（有 max_iterations 保护）
  it("allows feedback loop via next_if_fail (backward jump)", () => {
    // s1 → s2 → s3, s3 fails → back to s1 (feedback edge, not forward)
    const flow = makeFlow([
      { step_id: "s1", name: "Generate", inputs: [], outputs: ["o1"] },
      { step_id: "s2", name: "Evaluate", inputs: ["o1"], outputs: ["o2"] },
      { step_id: "s3", name: "Decide", inputs: ["o2"], outputs: ["o3"], next_if_fail: "s1" },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(true);
  });

  // 9. 创建 feedback_to 边 → 成功（DependencyEngine 不拒绝）
  it("feedback_to edge does not trigger depends_on cycle detection", () => {
    const depEngine = new DependencyEngine();
    const edges: WorldEdge[] = [
      { id: "e1", from_node_id: "a", to_node_id: "b", relation: "depends_on", domain: "w", created_at: Date.now() },
      { id: "e2", from_node_id: "b", to_node_id: "a", relation: "feedback_to", domain: "w", created_at: Date.now() },
    ];
    const r = depEngine.checkDependsOnAcyclic(edges);
    expect(r.passed).toBe(true);
  });

  // 10. depends_on 边有环 → 仍然拒绝
  it("still rejects depends_on cycles (unchanged behavior)", () => {
    const depEngine = new DependencyEngine();
    const edges: WorldEdge[] = [
      { id: "e1", from_node_id: "a", to_node_id: "b", relation: "depends_on", domain: "w", created_at: Date.now() },
      { id: "e2", from_node_id: "b", to_node_id: "a", relation: "depends_on", domain: "w", created_at: Date.now() },
    ];
    const r = depEngine.checkDependsOnAcyclic(edges);
    expect(r.passed).toBe(false);
    expect(r.violations[0]).toMatch(/cycle/);
  });

  // 11. 带 execution_mode: "parallel" 的步骤 → 成功
  it("accepts steps with execution_mode parallel", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "A", inputs: [], outputs: ["o1"], execution_mode: "parallel" },
      { step_id: "s2", name: "B", inputs: [], outputs: ["o2"], execution_mode: "parallel" },
      { step_id: "s3", name: "C", inputs: ["o1", "o2"], outputs: ["o3"], execution_mode: "sequential" },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(true);
  });

  // 12. 完整的 requirement_harvester 循环流程 → 端到端验证
  it("end-to-end: requirement_harvester cyclic flow with retry loop", () => {
    const flow = makeFlow([
      { step_id: "harvest", name: "Harvest Requirements", inputs: [], outputs: ["raw_reqs"] },
      { step_id: "analyze", name: "Analyze", inputs: ["raw_reqs"], outputs: ["analysis"] },
      {
        step_id: "review", name: "Quality Review", inputs: ["analysis"], outputs: ["review_result"],
        condition: "${analyze.confidence > 0.7}",
        next_if_pass: "finalize",
        next_if_fail: "harvest",
        next_if_uncertain: "human_review",
      },
      {
        step_id: "refine", name: "Refine Loop", inputs: ["review_result"], outputs: ["refined"],
        loop: { actions: ["harvest", "analyze"], max_iterations: 3, exit_condition: "${review.passed}" },
      },
      { step_id: "human_review", name: "Human Review", inputs: ["analysis"], outputs: ["human_verdict"] },
      { step_id: "finalize", name: "Finalize", inputs: ["review_result"], outputs: ["final_output"] },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(true);
    expect(r.violations).toHaveLength(0);
  });

  // 13. next_if_pass 引用不存在的 step → 拒绝
  it("rejects next_if_pass referencing unknown step", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "A", inputs: [], outputs: ["o1"], next_if_pass: "s_missing" },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(false);
    expect(r.violations[0]).toMatch(/next_if_pass references unknown step/);
  });

  // 14. next_if_uncertain 引用不存在的 step → 拒绝
  it("rejects next_if_uncertain referencing unknown step", () => {
    const flow = makeFlow([
      { step_id: "s1", name: "A", inputs: [], outputs: ["o1"], next_if_uncertain: "s_nope" },
    ]);
    const r = engine.checkFlowDAG(flow);
    expect(r.passed).toBe(false);
    expect(r.violations[0]).toMatch(/next_if_uncertain references unknown step/);
  });
});
