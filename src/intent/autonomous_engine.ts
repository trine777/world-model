// ============================================================
// INT-002: Autonomous Intent Engine
// 接入 ReasoningReport.summary_signals
// IntentStrategy 接口 + DefaultStrategy + ExplorationFirstStrategy
// ============================================================

import type { StatisticsCollector } from "../object_layer/statistics.js";
import type { WorldGraph } from "../object_layer/world_graph.js";
import type { SummarySignals } from "../reasoning_layer/types.js";
import {
  type IntentDimensions,
  type IntentInputSignals,
  type IntentStrategy,
  type IntentTensor,
  INTENT_DIMENSION_KEYS,
  clampDimension,
} from "./types.js";

// --- DefaultStrategy: balanced ---

export class DefaultStrategy implements IntentStrategy {
  name = "default";

  compute(signals: IntentInputSignals): IntentDimensions {
    const s = signals.summary_signals;
    return {
      stability: clampDimension(s ? 1 - s.evolution_pressure : 0.5),
      exploration: clampDimension(s ? s.exploration_space : 0.5),
      completeness: clampDimension(s ? s.completeness_signal : 0.5),
      coherence: clampDimension(0.5), // from Law Layer, not Reasoning
      expression: clampDimension(0.5),
      expansion: clampDimension(s ? s.expansion_potential : 0.5),
      importance: clampDimension(0.5),
    };
  }
}

// --- ExplorationFirstStrategy: for new worlds ---

export class ExplorationFirstStrategy implements IntentStrategy {
  name = "exploration_first";

  compute(signals: IntentInputSignals): IntentDimensions {
    const s = signals.summary_signals;
    return {
      stability: clampDimension(s ? (1 - s.evolution_pressure) * 0.5 : 0.3),
      exploration: clampDimension(s ? Math.min(1, s.exploration_space * 1.5) : 0.8),
      completeness: clampDimension(s ? s.completeness_signal * 0.8 : 0.4),
      coherence: clampDimension(0.4),
      expression: clampDimension(0.6),
      expansion: clampDimension(s ? Math.min(1, s.expansion_potential * 1.3) : 0.7),
      importance: clampDimension(0.5),
    };
  }
}

// --- Autonomous Intent Engine ---

export class AutonomousIntentEngine {
  private strategy: IntentStrategy;

  constructor(strategy?: IntentStrategy) {
    this.strategy = strategy ?? new DefaultStrategy();
  }

  setStrategy(strategy: IntentStrategy): void {
    this.strategy = strategy;
  }

  getStrategy(): IntentStrategy {
    return this.strategy;
  }

  compute(
    domain: string,
    summarySignals: SummarySignals,
    graph?: WorldGraph,
    stats?: StatisticsCollector
  ): IntentTensor {
    const inputSignals: IntentInputSignals = {
      summary_signals: summarySignals,
    };

    // Enrich with graph centrality if available
    if (graph && stats) {
      const worldStats = stats.collectFromGraph(graph);
      const usageDist: Record<string, number> = {};
      for (const [nodeId, record] of worldStats.usage_records) {
        usageDist[nodeId] = record.access_count;
      }
      inputSignals.usage_distribution = usageDist;
    }

    const dimensions = this.strategy.compute(inputSignals);

    // Compute confidence based on signal availability
    const confidence = this.computeConfidence(summarySignals);

    return {
      domain,
      source: "autonomous",
      confidence,
      ...dimensions,
      computed_at: Date.now(),
      inputs: inputSignals,
      alpha: 0.5, // will be overridden by blender
    };
  }

  private computeConfidence(signals: SummarySignals): number {
    // Higher completeness + lower evolution pressure = higher confidence
    const base = signals.completeness_signal * 0.4
      + (1 - signals.evolution_pressure) * 0.3
      + (1 - signals.exploration_space) * 0.3;
    return clampDimension(base);
  }
}
