// ============================================================
// Workflow Interpreter — 技能流程运行时引擎
// ============================================================
// 读取 FlowNode 的 steps 定义，按语义执行（顺序/条件/循环/并行），
// 产出 WorkflowExecutionResult。Action 通过 ActionExecutor 接口委托。
// ============================================================

import type { FlowNode, FlowStep } from "../object_layer/nodes.js";
import type {
  ActionExecutor,
  ActionResult,
  StepResult,
  WorkflowContext,
  WorkflowExecutionResult,
} from "./workflow_types.js";

export class WorkflowInterpreter {
  constructor(private readonly executor: ActionExecutor) {}

  async execute(
    flow: FlowNode,
    inputs: Record<string, unknown> = {},
  ): Promise<WorkflowExecutionResult> {
    const startTime = Date.now();
    const context: WorkflowContext = {
      inputs,
      stepResults: new Map(),
      variables: { ...inputs },
    };
    const stepTrace: StepResult[] = [];
    const { steps } = flow;

    if (steps.length === 0) {
      return {
        flow_id: flow.id,
        status: "completed",
        steps: [],
        total_duration_ms: Date.now() - startTime,
      };
    }

    // Build step index for O(1) lookup by step_id
    const stepIndex = new Map<string, number>();
    for (let i = 0; i < steps.length; i++) {
      stepIndex.set(steps[i].step_id, i);
    }

    let cursor = 0;
    // Guard against infinite jumps — allow generous but bounded iterations
    const maxTotalSteps = steps.length * 100;
    let totalExecuted = 0;

    while (cursor < steps.length && totalExecuted < maxTotalSteps) {
      const step = steps[cursor];

      // ── Parallel group collection ──
      if (step.execution_mode === "parallel") {
        const group: FlowStep[] = [];
        const groupStart = cursor;
        while (cursor < steps.length && steps[cursor].execution_mode === "parallel") {
          group.push(steps[cursor]);
          cursor++;
        }
        const results = await this.executeParallelGroup(group, context);
        for (const r of results) {
          stepTrace.push(r);
          context.stepResults.set(r.step_id, r);
          if (r.output) {
            context.variables[r.step_id] = r.output;
          }
        }
        // If any parallel step errored/timed out, fail the workflow
        const fatal = results.find((r) => r.status === "error" || r.status === "timeout");
        if (fatal) {
          return this.buildResult(flow.id, fatal.status === "error" ? "error" : "timeout", stepTrace, startTime);
        }
        totalExecuted += group.length;
        continue; // cursor already advanced past the group
      }

      // ── Condition check ──
      if (step.condition && !this.evaluateCondition(step.condition, context)) {
        const skipped: StepResult = {
          step_id: step.step_id,
          status: "skipped",
          duration_ms: 0,
        };
        stepTrace.push(skipped);
        context.stepResults.set(step.step_id, skipped);
        cursor++;
        totalExecuted++;
        continue;
      }

      // ── Loop execution ──
      if (step.loop) {
        const loopResult = await this.executeLoop(step, context);
        stepTrace.push(loopResult);
        context.stepResults.set(loopResult.step_id, loopResult);
        if (loopResult.output) {
          context.variables[loopResult.step_id] = loopResult.output;
        }
        if (loopResult.status === "error") {
          return this.buildResult(flow.id, "error", stepTrace, startTime);
        }
        cursor++;
        totalExecuted++;
        continue;
      }

      // ── Normal step execution ──
      const stepStart = Date.now();
      let actionResult: ActionResult;
      try {
        actionResult = await this.executor.execute(
          step.step_id,
          step.executor ?? step.name,
          context,
        );
      } catch (err) {
        const errorResult: StepResult = {
          step_id: step.step_id,
          status: "error",
          duration_ms: Date.now() - stepStart,
          error: err instanceof Error ? err.message : String(err),
        };
        stepTrace.push(errorResult);
        context.stepResults.set(step.step_id, errorResult);
        return this.buildResult(flow.id, "error", stepTrace, startTime);
      }

      const result: StepResult = {
        step_id: step.step_id,
        status: actionResult.status,
        output: actionResult.output,
        duration_ms: Date.now() - stepStart,
        error: actionResult.error,
      };
      stepTrace.push(result);
      context.stepResults.set(step.step_id, result);
      if (actionResult.output) {
        context.variables[step.step_id] = actionResult.output;
      }

      // ── Fatal statuses ──
      if (actionResult.status === "error") {
        return this.buildResult(flow.id, "error", stepTrace, startTime);
      }
      if (actionResult.status === "timeout") {
        return this.buildResult(flow.id, "timeout", stepTrace, startTime);
      }

      // ── Branch resolution ──
      const nextTarget = this.resolveNextStep(step, actionResult, cursor, steps);
      if (typeof nextTarget === "string") {
        const idx = stepIndex.get(nextTarget);
        if (idx !== undefined) {
          cursor = idx;
          totalExecuted++;
          continue;
        }
        // Unknown target — fall through to sequential
      }
      cursor++;
      totalExecuted++;
    }

    // Determine final status from last step result
    const lastResult = stepTrace[stepTrace.length - 1];
    const failed = lastResult && (lastResult.status === "fail" || lastResult.status === "max_iterations_exceeded");
    return this.buildResult(
      flow.id,
      failed ? "failed" : "completed",
   stepTrace,
      startTime,
    );
  }

