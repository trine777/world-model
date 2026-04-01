// ============================================================
// AnthropicClient: 真实 LLM 客户端
// 实现 LlmClient 接口，调用 Claude API
// ============================================================

import type { LlmClient, LlmRequest, LlmResponse } from "./llm_service.js";
import type { AppConfig } from "./config.js";

export class AnthropicClient implements LlmClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(config: AppConfig["anthropic"]) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
    this.model = config.model;
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const url = `${this.baseUrl}/v1/messages`;
    const body = {
      model: this.model,
      max_tokens: 4096,
      messages: [
        { role: "user", content: request.prompt },
      ],
    };

    const controller = new AbortController();
    const timeout = request.timeout_ms ?? 30000;
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": this.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Anthropic API error ${res.status}: ${text}`);
      }

      const data = await res.json() as {
        content: Array<{ type: string; text?: string }>;
      };

      const text = data.content
        ?.filter((c) => c.type === "text")
        .map((c) => c.text ?? "")
        .join("") ?? "";

      return { content: text };
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new Error(`Anthropic API timeout after ${timeout}ms`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}
