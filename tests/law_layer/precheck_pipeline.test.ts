import { describe, expect, it } from "vitest";
import { LawPreCheckPipeline } from "../../src/law_layer/precheck_pipeline.js";

describe("LawPreCheckPipeline", () => {
  it("passes when all rules pass", async () => {
    const pipeline = new LawPreCheckPipeline([
      () => ({ passed: true, violations: [] }),
      () => ({ passed: true, violations: [] })
    ]);
    const r = await pipeline.run({ records: [] });
    expect(r.passed).toBe(true);
  });

  it("aggregates violations from multiple rules", async () => {
    const pipeline = new LawPreCheckPipeline([
      () => ({ passed: false, violations: ["v1"] }),
      () => ({ passed: false, violations: ["v2"] })
    ]);
    const r = await pipeline.run({ records: [] });
    expect(r.passed).toBe(false);
    expect(r.violations).toEqual(["v1", "v2"]);
  });

  it("supports short-circuit mode", async () => {
    const pipeline = new LawPreCheckPipeline(
      [
        () => ({ passed: false, violations: ["v1"] }),
        () => ({ passed: false, violations: ["v2"] })
      ],
      { stopOnFirstFailure: true }
    );
    const r = await pipeline.run({ records: [] });
    expect(r.passed).toBe(false);
    expect(r.violations).toEqual(["v1"]);
  });
});

