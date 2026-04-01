import type { ExecutionEvent } from "../behavior_layer/types.js";

export type DeadLetterStage =
  | "llm_reduction"
  | "pre_check"
  | "post_check"
  | "transaction_rollback";

export interface DeadLetterRecord {
  id: string;
  event: ExecutionEvent;
  failure_reason: {
    stage: DeadLetterStage;
    error_code: string;
    message: string;
    details?: unknown;
  };
  retry_count: number;
  max_retries: number;
  next_retry_at?: number;
  status: "pending" | "retrying" | "resolved" | "abandoned";
  created_at: number;
  resolved_at?: number;
}

export class InMemoryDeadLetterQueue {
  private readonly records = new Map<string, DeadLetterRecord>();

  enqueue(record: DeadLetterRecord): void {
    this.records.set(record.id, structuredClone(record));
  }

  get(id: string): DeadLetterRecord | undefined {
    const r = this.records.get(id);
    return r ? structuredClone(r) : undefined;
  }

  list(status?: DeadLetterRecord["status"]): DeadLetterRecord[] {
    const items = [...this.records.values()];
    const filtered = status ? items.filter((r) => r.status === status) : items;
    return filtered.map((r) => structuredClone(r));
  }

  retry(id: string): DeadLetterRecord {
    const record = this.records.get(id);
    if (!record) throw new Error(`Dead letter not found: ${id}`);
    if (record.status === "resolved" || record.status === "abandoned") {
      throw new Error(`Cannot retry ${record.status} record: ${id}`);
    }
    if (record.retry_count >= record.max_retries) {
      throw new Error(`Max retries (${record.max_retries}) exceeded for: ${id}`);
    }
    record.retry_count += 1;
    record.status = "retrying";
    record.next_retry_at = undefined;
    return structuredClone(record);
  }

  resolve(id: string): DeadLetterRecord {
    const record = this.records.get(id);
    if (!record) throw new Error(`Dead letter not found: ${id}`);
    record.status = "resolved";
    record.resolved_at = Date.now();
    return structuredClone(record);
  }

  abandon(id: string): DeadLetterRecord {
    const record = this.records.get(id);
    if (!record) throw new Error(`Dead letter not found: ${id}`);
    record.status = "abandoned";
    record.resolved_at = Date.now();
    return structuredClone(record);
  }
}

