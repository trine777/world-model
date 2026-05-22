import type { BehaviorRecord, BehaviorType, ExecutionEvent } from "./types.js";
import { CLanguageGenerator } from "../clanguage/generator.js";

const cGen = new CLanguageGenerator();

/** 给 BehaviorRecord 自动填 c_expression（能力 #3） */
function withCExpression(record: BehaviorRecord): BehaviorRecord {
  try {
    return { ...record, c_expression: cGen.fromBehaviorRecord(record) };
  } catch {
    // 生成失败不阻塞主路径
    return record;
  }
}

export type RuleRegistry = Map<string, BehaviorType[]>;

export class BehaviorRuleEngine {
  private readonly registry: RuleRegistry;

  constructor(registry?: RuleRegistry) {
    this.registry = registry ?? buildDefaultRuleRegistry();
  }

  route(event: ExecutionEvent): "rule" | "llm" {
    if (this.registry.has(event.type)) return "rule";
    const payload = event.payload as Record<string, unknown> | null;
    if (payload && typeof payload.behavior_hint === "string") return "rule";
    return "llm";
  }

  interpretByRule(event: ExecutionEvent): BehaviorRecord[] {
    const behaviorTypes = this.registry.get(event.type);
    if (!behaviorTypes || behaviorTypes.length === 0) {
      // Fallback: check behavior_hint in payload
      const payload = event.payload as Record<string, unknown> | null;
      const hint = payload?.behavior_hint;
      if (typeof hint === "string" && isValidBehaviorType(hint)) {
        return [withCExpression({
          id: `${event.id}:1`,
          event_id: event.id,
          domain: event.domain,
          behavior_type: hint,
          target_objects: extractTargetObjects(event.payload),
          payload: event.payload,
          interpretation_path: "rule",
          timestamp: event.timestamp,
          // 能力 #2 决策追溯
          reasoning_trace: `payload.behavior_hint="${hint}" 命中规则 fallback（registry 无 event.type 映射）`,
          evidence_refs: [`event:${event.id}`, `hint:${hint}`],
          confidence_breakdown: { rule_fallback: 0.7 },
        })];
      }
      throw new Error(`No rule mapping for event type: ${event.type}`);
    }

    return behaviorTypes.map((behaviorType, idx) => withCExpression({
      id: `${event.id}:${idx + 1}`,
      event_id: event.id,
      domain: event.domain,
      behavior_type: behaviorType,
      target_objects: extractTargetObjects(event.payload),
      payload: event.payload,
      interpretation_path: "rule" as const,
      timestamp: event.timestamp,
      // 能力 #2 决策追溯
      reasoning_trace: `规则匹配：event.type="${event.type}" → behavior_type="${behaviorType}"`,
      evidence_refs: [`event:${event.id}`, `rule:${event.type}->${behaviorType}`],
      confidence_breakdown: { rule_match: 1.0 },
    }));
  }

  getRuleRegistry(): RuleRegistry {
    return new Map(this.registry);
  }

  registerRule(eventType: string, behaviors: BehaviorType[]): void {
    if (!eventType.trim()) {
      throw new Error("eventType is required");
    }
    if (behaviors.length === 0) {
      throw new Error("At least one behavior is required");
    }
    this.registry.set(eventType, [...behaviors]);
  }

  removeRule(eventType: string): void {
    this.registry.delete(eventType);
  }
}

function extractTargetObjects(payload: unknown): string[] {
  if (typeof payload !== "object" || payload === null) return [];
  const target = (payload as Record<string, unknown>).target_objects;
  if (!Array.isArray(target)) return [];
  return target.filter((x): x is string => typeof x === "string");
}

const VALID_BEHAVIOR_TYPES = new Set<string>([
  "interpret", "plan", "generate", "act", "evaluate", "remember"
]);

function isValidBehaviorType(hint: string): hint is BehaviorType {
  return VALID_BEHAVIOR_TYPES.has(hint);
}

function buildDefaultRuleRegistry(): RuleRegistry {
  return new Map<string, BehaviorType[]>([
    ["artifact_created", ["generate"]],
    ["artifact_updated", ["generate"]],
    ["flow_started", ["plan"]],
    ["flow_completed", ["act", "remember"]],
    ["flow_failed", ["act", "evaluate"]],
    ["structure_defined", ["interpret"]],
    ["structure_updated", ["interpret", "remember"]],
    ["evaluation_reported", ["evaluate"]],
    ["context_built", ["interpret"]],
    ["intent_injected", ["remember"]],
    ["escalation_resolved", ["evaluate"]],
    ["business_signal", ["interpret"]]
  ]);
}
