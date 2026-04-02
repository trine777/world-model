import type { ExecutionEvent } from "../behavior_layer/types.js";
import {
  type IdempotencyRecord,
  type IdempotencyStore,
  hashEventPayload
} from "./idempotency_store.js";

export type EventValidationErrorCode =
  | "INVALID_FORMAT"
  | "UNKNOWN_DOMAIN"
  | "DUPLICATE_EVENT";

export interface EventValidationResult {
  valid: boolean;
  error?: {
    code: EventValidationErrorCode;
    message: string;
  };
}

export interface EventGatewayOptions {
  isKnownDomain: (domain: string) => boolean | Promise<boolean>;
  idempotencyStore: IdempotencyStore;
}

export class EventGateway {
  constructor(private readonly options: EventGatewayOptions) {}

  async validate(event: ExecutionEvent): Promise<EventValidationResult> {
    const formatError = validateFormat(event);
    if (formatError) {
      return invalid("INVALID_FORMAT", formatError);
    }

    const knownDomain = await this.options.isKnownDomain(event.domain);
    if (!knownDomain) {
      return invalid("UNKNOWN_DOMAIN", `Unknown domain: ${event.domain}`);
    }

    const hash = hashEventPayload(event);
    if (this.options.idempotencyStore.has(event.id, hash)) {
      return invalid("DUPLICATE_EVENT", `Duplicate event: ${event.id}`);
    }

    return { valid: true };
  }

  async accept(event: ExecutionEvent): Promise<{
    validation: EventValidationResult;
    idempotency?: IdempotencyRecord;
  }> {
    const validation = await this.validate(event);
    if (!validation.valid) {
      return { validation };
    }

    const hash = hashEventPayload(event);
    const record: IdempotencyRecord = {
      event_id: event.id,
      event_hash: hash,
      processed_at: Date.now(),
      behavior_record_ids: []
    };
    this.options.idempotencyStore.save(record);
    return { validation, idempotency: record };
  }

  /**
   * 释放幂等性 key（事件处理失败时调用，允许重试）
   */
  releaseIdempotency(event: ExecutionEvent): void {
    const hash = hashEventPayload(event);
    this.options.idempotencyStore.remove(event.id, hash);
  }
}

function validateFormat(event: ExecutionEvent): string | null {
  if (!event || typeof event !== "object") return "Event must be an object";
  if (!event.id?.trim()) return "Missing id";
  if (!event.domain?.trim()) return "Missing domain";
  if (!event.type?.trim()) return "Missing type";
  if (!event.source || typeof event.source !== "object") return "Missing source";
  if (!event.source.kind) return "Missing source.kind";
  if (!event.source.id) return "Missing source.id";
  if (typeof event.timestamp !== "number" || !Number.isFinite(event.timestamp)) {
    return "Invalid timestamp";
  }
  return null;
}

function invalid(code: EventValidationErrorCode, message: string): EventValidationResult {
  return { valid: false, error: { code, message } };
}

