// ============================================================
// OpenAICompatibleClient: 通用 OpenAI 兼容 Chat Completions 客户端
// 适用于 Kimi / 阿里云百炼 DashScope / 其他兼容端点
// ============================================================

import type { LlmClient, LlmRequest, LlmResponse } from "./llm_service.js";

export interface OpenAICompatibleConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  systemPrompt?: string;
  maxTokens?: number;
}

/**
 * 解析 Chat Completions URL。
 *
 * 兼容两种 baseUrl 写法：
 * - https://api.moonshot.cn                  → /v1/chat/completions
 * - https://dashscope.aliyuncs.com/compatible-mode/v1
 *                                            → /chat/completions
 */
export function resolveChatCompletionsUrl(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, "");
  return /\/v\d+$/.test(base) ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
}

export class OpenAICompatibleClient implements LlmClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly systemPrompt: string;
  private readonly maxTokens?: number;

  constructor(config: OpenAICompatibleConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl;
    this.model = config.model;
    this.systemPrompt = config.systemPrompt ?? "你是 WindborneOS 世界模型的推理引擎。";
    this.maxTokens = config.maxTokens;
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const url = resolveChatCompletionsUrl(this.baseUrl);
    const userContent = request.images?.length
      ? [
          { type: "text", text: request.prompt },
          ...request.images.map((img) => ({
            type: "image_url",
            image_url: { url: `data:${img.mime};base64,${img.data}` },
          })),
        ]
      : request.prompt;
    const body: Record<string, unknown> = {
      model: this.model,
      messages: [
        { role: "system", content: this.systemPrompt },
        { role: "user", content: userContent },
      ],
    };
    if (this.maxTokens !== undefined) body.max_tokens = this.maxTokens;
    if (request.reasoning_effort) body.reasoning_effort = request.reasoning_effort;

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
        throw new Error(`LLM API error ${res.status}: ${text}`);
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };

      const content = data.choices?.[0]?.message?.content ?? "";
      return { content };
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new Error(`LLM API timeout after ${timeout}ms`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}
