import type { LawCheckResult } from "../shared/types.js";

export type SchemaCompatLevel = "strict" | "backward_compatible" | "relaxed";

export interface SchemaCheckOptions {
  level: SchemaCompatLevel;
  fieldRenames?: Record<string, string>;
}

export class SchemaCoherenceEngine {
  checkCompatibility(
    previousSchema: Record<string, unknown>,
    nextSchema: Record<string, unknown>,
    options: SchemaCheckOptions
  ): LawCheckResult {
    const prev = applyRenames(previousSchema, options.fieldRenames);
    const next = nextSchema;

    const violations: string[] = [];
    const prevKeys = Object.keys(prev);
    const nextKeys = Object.keys(next);

    // Deletions are always breaking.
    for (const key of prevKeys) {
      if (!(key in next)) {
        violations.push(`[LAW-001] deleted field is not allowed: ${key}`);
      }
    }

    // strict: no add/remove/type-change
    if (options.level === "strict") {
      for (const key of nextKeys) {
        if (!(key in prev)) {
          violations.push(`[LAW-001] strict mode forbids added field: ${key}`);
        }
      }
      for (const key of prevKeys) {
        if (key in next && !isSameType(prev[key], next[key])) {
          violations.push(`[LAW-001] strict mode type mismatch at field: ${key}`);
        }
      }
    }

    // backward_compatible: additions allowed, type widening not allowed
    if (options.level === "backward_compatible") {
      for (const key of prevKeys) {
        if (key in next && !isSameType(prev[key], next[key])) {
          violations.push(`[LAW-001] backward_compatible forbids type change at field: ${key}`);
        }
      }
    }

    // relaxed: additions allowed, widening allowed, narrowing disallowed (best-effort)
    if (options.level === "relaxed") {
      for (const key of prevKeys) {
        if (!(key in next)) continue;
        const oldType = typeTag(prev[key]);
        const newType = typeTag(next[key]);
        if (oldType === "union" || newType === "union") continue;
        if (oldType !== newType && !isWidening(prev[key], next[key])) {
          violations.push(`[LAW-001] relaxed mode forbids narrowing at field: ${key}`);
        }
      }
    }

    return { passed: violations.length === 0, violations };
  }
}

function applyRenames(
  schema: Record<string, unknown>,
  fieldRenames?: Record<string, string>
): Record<string, unknown> {
  if (!fieldRenames) return schema;
  const mapped: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema)) {
    mapped[fieldRenames[k] ?? k] = v;
  }
  return mapped;
}

function typeTag(v: unknown): string {
  if (Array.isArray(v)) return "union";
  if (v === null) return "null";
  return typeof v;
}

function isSameType(a: unknown, b: unknown): boolean {
  return typeTag(a) === typeTag(b);
}

function isWidening(a: unknown, b: unknown): boolean {
  // Minimal widening support: scalar -> union containing that scalar type.
  if (!Array.isArray(b)) return false;
  const aTag = typeTag(a);
  return b.some((x) => typeTag(x) === aTag);
}

