import type { BehaviorRecord, BehaviorType, ExecutionEvent } from "./types.js";
import { LLMService } from "../shared/llm_service.js";

interface LlmBehaviorItem {
  behavior_type: BehaviorType;
  target_objects?: string[];
  payload_summary?: unknown;
  confidence: number;
}

export interface LlmReductionResult {
  records: BehaviorRecord[];
  degraded: boolean;
  unresolved: boolean;
  reason?: string;
}

export class BehaviorLlmReducer {
  constructor(private readonly llm: LLMService) {}

  async reduce(event: ExecutionEvent): Promise<LlmReductionResult> {
    const prompt = buildPrompt(event);
    try {
      const res = await this.llm.complete({
        priority: "behavior",
        prompt,
        timeout_ms: 15000
      });
      const items = parseItems(res.content);
      if (items.length === 0) {
        return {
          records: [degradeToRemember(event)],
          degraded: true,
          unresolved: true,
          reason: "empty_llm_result"
        };
      }

      const lowConfidence = items.some((i) => i.confidence < 0.7);
      if (lowConfidence) {
        return {
          records: [degradeToRemember(event)],
          degraded: true,
          unresolved: true,
          reason: "low_confidence"
        };
      }

      const records = items.map((item, idx) => ({
        id: `${event.id}:llm:${idx + 1}`,
        event_id: event.id,
        domain: event.domain,
        behavior_type: item.behavior_type,
        target_objects: item.target_objects ?? [],
        payload: item.payload_summary ?? event.payload,
        interpretation_path: "llm" as const,
        timestamp: event.timestamp,
        confidence: item.confidence
      }));
      return { records, degraded: false, unresolved: false };
    } catch (error) {
      return {
        records: [degradeToRemember(event)],
        degraded: true,
        unresolved: true,
        reason: `llm_error:${String(error)}`
      };
    }
  }
}

function buildPrompt(event: ExecutionEvent): string {
  return JSON.stringify({
    instruction: "reduce execution event to behavior items",
    event
  });
}

function parseItems(content: string): LlmBehaviorItem[] {
  try {
    const parsed = JSON.parse(content) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isItem);
  } catch {
    return [];
  }
}

function isItem(v: unknown): v is LlmBehaviorItem {
  if (!v || typeof v !== "object") return false;
  const x = v as Record<string, unknown>;
  return (
    typeof x.behavior_type === "string" &&
    typeof x.confidence === "number" &&
    x.confidence >= 0 &&
    x.confidence <= 1
  );
}

function degradeToRemember(event: ExecutionEvent): BehaviorRecord {
  return {
    id: `${event.id}:llm:degraded`,
    event_id: event.id,
    domain: event.domain,
    behavior_type: "remember",
    target_objects: [],
    payload: event.payload,
    interpretation_path: "llm",
    timestamp: event.timestamp,
    confidence: 0,
    degraded: true
  };
}

