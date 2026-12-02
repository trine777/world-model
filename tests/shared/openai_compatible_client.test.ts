import { describe, it, expect, vi, afterEach } from "vitest";
import {
  OpenAICompatibleClient,
  resolveChatCompletionsUrl,
} from "../../src/shared/openai_compatible_client.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolveChatCompletionsUrl", () => {
  it("baseUrl 不带 /v1 时补 /v1/chat/completions", () => {
    expect(resolveChatCompletionsUrl("https://api.moonshot.cn")).toBe(
      "https://api.moonshot.cn/v1/chat/completions",
    );
  });

  it("baseUrl 已带 /v1（DashScope compatible-mode）时不重复拼接", () => {
    expect(
      resolveChatCompletionsUrl("https://dashscope.aliyuncs.com/compatible-mode/v1"),
    ).toBe("https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions");
  });

  it("忽略尾部斜杠", () => {
    expect(resolveChatCompletionsUrl("https://example.com/v1/")).toBe(
      "https://example.com/v1/chat/completions",
    );
  });
});

describe("OpenAICompatibleClient", () => {
  it("向 DashScope 兼容端点发请求并解析 content", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ choices: [{ message: { content: "OK" } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new OpenAICompatibleClient({
      apiKey: "sk-test",
      baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      model: "deepseek-v4.1-flash",
      maxTokens: 64,
    });
    const res = await client.complete({ priority: "behavior", prompt: "ping" });

    expect(res.content).toBe("OK");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
    );
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("deepseek-v4.1-flash");
    expect(body.max_tokens).toBe(64);
    expect(body.messages.at(-1)).toEqual({ role: "user", content: "ping" });
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");
  });

  it("非 2xx 时抛错并带状态码", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("invalid_api_key", { status: 401 })),
    );

    const client = new OpenAICompatibleClient({
      apiKey: "bad",
      baseUrl: "https://example.com/v1",
      model: "m",
    });

    await expect(
      client.complete({ priority: "behavior", prompt: "ping" }),
    ).rejects.toThrow("LLM API error 401");
  });
});
