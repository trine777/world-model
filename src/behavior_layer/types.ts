export interface EventSource {
  kind: "execution_os" | "agent" | "external" | "human" | "seed_loader" | "plugin" | "scheduler" | "webhook";
  id: string;
  name?: string;
}

export interface ExecutionEvent {
  id: string;
  domain: string;
  type: string;
  source: EventSource;
  payload: unknown;
  timestamp: number;
  trace_id?: string;
  idempotency_key?: string;
}

export type BehaviorType =
  | "interpret"
  | "plan"
  | "generate"
  | "act"
  | "evaluate"
  | "remember";

export interface BehaviorRecord {
  id: string;
  event_id: string;
  domain: string;
  behavior_type: BehaviorType;
  target_objects: string[];
  payload: unknown;
  interpretation_path: "rule" | "llm";
  timestamp: number;
  confidence?: number;
  degraded?: boolean;
}

