// ============================================================
// Phase 4 Tests: Dual-Run Comparator + RSN-010 LLM Path
// ============================================================

import { describe, it, expect } from "vitest";
import { BehaviorRuleEngine } from "../../src/behavior_layer/rule_engine.js";
import { BehaviorLlmReducer } from "../../src/behavior_layer/llm_reducer.js";
import { DualRunComparator } from "../../src/behavior_layer/dual_run.js";
import { EmergenceSuggestion } from "../../src/reasoning_layer/emergence_suggestion.js";
import type { WorldSummaryForLLM } from "../../src/reasoning_layer/emergence_suggestion.js";
import type { ExecutionEvent } from "../../src/behavior_layer/types.js";
import { LLMService, MockLlmClient } from "../../src/shared/llm_service.js";

function makeEvent(type: string, id: string): ExecutionEvent {
  return {
    id, domain: "world-a", type,
    source: { kind: "agent", id: "a-1" },
    payload: { target_objects: ["n1"] },
    timestamp: Date.now(),
  };
}

// --- Dual-Run Comparator Tests ---

describe("DualRunComparator (BHV-007 dual-run)", () => {
  it("records match when LLM agrees with rule engine", async () => {
    const ruleEngine = new BehaviorRuleEngine();
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify([{ behavior_type: "plan", confidence: 0.95 }])
      )
    );
    const reducer = new BehaviorLlmReducer(llm);
    const comparator = new DualRunComparator(ruleEngine, reducer);

    // flow_started maps to ["plan"] in rule engine
    const record = await comparator.compare(makeEvent("flow_started", "e1"));
    expect(record.match).toBe(true);
    expect(record.mismatch_details).toBeUndefined();
  });

  it("records mismatch when LLM disagrees", async () => {
    const ruleEngine = new BehaviorRuleEngine();
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify([{ behavior_type: "evaluate", confidence: 0.9 }])
      )
    );
    const reducer = new BehaviorLlmReducer(llm);
    const comparator = new DualRunComparator(ruleEngine, reducer);

    // flow_started → rule says "plan", LLM says "evaluate"
    const record = await comparator.compare(makeEvent("flow_started", "e2"));
    expect(record.match).toBe(false);
    expect(record.mismatch_details).toContain("rule=[plan]");
  });

  it("records mismatch when LLM degrades", async () => {
    const ruleEngine = new BehaviorRuleEngine();
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify([{ behavior_type: "plan", confidence: 0.3 }])
      )
    );
    const reducer = new BehaviorLlmReducer(llm);
    const comparator = new DualRunComparator(ruleEngine, reducer);

    const record = await comparator.compare(makeEvent("flow_started", "e3"));
    expect(record.match).toBe(false);
    expect(record.llm_result.degraded).toBe(true);
  });

  it("computes stats correctly", async () => {
    const ruleEngine = new BehaviorRuleEngine();
    const llm = new LLMService(
      new MockLlmClient((req) => {
        const parsed = JSON.parse(req.prompt);
        if (parsed.event.type === "flow_started") {
          return JSON.stringify([{ behavior_type: "plan", confidence: 0.95 }]);
        }
        return JSON.stringify([{ behavior_type: "interpret", confidence: 0.9 }]);
      })
    );
    const reducer = new BehaviorLlmReducer(llm);
    const comparator = new DualRunComparator(ruleEngine, reducer, 10);

    await comparator.compare(makeEvent("flow_started", "s1")); // match
    await comparator.compare(makeEvent("structure_defined", "s2")); // match
    await comparator.compare(makeEvent("flow_started", "s3")); // match

    const stats = comparator.getStats();
    expect(stats.total).toBe(3);
    expect(stats.matches).toBe(3);
    expect(stats.match_rate).toBe(1);
  });

  it("deactivates after maxRecords", async () => {
    const ruleEngine = new BehaviorRuleEngine();
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify([{ behavior_type: "plan", confidence: 0.95 }])
      )
    );
    const reducer = new BehaviorLlmReducer(llm);
    const comparator = new DualRunComparator(ruleEngine, reducer, 2);

    expect(comparator.isActive()).toBe(true);
    await comparator.compare(makeEvent("flow_started", "d1"));
    await comparator.compare(makeEvent("flow_started", "d2"));
    expect(comparator.isActive()).toBe(false);
  });

  it("handles unknown event type gracefully (no rule mapping)", async () => {
    const ruleEngine = new BehaviorRuleEngine();
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify([{ behavior_type: "remember", confidence: 0.8 }])
      )
    );
    const reducer = new BehaviorLlmReducer(llm);
    const comparator = new DualRunComparator(ruleEngine, reducer);

    const record = await comparator.compare(makeEvent("totally_unknown", "u1"));
    // Rule engine has no mapping → empty, LLM returns remember → mismatch
    expect(record.rule_records).toHaveLength(0);
    expect(record.llm_result.records).toHaveLength(1);
    expect(record.match).toBe(false);
  });
});

