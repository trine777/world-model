// ============================================================
// LlmActionExecutor: ActionExecutor 实现
// 根据 action 字段路由到不同执行策略（LLM / human / cmd / 降级）
// ============================================================

import type { ActionExecutor, ActionResult, WorkflowContext } from "./workflow_types.js";
import type { LLMService } from "../shared/llm_service.js";
import type { Logger } from "../shared/logger.js";

export interface LlmActionExecutorOptions {
  llmService?: LLMService;
  logger?: Logger;
}

export class LlmActionExecutor implements ActionExecutor {
  private readonly llmService?: LLMService;
  private readonly log?: Logger;

  constructor(opts: LlmActionExecutorOptions = {}) {
    this.llmService = opts.llmService;
    this.log = opts.logger;
  }

  async execute(stepId: string, action: string, context: WorkflowContext): Promise<ActionResult> {
    const t0 = Date.now();
    try {
      // 1. human_interface → 等待人类决策
      if (action === "human_interface") {
        this.log?.debug("action_executor_human", { stepId, action, duration_ms: Date.now() - t0 });
        return { status: "uncertain" };
      }

      // 2. cmd: 前缀 → 命令执行占位
      if (action.startsWith("cmd:")) {
        this.log?.debug("action_executor_cmd", { stepId, action, duration_ms: Date.now() - t0 });
        return { status: "pass", output: { note: "cmd_placeholder", cmd: action.slice(4) } };
      }

      // 3. 有 llmService → 调 LLM
      if (this.llmService) {
        return await this.executeLlm(stepId, action, context, t0);
      }

      // 4. 无 llmService → 降级
      this.log?.debug("action_executor_no_llm", { stepId, action, duration_ms: Date.now() - t0 });
      return { status: "pass", output: { note: "no_llm" } };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.log?.warn("action_executor_error", { stepId, action, error: message, duration_ms: Date.now() - t0 });
      return { status: "error", error: message };
    }
  }

  private async executeLlm(stepId: string, action: string, context: WorkflowContext, t0: number): Promise<ActionResult> {
    const prompt = JSON.stringify({
      instruction: "Execute the following workflow step and return a JSON object with { status, output } where status is 'pass' or 'fail'.",
      stepId,
      action,
      variables: context.variables,
    });

    try {
      const response = await this.llmService!.complete({
        priority: "behavior",
        prompt,
        timeout_ms: 15000,
      });

      const duration_ms = Date.now() - t0;
      this.log?.debug("action_executor_llm_ok", { stepId, action, duration_ms });

      // 尝试解析 LLM 返回的 JSON
      try {
        const parsed = JSON.parse(response.content);
        const status = parsed.status === "fail" ? "fail"
          : parsed.status === "uncertain" ? "uncertain"
          : "pass";
        return {
          status,
          output: parsed.output ?? { raw: response.content },
        };
      } catch {
        // JSON 解析失败 → 降级为 pass
        this.log?.debug("action_executor_llm_parse_fallback", { stepId, action, duration_ms });
        return { status: "pass", output: { raw: response.content } };
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const duration_ms = Date.now() - t0;
      this.log?.warn("action_executor_llm_error", { stepId, action, error: message, duration_ms });
      return { status: "error", error: message };
    }
  }
}
