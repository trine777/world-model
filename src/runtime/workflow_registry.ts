// ============================================================
// Workflow Registry — YAML 编排解析器 + FlowNode 增删改查
// ============================================================
// 解析两种 YAML 编排格式（orchestration.steps / implementation.workflow），
// 统一转换为 FlowNode，提供 Registry 增删改查 API。
// ============================================================

import type { FlowNode, FlowStep } from "../object_layer/nodes.js";
import type { WorldEdge } from "../object_layer/edges.js";

// ── 内部 raw 类型 ──

interface OrchestrationStepRaw {
  step: number;
  action_nail: string;
  description?: string;
  input?: Record<string, string>;
  output?: string;
  condition?: string;
  human_interface?: { timeout: string; fallback: string };
}

interface OrchestrationRaw {
  type: string;
  steps: OrchestrationStepRaw[];
}

interface ImplementationStepRaw {
  step: string;
  action?: string;
  description?: string;
  input?: string | string[];
  output?: string;
  condition?: string;
  timeout?: string;
  slot?: string;
  parallel?: Array<{ action: string; input: string | string[]; description?: string }>;
  loop?: { actions: string[]; max_iterations: number; exit_condition?: string };
}

interface ImplementationRaw {
  workflow: ImplementationStepRaw[];
}

// ── Public interfaces ──

export interface WorkflowPatch {
  steps?: FlowStep[];
  status?: FlowNode["status"];
  meta?: Record<string, any>;
}

export interface LoadResult {
  loaded: number;
  failed: number;
  errors: Array<{ organId: string; message: string }>;
}

// ── 简易 YAML 行解析工具 ──

function getScalarValue(yamlText: string, key: string): string | undefined {
  const re = new RegExp(`^\\s*${key}:\\s*(.+)`, "m");
  const m = yamlText.match(re);
  return m ? m[1].trim() : undefined;
}

/** Extract ${...} references from an input value string */
function extractRefs(input: unknown): string[] {
  if (!input) return [];
  const str = typeof input === "string" ? input : JSON.stringify(input);
  const refs: string[] = [];
  const re = /\$\{([^}]+)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(str)) !== null) {
    refs.push(m[1].trim());
  }
  return refs;
}

/** Wrap a bare condition expression with ${} if not already wrapped */
function wrapCondition(cond: string): string {
  if (cond.startsWith("${") && cond.endsWith("}")) return cond;
  return `\${${cond}}`;
}

// ── 简易 YAML 解析：提取 orchestration / implementation 块 ──

function parseNailMeta(yamlText: string): { id: string; version: string } {
  const id = getScalarValue(yamlText, "id") ?? "unknown";
  const version = getScalarValue(yamlText, "version") ?? "S0.1-E0-A0-L1";
  return { id, version };
}

/**
 * Detect which format the YAML uses:
 * - Format A: has `orchestration:` section
 * - Format B: has `implementation:` section with `workflow:`
 */
function detectFormat(yamlText: string): "A" | "B" | "none" {
  if (/^\s*orchestration:/m.test(yamlText)) return "A";
  if (/^\s*implementation:/m.test(yamlText)) return "B";
  return "none";
}

// ── Format A: orchestration.steps 解析 ──

function parseOrchestrationBlock(yamlText: string): OrchestrationRaw {
  const orchSection = yamlText.split(/^\s*orchestration:/m)[1];
  if (!orchSection) return { type: "sequential", steps: [] };

  const typeMatch = orchSection.match(/^\s+type:\s*(\S+)/m);
  const type = typeMatch ? typeMatch[1] : "sequential";

  const stepsSection = orchSection.split(/^\s+steps:/m)[1];
  if (!stepsSection) return { type, steps: [] };

  // Cut at next top-level key
  const stepsBlock = stepsSection.split(/^\s{0,2}[a-z]/m)[0] ?? stepsSection;

  const steps: OrchestrationStepRaw[] = [];
  const stepChunks = stepsBlock.split(/(?=^\s+- step:)/m).filter((s) => s.trim());

  for (const chunk of stepChunks) {
    const stepNumMatch = chunk.match(/- step:\s*(\d+)/);
    if (!stepNumMatch) continue;

    const stepNum = parseInt(stepNumMatch[1], 10);
    const actionNailMatch = chunk.match(/action_nail:\s*(\S+)/);
    const descMatch = chunk.match(/description:\s*(.+)/);
    const outputMatch = chunk.match(/output:\s*(\S+)/);
    const conditionMatch = chunk.match(/condition:\s*(.+)/);

    const inputObj = parseInputBlock(chunk);

    // Parse human_interface
    let humanInterface: { timeout: string; fallback: string } | undefined;
    if (/human_interface:/.test(chunk)) {
      const hiSection = chunk.split(/human_interface:/)[1] ?? "";
      const timeoutMatch = hiSection.match(/timeout:\s*(\S+)/);
      const fallbackMatch = hiSection.match(/fallback:\s*(\S+)/);
      if (timeoutMatch || fallbackMatch) {
        humanInterface = {
          timeout: timeoutMatch?.[1] ?? "",
          fallback: fallbackMatch?.[1] ?? "",
        };
      }
    }

    steps.push({
      step: stepNum,
      action_nail: actionNailMatch?.[1] ?? "",
      description: descMatch?.[1]?.trim(),
      input: inputObj,
      output: outputMatch?.[1]?.trim(),
      condition: conditionMatch?.[1]?.trim(),
      human_interface: humanInterface,
    });
  }

  return { type, steps };
}

