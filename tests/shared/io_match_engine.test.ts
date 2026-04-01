import { describe, expect, it } from "vitest";
import { IOMatchEngine } from "../../src/shared/io_match_engine.js";

describe("IOMatchEngine SHR-001", () => {
  const engine = new IOMatchEngine();

  it("strict mode passes for full coverage and compatible types", () => {
    const out = { fields: { a: "string", b: "number" } };
    const input = { fields: { a: "string", b: "number" } };
    const r = engine.match(out, input, "strict");
    expect(r.compatible).toBe(true);
  });

  it("strict mode fails when required field is missing", () => {
    const out = { fields: { a: "string" } };
    const input = { fields: { a: "string", b: "number" } };
    const r = engine.match(out, input, "strict");
    expect(r.compatible).toBe(false);
    expect(r.missing_fields).toEqual(["b"]);
  });

  it("loose mode passes when overlap >= 70% and types compatible", () => {
    const out = { fields: { a: "string", b: "number", c: "boolean" } };
    const input = { fields: { a: "string", b: "number", x: "string", y: "number" } };
    const r = engine.match(out, input, "loose");
    expect(r.compatible).toBe(false);
    const out2 = { fields: { a: "string", b: "number", x: "string" } };
    const r2 = engine.match(out2, input, "loose");
    expect(r2.compatible).toBe(true);
  });

  it("supports union compatibility by subset check", () => {
    const out = { fields: { a: "string" } };
    const input = { fields: { a: ["string", "null"] } };
    const r = engine.match(out, input, "strict");
    expect(r.compatible).toBe(true);
  });
});

