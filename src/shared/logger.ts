// ============================================================
// INF-005: Structured Logging
// 分级日志 + 结构化上下文 + JSON 输出
// ============================================================

export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 0, info: 1, warn: 2, error: 3,
};

export interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: number;
  context?: Record<string, unknown>;
}

export interface LoggerOptions {
  level?: LogLevel;
  sink?: (entry: LogEntry) => void;
}

export class Logger {
  private readonly minLevel: number;
  private readonly sink: (entry: LogEntry) => void;
  private readonly baseContext: Record<string, unknown>;

  constructor(options: LoggerOptions = {}, baseContext: Record<string, unknown> = {}) {
    this.minLevel = LEVEL_ORDER[options.level ?? "info"];
    this.sink = options.sink ?? defaultSink;
    this.baseContext = baseContext;
  }

  child(context: Record<string, unknown>): Logger {
    const merged = { ...this.baseContext, ...context };
    const logger = new Logger({ level: this.levelName(), sink: this.sink }, merged);
    return logger;
  }

  debug(message: string, context?: Record<string, unknown>): void {
    this.log("debug", message, context);
  }

  info(message: string, context?: Record<string, unknown>): void {
    this.log("info", message, context);
  }

  warn(message: string, context?: Record<string, unknown>): void {
    this.log("warn", message, context);
  }

  error(message: string, context?: Record<string, unknown>): void {
    this.log("error", message, context);
  }

  private log(level: LogLevel, message: string, context?: Record<string, unknown>): void {
    if (LEVEL_ORDER[level] < this.minLevel) return;
    const entry: LogEntry = {
      level,
      message,
      timestamp: Date.now(),
      context: { ...this.baseContext, ...context },
    };
    this.sink(entry);
  }

  private levelName(): LogLevel {
    for (const [name, order] of Object.entries(LEVEL_ORDER)) {
      if (order === this.minLevel) return name as LogLevel;
    }
    return "info";
  }
}

function defaultSink(entry: LogEntry): void {
  const line = JSON.stringify(entry);
  if (entry.level === "error") {
    console.error(line);
  } else if (entry.level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

/** Silent logger for tests */
export function createSilentLogger(): Logger {
  return new Logger({ level: "error", sink: () => {} });
}

/** Collect log entries for assertions */
export function createTestLogger(): { logger: Logger; entries: LogEntry[] } {
  const entries: LogEntry[] = [];
  const logger = new Logger({ level: "debug", sink: (e) => entries.push(e) });
  return { logger, entries };
}
