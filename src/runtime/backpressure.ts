// ============================================================
// BHV-011: Backpressure Control
// 队列深度监控，超阈值返回 429
// ============================================================

export interface BackpressureOptions {
  maxQueueDepth?: number;  // default 100
}

export class BackpressureGuard {
  private readonly maxDepth: number;
  private pending = 0;

  constructor(options: BackpressureOptions = {}) {
    this.maxDepth = options.maxQueueDepth ?? 100;
  }

  /** Check if system can accept more events. Returns true if OK. */
  canAccept(): boolean {
    return this.pending < this.maxDepth;
  }

  /** Increment pending count. Call before processing. */
  acquire(): void {
    this.pending++;
  }

  /** Decrement pending count. Call after processing completes. */
  release(): void {
    if (this.pending > 0) this.pending--;
  }

  /** Current queue depth */
  depth(): number {
    return this.pending;
  }

  /** Max allowed depth */
  limit(): number {
    return this.maxDepth;
  }
}
