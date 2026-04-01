// ============================================================
// BHV-007 Extension: Dual-Run Comparison Framework
// 双跑对比：同时走 Rule + LLM 两条路径，记录对比结果
// 用于前 N 条事件的质量基线建立
// ============================================================

import type { BehaviorRecord, ExecutionEvent } from "./types.js";
import type { BehaviorRuleEngine } from "./rule_engine.js";
import type { BehaviorLlmReducer, LlmReductionResult } from "./llm_reducer.js";

export interface DualRunRecord {
  event_id: string;
  event_type: string;
  timestamp: number;
  rule_records: BehaviorRecord[];
  llm_result: LlmReductionResult;
  match: boolean;
  mismatch_details?: string;
}

export interface DualRunStats {
  total: number;
  matches: number;
  mismatches: number;
  llm_degraded: number;
  match_rate: number;
}

export class DualRunComparator {
  private readonly records: DualRunRecord[] = [];
  private readonly maxRecords: number;

  constructor(
    private readonly ruleEngine: BehaviorRuleEngine,
    private readonly llmReducer: BehaviorLlmReducer,
    maxRecords = 100
  ) {
    this.maxRecords = maxRecords;
  }

  isActive(): boolean {
    return this.records.length < this.maxRecords;
  }

  async compare(event: ExecutionEvent): Promise<DualRunRecord> {
    // Rule path (may throw if no mapping — catch and use empty)
    let ruleRecords: BehaviorRecord[] = [];
    try {
      ruleRecords = this.ruleEngine.interpretByRule(event);
    } catch {
      // No rule mapping for this event type — expected for unknown events
    }

    // LLM path
    const llmResult = await this.llmReducer.reduce(event);

    // Compare behavior types
    const ruleBehaviors = ruleRecords.map((r) => r.behavior_type).sort();
    const llmBehaviors = llmResult.records.map((r) => r.behavior_type).sort();

    const match =
      !llmResult.degraded &&
      ruleBehaviors.length === llmBehaviors.length &&
      ruleBehaviors.every((b, i) => b === llmBehaviors[i]);

    let mismatchDetails: string | undefined;
    if (!match) {
      mismatchDetails = `rule=[${ruleBehaviors}] llm=[${llmBehaviors}] degraded=${llmResult.degraded}`;
    }

    const record: DualRunRecord = {
      event_id: event.id,
      event_type: event.type,
      timestamp: Date.now(),
      rule_records: ruleRecords,
      llm_result: llmResult,
      match,
      mismatch_details: mismatchDetails,
    };

    this.records.push(record);
    return record;
  }

  getStats(): DualRunStats {
    const total = this.records.length;
    const matches = this.records.filter((r) => r.match).length;
    const mismatches = total - matches;
    const llmDegraded = this.records.filter((r) => r.llm_result.degraded).length;
    return {
      total,
      matches,
      mismatches,
      llm_degraded: llmDegraded,
      match_rate: total > 0 ? matches / total : 0,
    };
  }

  getRecords(): readonly DualRunRecord[] {
    return this.records;
  }
}
