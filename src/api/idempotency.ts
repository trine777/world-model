// ============================================================
// RSN-021: 幂等工具 — 内容指纹
//
// 目标：同一份注册/节点/边重复提交时返回"未变化"而不是 409，
// 让重试、补跑、agent 断点续传都不需要客户端额外逻辑。
//
// 指纹 = sha256(稳定序列化(去掉 volatile 字段))。
// volatile：created_at / updated_at（每次创建都会变，不能参与比较）。
// ============================================================

import { createHash } from "node:crypto";

/** 稳定序列化：对象键排序，数组保持顺序 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortValue((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

export function hashPayload(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

const VOLATILE_KEYS = new Set(["created_at", "updated_at"]);

/** 去掉每次写入都会变的字段，用于判断"内容是否真的变了" */
export function stripVolatile<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!VOLATILE_KEYS.has(k)) out[k] = v;
  }
  return out;
}

/** 节点/边的内容指纹 */
export function fingerprint(obj: Record<string, unknown>): string {
  return hashPayload(stripVolatile(obj));
}

/** 短指纹，用于错误信息（不泄露完整内容） */
export function shortHash(h: string): string {
  return h.slice(0, 8);
}
