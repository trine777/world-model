import { BehaviorRuleEngine } from "../behavior_layer/rule_engine.js";
import { BehaviorLlmReducer } from "../behavior_layer/llm_reducer.js";
import type { BehaviorRecord, ExecutionEvent } from "../behavior_layer/types.js";
import {
  InMemoryDeadLetterQueue,
  type DeadLetterStage
} from "../event_system/dead_letter_queue.js";
import { EventGateway } from "../event_system/event_gateway.js";
import { InMemoryEventLog } from "../event_system/event_log.js";
import type { LawPreCheckPipeline } from "../law_layer/precheck_pipeline.js";

export interface EventResultCallback {
  onResult(result: EventProcessResult): void | Promise<void>;
}

import type { LawCheckResult } from "../shared/types.js";
export type { LawCheckResult } from "../shared/types.js";

export interface EventLoopHooks {
  preCheck?: (records: BehaviorRecord[]) => Promise<LawCheckResult> | LawCheckResult;
  postCheck?: (records: BehaviorRecord[]) => Promise<LawCheckResult> | LawCheckResult;
  onStateUpdate?: (records: BehaviorRecord[]) => Promise<void> | void;
  applyBehaviorRecord?: (record: BehaviorRecord) => Promise<void> | void;
  rollbackBehaviorRecords?: (records: BehaviorRecord[]) => Promise<void> | void;
  onIntentRecompute?: (event: ExecutionEvent, records: BehaviorRecord[]) => Promise<boolean> | boolean;
}

export interface EventLoopOptions {
  gateway: EventGateway;
  ruleEngine: BehaviorRuleEngine;
  llmReducer?: BehaviorLlmReducer;
  preCheckPipeline?: LawPreCheckPipeline;
  eventLog?: InMemoryEventLog;
  deadLetterQueue?: InMemoryDeadLetterQueue;
  callback?: EventResultCallback;
  hooks?: EventLoopHooks;
}

export interface EventProcessResult {
  event_id: string;
  status: "processed" | "rejected" | "duplicate" | "dead_lettered" | "rolled_back";
  behavior_record_ids: string[];
  law_check_result: {
    passed: boolean;
    violations: string[];
  };
  intent_updated: boolean;
  processing_duration_ms: number;
  route?: "rule" | "llm";
  error?: string;
}

export class EventLoop {
  private readonly eventLog: InMemoryEventLog;
  private readonly deadLetterQueue: InMemoryDeadLetterQueue;

  constructor(private readonly options: EventLoopOptions) {
    this.eventLog = options.eventLog ?? new InMemoryEventLog();
    this.deadLetterQueue = options.deadLetterQueue ?? new InMemoryDeadLetterQueue();
  }

