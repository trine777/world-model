import { describe, it, expect, beforeEach } from "vitest";
import { WorkflowInterpreter } from "../../src/runtime/workflow_interpreter.js";
import type {
  ActionExecutor,
  ActionResult,
  WorkflowContext,
} from "../../src/runtime/workflow_types.js";
import type { FlowNode, FlowStep } from "../../src/object_layer/nodes.js";

// ── Mock ActionExecutor ──
class MockActionExecutor implements ActionExecutor {
  public calls: Array<{ stepId: string; action: string }> = [];
  private responses: Map<
    string,
    ActionResult | ((ctx: WorkflowContext) => ActionResult)
  >;

  constructor(
    responses?: Map<
      string,
      ActionResult | ((ctx: WorkflowContext) => ActionResult)
    >,
  ) {
    this.responses = responses ?? new Map();
  }

  async execute(
    stepId: string,
    action: string,
    context: WorkflowContext,
  ): Promise<ActionResult> {
    this.calls.push({ stepId, action });
    const response = this.responses.get(stepId);
    if (response) {
      return typeof response === "function" ? response(context) : response;
    }
    return { status: "pass" };
  }
}

// ── Helper ──
function makeFlow(id: string, steps: FlowStep[]): FlowNode {
  return {
    id,
    type: "flow",
    version: "1.0.0",
    domain: "test",
    created_at: Date.now(),
    updated_at: Date.now(),
    meta: {},
    inputs: [],
    outputs: [],
    steps,
    status: "active",
  };
}

