import { describe, expect, it } from "vitest";
import type { ExecutionEvent } from "../../src/behavior_layer/types.js";
import { EventGateway } from "../../src/event_system/event_gateway.js";
import { InMemoryIdempotencyStore } from "../../src/event_system/idempotency_store.js";

function makeEvent(overrides: Partial<ExecutionEvent> = {}): ExecutionEvent {
  return {
    id: "evt-1",
    domain: "world-a",
    type: "flow_started",
    source: { kind: "execution_os", id: "os-1" },
    payload: { a: 1 },
    timestamp: Date.now(),
    ...overrides
  };
}

describe("EventGateway", () => {
  it("rejects invalid format", async () => {
    const gateway = new EventGateway({
      isKnownDomain: () => true,
      idempotencyStore: new InMemoryIdempotencyStore()
    });
    const bad = makeEvent({ id: "" });
    const result = await gateway.validate(bad);
    expect(result.valid).toBe(false);
    expect(result.error?.code).toBe("INVALID_FORMAT");
  });

  it("rejects unknown domain", async () => {
    const gateway = new EventGateway({
      isKnownDomain: () => false,
      idempotencyStore: new InMemoryIdempotencyStore()
    });
    const result = await gateway.validate(makeEvent());
    expect(result.valid).toBe(false);
    expect(result.error?.code).toBe("UNKNOWN_DOMAIN");
  });

  it("accepts first event and rejects duplicate event_id+hash", async () => {
    const store = new InMemoryIdempotencyStore();
    const gateway = new EventGateway({
      isKnownDomain: () => true,
      idempotencyStore: store
    });

    const first = await gateway.accept(makeEvent());
    expect(first.validation.valid).toBe(true);
    expect(first.idempotency).toBeDefined();

    const second = await gateway.validate(makeEvent());
    expect(second.valid).toBe(false);
    expect(second.error?.code).toBe("DUPLICATE_EVENT");
  });
});