function parseInputBlock(chunk: string): Record<string, string> | undefined {
  // Match multi-line input block
  const inputSection = chunk.match(/input:\s*\n((?:\s+\S+:.*\n?)*)/);
  if (inputSection) {
    const obj: Record<string, string> = {};
    const lines = inputSection[1].split("\n");
    for (const line of lines) {
      const kvMatch = line.match(/^\s+(\S+):\s*(.+)/);
      if (kvMatch) {
        obj[kvMatch[1]] = kvMatch[2].trim();
      }
    }
    if (Object.keys(obj).length > 0) return obj;
  }
  // Single-line input
  const singleMatch = chunk.match(/input:\s*(\S+)\s*$/m);
  if (singleMatch && !singleMatch[1].startsWith("{")) {
    return { [singleMatch[1]]: singleMatch[1] };
  }
  return undefined;
}

function parseOrchestrationSteps(organId: string, raw: OrchestrationRaw): FlowStep[] {
  const isParallelType = raw.type === "parallel";
  const steps: FlowStep[] = [];

  for (const s of raw.steps) {
    const stepId = `${organId}_step_${s.step}`;
    const inputs = s.input ? extractRefs(s.input) : [];
    const outputs = s.output ? [s.output] : [];

    // For parallel type organs: steps that don't reference other steps' outputs are parallel
    // Steps that reference ${stepN.xxx} are sequential (they depend on prior steps)
    let executionMode: "sequential" | "parallel" | undefined;
    if (isParallelType) {
      const inputStr = s.input ? JSON.stringify(s.input) : "";
      const refsOtherSteps = /\$\{step\d+\./.test(inputStr);
      executionMode = refsOtherSteps ? "sequential" : "parallel";
    }

    const config: Record<string, any> = {};
    if (s.human_interface) {
      config.human_interface = s.human_interface;
    }

    steps.push({
      step_id: stepId,
      name: s.description ?? s.action_nail,
      executor: s.action_nail,
      inputs,
      outputs,
      condition: s.condition,
      execution_mode: executionMode,
      config: Object.keys(config).length > 0 ? config : undefined,
    });
  }

  return steps;
}

// ── Format B: implementation.workflow 解析 ──

function parseImplementationBlock(yamlText: string): ImplementationRaw {
  const implSection = yamlText.split(/^\s*implementation:/m)[1];
  if (!implSection) return { workflow: [] };

  const workflowSection = implSection.split(/^\s+workflow:/m)[1];
  if (!workflowSection) return { workflow: [] };

  // Cut at next top-level key (dependencies, lifecycle, etc.)
  const workflowBlock = workflowSection.split(/^\s{2,4}dependencies:/m)[0]
    ?? workflowSection.split(/^\s{0,2}[a-z]/m)[0]
    ?? workflowSection;

  const steps: ImplementationStepRaw[] = [];
  const stepChunks = workflowBlock.split(/(?=^\s+- step:)/m).filter((s) => s.trim());

  for (const chunk of stepChunks) {
    const stepNameMatch = chunk.match(/- step:\s*(\S+)/);
    if (!stepNameMatch) continue;

    const stepName = stepNameMatch[1];
    const actionMatch = chunk.match(/action:\s*(\S+)/);
    const descMatch = chunk.match(/description:\s*(.+)/);
    const conditionMatch = chunk.match(/condition:\s*(.+)/);
    const slotMatch = chunk.match(/slot:\s*(\S+)/);
    const timeoutMatch = chunk.match(/timeout:\s*(.+)/);

    const inputVal = parseImplInput(chunk);

    let parallel: ImplementationStepRaw["parallel"];
    if (/parallel:/.test(chunk)) {
      parallel = parseParallelBlock(chunk);
    }

    let loop: ImplementationStepRaw["loop"];
    if (/loop:/.test(chunk)) {
      loop = parseLoopBlock(chunk);
    }

    steps.push({
      step: stepName,
      action: actionMatch?.[1],
      description: descMatch?.[1]?.trim(),
      input: inputVal,
      condition: conditionMatch?.[1]?.trim(),
      slot: slotMatch?.[1],
      timeout: timeoutMatch?.[1]?.trim(),
      parallel,
      loop,
    });
  }

  return { workflow: steps };
}

function parseImplInput(chunk: string): string | string[] | undefined {
  // Array form: input: [a, b, c]
  const arrayMatch = chunk.match(/input:\s*\[([^\]]+)\]/);
  if (arrayMatch) {
    return arrayMatch[1].split(",").map((s) => s.trim());
  }
  // Single value
  const singleMatch = chunk.match(/input:\s*(\S+)\s*$/m);
  if (singleMatch && singleMatch[1] !== "parallel:" && singleMatch[1] !== "loop:") {
    return singleMatch[1];
  }
  return undefined;
}

