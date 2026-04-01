// ============================================================
// Workflow Interpreter — 类型定义
// ============================================================

import type { FlowStep } from "../object_layer/nodes.js";

// Action 执行器接口 — 由外部实现（LLM / command / human / mock）
export interface ActionExecutor {
  execute(stepId: string, action: string, context: WorkflowContext): Promise<ActionResult>;
}

export interface ActionResult {
  status: "pass" | "fail" | "uncertain" | "timeout" | "error";
  output?: Record<string, unknown>;
  error?: string;
}

// 执行上下文 — 累积每个 step 的输出
export interface WorkflowContext {
  inputs: Record<string, unknown>;           // workflow 全局输入
  stepResults: Map<string, StepResult>;      // step_id → result
  variables: Record<string, unknown>;        // 条件表达式可引用的变量
}

export interface StepResult {
  step_id: string;
  status: "pass" | "fail" | "uncertain" | "skipped" | "timeout" | "error" | "max_iterations_exceeded";
  output?: Record<string, unknown>;
  iterations?: number;                       // loop step 的实际迭代次数
  duration_ms: number;
  error?: string;
}

export interface WorkflowExecutionResult {
  flow_id: string;
  status: "completed" | "failed" | "timeout" | "error";
  steps: StepResult[];
  total_duration_ms: number;
  final_output?: Record<string, unknown>;
}
