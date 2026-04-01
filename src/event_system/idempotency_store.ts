import { createHash } from "node:crypto";
import type { ExecutionEvent } from "../behavior_layer/types.js";

export interface IdempotencyRecord {
  event_id: string;
  event_hash: string;
  processed_at: number;
  behavior_record_ids: string[];
}

export interface IdempotencyStore {
  has(eventId: string, eventHash: string): boolean;
  save(record: IdempotencyRecord): void;
  get(eventId: string, eventHash: string): IdempotencyRecord | undefined;
  remove(eventId: string, eventHash: string): void;
}

export class InMemoryIdempotencyStore implements IdempotencyStore {
  private readonly store = new Map<string, IdempotencyRecord>();

  has(eventId: string, eventHash: string): boolean {
    return this.store.has(keyOf(eventId, eventHash));
  }

  save(record: IdempotencyRecord): void {
    this.store.set(keyOf(record.event_id, record.event_hash), structuredClone(record));
  }

  get(eventId: string, eventHash: string): IdempotencyRecord | undefined {
    const found = this.store.get(keyOf(eventId, eventHash));
    return found ? structuredClone(found) : undefined;
  }

  remove(eventId: string, eventHash: string): void {
    this.store.delete(keyOf(eventId, eventHash));
  }
}

export function hashEventPayload(event: ExecutionEvent): string {
  const canonicalPayload = stableJson(event.payload);
  return createHash("sha256")
    .update(`${event.id}|${event.domain}|${event.type}|${canonicalPayload}`)
    .digest("hex");
}

function keyOf(eventId: string, eventHash: string): string {
  return `${eventId}:${eventHash}`;
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => stableJson(v)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(",")}}`;
}

