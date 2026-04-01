import type { BehaviorRecord, ExecutionEvent } from "../behavior_layer/types.js";
import type { EventValidationResult } from "./event_gateway.js";

export interface EventLogEntry {
  event: ExecutionEvent;
  received_at: number;
  validation_result: EventValidationResult;
  processing_result?: {
    behavior_record_ids: string[];
    intent_updated: boolean;
    law_violations: string[];
  };
  processing_duration_ms?: number;
}

export class InMemoryEventLog {
  private readonly entries: EventLogEntry[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
  }

  append(entry: EventLogEntry): void {
    this.entries.push(structuredClone(entry));
    // 超出上限时丢弃最旧的条目
    if (this.entries.length > this.maxEntries) {
      this.entries.splice(0, this.entries.length - this.maxEntries);
    }
  }

  list(): EventLogEntry[] {
    return this.entries.map((e) => structuredClone(e));
  }

  appendProcessed(
    event: ExecutionEvent,
    validation_result: EventValidationResult,
    behaviorRecords: BehaviorRecord[],
    intentUpdated: boolean,
    lawViolations: string[],
    durationMs: number
  ): void {
    this.append({
      event,
      received_at: Date.now(),
      validation_result,
      processing_result: {
        behavior_record_ids: behaviorRecords.map((r) => r.id),
        intent_updated: intentUpdated,
        law_violations: lawViolations
      },
      processing_duration_ms: durationMs
    });
  }
}

