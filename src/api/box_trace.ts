// ============================================================
// RSN-020 (R17.2 / L2): 推理过程 → box 程辙
//
// 每次 POST /world/:domain/reasoning/run 落一条 box task：
//   box_task_start  → 开程（拿 token + task item）
//   box_append_event→ 记本次推理的输入/输出摘要
//   box_task_finish → 画 ✓ 游标（不是 freeze，后续事件仍可翻转）
//
// 关键约束：
//   - 失败永不阻断推理（route 侧捕获，进 warnings）
//   - 不缓存 token（box 重启即失效，符合其不变式 #11）
//   - 只记「这次推理发生过 + 产出摘要」，图的 SoR 仍是 wm sqlite
// ============================================================

import { BoxClient } from "../shared/box_client.js";
import { resolveBoxId } from "./box_sink.js";
import type { ReasoningReport } from "../reasoning_layer/types.js";

export interface BoxTraceOptions {
  client?: BoxClient;
  /** 目标 box 的 key（默认 $BOX_TRACE_BOX_KEY 或 ops-wm-traces） */
  boxKey?: string;
  /** false = 跳过（$BOX_TRACE=0 亦关闭） */
  enabled?: boolean;
}

export interface TraceRecord {
  task_id: string;
  token: string;
  /** task item 的可解析引用 */
  content_ref: string;
  events: number;
}

/** 推理报告 → 一行摘要（box 不解释，只存） */
export function summarizeReport(report: ReasoningReport): Record<string, unknown> {
  return {
    gaps: report.gaps.length,
    gaps_by_type: countBy(report.gaps.map((g) => g.type)),
    composition: report.composition_candidates.length,
    evolution: report.evolution_candidates.length,
    emergent: report.emergent_skills.length,
    signals: report.summary_signals,
  };
}

function countBy(values: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of values) out[v] = (out[v] ?? 0) + 1;
  return out;
}

export class BoxTrace {
  private readonly client?: BoxClient;
  private readonly boxKey: string;
  private boxId?: string;

  constructor(options: BoxTraceOptions = {}) {
    const enabled = options.enabled ?? process.env.BOX_TRACE !== "0";
    this.boxKey = options.boxKey ?? process.env.BOX_TRACE_BOX_KEY ?? "ops-wm-traces";
    this.client = enabled ? (options.client ?? new BoxClient()) : undefined;
  }

  get enabled(): boolean {
    return !!this.client;
  }

  /** 落一条推理程辙；box 未启用时返回 undefined */
  async recordReasoning(
    domain: string,
    report: ReasoningReport
  ): Promise<TraceRecord | undefined> {
    if (!this.client) return undefined;
    const boxId = await this.resolveBoxId();

    const started = await this.client.callTool("box_task_start", {
      box_id: boxId,
      intent: `world-model reasoning · ${domain}`,
      goal: [{ kind: "status", value: "✓" }],
      pass_criteria: { kind: "agent_decides", domain },
    });

    const taskId: string | undefined = started?.task?.id;
    const token: string | undefined = started?.token;
    if (!taskId || !token) {
      throw new Error("box_task_start did not return task.id + token");
    }

    const summary = summarizeReport(report);
    await this.client.callTool("box_append_event", {
      item_id: taskId,
      step: {
        op: "reasoning",
        args: { domain, computed_at: report.computed_at },
        result: summary,
      },
    });

    await this.client.callTool("box_task_finish", {
      token,
      status: "✓",
      summary: `gaps=${summary.gaps} emergent=${summary.emergent}`,
    });

    return {
      task_id: taskId,
      token,
      content_ref: `box://${this.boxKey}/${taskId}`,
      events: 1,
    };
  }

  private async resolveBoxId(): Promise<string> {
    if (this.boxId) return this.boxId;
    const id = await resolveBoxId(this.client!, this.boxKey);
    this.boxId = id;
    return id;
  }
}
