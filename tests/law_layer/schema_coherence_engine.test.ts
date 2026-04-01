import { describe, expect, it } from "vitest";
import { SchemaCoherenceEngine } from "../../src/law_layer/schema_coherence_engine.js";

describe("SchemaCoherenceEngine LAW-001", () => {
  const engine = new SchemaCoherenceEngine();

  it("strict mode forbids add/remove/type-change", () => {
    const r = engine.checkCompatibility(
      { a: "string", b: 1 },
      { a: "string", c: true },
      { level: "strict" }
    );
    expect(r.passed).toBe(false);
    expect(r.violations.join(" ")).toMatch(/deleted field|added field|type mismatch/i);
  });

  it("backward_compatible allows add but forbids delete and type-change", () => {
    const addOnly = engine.checkCompatibility(
      { a: "string" },
      { a: "string", b: 1 },
      { level: "backward_compatible" }
    );
    expect(addOnly.passed).toBe(true);

    const typeChange = engine.checkCompatibility(
      { a: "string" },
      { a: 1 },
      { level: "backward_compatible" }
    );
    expect(typeChange.passed).toBe(false);
  });

  it("relaxed mode supports widening and rename mapping", () => {
    const widened = engine.checkCompatibility(
      { a: "string" },
      { a: ["string", null] },
      { level: "relaxed" }
    );
    expect(widened.passed).toBe(true);

    const renamed = engine.checkCompatibility(
      { old_name: "string" },
      { new_name: "string" },
      { level: "backward_compatible", fieldRenames: { old_name: "new_name" } }
    );
    expect(renamed.passed).toBe(true);
  });
});

