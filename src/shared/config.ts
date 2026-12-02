// ============================================================
// 通用配置加载器
// 从环境变量 / .env 文件读取配置
// ============================================================

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export type LlmProvider = "kimi" | "anthropic" | "openai" | "dashscope" | "none";

export interface AppConfig {
  anthropic: {
    apiKey: string;
    baseUrl: string;
    model: string;
  };
  llm: {
    provider: LlmProvider;
    apiKey: string;
    baseUrl: string;
    model: string;
  };
}

const LLM_PROVIDERS: LlmProvider[] = ["kimi", "anthropic", "openai", "dashscope", "none"];

export function parseLlmProvider(raw: string | undefined): LlmProvider {
  return LLM_PROVIDERS.includes(raw as LlmProvider) ? (raw as LlmProvider) : "none";
}

let cached: AppConfig | null = null;

export function loadConfig(envPath?: string): AppConfig {
  if (cached) return cached;

  // Load .env file if exists
  const dotenvPath = envPath ?? resolve(process.cwd(), ".env");
  try {
    const content = readFileSync(dotenvPath, "utf-8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx < 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const value = trimmed.slice(eqIdx + 1).trim();
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch {
    // .env not found — rely on process.env
  }

  const provider = parseLlmProvider(process.env.LLM_PROVIDER);

  cached = {
    anthropic: {
      apiKey: process.env.ANTHROPIC_API_KEY ?? "",
      baseUrl: process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com",
      model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-20250514",
    },
    llm: {
      provider,
      apiKey: process.env.LLM_API_KEY ?? "",
      baseUrl: process.env.LLM_BASE_URL ?? "https://api.moonshot.cn",
      model: process.env.LLM_MODEL ?? "kimi-k2.5",
    },
  };

  return cached;
}

export function resetConfig(): void {
  cached = null;
}