  // ── Condition evaluation ──
  // Resolves ${path.to.value} from context variables/inputs/stepResults
  evaluateCondition(expr: string, context: WorkflowContext): boolean {
    const templateMatch = expr.match(/^\$\{(.+)\}$/);
    if (!templateMatch) {
      // Bare truthy check
      return !!expr;
    }
    const path = templateMatch[1].trim();
    const value = this.resolvePath(path, context);
    return !!value;
  }

  // ── Loop execution ──
  async executeLoop(step: FlowStep, context: WorkflowContext): Promise<StepResult> {
    const loop = step.loop!;
    const maxIter = loop.max_iterations;
    const loopStart = Date.now();
    let iterations = 0;

    for (let i = 0; i < maxIter; i++) {
      iterations++;

      // Execute each action in the loop body
      for (const actionId of loop.actions) {
        const actionResult = await this.executor.execute(actionId, actionId, context);
        const actionStepResult: StepResult = {
          step_id: actionId,
          status: actionResult.status,
          output: actionResult.output,
          duration_ms: 0,
          error: actionResult.error,
        };
        context.stepResults.set(actionId, actionStepResult);
        if (actionResult.output) {
          context.variables[actionId] = actionResult.output;
        }

        // If an action errors, abort the loop
        if (actionResult.status === "error") {
          return {
            step_id: step.step_id,
            status: "error",
            iterations,
            duration_ms: Date.now() - loopStart,
            error: actionResult.error,
          };
        }
      }

      // Check exit condition
      if (loop.exit_condition && this.evaluateCondition(loop.exit_condition, context)) {
        return {
          step_id: step.step_id,
          status: "pass",          iterations,
          duration_ms: Date.now() - loopStart,
        };
      }
    }

    // Exhausted max_iterations without exit
    return {
      step_id: step.step_id,
      status: "max_iterations_exceeded",
      iterations,
      duration_ms: Date.now() - loopStart,
    };
  }

  // ── Parallel execution ──
  async executeParallelGroup(steps: FlowStep[], context: WorkflowContext): Promise<StepResult[]> {
    const promises = steps.map(async (step): Promise<StepResult> => {
      // Condition check per parallel step
      if (step.condition && !this.evaluateCondition(step.condition, context)) {  return { step_id: step.step_id, status: "skipped", duration_ms: 0 };
      }
      const stepStart = Date.now();
      try {
        const actionResult = await this.executor.execute(step.step_id, step.executor ?? step.name, context);
        return {
          step_id: step.step_id,
          status: actionResult.status,
          output: actionResult.output,
          duration_ms: Date.now() - stepStart,
          error: actionResult.error,
        };
      } catch (err) {
        return {
          step_id: step.step_id,
          status: "error",
          duration_ms: Date.now() - stepStart,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    });
    return Promise.all(promises);
  }

  // ── Branch resolution ──
  resolveNextStep(
    step: FlowStep,
    result: ActionResult,
    _currentIndex: number,
    _steps: FlowStep[],
  ): string | null {
    if (result.status === "pass" && step.next_if_pass) return step.next_if_pass;
    if (result.status === "fail" && step.next_if_fail) return step.next_if_fail;
    if (result.status === "uncertain" && step.next_if_uncertain) return step.next_if_uncertain;
    return null;
  }

  // ── Path resolution for template expressions ──
  private resolvePath(path: string, context: WorkflowContext): unknown {
    const segments = path.split(".");

    // Try context.variables first (includes step outputs and inputs)
    let current: unknown = context.variables;
    for (const seg of segments) {
      if (current == null || typeof current !== "object") return undefined;
      current = (current as Record<string, unknown>)[seg];
    }
    if (current !== undefined) return current;

    // Try context.inputs
    current = context.inputs;
    for (const seg of segments) {
      if (current == null || typeof current !== "object") return undefined;
      current = (current as Record<string, unknown>)[seg];
    }
    if (current !== undefined) return current;

    // Try stepResults output
    const stepId = segments[0];
    const stepResult = context.stepResults.get(stepId);
    if (stepResult?.output && segments.length > 1) {
      current = stepResult.output;
      for (let i = 1; i < segments.length; i++) {
        if (current == null || typeof current !== "object") return undefined;
        current = (current as Record<string, unknown>)[segments[i]];
      }
      return current;
    }

    return undefined;
  }

  private buildResult(
    flowId: string,
    status: WorkflowExecutionResult["status"],
    steps: StepResult[],
    startTime: number,
  ): WorkflowExecutionResult {
    const lastStep = steps[steps.length - 1];
    return {
      flow_id: flowId,
      status,
      steps,
      total_duration_ms: Date.now() - startTime,
      final_output: lastStep?.output,
    };
  }
}
