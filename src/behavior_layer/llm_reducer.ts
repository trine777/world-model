import type { BehaviorRecord, BehaviorType, ExecutionEvent } from "./types.js";
import { LLMService } from "../shared/llm_service.js";
import { CLanguageGenerator } from "../clanguage/generator.js";

const cGen = new CLanguageGenerator();

function withCExpression(record: BehaviorRecord): BehaviorRecord {
  try {
    return { ...record, c_expression: cGen.fromBehaviorRecord(record) };
  } catch {
    return record;
  }
}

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
          records: [degradeToRemember(event, "empty_llm_result")],
          degraded: true,
          unresolved: true,
          reason: "empty_llm_result"
        };
      }

      const lowConfidence = items.some((i) => i.confidence < 0.7);
      if (lowConfidence) {
        const minConf = Math.min(...items.map((i) => i.confidence));
        return {
          records: [degradeToRemember(event, `low_confidence(min=${minConf})`)],
          degraded: true,
          unresolved: true,
          reason: "low_confidence"
        };
      }

      const records = items.map((item, idx) => withCExpression({
        id: `${event.id}:llm:${idx + 1}`,
        event_id: event.id,
        domain: event.domain,
        behavior_type: item.behavior_type,
        target_objects: item.target_objects ?? [],
        payload: item.payload_summary ?? event.payload,
        interpretation_path: "llm" as const,
        timestamp: event.timestamp,
        confidence: item.confidence,
        // 能力 #2 决策追溯
        reasoning_trace: `LLM 归约 → behavior_type=${item.behavior_type} (self_reported confidence=${item.confidence})`,
        evidence_refs: [`event:${event.id}`, `llm:${this.llm.constructor.name}`],
        confidence_breakdown: { llm_self_reported: item.confidence },
      }));
      return { records, degraded: false, unresolved: false };
    } catch (error) {
      return {
        records: [degradeToRemember(event, `llm_error:${String(error)}`)],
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

function degradeToRemember(event: ExecutionEvent, reason: string = "unspecified"): BehaviorRecord {
  return withCExpression({
    id: `${event.id}:llm:degraded`,
    event_id: event.id,
    domain: event.domain,
    behavior_type: "remember",
    target_objects: [],
    payload: event.payload,
    interpretation_path: "llm",
    timestamp: event.timestamp,
    confidence: 0,
    degraded: true,
    // 能力 #2 决策追溯：degrade 必须带原因（解决"为什么 confidence=0"）
    reasoning_trace: `LLM 归约降级到 remember · 原因: ${reason}`,
    evidence_refs: [`event:${event.id}`, `degrade_reason:${reason}`],
    confidence_breakdown: { degraded: 0 },
  });
}

