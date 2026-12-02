export type LlmPriority = "behavior" | "reasoning" | "emergence";

export interface LlmImage {
  mime: string;
  /** base64（不含 data: 前缀） */
  data: string;
}

export interface LlmRequest {
  priority: LlmPriority;
  prompt: string;
  timeout_ms?: number;
  /** 多模态图片（OpenAI 兼容的 image_url 格式） */
  images?: LlmImage[];
  /** 部分模型支持（如 DeepSeek Flash）· 降低思考 token 消耗 */
  reasoning_effort?: "low" | "medium" | "high";
}

export interface LlmResponse {
  content: string;
}

export interface LlmClient {
  complete(request: LlmRequest): Promise<LlmResponse>;
}

export class MockLlmClient implements LlmClient {
  constructor(private readonly handler: (request: LlmRequest) => string | Promise<string>) {}

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const content = await this.handler(request);
    return { content };
  }
}

export class LLMService {
  constructor(private readonly client: LlmClient) {}

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const timeoutMs = request.timeout_ms ?? 15000;
    return withTimeout(this.client.complete(request), timeoutMs, "LLM timeout");
  }
}

async function withTimeout<T>(p: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

