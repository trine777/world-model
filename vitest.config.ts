import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json-summary"],
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/main.ts",                     // entry · 整集成测覆盖
        "src/mcp_server.ts",               // stdio thin entry
        "src/shared/anthropic_client.ts",  // 外部网络客户端 · 需 mock 套件
        "src/shared/kimi_client.ts",       // 同上
        "src/shared/config.ts",            // env 解析 · 间接测
        "src/shared/types.ts",
        "src/**/*types.ts",
      ],
      // 商业化门禁 v1：当前 lines 80.6% / branches 81.8% / functions 88%
      // 设比现状低 5pp 防抖 · 不退步 · 任何下滑 CI fail
      thresholds: {
        lines: 75,
        functions: 85,
        branches: 78,
        statements: 75,
      },
    },
  },
});
