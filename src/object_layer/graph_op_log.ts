// ============================================================
// GraphOpLog · 图操作 append-only 日志
//
// 解锁的能力：
//   1. 时间维度查询（"昨天/上周这个节点的状态"）
//   2. 节点变更历史回溯
//   3. 时间窗口聚合（事件率 / 操作率）
//   4. 自指能力的基础（每个 graph 写入都是一个 observation 候选）
//
// 设计原则：
//   - append-only：写入不可改不可删
//   - 内存优先：默认 in-memory，超出 maxEntries 丢最旧（FIFO）
//   - 旁路：WorldGraph 通过 optional 注入，不强制使用
//   - 双向快照：update/remove 同时记录 before+after，便于回放
// ============================================================

import type { AnyWorldNode } from "./nodes.js";
import { currentPrincipal } from "../shared/principal.js";
import type { WorldEdge } from "./edges.js";

export type GraphOpType =
  | "add_node"
  | "update_node"
  | "remove_node"
  | "add_edge"
  | "remove_edge";

export interface GraphOpEntry {
  id: string;                                    // 自增唯一 id
  ts: number;                                    // 写入时间戳
  domain: string;                                // 哪个 world
  operation: GraphOpType;
  target_id: string;                             // 节点/边 id
  before?: AnyWorldNode | WorldEdge;             // update / remove 前的快照
  after?: AnyWorldNode | WorldEdge;              // add / update 后的快照
  caller_id?: string;                            // 谁触发的（agent/human/system id）
  trace_id?: string;                             // 跨调用追踪
  meta?: Record<string, unknown>;                // 自由扩展
}

export interface GraphOpQueryFilter {
  domain?: string;
  operation?: GraphOpType;
  target_id?: string;
  since?: number;
  until?: number;
  caller_id?: string;
  limit?: number;
}

export class GraphOpLog {
  private readonly entries: GraphOpEntry[] = [];
  private readonly maxEntries: number;
  private idCounter = 0;
  private suspendDepth = 0;

  constructor(maxEntries = 10_000) {
    this.maxEntries = maxEntries;
  }

  /** 用当前请求的 principal 补齐归属字段（不覆盖显式传入的值） */
  private stampPrincipal(entry: GraphOpEntry): GraphOpEntry {
    const p = currentPrincipal();
    if (!p) return entry;
    if (!entry.caller_id) entry.caller_id = p.agent_id ?? p.caller_id;
    if (!entry.trace_id) entry.trace_id = p.trace_id;
    entry.meta = {
      ...(entry.meta ?? {}),
      principal: {
        caller_id: p.caller_id,
        framework: p.framework,
        model: p.model,
        agent_id: p.agent_id,
        trace_id: p.trace_id,
      },
    };
    return entry;
  }

  /** Append 单条记录（自动填 id + ts） */
  append(entry: Omit<GraphOpEntry, "id" | "ts">): GraphOpEntry {
    const full: GraphOpEntry = this.stampPrincipal({
      ...entry,
      id: `gop-${++this.idCounter}`,
      ts: Date.now(),
    });
    // restore 期间不要记录/持久化“从 DB 读出来的历史操作”，否则每次重启都会翻倍
    if (this.suspendDepth > 0) return structuredClone(full);
    this.entries.push(structuredClone(full));
    if (this.entries.length > this.maxEntries) {
      this.entries.splice(0, this.entries.length - this.maxEntries);
    }
    return structuredClone(full);
  }

  /** 暂停 append 记录（用于从 DB 恢复图时不产生重复历史） */
  suspend(): void {
    this.suspendDepth++;
  }

  resume(): void {
    if (this.suspendDepth > 0) this.suspendDepth--;
  }

  isSuspended(): boolean {
    return this.suspendDepth > 0;
  }

  /** 从持久化层恢复历史（append-only，调用方保证顺序） */
  load(entries: GraphOpEntry[]): void {
    this.entries.length = 0;
    const slice = entries.slice(-this.maxEntries);
    for (const e of slice) this.entries.push(structuredClone(e));
    this.idCounter = 0;
    for (const e of slice) {
      const m = /^gop-(\d+)$/.exec(e.id);
      if (m) this.idCounter = Math.max(this.idCounter, parseInt(m[1], 10));
    }
  }

  /** 按过滤条件查询（支持时间窗口 + 操作类型 + caller） */
  query(filter: GraphOpQueryFilter = {}): GraphOpEntry[] {
    let result = this.entries.filter((e) => {
      if (filter.domain && e.domain !== filter.domain) return false;
      if (filter.operation && e.operation !== filter.operation) return false;
      if (filter.target_id && e.target_id !== filter.target_id) return false;
      if (filter.caller_id && e.caller_id !== filter.caller_id) return false;
      if (filter.since !== undefined && e.ts < filter.since) return false;
      if (filter.until !== undefined && e.ts > filter.until) return false;
      return true;
    });
    if (filter.limit !== undefined && result.length > filter.limit) {
      result = result.slice(-filter.limit);
    }
    return result.map((e) => structuredClone(e));
  }

  /** 单一节点/边的全部历史（按时间序） */
  history(target_id: string): GraphOpEntry[] {
    return this.entries
      .filter((e) => e.target_id === target_id)
      .map((e) => structuredClone(e));
  }

  /** 时间窗口内按操作类型分组计数（用于 metrics / 趋势） */
  countByOperation(
    domain: string,
    since: number,
    until: number
  ): Record<GraphOpType, number> {
    const counts: Record<string, number> = {};
    for (const e of this.entries) {
      if (e.domain !== domain) continue;
      if (e.ts < since || e.ts > until) continue;
      counts[e.operation] = (counts[e.operation] ?? 0) + 1;
    }
    return counts as Record<GraphOpType, number>;
  }

  /** 当前条目数（含丢弃后的剩余） */
  size(): number {
    return this.entries.length;
  }

  /** 清空（仅测试 / 重置场景用） */
  clear(): void {
    this.entries.length = 0;
    this.idCounter = 0;
  }
}
