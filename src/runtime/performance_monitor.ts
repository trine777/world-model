// ============================================================
// INF-002 Extension: Performance Monitor
// 收集事件处理指标，检查 SLA 阈值
// < 50ms 不含 LLM, < 3s 含 LLM
// ============================================================

export interface PerformanceMetrics {
  total_events: number;
  processed: number;
  rejected: number;
  dead_lettered: number;
  rolled_back: number;
  duplicates: number;

  // Duration stats (ms)
  avg_duration_ms: number;
  max_duration_ms: number;
  p99_duration_ms: number;

  // Route breakdown
  rule_count: number;
  llm_count: number;
  avg_rule_duration_ms: number;
  avg_llm_duration_ms: number;

  // SLA violations
  sla_violations: number;
}

export interface PerformanceEntry {
  event_id: string;
  status: string;
  route?: "rule" | "llm";
  duration_ms: number;
  timestamp: number;
}

const SLA_RULE_MS = 50;
const SLA_LLM_MS = 3000;

export class PerformanceMonitor {
  private readonly entries: PerformanceEntry[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 10000) {
    this.maxEntries = maxEntries;
  }

  record(entry: PerformanceEntry): void {
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }
  }

  getMetrics(): PerformanceMetrics {
    const total = this.entries.length;
    if (total === 0) {
      return {
        total_events: 0, processed: 0, rejected: 0,
        dead_lettered: 0, rolled_back: 0, duplicates: 0,
        avg_duration_ms: 0, max_duration_ms: 0, p99_duration_ms: 0,
        rule_count: 0, llm_count: 0,
        avg_rule_duration_ms: 0, avg_llm_duration_ms: 0,
        sla_violations: 0,
      };
    }

    const durations = this.entries.map((e) => e.duration_ms).sort((a, b) => a - b);
    const ruleEntries = this.entries.filter((e) => e.route === "rule");
    const llmEntries = this.entries.filter((e) => e.route === "llm");

    const avg = (arr: number[]) => arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
    const p99Idx = Math.min(Math.floor(total * 0.99), total - 1);

    let slaViolations = 0;
    for (const e of ruleEntries) {
      if (e.duration_ms > SLA_RULE_MS) slaViolations++;
    }
    for (const e of llmEntries) {
      if (e.duration_ms > SLA_LLM_MS) slaViolations++;
    }

    return {
      total_events: total,
      processed: this.entries.filter((e) => e.status === "processed").length,
      rejected: this.entries.filter((e) => e.status === "rejected").length,
      dead_lettered: this.entries.filter((e) => e.status === "dead_lettered").length,
      rolled_back: this.entries.filter((e) => e.status === "rolled_back").length,
      duplicates: this.entries.filter((e) => e.status === "duplicate").length,
      avg_duration_ms: Math.round(avg(durations) * 100) / 100,
      max_duration_ms: durations[total - 1],
      p99_duration_ms: durations[p99Idx],
      rule_count: ruleEntries.length,
      llm_count: llmEntries.length,
      avg_rule_duration_ms: Math.round(avg(ruleEntries.map((e) => e.duration_ms)) * 100) / 100,
      avg_llm_duration_ms: Math.round(avg(llmEntries.map((e) => e.duration_ms)) * 100) / 100,
      sla_violations: slaViolations,
    };
  }

  getEntries(): readonly PerformanceEntry[] {
    return this.entries;
  }

  clear(): void {
    this.entries.length = 0;
  }
}
