import { describe, it, expect } from "vitest";
import { parseLlmProvider } from "../../src/shared/config.js";

describe("parseLlmProvider", () => {
  it("识别已支持的 provider", () => {
    expect(parseLlmProvider("kimi")).toBe("kimi");
    expect(parseLlmProvider("anthropic")).toBe("anthropic");
    expect(parseLlmProvider("openai")).toBe("openai");
    expect(parseLlmProvider("dashscope")).toBe("dashscope");
    expect(parseLlmProvider("none")).toBe("none");
  });

  it("未知 / 空值回落到 none", () => {
    expect(parseLlmProvider(undefined)).toBe("none");
    expect(parseLlmProvider("")).toBe("none");
    expect(parseLlmProvider("bogus")).toBe("none");
  });
});
