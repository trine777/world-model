import { describe, expect, it } from "vitest";
import { BehaviorLlmReducer } from "../../src/behavior_layer/llm_reducer.js";
import type { ExecutionEvent } from "../../src/behavior_layer/types.js";
import { LLMService, MockLlmClient } from "../../src/shared/llm_service.js";

function event(): ExecutionEvent {
  return {
    id: "evt-1",
    domain: "world-a",
    type: "custom",
    source: { kind: "agent", id: "a-1" },
    payload: { raw: true },
    timestamp: Date.now()
  };
}

describe("BehaviorLlmReducer BHV-007", () => {
  it("maps valid llm result to behavior records", async () => {
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify([{ behavior_type: "interpret", confidence: 0.9, target_objects: ["n1"] }])
      )
    );
    const reducer = new BehaviorLlmReducer(llm);
    const r = await reducer.reduce(event());
    expect(r.degraded).toBe(false);
    expect(r.records[0].behavior_type).toBe("interpret");
  });

  it("degrades to remember when confidence is low", async () => {
    const llm = new LLMService(
      new MockLlmClient(() => JSON.stringify([{ behavior_type: "act", confidence: 0.2 }]))
    );
    const reducer = new BehaviorLlmReducer(llm);
    const r = await reducer.reduce(event());
    expect(r.degraded).toBe(true);
    expect(r.records[0].behavior_type).toBe("remember");
  });

  it("parses fenced JSON returned by real LLMs", async () => {
    const llm = new LLMService(
      new MockLlmClient(() =>
        "```json\n" +
        JSON.stringify([{ behavior_type: "generate", confidence: 0.92, target_objects: ["a-1"] }]) +
        "\n```"
      )
    );
    const reducer = new BehaviorLlmReducer(llm);
    const r = await reducer.reduce(event());
    expect(r.degraded).toBe(false);
    expect(r.records[0].behavior_type).toBe("generate");
    expect(r.records[0].target_objects).toEqual(["a-1"]);
  });

  it("parses { behaviors: [...] } wrapper", async () => {
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify({
          behaviors: [{ behavior_type: "interpret", confidence: 0.8, target_objects: ["n1"] }],
        })
      )
    );
    const reducer = new BehaviorLlmReducer(llm);
    const r = await reducer.reduce(event());
    expect(r.degraded).toBe(false);
    expect(r.records[0].behavior_type).toBe("interpret");
  });

  it("filters unknown behavior_type and degrades", async () => {
    const llm = new LLMService(
      new MockLlmClient(() =>
        JSON.stringify([{ behavior_type: "published", confidence: 0.9 }])
      )
    );
    const reducer = new BehaviorLlmReducer(llm);
    const r = await reducer.reduce(event());
    expect(r.degraded).toBe(true);
    expect(r.reason).toBe("empty_llm_result");
  });
});

