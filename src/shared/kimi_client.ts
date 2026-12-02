// ============================================================
// 向后兼容 shim：Kimi 走 OpenAI 兼容协议
// 新代码请直接使用 OpenAICompatibleClient
// ============================================================

export {
  OpenAICompatibleClient,
  resolveChatCompletionsUrl,
  type OpenAICompatibleConfig,
} from "./openai_compatible_client.js";
export { OpenAICompatibleClient as KimiClient } from "./openai_compatible_client.js";
export type { OpenAICompatibleConfig as KimiConfig } from "./openai_compatible_client.js";
