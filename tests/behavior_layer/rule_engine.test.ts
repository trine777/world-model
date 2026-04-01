import { describe, expect, it } from "vitest";
import { BehaviorRuleEngine } from "../../src/behavior_layer/rule_engine.js";
import type { ExecutionEvent } from "../../src/behavior_layer/types.js";

function makeEvent(type: string, payload: unknown = {}): ExecutionEvent {
  return {
    id: `evt-${type}`,
    domain: "world-a",
    type,
    source: { kind: "execution_os", id: "os-1" },
    payload,
    timestamp: Date.now()
  };
}

describe("BehaviorRuleEngine", () => {
  it("routes known event types to rule path", () => {
    const engine = new BehaviorRuleEngine();
    expect(engine.route(makeEvent("flow_completed"))).toBe("rule");
  });

  it("routes unknown event with behavior_hint to rule path", () => {
    const engine = new BehaviorRuleEngine();
    const event = makeEvent("custom", { behavior_hint: "generate" });
    expect(engine.route(event)).toBe("rule");
  });

  it("splits event into multiple behavior records based on mapping", () => {
    const engine = new BehaviorRuleEngine();
    const event = makeEvent("flow_completed", { target_objects: ["flow-1"] });
    const records = engine.interpretByRule(event);
    expect(records).toHaveLength(2);
    expect(records[0].behavior_type).toBe("act");
    expect(records[1].behavior_type).toBe("remember");
    expect(records[0].target_objects).toEqual(["flow-1"]);
  });

  it("throws when event type has no rule mapping", () => {
    const engine = new BehaviorRuleEngine();
    expect(() => engine.interpretByRule(makeEvent("unknown"))).toThrow(/No rule mapping/);
  });

  it("supports registering and removing custom mappings", () => {
    const engine = new BehaviorRuleEngine();
    engine.registerRule("custom_event", ["remember"]);
    expect(engine.route(makeEvent("custom_event"))).toBe("rule");
    expect(engine.interpretByRule(makeEvent("custom_event"))[0].behavior_type).toBe("remember");
    engine.removeRule("custom_event");
    expect(engine.route(makeEvent("custom_event"))).toBe("llm");
  });
});