  async process(event: ExecutionEvent): Promise<EventProcessResult> {
    const t0 = Date.now();
    const accepted = await this.options.gateway.accept(event);
    if (!accepted.validation.valid) {
      const status =
        accepted.validation.error?.code === "DUPLICATE_EVENT" ? "duplicate" : "rejected";
      const result: EventProcessResult = {
        event_id: event.id,
        status,
        behavior_record_ids: [],
        law_check_result: { passed: false, violations: [accepted.validation.error?.message ?? ""] },
        intent_updated: false,
        processing_duration_ms: Date.now() - t0,
        error: accepted.validation.error?.code
      };
      this.eventLog.append({
        event,
        received_at: Date.now(),
        validation_result: accepted.validation,
        processing_duration_ms: result.processing_duration_ms
      });
      await this.notify(result);
      return result;
    }

    const route = this.options.ruleEngine.route(event);
    let records: BehaviorRecord[];
    if (route === "llm") {
      if (!this.options.llmReducer) {
        const dl = this.deadLetter(
          event,
          "llm_reduction",
          "LLM_NOT_IMPLEMENTED",
          "LLM path is not wired yet"
        );
        const result: EventProcessResult = {
          event_id: event.id,
          status: "dead_lettered",
          behavior_record_ids: [],
          law_check_result: { passed: false, violations: [dl.failure_reason.message] },
          intent_updated: false,
          processing_duration_ms: Date.now() - t0,
          route,
          error: dl.failure_reason.error_code
        };
        this.eventLog.append({
          event,
          received_at: Date.now(),
          validation_result: accepted.validation,
          processing_result: {
            behavior_record_ids: [],
            intent_updated: false,
            law_violations: [dl.failure_reason.message]
          },
          processing_duration_ms: result.processing_duration_ms
        });
        await this.notify(result);
        return result;
      }

      const reduced = await this.options.llmReducer.reduce(event);
      records = reduced.records;
      if (reduced.unresolved) {
        this.deadLetter(
          event,
          "llm_reduction",
          "LLM_UNRESOLVED",
          reduced.reason ?? "llm unresolved result"
        );
      }
    } else {
      records = this.options.ruleEngine.interpretByRule(event);
    }
    const pre = await this.preCheck(records);
    if (!pre.passed) {
      const dl = this.deadLetter(
        event,
        "pre_check",
        "LAW_PRECHECK_FAILED",
        "Pre-check rejected event",
        pre.violations
      );
      const result: EventProcessResult = {
        event_id: event.id,
        status: "dead_lettered",
        behavior_record_ids: [],
        law_check_result: { passed: false, violations: pre.violations },
        intent_updated: false,
        processing_duration_ms: Date.now() - t0,
        route,
        error: dl.failure_reason.error_code
      };
      await this.notify(result);
      return result;
    }

    try {
      if (this.options.hooks?.applyBehaviorRecord) {
        const applied: BehaviorRecord[] = [];
        for (const record of records) {
          await this.options.hooks.applyBehaviorRecord(record);
          applied.push(record);
        }
      } else {
        await this.options.hooks?.onStateUpdate?.(records);
      }
    } catch (error) {
      await this.options.hooks?.rollbackBehaviorRecords?.(records);
      this.options.gateway.releaseIdempotency(event); // 允许重试
      const dl = this.deadLetter(
        event,
        "transaction_rollback",
        "TRANSACTION_ROLLBACK",
        "Atomic transaction rollback",
        String(error)
      );
      const result: EventProcessResult = {
        event_id: event.id,
        status: "dead_lettered",
        behavior_record_ids: [],
        law_check_result: { passed: false, violations: [dl.failure_reason.message] },
        intent_updated: false,
        processing_duration_ms: Date.now() - t0,
        route,
        error: dl.failure_reason.error_code
      };
      await this.notify(result);
      return result;
    }

    const post = await this.postCheck(records);
    if (!post.passed) {
      await this.options.hooks?.rollbackBehaviorRecords?.(records);
      this.options.gateway.releaseIdempotency(event); // 允许重试
      const dl = this.deadLetter(
        event,
        "post_check",
        "LAW_POSTCHECK_FAILED",
        "Post-check failed after state update",
        post.violations
      );
      const result: EventProcessResult = {
        event_id: event.id,
        status: "rolled_back",
        behavior_record_ids: records.map((r) => r.id),
        law_check_result: { passed: false, violations: post.violations },
        intent_updated: false,
        processing_duration_ms: Date.now() - t0,
        route,
        error: dl.failure_reason.error_code
      };
      this.eventLog.appendProcessed(
        event,
        accepted.validation,
        records,
        false,
        post.violations,
        result.processing_duration_ms
      );
      await this.notify(result);
      return result;
    }

    const intentUpdated = (await this.options.hooks?.onIntentRecompute?.(event, records)) ?? false;

    const result: EventProcessResult = {
      event_id: event.id,
      status: "processed",
      behavior_record_ids: records.map((r) => r.id),
      law_check_result: { passed: true, violations: [] },
      intent_updated: intentUpdated,
      processing_duration_ms: Date.now() - t0,
      route
    };
    this.eventLog.appendProcessed(
      event,
      accepted.validation,
      records,
      intentUpdated,
      [],
      result.processing_duration_ms
    );
    await this.notify(result);
    return result;
  }

  getEventLog(): InMemoryEventLog {
    return this.eventLog;
  }

  getDeadLetterQueue(): InMemoryDeadLetterQueue {
    return this.deadLetterQueue;
  }

  private async preCheck(records: BehaviorRecord[]): Promise<LawCheckResult> {
    if (this.options.hooks?.preCheck) {
      return this.options.hooks.preCheck(records);
    }
    if (this.options.preCheckPipeline) {
      return this.options.preCheckPipeline.run({ records });
    }
    return { passed: true, violations: [] };
  }

  private async postCheck(records: BehaviorRecord[]): Promise<LawCheckResult> {
    return (await this.options.hooks?.postCheck?.(records)) ?? { passed: true, violations: [] };
  }

  private deadLetter(
    event: ExecutionEvent,
    stage: DeadLetterStage,
    errorCode: string,
    message: string,
    details?: unknown
  ) {
    const record = {
      id: `dlq:${event.id}:${Date.now()}`,
      event,
      failure_reason: {
        stage,
        error_code: errorCode,
        message,
        details
      },
      retry_count: 0,
      max_retries: 3,
      status: "pending" as const,
      created_at: Date.now()
    };
    this.deadLetterQueue.enqueue(record);
    return record;
  }

  private async notify(result: EventProcessResult): Promise<void> {
    await this.options.callback?.onResult(result);
  }
}
