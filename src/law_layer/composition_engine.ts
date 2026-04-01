import {
  IOMatchEngine,
  type IOMatchResult,
  type IOSignature
} from "../shared/io_match_engine.js";
import type { LawCheckResult } from "../runtime/event_loop.js";

export interface AdapterSuggestion {
  from_type: string;
  to_type: string;
  adapter_name: string;
  confidence: number;
  description: string;
  auto_applicable: boolean;
}

export interface AdapterRegistry {
  findAdapter(from: IOSignature, to: IOSignature): AdapterSuggestion | null;
}

export interface FlowStepIO {
  step_id: string;
  input: IOSignature;
  output: IOSignature;
}

export interface CompositionCheckResult extends LawCheckResult {
  warnings: string[];
  matches: Array<{
    from_step: string;
    to_step: string;
    result: IOMatchResult;
  }>;
}

export class CompositionEngine {
  constructor(
    private readonly ioMatch = new IOMatchEngine(),
    private readonly adapters?: AdapterRegistry
  ) {}

  checkAdjacentSteps(steps: FlowStepIO[]): CompositionCheckResult {
    const violations: string[] = [];
    const warnings: string[] = [];
    const matches: CompositionCheckResult["matches"] = [];

    for (let i = 0; i < steps.length - 1; i += 1) {
      const from = steps[i];
      const to = steps[i + 1];
      const result = this.ioMatch.match(from.output, to.input, "strict");
      matches.push({ from_step: from.step_id, to_step: to.step_id, result });

      if (result.compatible) continue;

      const adapter = this.adapters?.findAdapter(from.output, to.input) ?? null;
      if (adapter) {
        warnings.push(
          `[LAW-005] adapter suggested for ${from.step_id} -> ${to.step_id}: ${adapter.adapter_name}`
        );
        continue;
      }

      violations.push(
        `[LAW-005] incompatible IO between ${from.step_id} -> ${to.step_id}; missing=${result.missing_fields.join(",")}`
      );
    }

    return {
      passed: violations.length === 0,
      violations,
      warnings,
      matches
    };
  }
}

