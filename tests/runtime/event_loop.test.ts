import { describe, expect, it } from "vitest";
import { BehaviorRuleEngine } from "../../src/behavior_layer/rule_engine.js";
import { BehaviorLlmReducer } from "../../src/behavior_layer/llm_reducer.js";
import type { ExecutionEvent } from "../../src/behavior_layer/types.js";
import { EventGateway } from "../../src/event_system/event_gateway.js";
import { InMemoryIdempotencyStore } from "../../src/event_system/idempotency_store.js";
import { CoherenceEngine } from "../../src/law_layer/coherence_engine.js";
import { LawPreCheckPipeline } from "../../src/law_layer/precheck_pipeline.js";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { EventLoop } from "../../src/runtime/event_loop.js";
import { LLMService, MockLlmClient } from "../../src/shared/llm_service.js";

function makeEvent(type = "flow_started", id = "evt-1"): ExecutionEvent {
  return {
    id,
    domain: "world-a",
    type,
    source: { kind: "execution_os", id: "os-1" },
    payload: { target_objects: ["flow-1"] },
    timestamp: Date.now()
  };
}

function makeLoop() {
  const gateway = new EventGateway({
    isKnownDomain: (domain) => domain === "world-a",
    idempotencyStore: new InMemoryIdempotencyStore()
  });
  const ruleEngine = new BehaviorRuleEngine();
  return new EventLoop({ gateway, ruleEngine });
}

describe("EventLoop", () => {
  it("processes known event through rule path", async () => {
    const loop = makeLoop();
    const res = await loop.process(makeEvent("flow_completed", "evt-1"));
    expect(res.status).toBe("processed");
    expect(res.route).toBe("rule");
    expect(res.behavior_record_ids).toHaveLength(2);
  });

  it("rejects duplicate event", async () => {
    const loop = makeLoop();
    await loop.process(makeEvent("flow_started", "evt-dup"));
    const dup = await loop.process(makeEvent("flow_started", "evt-dup"));
    expect(dup.status).toBe("duplicate");
  });

  it("sends llm-route event to dead letter for now", async () => {
    const loop = makeLoop();
    const res = await loop.process(makeEvent("custom", "evt-llm"));
    expect(res.status).toBe("dead_lettered");
    expect(loop.getDeadLetterQueue().list()).toHaveLength(1);
  });

  it("processes llm-route event when reducer is provided", async () => {
    const gateway = new EventGateway({
      isKnownDomain: () => true,
      idempotencyStore: new InMemoryIdempotencyStore()
    });
    const llmReducer = new BehaviorLlmReducer(
      new LLMService(
        new MockLlmClient(() => JSON.stringify([{ behavior_type: "interpret", confidence: 0.95 }]))
      )
    );
    const loop = new EventLoop({
      gateway,
      ruleEngine: new BehaviorRuleEngine(),
      llmReducer
    });
    const res = await loop.process(makeEvent("custom", "evt-llm-ok"));
    expect(res.status).toBe("processed");
    expect(res.route).toBe("llm");
  });

  it("dead-letters on pre-check failure", async () => {
    const gateway = new EventGateway({
      isKnownDomain: () => true,
      idempotencyStore: new InMemoryIdempotencyStore()
    });
    const loop = new EventLoop({
      gateway,
      ruleEngine: new BehaviorRuleEngine(),
      hooks: {
        preCheck: () => ({ passed: false, violations: ["v-pre"] })
      }
    });

    const res = await loop.process(makeEvent("flow_started", "evt-pre"));
    expect(res.status).toBe("dead_lettered");
    expect(res.law_check_result.violations).toEqual(["v-pre"]);
  });

  it("rolls back atomically when one split record apply fails", async () => {
    const gateway = new EventGateway({
      isKnownDomain: () => true,
      idempotencyStore: new InMemoryIdempotencyStore()
    });
    const applied: string[] = [];
    const rolledBack: string[] = [];

    const loop = new EventLoop({
      gateway,
      ruleEngine: new BehaviorRuleEngine(),
      hooks: {
        applyBehaviorRecord: (record) => {
          applied.push(record.id);
          if (record.behavior_type === "remember") {
            throw new Error("simulated");
          }
        },
        rollbackBehaviorRecords: (records) => {
          rolledBack.push(...records.map((r) => r.id));
        }
      }
    });

    const res = await loop.process(makeEvent("flow_completed", "evt-tx"));
    expect(res.status).toBe("dead_lettered");
    expect(res.error).toBe("TRANSACTION_ROLLBACK");
    expect(applied.length).toBe(2);
    expect(rolledBack.length).toBe(2);
  });

  it("fails pre-check with LAW-002 when payload edges reference missing nodes", async () => {
    const gateway = new EventGateway({
      isKnownDomain: () => true,
      idempotencyStore: new InMemoryIdempotencyStore()
    });
    const graph = new WorldGraph();
    const coherence = new CoherenceEngine({ getNode: (id) => graph.getNode(id) });
    const loop = new EventLoop({
      gateway,
      ruleEngine: new BehaviorRuleEngine(),
      hooks: {
        preCheck: (records) => coherence.checkBehaviorRecordsReferenceIntegrity(records)
      }
    });

    const event = {
      ...makeEvent("flow_started", "evt-law2-missing"),
      payload: {
        edges_to_create: [
          {
            id: "e-x",
            from_node_id: "n-x",
            to_node_id: "n-y",
            relation: "references",
            domain: "world-a",
            created_at: Date.now()
          }
        ]
      }
    };
    const res = await loop.process(event);

    expect(res.status).toBe("dead_lettered");
    expect(res.error).toBe("LAW_PRECHECK_FAILED");
  });

  it("uses preCheckPipeline when hook is not provided", async () => {
    const gateway = new EventGateway({
      isKnownDomain: () => true,
      idempotencyStore: new InMemoryIdempotencyStore()
    });
    const pipeline = new LawPreCheckPipeline([
      () => ({ passed: false, violations: ["pipeline-fail"] })
    ]);
    const loop = new EventLoop({
      gateway,
      ruleEngine: new BehaviorRuleEngine(),
      preCheckPipeline: pipeline
    });
    const res = await loop.process(makeEvent("flow_started", "evt-pipeline"));
    expect(res.status).toBe("dead_lettered");
    expect(res.law_check_result.violations).toEqual(["pipeline-fail"]);
  });
});
