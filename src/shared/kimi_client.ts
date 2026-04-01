// ============================================================
// KimiClient: Kimi K2.5 LLM 客户端
// 实现 LlmClient 接口，调用 Moonshot OpenAI 兼容 API
// ============================================================

import type { LlmClient, LlmRequest, LlmResponse } from "./llm_service.js";

export interface KimiConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export class KimiClient implements LlmClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(config: KimiConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
    this.model = config.model;
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const url = `${this.baseUrl}/v1/chat/completions`;
    const body = {
      model: this.model,
      messages: [
        { role: "system", content: "你是 WindborneOS 世界模型的推理引擎。" },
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
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Kimi API error ${res.status}: ${text}`);
      }

      const data = (await res.json()) as {
        choices: Array<{ message: { content: string } }>;
      };

      const content = data.choices?.[0]?.message?.content ?? "";
      return { content };
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new Error(`Kimi API timeout after ${timeout}ms`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}