// --- RSN-010: Emergence Suggestion LLM Path Tests ---

describe("EmergenceSuggestion LLM path (RSN-010)", () => {
  const baseSummary: WorldSummaryForLLM = {
    domain: "test_world",
    node_count: 10,
    node_types: { structure: 5, flow: 3, artifact: 2 },
    edge_count: 8,
    top_gaps: [],
    top_composition_candidates: [],
    top_evolution_candidates: [],
    nodes: [],
  };

  it("parses valid LLM response into specs", async () => {
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify([
          {
            name: "user_analytics",
            description: "Analyze user behavior patterns",
            io_signature: {
              inputs: { user_id: "string", events: "array" },
              outputs: { patterns: "object", score: "number" },
            },
            confidence: 0.85,
            reasoning: "Gap in user behavior analysis",
          },
        ])
      )
    );
    const emergence = new EmergenceSuggestion(llm);
    const specs = await emergence.suggest(baseSummary);

    expect(specs).toHaveLength(1);
    expect(specs[0].name).toBe("user_analytics");
    expect(specs[0].confidence).toBe(0.85);
    expect(specs[0].review_status).toBe("pending");
  });

  it("filters out low confidence specs (< 0.3)", async () => {
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify([
          { name: "good", description: "ok", io_signature: { inputs: { x: "string" }, outputs: { y: "string" } }, confidence: 0.8, reasoning: "r" },
          { name: "bad", description: "low", io_signature: { inputs: { x: "string" }, outputs: { y: "string" } }, confidence: 0.1, reasoning: "r" },
        ])
      )
    );
    const emergence = new EmergenceSuggestion(llm);
    const specs = await emergence.suggest(baseSummary);

    expect(specs).toHaveLength(1);
    expect(specs[0].name).toBe("good");
  });

  it("filters out invalid IO signatures", async () => {
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify([
          { name: "bad_io", description: "d", io_signature: { inputs: { "invalid key!": "string" }, outputs: {} }, confidence: 0.9, reasoning: "r" },
          { name: "good_io", description: "d", io_signature: { inputs: { valid_key: "string" }, outputs: { result: "number" } }, confidence: 0.9, reasoning: "r" },
        ])
      )
    );
    const emergence = new EmergenceSuggestion(llm);
    const specs = await emergence.suggest(baseSummary);

    expect(specs).toHaveLength(1);
    expect(specs[0].name).toBe("good_io");
  });

  it("returns empty on LLM error", async () => {
    const llm = new LLMService(
      new MockLlmClient(() => { throw new Error("LLM down"); })
    );
    const emergence = new EmergenceSuggestion(llm);
    const specs = await emergence.suggest(baseSummary);
    expect(specs).toEqual([]);
  });

  it("returns empty on malformed LLM response", async () => {
    const llm = new LLMService(
      new MockLlmClient(() => "this is not json at all")
    );
    const emergence = new EmergenceSuggestion(llm);
    const specs = await emergence.suggest(baseSummary);
    expect(specs).toEqual([]);
  });

  it("handles nameless spec (filtered by IO validation)", async () => {
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify([
          { name: "", description: "no name", io_signature: { inputs: { x: "string" }, outputs: { y: "string" } }, confidence: 0.9, reasoning: "r" },
        ])
      )
    );
    const emergence = new EmergenceSuggestion(llm);
    const specs = await emergence.suggest(baseSummary);
    expect(specs).toEqual([]);
  });
});