function parseParallelBlock(chunk: string): Array<{ action: string; input: string | string[]; description?: string }> {
  const parallelSection = chunk.split(/parallel:/)[1];
  if (!parallelSection) return [];

  const items: Array<{ action: string; input: string | string[]; description?: string }> = [];
  const actionChunks = parallelSection.split(/(?=\s+- action:)/).filter((s) => /- action:/.test(s));

  for (const ac of actionChunks) {
    const actionMatch = ac.match(/- action:\s*(\S+)/);
    if (!actionMatch) continue;

    const descMatch = ac.match(/description:\s*(.+)/);
    const inputVal = parseImplInput(ac);

    items.push({
      action: actionMatch[1],
      input: inputVal ?? [],
      description: descMatch?.[1]?.trim(),
    });
  }

  return items;
}

function parseLoopBlock(chunk: string): { actions: string[]; max_iterations: number; exit_condition?: string } | undefined {
  const loopSection = chunk.split(/loop:/)[1];
  if (!loopSection) return undefined;

  const loopBlock = loopSection.split(/^\s+- step:/m)[0] ?? loopSection;

  const actionsMatch = loopBlock.match(/actions:\s*\[([^\]]+)\]/);
  const maxIterMatch = loopBlock.match(/max_iterations:\s*(\d+)/);
  const exitCondMatch = loopBlock.match(/exit_condition:\s*(.+)/);

  if (!actionsMatch || !maxIterMatch) return undefined;

  return {
    actions: actionsMatch[1].split(",").map((s) => s.trim()),
    max_iterations: parseInt(maxIterMatch[1], 10),
    exit_condition: exitCondMatch?.[1]?.trim(),
  };
}

function parseImplementationWorkflow(organId: string, raw: ImplementationRaw): FlowStep[] {
  const steps: FlowStep[] = [];

  for (const s of raw.workflow) {
    // ── parallel block → expand to multiple parallel FlowSteps ──
    if (s.parallel && s.parallel.length > 0) {
      for (const p of s.parallel) {
        const inputs = Array.isArray(p.input)
          ? p.input
          : p.input ? [p.input] : [];
        steps.push({
          step_id: `${s.step}_${p.action}`,
          name: p.description ?? p.action,
          executor: p.action,
          inputs,
          outputs: [],
          execution_mode: "parallel",
        });
      }
      continue;
    }

    // ── slot: human_interface ──
    if (s.slot === "human_interface") {
      const inputs = s.input
        ? (Array.isArray(s.input) ? s.input : [s.input])
        : [];
      steps.push({
        step_id: s.step,
        name: s.description ?? "human_interface",
        executor: "human_interface",
        inputs,
        outputs: [],
        config: {
          slot: true,
          timeout: s.timeout,
        },
      });
      continue;
    }

    // ── loop step ──
    if (s.loop) {
      steps.push({
        step_id: s.step,
        name: s.description ?? s.step,
        inputs: [],
        outputs: [],
        condition: s.condition ? wrapCondition(s.condition) : undefined,
        loop: {
          actions: s.loop.actions,
          max_iterations: s.loop.max_iterations,
          exit_condition: s.loop.exit_condition,
        },
      });
      continue;
    }

    // ── normal step ──
    const inputs = s.input
      ? (Array.isArray(s.input) ? s.input : [s.input])
      : [];
    steps.push({
      step_id: s.step,
      name: s.description ?? s.action ?? s.step,
      executor: s.action,
      inputs,
      outputs: [],
      condition: s.condition ? wrapCondition(s.condition) : undefined,
    });
  }

  return steps;
}