describe("Phase 8b — Workflow Interpreter", () => {
  let executor: MockActionExecutor;
  let interpreter: WorkflowInterpreter;

  beforeEach(() => {
    executor = new MockActionExecutor();
    interpreter = new WorkflowInterpreter(executor);
  });

  // 1
  it("sequential: executes 3 steps in order", async () => {
    const flow = makeFlow("flow1", [
      { step_id: "s1", name: "Step 1", inputs: [], outputs: [] },
      { step_id: "s2", name: "Step 2", inputs: [], outputs: [] },
      { step_id: "s3", name: "Step 3", inputs: [], outputs: [] },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("completed");
    expect(result.steps).toHaveLength(3);
    expect(result.steps.map((s) => s.step_id)).toEqual(["s1", "s2", "s3"]);
    expect(result.steps.every((s) => s.status === "pass")).toBe(true);
    expect(executor.calls).toHaveLength(3);
    expect(executor.calls[0].stepId).toBe("s1");
    expect(executor.calls[1].stepId).toBe("s2");
    expect(executor.calls[2].stepId).toBe("s3");
  });

  // 2
  it("condition false → step skipped", async () => {
    const flow = makeFlow("flow2", [
      { step_id: "s1", name: "Step 1", inputs: [], outputs: [] },
      {
        step_id: "s2",
        name: "Step 2",
        inputs: [],
        outputs: [],
        condition: "${missing.value}",
      },
      { step_id: "s3", name: "Step 3", inputs: [], outputs: [] },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("completed");
    expect(result.steps).toHaveLength(3);
    const s2 = result.steps.find((s) => s.step_id === "s2");
    expect(s2?.status).toBe("skipped");
    expect(executor.calls.find((c) => c.stepId === "s2")).toBeUndefined();
    expect(executor.calls).toHaveLength(2);
  });

  // 3
  it("condition true → step executes normally", async () => {
    const flow = makeFlow("flow3", [
      {
        step_id: "s1",
        name: "Step 1",
        inputs: [],
        outputs: [],
        condition: "${enabled}",
      },
    ]);

    const result = await interpreter.execute(flow, { enabled: true });

    expect(result.status).toBe("completed");
    expect(result.steps[0].status).toBe("pass");
    expect(executor.calls).toHaveLength(1);
  });

  // 4
  it("next_if_pass → jumps to target step", async () => {
    const flow = makeFlow("flow4", [
      {
        step_id: "s1",
        name: "Step 1",
        inputs: [],
        outputs: [],
        next_if_pass: "s3",
      },
      { step_id: "s2", name: "Step 2", inputs: [], outputs: [] },
      { step_id: "s3", name: "Step 3", inputs: [], outputs: [] },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("completed");
    expect(executor.calls).toHaveLength(2);
    expect(executor.calls[0].stepId).toBe("s1");
    expect(executor.calls[1].stepId).toBe("s3");
    expect(executor.calls.find((c) => c.stepId === "s2")).toBeUndefined();
  });

  // 5
  it("next_if_fail → feedback loop", async () => {
    let s2Count = 0;
    executor = new MockActionExecutor(
      new Map<string, ActionResult | ((ctx: WorkflowContext) => ActionResult)>([
        [
          "s2",
          () => {
            s2Count++;
            return s2Count === 1
              ? { status: "fail" as const }
              : { status: "pass" as const };
          },
        ],
      ]),
    );
    interpreter = new WorkflowInterpreter(executor);

    const flow = makeFlow("flow5", [
      { step_id: "s1", name: "Step 1", inputs: [], outputs: [] },
      {
        step_id: "s2",
        name: "Step 2",
        inputs: [],
        outputs: [],
        next_if_fail: "s1",
      },
      { step_id: "s3", name: "Step 3", inputs: [], outputs: [] },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("completed");
    expect(executor.calls.filter((c) => c.stepId === "s1")).toHaveLength(2);
    expect(executor.calls.filter((c) => c.stepId === "s2")).toHaveLength(2);
    expect(executor.calls.filter((c) => c.stepId === "s3")).toHaveLength(1);
  });

  // 6
  it("next_if_uncertain → jumps to human_review", async () => {
    executor = new MockActionExecutor(
      new Map<string, ActionResult>([
        ["s1", { status: "uncertain" }],
      ]),
    );
    interpreter = new WorkflowInterpreter(executor);

    const flow = makeFlow("flow6", [
      {
        step_id: "s1",
        name: "Step 1",
        inputs: [],
        outputs: [],
        next_if_uncertain: "human_review",
      },
      { step_id: "s2", name: "Step 2", inputs: [], outputs: [] },
      {
        step_id: "human_review",
        name: "Human Review",
        inputs: [],
        outputs: [],
      },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("completed");
    expect(executor.calls).toHaveLength(2);
    expect(executor.calls[0].stepId).toBe("s1");
    expect(executor.calls[1].stepId).toBe("human_review");
    expect(executor.calls.find((c) => c.stepId === "s2")).toBeUndefined();
  });

  // 7
  it("loop: retries then passes via exit_condition", async () => {
    let callCount = 0;
    executor = new MockActionExecutor(
      new Map<string, ActionResult | ((ctx: WorkflowContext) => ActionResult)>([
        [
          "retry_action",
          (ctx: WorkflowContext) => {
            callCount++;
            if (callCount >= 3) {
              ctx.variables["done"] = true;
            }
            return { status: "pass" as const, output: { attempt: callCount } };
          },
        ],
      ]),
    );
    interpreter = new WorkflowInterpreter(executor);

    const flow = makeFlow("flow7", [
      {
        step_id: "loop_step",
        name: "Loop Step",
        inputs: [],
        outputs: [],
        loop: {
          actions: ["retry_action"],
          max_iterations: 5,
          exit_condition: "${done}",
        },
      },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("completed");
    const loopResult = result.steps.find((s) => s.step_id === "loop_step");
    expect(loopResult?.status).toBe("pass");
    expect(loopResult?.iterations).toBe(3);
    expect(callCount).toBe(3);
  });

  // 8
  it("loop: max_iterations exceeded", async () => {
    const flow = makeFlow("flow8", [
      {
        step_id: "loop_step",
        name: "Loop Step",
        inputs: [],
        outputs: [],
        loop: {
          actions: ["retry_action"],
          max_iterations: 2,
          exit_condition: "${never_true}",
        },
      },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("failed");
    const loopResult = result.steps.find((s) => s.step_id === "loop_step");
    expect(loopResult?.status).toBe("max_iterations_exceeded");
    expect(loopResult?.iterations).toBe(2);
    expect(executor.calls).toHaveLength(2);
  });

  // 9
  it("loop: exit_condition satisfied first iteration", async () => {
    const flow = makeFlow("flow9", [
      {
        step_id: "loop_step",
        name: "Loop Step",
        inputs: [],
        outputs: [],
        loop: {
          actions: ["retry_action"],
          max_iterations: 5,
          exit_condition: "${ready}",
        },
      },
    ]);

    const result = await interpreter.execute(flow, { ready: true });

    expect(result.status).toBe("completed");
    const loopResult = result.steps.find((s) => s.step_id === "loop_step");
    expect(loopResult?.status).toBe("pass");
    expect(loopResult?.iterations).toBe(1);
    expect(executor.calls).toHaveLength(1);
  });

  // 10
  it("parallel: concurrent execution", async () => {
    const flow = makeFlow("flow10", [
      {
        step_id: "p1",
        name: "Parallel 1",
        inputs: [],
        outputs: [],
        execution_mode: "parallel",
      },
      {
        step_id: "p2",
        name: "Parallel 2",
        inputs: [],
        outputs: [],
        execution_mode: "parallel",
      },
      { step_id: "s3", name: "Sequential", inputs: [], outputs: [] },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("completed");
    expect(result.steps).toHaveLength(3);
    expect(executor.calls).toHaveLength(3);
    const ids = result.steps.map((s) => s.step_id);
    expect(ids).toContain("p1");
    expect(ids).toContain("p2");
    expect(ids).toContain("s3");
  });

  // 11
  it("action returns error → workflow fails", async () => {
    executor = new MockActionExecutor(
      new Map<string, ActionResult>([
        ["s2", { status: "error", error: "Something went wrong" }],
      ]),
    );
    interpreter = new WorkflowInterpreter(executor);

    const flow = makeFlow("flow11", [
      { step_id: "s1", name: "Step 1", inputs: [], outputs: [] },
      { step_id: "s2", name: "Step 2", inputs: [], outputs: [] },
      { step_id: "s3", name: "Step 3", inputs: [], outputs: [] },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("error");
    expect(executor.calls).toHaveLength(2);
    const s2 = result.steps.find((s) => s.step_id === "s2");
    expect(s2?.status).toBe("error");
    expect(s2?.error).toBe("Something went wrong");
  });

  // 12
  it("action returns timeout → workflow timeout", async () => {
    executor = new MockActionExecutor(
      new Map<string, ActionResult>([
        ["s2", { status: "timeout" }],
      ]),
    );
    interpreter = new WorkflowInterpreter(executor);

    const flow = makeFlow("flow12", [
      { step_id: "s1", name: "Step 1", inputs: [], outputs: [] },
      { step_id: "s2", name: "Step 2", inputs: [], outputs: [] },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("timeout");
    const s2 = result.steps.find((s) => s.step_id === "s2");
    expect(s2?.status).toBe("timeout");
  });

  // 13
  it("end-to-end: requirement_clarifier", async () => {
    let validateCount = 0;
    executor = new MockActionExecutor(
      new Map<string, ActionResult | ((ctx: WorkflowContext) => ActionResult)>([
        [
          "detect",
          { status: "pass", output: { ambiguities: ["unclear spec"] } },
        ],
        [
          "generate",
          { status: "pass", output: { questions: ["Q1", "Q2"] } },
        ],
        ["human", { status: "pass", output: { answers: ["A1", "A2"] } }],
        [
          "validate",
          () => {
            validateCount++;
            return validateCount === 1
              ? { status: "fail" as const }
              : { status: "pass" as const, output: { validated: true } };
          },
        ],
        ["conflict", { status: "pass", output: { resolved: true } }],
      ]),
    );
    interpreter = new WorkflowInterpreter(executor);

    const flow = makeFlow("requirement_clarifier", [
      {
        step_id: "detect",
        name: "Detect Ambiguities",
        inputs: [],
        outputs: ["ambiguities"],
      },
      {
        step_id: "generate",
        name: "Generate Questions",
        inputs: ["ambiguities"],
        outputs: ["questions"],
      },
      {
        step_id: "human",
        name: "Human Input",
        inputs: ["questions"],
        outputs: ["answers"],
      },
      {
        step_id: "validate",
        name: "Validate",
        inputs: ["answers"],
        outputs: ["validated"],
        next_if_pass: "done",
        next_if_fail: "conflict",
      },
      {
        step_id: "conflict",
        name: "Resolve Conflicts",
        inputs: [],
        outputs: [],
        next_if_pass: "validate",
      },
      {
        step_id: "done",
        name: "Done",
        inputs: ["validated"],
        outputs: ["final"],
      },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("completed");
    expect(
      executor.calls.filter((c) => c.stepId === "validate"),
    ).toHaveLength(2);
    expect(
      executor.calls.filter((c) => c.stepId === "conflict"),
    ).toHaveLength(1);
  });

  // 14
  it("end-to-end: requirement_harvester", async () => {
    let assessCount = 0;
    executor = new MockActionExecutor(
      new Map<string, ActionResult | ((ctx: WorkflowContext) => ActionResult)>([
        [
          "harvest",
          { status: "pass", output: { requirements: ["R1", "R2"] } },
        ],
        ["cluster", { status: "pass", output: { clusters: ["C1"] } }],
        ["decompose", { status: "pass", output: { decomposed: true } }],
        [
          "assess",
          () => {
            assessCount++;
            return assessCount === 1
              ? { status: "fail" as const }
              : { status: "pass" as const, output: { quality: "high" } };
          },
        ],
        ["doc", { status: "pass", output: { documented: true } }],
      ]),
    );
    interpreter = new WorkflowInterpreter(executor);

    const flow = makeFlow("requirement_harvester", [
      {
        step_id: "harvest",
        name: "Harvest",
        inputs: [],
        outputs: ["raw_reqs"],
      },
      {
        step_id: "cluster",
        name: "Cluster",
        inputs: ["raw_reqs"],
        outputs: ["clusters"],
      },
      {
        step_id: "decompose",
        name: "Decompose",
        inputs: ["clusters"],
        outputs: ["decomposed"],
      },
      {
        step_id: "assess",
        name: "Assess",
        inputs: ["decomposed"],
        outputs: ["quality"],
        next_if_fail: "cluster",
      },
      {
        step_id: "doc",
        name: "Document",
        inputs: ["quality"],
        outputs: ["final"],
      },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("completed");
    expect(
      executor.calls.filter((c) => c.stepId === "cluster"),
    ).toHaveLength(2);
    expect(
      executor.calls.filter((c) => c.stepId === "assess"),
    ).toHaveLength(2);
    expect(executor.calls.filter((c) => c.stepId === "doc")).toHaveLength(1);
  });

  // 15
  it("empty steps → completed immediately", async () => {
    const flow = makeFlow("flow15", []);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("completed");
    expect(result.steps).toHaveLength(0);
    expect(executor.calls).toHaveLength(0);
  });

  // 16
  it("context accumulation", async () => {
    executor = new MockActionExecutor(
      new Map<string, ActionResult | ((ctx: WorkflowContext) => ActionResult)>([
        ["s1", { status: "pass", output: { data: "from_step_1" } }],
        [
          "s2",
          (ctx: WorkflowContext) => {
            const s1Out = ctx.stepResults.get("s1");
            const data = s1Out?.output;
            return { status: "pass" as const, output: { received: data } };
          },
        ],
      ]),
    );
    interpreter = new WorkflowInterpreter(executor);

    const flow = makeFlow("flow16", [
      { step_id: "s1", name: "Step 1", inputs: [], outputs: ["data"] },
      { step_id: "s2", name: "Step 2", inputs: ["data"], outputs: [] },
    ]);

    const result = await interpreter.execute(flow);

    expect(result.status).toBe("completed");
    expect(executor.calls).toHaveLength(2);
    const s2 = result.steps.find((s) => s.step_id === "s2");
    expect(s2?.output).toEqual({ received: { data: "from_step_1" } });
  });
});
