// ============================================================
// GuidanceApplicator — 推理→生产桥接 + 自动迭代
// 消费 ActionItem[]，翻译成 graph 操作 + ExecutionEvent，
// 应用后重跑推理形成闭环迭代。
// ============================================================

import type { WorldInstance } from "./world_manager.js";
import { GuidanceTranslator } from "./guidance.js";
import type {
  ProductionGuidance,
  ActionItem,
  ActionPriority,
  ActionType,
} from "./guidance.js";
import type { AnyWorldNode, StructureNode, FlowNode } from "../object_layer/nodes.js";
import type { WorldEdge, EdgeRelation } from "../object_layer/edges.js";
import type { ExecutionEvent } from "../behavior_layer/types.js";

// --- Public types ---

export interface ApplyOptions {
  max_priority?: ActionPriority;
  dry_run?: boolean;
  max_iterations?: number;
}

export interface ApplyResult {
  iterations: IterationResult[];
  final_health: ProductionGuidance["health"];
}

export interface IterationResult {
  iteration: number;
  applied: number;
  skipped: number;
  errors: string[];
  health: ProductionGuidance["health"];
  actions_applied: Array<{
    title: string;
    type: ActionType;
    success: boolean;
    error?: string;
  }>;
}

// --- Priority ordering (lower = higher priority) ---

const PRIORITY_RANK: Record<ActionPriority, number> = {
  critical: 0,
  recommended: 1,
  optional: 2,
};

// --- Placeholder detection ---

const PLACEHOLDERS = ["__TARGET_NODE__", "__SOURCE_NODE__"];

function containsPlaceholder(payload: Record<string, any>): boolean {
  const json = JSON.stringify(payload);
  return PLACEHOLDERS.some((p) => json.includes(p));
}

// --- ID generation ---

let _seq = 0;
function genId(prefix: string): string {
  return `${prefix}_${Date.now()}_${++_seq}`;
}

// --- GuidanceApplicator ---

export class GuidanceApplicator {
  constructor(
    private readonly world: WorldInstance,
    private readonly translator: GuidanceTranslator,
  ) {}