// ── Public: 从单个器官 YAML 文本解析为 FlowNode ──

export function parseOrganWorkflow(organId: string, yamlText: string): FlowNode {
  const { version } = parseNailMeta(yamlText);
  const format = detectFormat(yamlText);

  let steps: FlowStep[];
  let orchestrationType: string;

  if (format === "A") {
    const raw = parseOrchestrationBlock(yamlText);
    steps = parseOrchestrationSteps(organId, raw);
    orchestrationType = raw.type;
  } else if (format === "B") {
    const raw = parseImplementationBlock(yamlText);
    steps = parseImplementationWorkflow(organId, raw);
    orchestrationType = "implementation";
  } else {
    throw new Error(`No orchestration or implementation workflow found in YAML for organ "${organId}"`);
  }

  const firstStep = steps[0];
  const lastStep = steps[steps.length - 1];
  const globalInputs = firstStep?.inputs ?? [];
  const globalOutputs = lastStep?.outputs ?? [];

  return {
    id: `flow_${organId}`,
    type: "flow",
    name: organId,
    short_label: organId.slice(0, 20),
    description: `Workflow for organ ${organId}`,
    source: "ai",
    version,
    domain: "",
    inputs: globalInputs,
    outputs: globalOutputs,
    steps,
    status: "active",
    meta: { organ_id: organId, orchestration_type: orchestrationType },
    created_at: 0,
    updated_at: 0,
  };
}

// ── WorkflowRegistry ──

export class WorkflowRegistry {
  private workflows = new Map<string, FlowNode>();

  // ── 增 ──
  add(flow: FlowNode): FlowNode {
    if (this.workflows.has(flow.id)) {
      throw new Error(`Workflow "${flow.id}" already exists`);
    }
    this.workflows.set(flow.id, flow);
    return flow;
  }

  // ── 删 ──
  remove(flowId: string): FlowNode {
    const flow = this.workflows.get(flowId);
    if (!flow) {
      throw new Error(`Workflow "${flowId}" not found`);
    }
    this.workflows.delete(flowId);
    return flow;
  }

  // ── 改 ──
  update(flowId: string, patch: WorkflowPatch): FlowNode {
    const flow = this.workflows.get(flowId);
    if (!flow) {
      throw new Error(`Workflow "${flowId}" not found`);
    }
    if (patch.steps !== undefined) flow.steps = patch.steps;
    if (patch.status !== undefined) flow.status = patch.status;
    if (patch.meta !== undefined) flow.meta = { ...flow.meta, ...patch.meta };
    flow.updated_at = Date.now();
    this.workflows.set(flowId, flow);
    return flow;
  }

  // ── 查 ──
  get(flowId: string): FlowNode | undefined {
    return this.workflows.get(flowId);
  }

  list(): FlowNode[] {
    return Array.from(this.workflows.values());
  }

  getByOrgan(organId: string): FlowNode | undefined {
    for (const flow of this.workflows.values()) {
      if (flow.meta.organ_id === organId) return flow;
    }
    return undefined;
  }

  // ── 批量加载 ──
  loadFromYamlFiles(organYamls: Map<string, string>): LoadResult {
    let loaded = 0;
    let failed = 0;
    const errors: LoadResult["errors"] = [];

    for (const [organId, yamlText] of organYamls) {
      try {
        const flow = parseOrganWorkflow(organId, yamlText);
        this.add(flow);
        loaded++;
      } catch (err) {
        failed++;
        errors.push({
          organId,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { loaded, failed, errors };
  }

  // ── 导出到 WorldGraph batch 格式 ──
  toBatchPayload(): { nodes: FlowNode[]; edges: WorldEdge[] } {
    const nodes: FlowNode[] = [];
    const edges: WorldEdge[] = [];
    let edgeIdx = 0;

    for (const flow of this.workflows.values()) {
      nodes.push(flow);
      const organId = flow.meta.organ_id;
      if (organId) {
        edges.push({
          id: `edge_flow_${edgeIdx++}`,
          from_node_id: `organ_${organId}`,
          to_node_id: flow.id,
          relation: "produces",
          domain: flow.domain,
          created_at: flow.created_at,
        });
      }
    }

    return { nodes, edges };
  }
}
