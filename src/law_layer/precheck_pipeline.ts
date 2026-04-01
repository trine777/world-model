import type { BehaviorRecord } from "../behavior_layer/types.js";
import type { LawCheckResult } from "../shared/types.js";

export interface PreCheckContext {
  records: BehaviorRecord[];
}

export type PreCheckRule = (ctx: PreCheckContext) => LawCheckResult | Promise<LawCheckResult>;

export interface PreCheckPipelineOptions {
  stopOnFirstFailure?: boolean;
}

export class LawPreCheckPipeline {
  constructor(
    private readonly rules: PreCheckRule[],
    private readonly options: PreCheckPipelineOptions = {}
  ) {}

  async run(ctx: PreCheckContext): Promise<LawCheckResult> {
    const violations: string[] = [];

    for (const rule of this.rules) {
      const result = await rule(ctx);
      if (!result.passed) {
        violations.push(...result.violations);
        if (this.options.stopOnFirstFailure) {
          return { passed: false, violations };
        }
      }
    }

    return { passed: violations.length === 0, violations };
  }
}

