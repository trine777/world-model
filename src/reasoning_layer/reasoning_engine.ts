// ============================================================
// RSN-012~013: Reasoning Engine
// 012: summary_signals 计算逻辑
// 013: 推理触发策略（事件驱动 + 定时 + 手动）
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { StatisticsCollector } from "../object_layer/statistics.js";
import type { LLMService } from "../shared/llm_service.js";
import { GapDetection } from "./gap_detection.js";
import { CompositionInference } from "./composition_inference.js";
import { EvolutionPrediction } from "./evolution_prediction.js";
import { EmergenceSuggestion } from "./emergence_suggestion.js";
import type {
  ReasoningReport,
  ReasoningModule,
  SummarySignals,
  GapSignal,
  CompositionCandidate,
  EvolutionCandidate,
  EmergentSkillSpec,
} from "./types.js";

export interface ReasoningEngineOptions {
  graph: WorldGraph;
  stats: StatisticsCollector;
  llmService?: LLMService;
}

export class ReasoningEngine {
  private readonly gapDetection = new GapDetection();
  private readonly compositionInference = new CompositionInference();
  private readonly evolutionPrediction = new EvolutionPrediction();
  private readonly emergenceSuggestion: EmergenceSuggestion;

  private readonly graph: WorldGraph;
  private readonly stats: StatisticsCollector;

  // Cache last report per domain + graph revision at compute time
  private cache = new Map<string, { report: ReasoningReport; revision: number }>();

  constructor(options: ReasoningEngineOptions) {
    this.graph = options.graph;
    this.stats = options.stats;
    this.emergenceSuggestion = new EmergenceSuggestion(options.llmService);
  }

  // RSN-013: 手动/定时触发全量推理
  async run(
    domain: string,
    modules?: ReasoningModule[]
  ): Promise<ReasoningReport> {
    const active = new Set<ReasoningModule>(
      modules ?? ["gap", "composition", "evolution", "emergence"]
    );

    let gaps: GapSignal[] = [];
    let compositionCandidates: CompositionCandidate[] = [];
    let evolutionCandidates: EvolutionCandidate[] = [];
    let emergentSkills: EmergentSkillSpec[] = [];

    if (active.has("gap")) {
      gaps = this.gapDetection.detect(this.graph, domain);
    }

    if (active.has("composition")) {
      compositionCandidates = this.compositionInference.infer(
        this.graph, domain, this.stats
      );
    }

    if (active.has("evolution")) {
      evolutionCandidates = this.evolutionPrediction.predict(
        this.graph, domain, this.stats
      );
    }

    if (active.has("emergence")) {
      const summary = this.emergenceSuggestion.buildSummary(
        this.graph, domain, gaps, compositionCandidates, evolutionCandidates
      );
      emergentSkills = await this.emergenceSuggestion.suggest(summary);
    }

    const summarySignals = this.computeSummarySignals(
      gaps, compositionCandidates, evolutionCandidates, emergentSkills,
      this.graph.queryNodes({ domain }).length
    );

    const report: ReasoningReport = {
      domain,
      computed_at: Date.now(),
      gaps,
      composition_candidates: compositionCandidates,
      evolution_candidates: evolutionCandidates,
      emergent_skills: emergentSkills,
      summary_signals: summarySignals,
    };

    this.cache.set(domain, { report, revision: this.graph.revision });
    return report;
  }

  // RSN-013: 事件驱动增量推理（不含 LLM）
  runIncremental(domain: string): ReasoningReport {
    const gaps = this.gapDetection.detect(this.graph, domain);
    const compositionCandidates = this.compositionInference.infer(
      this.graph, domain, this.stats
    );
    const evolutionCandidates = this.evolutionPrediction.predict(
      this.graph, domain, this.stats
    );

    const cached = this.getCachedReport(domain);
    const emergentSkills = cached?.emergent_skills ?? [];

    const summarySignals = this.computeSummarySignals(
      gaps, compositionCandidates, evolutionCandidates, emergentSkills,
      this.graph.queryNodes({ domain }).length
    );

    const report: ReasoningReport = {
      domain,
      computed_at: Date.now(),
      gaps,
      composition_candidates: compositionCandidates,
      evolution_candidates: evolutionCandidates,
      emergent_skills: emergentSkills,
      summary_signals: summarySignals,
    };

    this.cache.set(domain, { report, revision: this.graph.revision });
    return report;
  }

  getCachedReport(domain: string): ReasoningReport | undefined {
    const entry = this.cache.get(domain);
    if (!entry) return undefined;
    if (entry.revision !== this.graph.revision) {
      // 图已经变了，缓存报告不再可信
      this.cache.delete(domain);
      return undefined;
    }
    return entry.report;
  }

  // RSN-012 / RSN-015: summary_signals 计算
  // RSN-015 (A2): completeness 按节点数归一——固定分母 30 让大图恒为 0，
  // 15 个 medium gap 就能把 101 节点的世界打成"完全不完整"，与 15 节点的
  // 小世界同分。改为 gapWeight 折算成"medium 等价个数"后除以节点数。
  private computeSummarySignals(
    gaps: GapSignal[],
    compositionCandidates: CompositionCandidate[],
    evolutionCandidates: EvolutionCandidate[],
    emergentSkills: EmergentSkillSpec[],
    nodeCount: number
  ): SummarySignals {
    // completeness: 1 - (medium-等价 gap 数 / 节点数)
    const gapWeight = gaps.reduce((sum, g) => {
      const w = g.severity === "high" ? 3 : g.severity === "medium" ? 2 : 1;
      return sum + w;
    }, 0);
    // 每个节点允许"贡献"一个 medium 等价缺口；小世界至少按 10 个节点计，
    // 避免 3 节点的测试图因为 1 条 gap 就归零。
    const denominator = Math.max(nodeCount, 10);
    const completeness_signal = clamp01(1 - (gapWeight / 2) / denominator);

    // exploration: normalized composition + emergence space
    const compositionSpace = Math.min(1, compositionCandidates.length / 20);
    const emergenceSpace = Math.min(1, emergentSkills.length / 5);
    const exploration_space = compositionSpace * 0.7 + emergenceSpace * 0.3;

    // expansion: cross-domain ratio in composition candidates
    const crossDomainCount = compositionCandidates.filter((c) => c.cross_domain).length;
    const expansion_potential = compositionCandidates.length > 0
      ? crossDomainCount / compositionCandidates.length
      : 0;

    // evolution_pressure: normalized from evolution candidates
    const pressureSum = evolutionCandidates.reduce((sum, c) => sum + c.score, 0);
    const evolution_pressure = Math.min(1, pressureSum / 5);

    return {
      completeness_signal: round3(completeness_signal),
      exploration_space: round3(exploration_space),
      expansion_potential: round3(expansion_potential),
      evolution_pressure: round3(evolution_pressure),
    };
  }
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}
