// ============================================================
// RSN-009~010: Emergence Suggestion
// 009: 世界摘要导出 (WorldSummaryForLLM)
// 010: LLM 推理 + spec 草案输出（骨架，Phase 4 接真实 LLM）
// 三重防护: io_signature 类型名校验 + confidence < 0.3 丢弃 + review_status
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { StructureNode } from "../object_layer/nodes.js";
import type { GapSignal, CompositionCandidate, EvolutionCandidate, EmergentSkillSpec } from "./types.js";
import type { LLMService, LlmRequest } from "../shared/llm_service.js";

export interface NodeSummary {
  id: string;
  name: string;
  type: string;
  description?: string;
  inputs?: Record<string, string>;
  outputs?: Record<string, string>;
}

export interface WorldSummaryForLLM {
  domain: string;
  node_count: number;
  node_types: Record<string, number>;
  edge_count: number;
  top_gaps: GapSignal[];
  top_composition_candidates: CompositionCandidate[];
  top_evolution_candidates: EvolutionCandidate[];
  nodes: NodeSummary[];
}

export class EmergenceSuggestion {
  constructor(private readonly llmService?: LLMService) {}

  // RSN-009: 世界摘要导出
  buildSummary(
    graph: WorldGraph,
    domain: string,
    gaps: GapSignal[],
    compositionCandidates: CompositionCandidate[],
    evolutionCandidates: EvolutionCandidate[]
  ): WorldSummaryForLLM {
    const snapshot = graph.snapshot();
    const nodeTypes: Record<string, number> = {};
    const domainNodes = snapshot.nodes.filter((n) => n.domain === domain);
    for (const node of domainNodes) {
      nodeTypes[node.type] = (nodeTypes[node.type] ?? 0) + 1;
    }

    // Build node summaries with business semantics (limit to 30)
    const nodeSummaries: NodeSummary[] = [];
    for (const node of domainNodes.slice(0, 30)) {
      const summary: NodeSummary = {
        id: node.id,
        name: (node.meta?.name as string) || node.id,
        type: node.type,
      };
      if (node.meta?.description) {
        summary.description = node.meta.description as string;
      }
      if (node.type === "structure") {
        const s = node as StructureNode;
        if (s.schema?.inputs && typeof s.schema.inputs === "object") {
          summary.inputs = s.schema.inputs as Record<string, string>;
        }
        if (s.schema?.outputs && typeof s.schema.outputs === "object") {
          summary.outputs = s.schema.outputs as Record<string, string>;
        }
      }
      nodeSummaries.push(summary);
    }

    return {
      domain,
      node_count: domainNodes.length,
      node_types: nodeTypes,
      edge_count: snapshot.edges.filter((e) => e.domain === domain).length,
      top_gaps: gaps.slice(0, 10),
      top_composition_candidates: compositionCandidates.slice(0, 5),
      top_evolution_candidates: evolutionCandidates.slice(0, 5),
      nodes: nodeSummaries,
    };
  }

  // RSN-010: LLM 推理 + spec 草案
  async suggest(summary: WorldSummaryForLLM): Promise<EmergentSkillSpec[]> {
    if (!this.llmService) return [];

    const prompt = this.buildPrompt(summary);
    let response: string;
    try {
      const result = await this.llmService.complete({
        priority: "emergence",
        prompt,
        timeout_ms: 30000,
      });
      response = result.content;
    } catch {
      return [];
    }

    const specs = this.parseResponse(response);
    // 三重防护
    return specs
      .filter((s) => this.validateIOSignature(s))
      .filter((s) => s.confidence >= 0.3)
      .map((s) => ({ ...s, review_status: "pending" as const }));
  }

  private buildPrompt(summary: WorldSummaryForLLM): string {
    const nodeList = summary.nodes.map((n) => {
      const parts = [`  - ${n.id} (${n.type}): ${n.name}`];
      if (n.description) parts.push(`    desc: ${n.description}`);
      if (n.inputs) parts.push(`    inputs: ${JSON.stringify(n.inputs)}`);
      if (n.outputs) parts.push(`    outputs: ${JSON.stringify(n.outputs)}`);
      return parts.join("\n");
    }).join("\n");

    return [
      "You are a world model reasoning engine.",
      `Domain: ${summary.domain}`,
      `Nodes: ${summary.node_count} (${JSON.stringify(summary.node_types)})`,
      `Edges: ${summary.edge_count}`,
      "",
      "Existing nodes with IO signatures:",
      nodeList,
      "",
      `Top gaps: ${JSON.stringify(summary.top_gaps.map((g) => g.description))}`,
      `Top composition candidates: ${summary.top_composition_candidates.length}`,
      `Top evolution candidates: ${summary.top_evolution_candidates.length}`,
      "",
      "Based on the world state above, suggest 1-3 new skills/structures that could fill gaps or create new value.",
      "Requirements:",
      "- Infer missing connectors based on existing nodes' IO signatures.",
      "- io_signature must use concrete data types (not generic \"json\"), referencing field names from existing nodes.",
      "Output JSON array of objects with: name, description, io_signature: {inputs: {field: type}, outputs: {field: type}}, confidence (0-1), reasoning.",
    ].join("\n");
  }

  private parseResponse(response: string): EmergentSkillSpec[] {
    try {
      const match = response.match(/\[[\s\S]*\]/);
      if (!match) return [];
      const parsed = JSON.parse(match[0]);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item: any) => ({
        name: String(item.name ?? ""),
        description: String(item.description ?? ""),
        io_signature: {
          inputs: item.io_signature?.inputs ?? {},
          outputs: item.io_signature?.outputs ?? {},
        },
        confidence: Number(item.confidence ?? 0),
        reasoning: String(item.reasoning ?? ""),
        review_status: "pending" as const,
      }));
    } catch {
      return [];
    }
  }

  private validateIOSignature(spec: EmergentSkillSpec): boolean {
    const validType = /^[a-zA-Z_][a-zA-Z0-9_\[\]|<>,.\s]*$/;
    for (const fields of [spec.io_signature.inputs, spec.io_signature.outputs]) {
      for (const [key, type] of Object.entries(fields)) {
        if (!validType.test(key) || !validType.test(type)) return false;
      }
    }
    return spec.name.length > 0;
  }
}
