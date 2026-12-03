// ============================================================
// RSN-001~004: Gap Detection
// 001: 输出无消费者  002: 输入无生产者
// 003: 领域空白检测  004: 孤立节点检测
//
// RSN-014 (A1): 终端节点豁免 + 按节点类型定级
//   - action_nail / deliverable 等"末端动作/交付物"类型的输出交给图外的
//     人或 artifact，不应判为 output_no_consumer。
//   - 未声明输出签名的节点降为 low：图无法判断它到底有没有产出。
//
// 去重策略：每个检测阶段用 canonical key (gap_type + node_id)
// 归并，避免多 pass 重复命中同一个 gap。
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { StructureNode, FlowNode, AnyWorldNode } from "../object_layer/nodes.js";
import type { GapSignal } from "./types.js";

/** Sink 类型的 structure_type — 这些节点的输出不需要消费者 */
const SINK_STRUCTURE_TYPES = new Set([
  "api_endpoint_delete",
  "api_endpoint_void",
  "sink",
]);

/**
 * RSN-014: 终端节点类型 — 流水线末端动作或交付物。
 * 它们的产出以 artifact / 人类验收为交付对象，不是图内的数据流，
 * 因此"produced but has no consumer"对它们不是缺陷。
 *
 * 覆盖 NailForge 的 action_nail（行械钉：末端动作），以及通用形态
 * terminal / deliverable。世界可以用 meta.terminal=true/false 显式覆盖。
 */
const TERMINAL_STRUCTURE_TYPES = new Set([
  "action_nail",
  "terminal",
  "deliverable",
]);

/** 节点 schema 中标记为 sink 的输出不算 gap */
function isSinkOutput(node: AnyWorldNode): boolean {
  if (node.type !== "structure") return false;
  const s = node as StructureNode;
  // 显式 sink 标记
  if (SINK_STRUCTURE_TYPES.has(s.structure_type)) return true;
  if (s.meta?.sink === true) return true;
  // API endpoint 且无 output schema → 视为 side-effect endpoint (DELETE/POST void)
  if (s.structure_type === "api_endpoint") {
    const outputs = s.schema?.output ?? s.schema?.outputs;
    if (!outputs || (typeof outputs === "object" && Object.keys(outputs).length === 0)) {
      return true;
    }
  }
  return false;
}

/**
 * RSN-014: 节点是否为终端节点。
 * 优先级：meta.terminal 显式声明 > structure_type 白名单。
 * meta.terminal=false 可以给白名单类型"摘帽"（例如某个 action_nail
 * 实际上是要被下游消费的数据节点）。
 */
function isTerminalNode(node: AnyWorldNode): boolean {
  if (node.type !== "structure") return false;
  const s = node as StructureNode;
  if (s.meta?.terminal === false) return false;
  if (s.meta?.terminal === true) return true;
  return TERMINAL_STRUCTURE_TYPES.has(s.structure_type);
}

/** 节点是否声明了输出签名（有签名才谈得上"产出没人要"） */
function hasDeclaredOutputs(node: AnyWorldNode): boolean {
  if (node.type !== "structure") return false;
  const s = node as StructureNode;
  const outputs = s.schema?.outputs ?? s.schema?.output;
  return !!outputs && typeof outputs === "object" && Object.keys(outputs).length > 0;
}

/**
 * RSN-014: output_no_consumer 的定级。
 * 声明过输出签名的节点 = 明确承诺了产出 → medium；
 * 没有输出签名的节点 = 图无法证实它产出什么 → low（只当线索，不当缺陷）。
 */
function severityForOutputGap(node: AnyWorldNode): GapSignal["severity"] {
  return hasDeclaredOutputs(node) ? "medium" : "low";
}

/** 检查节点是否应该被推理考虑（排除 deprecated 状态） */
function shouldConsiderNode(node: AnyWorldNode): boolean {
  // 排除已废弃的节点
  if (node.status === "deprecated") return false;
  return true;
}

/** 获取节点的所有子节点（递归） */
function getChildrenRecursive(graph: WorldGraph, nodeId: string): AnyWorldNode[] {
  const node = graph.getNode(nodeId);
  if (!node) return [];

  const children: AnyWorldNode[] = [];
  const nodeWithChildren = node as any;

  if (nodeWithChildren.children) {
    for (const child of nodeWithChildren.children) {
      const childNode = graph.getNode(child.child_id);
      if (childNode && shouldConsiderNode(childNode)) {
        children.push(childNode);
        // 递归获取子节点的子节点
        children.push(...getChildrenRecursive(graph, child.child_id));
      }
    }
  }

  return children;
}

