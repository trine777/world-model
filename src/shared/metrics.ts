// ============================================================
// RSN-026: 轻量指标注册表（无第三方依赖）
//
// 只保留做运维需要的最小集合：
//   - 计数器（http_requests_total / reasoning_runs_total）
//   - 求和 + 计数（duration_ms_sum / duration_ms_count）
// 暴露为 Prometheus 文本格式，见 api/routes/metrics.ts。
// ============================================================

type Labels = Record<string, string>;

function labelKey(name: string, labels: Labels): string {
  const parts = Object.entries(labels)
    .filter(([, v]) => v !== "")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}="${v.replace(/"/g, '\\"')}"`);
  return parts.length > 0 ? `${name}{${parts.join(",")}}` : name;
}

class Metrics {
  readonly startedAt = Date.now();
  private counters = new Map<string, number>();
  private sums = new Map<string, number>();
  private counts = new Map<string, number>();

  inc(name: string, labels: Labels = {}, n = 1): void {
    const key = labelKey(name, labels);
    this.counters.set(key, (this.counters.get(key) ?? 0) + n);
  }

  observe(name: string, labels: Labels, value: number): void {
    const sumKey = labelKey(`${name}_sum`, labels);
    const countKey = labelKey(`${name}_count`, labels);
    this.sums.set(sumKey, (this.sums.get(sumKey) ?? 0) + value);
    this.counts.set(countKey, (this.counts.get(countKey) ?? 0) + 1);
  }

  /** 渲染 Prometheus 文本（调用方可追加 gauge） */
  render(extra: string[] = []): string {
    const lines: string[] = [];
    lines.push("# HELP wm_uptime_seconds Process uptime in seconds");
    lines.push("# TYPE wm_uptime_seconds gauge");
    lines.push(`wm_uptime_seconds ${Math.round((Date.now() - this.startedAt) / 1000)}`);
    lines.push(...extra);

    for (const [key, val] of [...this.counters.entries()].sort()) {
      lines.push(`# TYPE ${key.split("{")[0]} counter`);
      lines.push(`${key} ${val}`);
    }
    for (const [key, val] of [...this.sums.entries()].sort()) {
      lines.push(`${key} ${val}`);
    }
    for (const [key, val] of [...this.counts.entries()].sort()) {
      lines.push(`${key} ${val}`);
    }
    return lines.join("\n") + "\n";
  }
}

export const metrics = new Metrics();
