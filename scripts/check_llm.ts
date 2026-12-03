#!/usr/bin/env node
// ============================================================
// LLM 连通性检查
// 用法：npx tsx scripts/check_llm.ts  或  npm run llm:check
// 读取 .env / 环境变量，发一条最小请求验证 key + baseUrl + model
// ============================================================

import { loadConfig } from "../src/shared/config.js";
import { LLMService } from "../src/shared/llm_service.js";
import { OpenAICompatibleClient } from "../src/shared/openai_compatible_client.js";
import { AnthropicClient } from "../src/shared/anthropic_client.js";

const config = loadConfig();
const { provider, apiKey, baseUrl, model } = config.llm;

if (provider === "none") {
  console.error("❌ LLM_PROVIDER=none，未启用 LLM");
  process.exit(2);
}
if (provider === "anthropic" && !config.anthropic.apiKey) {
  console.error("❌ ANTHROPIC_API_KEY 未配置");
  process.exit(2);
}
if (provider !== "anthropic" && !apiKey) {
  console.error("❌ LLM_API_KEY 未配置");
  process.exit(2);
}

const client =
  provider === "anthropic"
    ? new AnthropicClient(config.anthropic)
    : new OpenAICompatibleClient({ apiKey, baseUrl, model, maxTokens: 64 });
const service = new LLMService(client);

console.log(`→ provider=${provider} model=${model} baseUrl=${baseUrl}`);

try {
  const res = await service.complete({
    priority: "behavior",
    prompt: "请只回复两个字符：OK",
    timeout_ms: 20000,
  });
  console.log("✅ LLM 连通");
  console.log(`响应：${res.content.trim().slice(0, 200)}`);
} catch (err) {
  console.error(`❌ LLM 调用失败：${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
