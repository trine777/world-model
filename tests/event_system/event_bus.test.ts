import { describe, expect, it } from "vitest";
import { InMemoryEventBus } from "../../src/event_system/event_bus.js";
import type { ExecutionEvent } from "../../src/behavior_layer/types.js";

function makeEvent(id: string, domain: string): ExecutionEvent {
  return {
    id,
    domain,
    type: "flow_started",
    source: { kind: "execution_os", id: "os-1" },
    payload: {},
    timestamp: Date.now()
  };
}

describe("InMemoryEventBus", () => {
  it("keeps in-domain publish order", async () => {
    const bus = new InMemoryEventBus();
    const got: string[] = [];

    bus.subscribe(async (event) => {
      if (event.id === "e1") {
        await new Promise((r) => setTimeout(r, 20));
      }
      got.push(event.id);
    });

    await Promise.all([
      bus.publish(makeEvent("e1", "world-a")),
      bus.publish(makeEvent("e2", "world-a")),
      bus.publish(makeEvent("e3", "world-a"))
    ]);

    expect(got).toEqual(["e1", "e2", "e3"]);
  });

  it("dispatches domain-specific handlers only for matching domain", async () => {
    const bus = new InMemoryEventBus();
    const gotA: string[] = [];
    const gotB: string[] = [];

    bus.subscribeByDomain("world-a", (event) => {
      gotA.push(event.id);
    });
    bus.subscribeByDomain("world-b", (event) => {
      gotB.push(event.id);
    });

    await bus.publish(makeEvent("a1", "world-a"));
    await bus.publish(makeEvent("b1", "world-b"));

    expect(gotA).toEqual(["a1"]);
    expect(gotB).toEqual(["b1"]);
  });
});