export class GapDetection {
  detect(graph: WorldGraph, domain: string): GapSignal[] {
    const raw: GapSignal[] = [];
    raw.push(...this.detectOutputNoConsumer(graph, domain));
    raw.push(...this.detectInputNoProducer(graph, domain));
    raw.push(...this.detectDomainBlanks(graph, domain));
    raw.push(...this.detectIsolatedNodes(graph, domain));
    raw.push(...this.detectGapCandidates(graph, domain));
    return this.deduplicate(raw);
  }

  // --- 去重：canonical key = gap_type + node_id ---

  private deduplicate(gaps: GapSignal[]): GapSignal[] {
    const seen = new Map<string, GapSignal>();
    for (const gap of gaps) {
      // canonical key: gap_type + node_id (or description for gaps without node_id)
      const qualifier = gap.node_id ?? gap.description;
      const key = `${gap.type}:${qualifier}:${gap.domain ?? ""}`;
      const existing = seen.get(key);
      if (!existing) {
        seen.set(key, gap);
      } else {
        // 合并 suggested_targets（去重）
        if (gap.suggested_targets?.length) {
          const merged = new Set(existing.suggested_targets ?? []);
          for (const t of gap.suggested_targets) merged.add(t);
          existing.suggested_targets = [...merged];
        }
        // 保留更高 severity
        if (severityRank(gap.severity) > severityRank(existing.severity)) {
          existing.severity = gap.severity;
        }
      }
    }
    return [...seen.values()];
  }

  // RSN-001: 输出无消费者
  private detectOutputNoConsumer(graph: WorldGraph, domain: string): GapSignal[] {
    const gaps: GapSignal[] = [];
    const structures = graph.queryNodes({ type: "structure", domain }) as StructureNode[];
    const flows = graph.queryNodes({ type: "flow", domain }) as FlowNode[];

    // 只考虑 active 状态的节点
    const activeStructures = structures.filter(shouldConsiderNode);
    const activeFlows = flows.filter(shouldConsiderNode);

    // Collect all consumed input fields across flows
    const consumedInputs = new Set<string>();
    for (const flow of activeFlows) {
      for (const inputId of flow.inputs) {
        consumedInputs.add(inputId);
      }
      for (const step of flow.steps) {
        for (const inputId of step.inputs) {
          consumedInputs.add(inputId);
        }
      }
    }

    // Check structure nodes that produce outputs but nobody consumes
    for (const structure of activeStructures) {
      const outNeighbors = graph.getNeighbors(structure.id, "out", "produces");
      for (const produced of outNeighbors) {
        // 跳过 deprecated 节点
        if (!shouldConsiderNode(produced)) continue;
        // P2: skip sink-type nodes — their outputs don't need consumers
        if (isSinkOutput(produced)) continue;
        // RSN-014: 终端节点（action_nail 等）的产出交给图外，不算断链
        if (isTerminalNode(produced)) continue;

        if (!consumedInputs.has(produced.id)) {
          const consumers = graph.getNeighbors(produced.id, "out");
          if (consumers.length === 0) {
            const suggested_targets = this.findIOMatches(
              graph, domain, structure, produced.id,
            );
            gaps.push({
              type: "output_no_consumer",
              node_id: produced.id,
              domain,
              severity: severityForOutputGap(produced),
              description: `Node "${produced.id}" is produced but has no consumer`,
              ...(suggested_targets.length > 0 ? { suggested_targets } : {}),
            });
          }
        }
      }
    }

    return gaps;
  }

  // RSN-002: 输入无生产者
  private detectInputNoProducer(graph: WorldGraph, domain: string): GapSignal[] {
    const gaps: GapSignal[] = [];
    const flows = graph.queryNodes({ type: "flow", domain }) as FlowNode[];

    // Collect all produced output node IDs
    const producedOutputs = new Set<string>();
    for (const flow of flows) {
      for (const outputId of flow.outputs) {
        producedOutputs.add(outputId);
      }
      for (const step of flow.steps) {
        for (const outputId of step.outputs) {
          producedOutputs.add(outputId);
        }
      }
    }

    // Check flow inputs that have no producer
    for (const flow of flows) {
      for (const inputId of flow.inputs) {
        const node = graph.getNode(inputId);
        if (!node) continue;
        const producers = graph.getNeighbors(inputId, "in", "produces");
        if (producers.length === 0 && !producedOutputs.has(inputId)) {
          const suggested_targets = this.findIOMatchesForField(graph, domain, inputId);
          gaps.push({
            type: "input_no_producer",
            node_id: inputId,
            domain,
            severity: "high",
            description: `Input "${inputId}" of flow "${flow.id}" has no producer`,
            ...(suggested_targets.length > 0 ? { suggested_targets } : {}),
          });
        }
      }
    }

    return gaps;
  }

