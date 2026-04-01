import { describe, expect, it } from "vitest";
import {
  CompositionEngine,
  type AdapterRegistry
} from "../../src/law_layer/composition_engine.js";

describe("CompositionEngine LAW-005", () => {
  it("passes when adjacent steps are strictly compatible", () => {
    const engine = new CompositionEngine();
    const r = engine.checkAdjacentSteps([
      {
        step_id: "s1",
        input: { fields: { q: "string" } },
        output: { fields: { a: "string" } }
      },
      {
        step_id: "s2",
        input: { fields: { a: "string" } },
        output: { fields: { z: "number" } }
      }
    ]);
    expect(r.passed).toBe(true);
    expect(r.violations).toHaveLength(0);
  });

  it("fails without adapter when io is incompatible", () => {
    const engine = new CompositionEngine();
    const r = engine.checkAdjacentSteps([
      {
        step_id: "s1",
        input: { fields: { q: "string" } },
        output: { fields: { a: "string" } }
      },
      {
        step_id: "s2",
        input: { fields: { b: "string" } },
        output: { fields: { z: "number" } }
      }
    ]);
    expect(r.passed).toBe(false);
    expect(r.violations[0]).toMatch(/incompatible IO/);
  });

  it("passes with warning when adapter is found", () => {
    const adapters: AdapterRegistry = {
      findAdapter: () => ({
        from_type: "A",
        to_type: "B",
        adapter_name: "AtoBAdapter",
        confidence: 0.9,
        description: "transform A to B",
        auto_applicable: true
      })
    };
    const engine = new CompositionEngine(undefined, adapters);
    const r = engine.checkAdjacentSteps([
      {
        step_id: "s1",
        input: { fields: { q: "string" } },
        output: { fields: { a: "string" } }
      },
      {
        step_id: "s2",
        input: { fields: { b: "string" } },
        output: { fields: { z: "number" } }
      }
    ]);
    expect(r.passed).toBe(true);
    expect(r.warnings[0]).toMatch(/adapter suggested/);
  });
});

