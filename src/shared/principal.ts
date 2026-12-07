// ============================================================
// RSN-022: 统一身份 + 追踪上下文
//
// 三套系统（matrix / box / wm）各自有身份来源，审计串不起来。
// 这里定义 wm 侧的 principal 契约，通过 HTTP header 传入：
//
//   X-Caller-ID       谁授权的（human/service）
//   X-Agent-Framework 执行框架（claude-code / codex / script）
//   X-Agent-Model     模型（gpt-5-codex / deepseek-flash）
//   X-Trace-ID        跨系统追踪 id（缺失时生成）
//
// wm 只做归属记录（graph_ops.caller_id / trace_id），不做鉴权——
// 鉴权仍由 API_KEY 负责，避免 header 被用来提权。
// ============================================================

import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

export interface Principal {
  caller_id: string;
  framework?: string;
  model?: string;
  /** caller/framework/model 三元组，便于审计聚合 */
  agent_id?: string;
  trace_id: string;
}

const storage = new AsyncLocalStorage<Principal>();

export interface PrincipalHeaders {
  get(name: string): string | null | undefined;
}

/** 从请求头解析 principal；缺失 caller 时记为 "unknown"（只影响归属展示） */
export function parsePrincipal(headers: PrincipalHeaders): Principal {
  const caller = (headers.get("x-caller-id") || "").trim() || "unknown";
  const framework = (headers.get("x-agent-framework") || "").trim() || undefined;
  const model = (headers.get("x-agent-model") || "").trim() || undefined;
  const trace = (headers.get("x-trace-id") || "").trim() || randomUUID();
  return {
    caller_id: caller,
    framework,
    model,
    agent_id: framework && model ? `${caller}/${framework}/${model}` : undefined,
    trace_id: trace,
  };
}

export function runWithPrincipal<T>(p: Principal, fn: () => T): T {
  return storage.run(p, fn);
}

export function currentPrincipal(): Principal | undefined {
  return storage.getStore();
}

/** 供 Hono 中间件使用：解析 → 回写 X-Trace-ID → 在上下文中执行后续 handler */
export async function withPrincipal(
  headers: PrincipalHeaders,
  setTraceHeader: (traceId: string) => void,
  next: () => Promise<void>
): Promise<void> {
  const p = parsePrincipal(headers);
  setTraceHeader(p.trace_id);
  await storage.run(p, next);
}