  // RSN-003: 领域空白检测
  private detectDomainBlanks(graph: WorldGraph, domain: string): GapSignal[] {
    const gaps: GapSignal[] = [];
    const allNodes = graph.queryNodes({ domain });

    const typeCount: Record<string, number> = {};
    for (const node of allNodes) {
      typeCount[node.type] = (typeCount[node.type] ?? 0) + 1;
    }

    const expectedTypes = ["structure", "flow", "artifact"];
    for (const t of expectedTypes) {
      if (!typeCount[t] || typeCount[t] === 0) {
        gaps.push({
          type: "domain_blank",
          domain,
          severity: "medium",
          description: `Domain "${domain}" has no "${t}" nodes`,
        });
      }
    }

    return gaps;
  }

  // RSN-004: 孤立节点检测
  private detectIsolatedNodes(graph: WorldGraph, domain: string): GapSignal[] {
    const gaps: GapSignal[] = [];
    const allNodes = graph.queryNodes({ domain });

    for (const node of allNodes) {
      if (node.type === "intent_snapshot") continue;
      const neighbors = graph.getNeighbors(node.id, "both");
      if (neighbors.length === 0) {
        gaps.push({
          type: "isolated_node",
          node_id: node.id,
          domain,
          severity: "low",
          description: `Node "${node.id}" (${node.type}) is isolated with no edges`,
        });
      }
    }

    return gaps;
  }

  // RSN-005: 显式缺口标记检测
  // 节点通过 meta.gap_candidate === true 显式声明"这是一个已知缺口/占位"。
  // 与 RSN-001~004 的拓扑推导不同，这是语义信号——由建图者主动埋下。
  // 可选 meta.gap_reason (string, 描述) · meta.gap_severity ("high"|"medium"|"low", 默认 medium)
  private detectGapCandidates(graph: WorldGraph, domain: string): GapSignal[] {
    const gaps: GapSignal[] = [];
    // queryNodes 默认排除 archived；再排除 deprecated
    const nodes = graph.queryNodes({ domain });

    for (const node of nodes) {
      if (!shouldConsiderNode(node)) continue;
      if (node.meta?.gap_candidate !== true) continue;

      const reason =
        typeof node.meta?.gap_reason === "string" && node.meta.gap_reason.trim()
          ? node.meta.gap_reason.trim()
          : `Node "${node.id}" is explicitly marked as a gap candidate`;

      gaps.push({
        type: "gap_candidate",
        node_id: node.id,
        domain,
        severity: normalizeSeverity(node.meta?.gap_severity),
        description: reason,
      });
    }

    return gaps;
  }

  // --- IO matching helpers ---

  /**
   * For a structure node, find other structure nodes whose inputs match
   * this node's outputs. Filters out self-references and the produced node itself.
   */
  private findIOMatches(
    graph: WorldGraph,
    domain: string,
    sourceNode: StructureNode,
    producedNodeId: string,
  ): string[] {
    const sourceFields = sourceNode.schema?.outputs ?? sourceNode.schema?.output;
    if (!sourceFields || typeof sourceFields !== "object") return [];

    const targets: string[] = [];
    const structures = graph.queryNodes({ type: "structure", domain }) as StructureNode[];

    for (const candidate of structures) {
      // P1: 禁止自环 — 排除 source 自身和 produced 节点
      if (candidate.id === sourceNode.id) continue;
      if (candidate.id === producedNodeId) continue;

      const candidateInputs = candidate.schema?.inputs ?? candidate.schema?.input;
      if (!candidateInputs || typeof candidateInputs !== "object") continue;

      for (const [fieldName, fieldType] of Object.entries(sourceFields)) {
        if (
          fieldName in candidateInputs &&
          typeof fieldType === "string" &&
          candidateInputs[fieldName] === fieldType
        ) {
          targets.push(candidate.id);
          break;
        }
      }
    }

    return targets;
  }

  /**
   * For an input node ID, find structure nodes whose outputs contain
   * a field matching the input's name (used for input_no_producer gaps).
   * Filters out self-references.
   */
  private findIOMatchesForField(
    graph: WorldGraph,
    domain: string,
    inputId: string,
  ): string[] {
    const targets: string[] = [];
    const structures = graph.queryNodes({ type: "structure", domain }) as StructureNode[];

    const fieldName = inputId.includes("/") ? inputId.split("/").pop()! : inputId;

    for (const candidate of structures) {
      // P1: 禁止自环
      if (candidate.id === inputId) continue;

      const outputs = candidate.schema?.outputs ?? candidate.schema?.output;
      if (!outputs || typeof outputs !== "object") continue;

      if (fieldName in outputs) {
        targets.push(candidate.id);
      }
    }

    return targets;
  }
}

function severityRank(s: GapSignal["severity"]): number {
  return s === "high" ? 2 : s === "medium" ? 1 : 0;
}

/** 把任意 meta 值归一化为合法 severity，缺省/非法值落 medium */
function normalizeSeverity(v: unknown): GapSignal["severity"] {
  return v === "high" || v === "low" ? v : "medium";
}
