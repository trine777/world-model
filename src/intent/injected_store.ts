// ============================================================
// INT-003: InjectedIntentStore
// CRUD + TTL + status 管理
// INT-004: TTL 衰减  INT-005: 注入模式 override/nudge/lock
// ============================================================

import type { InjectedIntent, InjectionMode, IntentDimensions } from "./types.js";

export class InjectedIntentStore {
  private store = new Map<string, InjectedIntent>();
  private nextId = 1;

  inject(params: {
    domain: string;
    overrides: Partial<IntentDimensions>;
    mode: InjectionMode;
    reason: string;
    ttl?: number; // seconds, default 0 = permanent for lock, 3600 for others
  }): InjectedIntent {
    const ttl = params.ttl ?? (params.mode === "lock" ? 0 : 3600);
    const now = Date.now();
    const expiresAt = ttl > 0 ? now + ttl * 1000 : 0;

    const intent: InjectedIntent = {
      id: `inj-${this.nextId++}`,
      domain: params.domain,
      overrides: { ...params.overrides },
      mode: params.mode,
      reason: params.reason,
      ttl,
      created_at: now,
      expires_at: expiresAt,
      status: "active",
    };

    this.store.set(intent.id, intent);
    return intent;
  }

  get(id: string): InjectedIntent | undefined {
    const intent = this.store.get(id);
    if (!intent) return undefined;
    this.refreshStatus(intent);
    return intent;
  }

  getActiveByDomain(domain: string): InjectedIntent[] {
    const results: InjectedIntent[] = [];
    for (const intent of this.store.values()) {
      if (intent.domain !== domain) continue;
      this.refreshStatus(intent);
      if (intent.status === "active") {
        results.push(intent);
      }
    }
    return results;
  }

  unlock(id: string): boolean {
    const intent = this.store.get(id);
    if (!intent || intent.mode !== "lock") return false;
    intent.status = "unlocked";
    return true;
  }

  remove(id: string): boolean {
    return this.store.delete(id);
  }

  // INT-004: TTL 衰减 — 计算当前衰减系数
  computeDecayFactor(intent: InjectedIntent): number {
    if (intent.status !== "active") return 0;
    if (intent.expires_at === 0) return 1; // permanent

    const now = Date.now();
    const elapsed = now - intent.created_at;
    const totalDuration = intent.expires_at - intent.created_at;
    if (totalDuration <= 0) return 1;

    const remaining = Math.max(0, 1 - elapsed / totalDuration);
    // Linear decay
    return remaining;
  }

  // INT-005: 合并所有活跃注入的 overrides（考虑模式和衰减）
  // ★ autonomousAnchor 参数：nudge 的 current 锚点必须用 autonomous 真值
  //   否则 stability=1 时 nudge 0.5 → current 用 default 0.5 → 推动 = 0，徒劳
  resolveOverrides(
    domain: string,
    autonomousAnchor?: Partial<IntentDimensions>,
  ): {
    overrides: Partial<IntentDimensions>;
    hasLock: boolean;
  } {
    const active = this.getActiveByDomain(domain);
    const merged: Partial<IntentDimensions> = {};
    let hasLock = false;

    // Process in order: lock > override > nudge
    const sorted = active.sort((a, b) => {
      const priority: Record<InjectionMode, number> = { lock: 0, override: 1, nudge: 2 };
      return priority[a.mode] - priority[b.mode];
    });

    for (const intent of sorted) {
      const decay = this.computeDecayFactor(intent);
      if (decay <= 0) continue;

      if (intent.mode === "lock") {
        hasLock = true;
        // Lock directly sets dimensions, no decay
        Object.assign(merged, intent.overrides);
      } else if (intent.mode === "override") {
        for (const [key, value] of Object.entries(intent.overrides)) {
          if (value !== undefined && !(key in merged)) {
            (merged as any)[key] = value * decay;
          }
        }
      } else {
        // nudge: 朝目标值"轻推" · current 优先用前序合并值，否则用 autonomous 真值，最后才退回 default
        for (const [key, value] of Object.entries(intent.overrides)) {
          if (value !== undefined) {
            const current =
              (merged as any)[key] ??
              (autonomousAnchor as any)?.[key] ??
              0.5;
            const nudgeStrength = 0.3;
            (merged as any)[key] = current + (value - current) * nudgeStrength * decay;
          }
        }
      }
    }

    return { overrides: merged, hasLock };
  }

  private refreshStatus(intent: InjectedIntent): void {
    if (intent.status !== "active") return;
    if (intent.expires_at > 0 && Date.now() >= intent.expires_at) {
      if (intent.mode === "lock") {
        // lock + TTL expired → degrade to override then decay
        intent.mode = "override";
        intent.expires_at = Date.now() + 3600_000; // 1h grace
      } else {
        intent.status = "expired";
      }
    }
  }
}
