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
        target_objects: Array.isArray(item.target_objects)
          ? item.target_objects.filter((t): t is string => typeof t === "string")
          : [],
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
    instruction: "你是 WindborneOS 世界模型的行为归约器。把 event 归约为 1-N 条行为记录。",
    output_format: {
      type: "array",
      item: {
        behavior_type: ["interpret", "plan", "generate", "act", "evaluate", "remember"],
        target_objects: ["node id"],
        payload_summary: {},
        confidence: "number in [0,1]",
      },
    },
    constraints: [
      "只输出 JSON 数组，不要 Markdown 代码块，不要解释。",
      "无法确定时返回一条 remember，且 confidence < 0.7（表示降级）。",
    ],
    event,
  });
}

const BEHAVIOR_TYPES = new Set<BehaviorType>([
  "interpret", "plan", "generate", "act", "evaluate", "remember",
]);

function extractJson(content: string): unknown {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : trimmed).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    // 容错：模型偶尔在 JSON 前后加一句话，截取第一个 [ ... ] 或 { ... }
    const start = candidate.search(/[[{]/);
    const end = Math.max(candidate.lastIndexOf("]"), candidate.lastIndexOf("}"));
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return undefined;
      }
    }
    return undefined;
  }
}

function parseItems(content: string): LlmBehaviorItem[] {
  const parsed = extractJson(content);
  let candidates: unknown[] = [];

  if (Array.isArray(parsed)) {
    candidates = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) candidates = obj.items;
    else if (Array.isArray(obj.behaviors)) candidates = obj.behaviors;
    else candidates = [parsed];
  }

  return candidates.filter(isItem);
}

function isItem(v: unknown): v is LlmBehaviorItem {
  if (!v || typeof v !== "object") return false;
  const x = v as Record<string, unknown>;
  return (
    typeof x.behavior_type === "string" &&
    BEHAVIOR_TYPES.has(x.behavior_type as BehaviorType) &&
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