  async apply(options: ApplyOptions = {}): Promise<ApplyResult> {
    const maxPriority = options.max_priority ?? "recommended";
    const dryRun = options.dry_run ?? false;
    const maxIterations = options.max_iterations ?? 1;
    const maxRank = PRIORITY_RANK[maxPriority];

    const iterations: IterationResult[] = [];

    for (let i = 1; i <= maxIterations; i++) {
      // 1. Run reasoning
      const report = await this.world.reasoningEngine.run(this.world.domain);

      // 2. Translate to guidance
      const guidance = this.translator.translate(
        report,
        this.world.graph,
        this.world.domain,
      );

      // 3. Filter actions
      const eligible = guidance.actions.filter((a) => {
        if (a.action.type === "review") return false; // signal 风险只能人工复核，不能自动改图
        if (PRIORITY_RANK[a.priority] > maxRank) return false;
        if (containsPlaceholder(a.action.payload)) return false;
        return true;
      });

      const skipped = guidance.actions.length - eligible.length;

      // 4. Apply each action (or collect for dry_run)
      const applied: IterationResult["actions_applied"] = [];
      const errors: string[] = [];

      for (const action of eligible) {
        if (dryRun) {
          applied.push({
            title: action.title,
            type: action.action.type,
            success: true,
          });
          continue;
        }

        try {
          this.applyAction(action);
          applied.push({
            title: action.title,
            type: action.action.type,
            success: true,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`${action.title}: ${msg}`);
          applied.push({
            title: action.title,
            type: action.action.type,
            success: false,
            error: msg,
          });
        }
      }

      // 5. Re-run reasoning to get updated health
      const updatedReport = dryRun
        ? report
        : await this.world.reasoningEngine.run(this.world.domain);
      const updatedGuidance = this.translator.translate(
        updatedReport,
        this.world.graph,
        this.world.domain,
      );

      const iterResult: IterationResult = {
        iteration: i,
        applied: applied.filter((a) => a.success).length,
        skipped,
        errors,
        health: updatedGuidance.health,
        actions_applied: applied,
      };
      iterations.push(iterResult);

      // 6. Early exit: health >= 80 or no critical actions remaining
      const hasCritical = updatedGuidance.actions.some(
        (a) => a.priority === "critical",
      );
      if (updatedGuidance.health.score >= 80 || !hasCritical) break;
      if (dryRun) break; // dry_run only runs one iteration
    }

    const finalHealth =
      iterations[iterations.length - 1]?.health ?? {
        score: 0,
        label: "有风险" as const,
        summary: "无迭代结果",
      };

    return { iterations, final_health: finalHealth };
  }

  // --- Action dispatch ---

  private applyAction(action: ActionItem): void {
    switch (action.action.type) {
      case "add_node":
        this.applyAddNode(action);
        break;
      case "add_edge":
        this.applyAddEdge(action);
        break;
      case "add_flow_step":
        this.applyAddFlowStep(action);
        break;
      case "connect":
        this.applyConnect(action);
        break;
      case "refactor":
        this.applyRefactor(action);
        break;
      case "review":
        // signal 风险需要人工复核；fallback 不应走到这里
        return;
      default:
        throw new Error(`Unknown action type: ${action.action.type}`);
    }
  }

  // --- add_node ---

  private applyAddNode(action: ActionItem): void {
    const payload = action.action.payload;
    const nodes: Array<Record<string, any>> = payload.nodes ?? [];

    for (const raw of nodes) {
      const now = Date.now();
      const nodeType = raw.type ?? "structure";

      if (nodeType === "structure") {
        const nodeId = raw.id ?? genId("sn");
        const node: StructureNode = {
          id: nodeId,
          type: "structure",
          name: raw.name ?? raw.meta?.name ?? nodeId,
          short_label: raw.short_label ?? (raw.name ?? nodeId).slice(0, 20),
          description: raw.description ?? raw.meta?.description ?? "",
          status: raw.status ?? "active",
          source: raw.source ?? "ai",
          version: raw.version ?? "1.0",
          domain: raw.domain ?? this.world.domain,
          structure_type: raw.structure_type ?? "generic",
          schema: raw.schema ?? {},
          meta: raw.meta ?? {},
          created_at: now,
          updated_at: now,
        };
        this.world.graph.addNode(node);
        // 持久化到数据库
        if (this.world.sqlite) {
          this.world.sqlite.saveNode(node);
        }
      } else if (nodeType === "flow") {
        const nodeId = raw.id ?? genId("fn");
        const node: FlowNode = {
          id: nodeId,
          type: "flow",
          name: raw.name ?? raw.meta?.name ?? nodeId,
          short_label: raw.short_label ?? (raw.name ?? nodeId).slice(0, 20),
          description: raw.description ?? raw.meta?.description ?? "",
          source: raw.source ?? "ai",
          version: raw.version ?? "1.0",
          domain: raw.domain ?? this.world.domain,
          inputs: raw.inputs ?? [],
          outputs: raw.outputs ?? [],
          steps: raw.steps ?? [],
          status: raw.status ?? "draft",
          meta: raw.meta ?? {},
          created_at: now,
          updated_at: now,
        };
        this.world.graph.addNode(node);
        // 持久化到数据库
        if (this.world.sqlite) {
          this.world.sqlite.saveNode(node);
        }
      }
      // artifact / intent_snapshot not expected from guidance, skip silently
    }
  }

  // --- add_edge ---

  private applyAddEdge(action: ActionItem): void {
    const payload = action.action.payload;
    const edges: Array<Record<string, any>> = payload.edges ?? [];

    for (const raw of edges) {
      // Validate both endpoints exist
      if (!this.world.graph.getNode(raw.from_node_id)) {
        throw new Error(`Source node not found: ${raw.from_node_id}`);
      }
      if (!this.world.graph.getNode(raw.to_node_id)) {
        throw new Error(`Target node not found: ${raw.to_node_id}`);
      }

      const edge: WorldEdge = {
        id: raw.id ?? genId("edge"),
        from_node_id: raw.from_node_id,
        to_node_id: raw.to_node_id,
        relation: raw.relation as EdgeRelation,
        domain: raw.domain ?? this.world.domain,
        weight: raw.weight,
        meta: raw.meta,
        created_at: Date.now(),
      };
      this.world.graph.addEdge(edge);
      // 持久化到数据库
      if (this.world.sqlite) {
        this.world.sqlite.saveEdge(edge);
      }
    }
  }

  // --- add_flow_step ---

  private applyAddFlowStep(action: ActionItem): void {
    const payload = action.action.payload;
    const flowId = payload.flow_id as string | undefined;
    if (!flowId) throw new Error("add_flow_step requires payload.flow_id");

    const step = payload.step;
    if (!step) throw new Error("add_flow_step requires payload.step");

    const flow = this.world.registry.get(flowId);
    if (!flow) throw new Error(`Flow not found in registry: ${flowId}`);

    const updatedSteps = [...flow.steps, step];
    this.world.registry.update(flowId, { steps: updatedSteps });
  }

  // --- connect (same as add_edge, used for isolated_node gaps) ---

  private applyConnect(action: ActionItem): void {
    // connect actions don't have concrete edge info — skip gracefully
    // They represent "this node should be connected" but without a specific target
    const payload = action.action.payload;
    const nodeId = payload.node_id as string | undefined;
    if (!nodeId) throw new Error("connect requires payload.node_id");

    // We can't create an edge without knowing the other endpoint.
    // This is a soft action — log and skip.
    throw new Error(
      `connect action for ${nodeId} requires manual resolution (no target specified)`,
    );
  }

  // --- refactor ---

  private applyRefactor(action: ActionItem): void {
    const payload = action.action.payload;
    const event: ExecutionEvent = {
      id: genId("evt_refactor"),
      domain: this.world.domain,
      type: "refactor_requested",
      source: { kind: "execution_os", id: "guidance_applicator" },
      payload: {
        node_id: payload.node_id,
        factors: payload.factors,
        _source_action: action.title,
      },
      timestamp: Date.now(),
    };

    // Fire-and-forget through event loop; errors are caught by caller
    // We use a sync approach: queue the event but don't await the full pipeline
    // to avoid blocking the iteration loop on complex event processing.
    void this.world.eventLoop.process(event);
  }
}
