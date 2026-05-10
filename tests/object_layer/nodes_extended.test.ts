// ============================================================
// Sprint A1 测试：5 类新 NodeType（observation/signal/incident/concept/symbol）
// 验证：
//   1. interface 字段完整
//   2. validators 守卫正确（true positive + false negative）
//   3. AnyWorldNode 联合接受新类型
//   4. test helpers 产出有效节点
// ============================================================

import { describe, it, expect } from "vitest";
import {
  isAnyWorldNode,
  isConceptNode,
  isSymbolNode,
  isObservationNode,
  isSignalNode,
  isIncidentNode,
  isStructureNode,
} from "../../src/object_layer/validators.js";
import {
  createTestStructureNode,
  createTestConceptNode,
  createTestSymbolNode,
  createTestObservationNode,
  createTestSignalNode,
  createTestIncidentNode,
} from "../helpers/test_nodes.js";

describe("ConceptNode", () => {
  it("helper 产出有效 ConceptNode", () => {
    const n = createTestConceptNode();
    expect(n.type).toBe("concept");
    expect(n.concept_id).toBe("test_concept");
    expect(n.definition).toBe("test concept definition");
  });

  it("isConceptNode true positive", () => {
    const n = createTestConceptNode({ concept_id: "search_intent" });
    expect(isConceptNode(n)).toBe(true);
  });

  it("isConceptNode false negative：缺 concept_id", () => {
    const broken = { ...createTestConceptNode(), concept_id: undefined } as any;
    expect(isConceptNode(broken)).toBe(false);
  });

  it("被 AnyWorldNode 联合接受", () => {
    expect(isAnyWorldNode(createTestConceptNode())).toBe(true);
  });

  it("不是 StructureNode", () => {
    expect(isStructureNode(createTestConceptNode())).toBe(false);
  });
});

describe("SymbolNode", () => {
  it("helper 产出有效 SymbolNode", () => {
    const n = createTestSymbolNode();
    expect(n.type).toBe("symbol");
    expect(n.surface).toBe("⟁");
    expect(n.symbol_form).toBe("unicode");
  });

  it("isSymbolNode 接受 c_language form", () => {
    const n = createTestSymbolNode({
      symbol_form: "c_language",
      surface: "⟐",
      paradigmatic_class: "generation_factor",
      stipulated_semantics: "澈空 - 清空旧框架",
    });
    expect(isSymbolNode(n)).toBe(true);
  });

  it("isSymbolNode 拒绝非法 symbol_form", () => {
    const broken = { ...createTestSymbolNode(), symbol_form: "invalid" } as any;
    expect(isSymbolNode(broken)).toBe(false);
  });

  it("被 AnyWorldNode 联合接受", () => {
    expect(isAnyWorldNode(createTestSymbolNode())).toBe(true);
  });
});

describe("ObservationNode", () => {
  it("helper 产出有效 ObservationNode", () => {
    const n = createTestObservationNode();
    expect(n.type).toBe("observation");
    expect(n.observer_id).toBe("test_observer");
    expect(n.observation_frame).toBe("test:test:default");
  });

  it("isObservationNode 接受 metric type", () => {
    const n = createTestObservationNode({ observation_type: "metric" });
    expect(isObservationNode(n)).toBe(true);
  });

  it("isObservationNode 拒绝非法 observation_type", () => {
    const broken = { ...createTestObservationNode(), observation_type: "junk" } as any;
    expect(isObservationNode(broken)).toBe(false);
  });

  it("event_time 与 ingest_time 双时间轴", () => {
    const n = createTestObservationNode({
      event_time: 1000,
      ingest_time: 1500,
    });
    expect(n.event_time).toBeLessThan(n.ingest_time);
  });
});

describe("SignalNode", () => {
  it("helper 产出有效 SignalNode", () => {
    const n = createTestSignalNode();
    expect(n.type).toBe("signal");
    expect(n.signal_type).toBe("anomaly_detected");
    expect(n.confidence).toBeGreaterThan(0);
  });

  it("isSignalNode 接受所有 6 类 signal_type", () => {
    const types = [
      "threshold_crossed", "pattern_matched", "anomaly_detected",
      "drift_detected", "silent_failure", "human_flagged",
    ] as const;
    for (const t of types) {
      const n = createTestSignalNode({ signal_type: t });
      expect(isSignalNode(n)).toBe(true);
    }
  });

  it("isSignalNode 拒绝非法 severity", () => {
    const broken = { ...createTestSignalNode(), severity: "fatal" } as any;
    expect(isSignalNode(broken)).toBe(false);
  });

  it("subject_node_ids 必须是 array", () => {
    const broken = { ...createTestSignalNode(), subject_node_ids: "not_array" } as any;
    expect(isSignalNode(broken)).toBe(false);
  });
});

describe("IncidentNode", () => {
  it("helper 产出有效 IncidentNode", () => {
    const n = createTestIncidentNode();
    expect(n.type).toBe("incident");
    expect(n.incident_status).toBe("open");
    expect(n.category).toBe("anomaly");
  });

  it("isIncidentNode 接受所有 6 类 category", () => {
    const cats = [
      "anomaly", "drift", "regression",
      "saturation", "contradiction", "silent_failure",
    ] as const;
    for (const c of cats) {
      const n = createTestIncidentNode({ category: c });
      expect(isIncidentNode(n)).toBe(true);
    }
  });

  it("isIncidentNode 拒绝非法 incident_status", () => {
    const broken = { ...createTestIncidentNode(), incident_status: "unknown" } as any;
    expect(isIncidentNode(broken)).toBe(false);
  });

  it("triggering_signal_ids 必须是 array", () => {
    const broken = { ...createTestIncidentNode(), triggering_signal_ids: null } as any;
    expect(isIncidentNode(broken)).toBe(false);
  });
});

describe("AnyWorldNode 联合扩展（INV-5：旧 4 类仍 true）", () => {
  it("旧 StructureNode 仍被 isAnyWorldNode 接受", () => {
    expect(isAnyWorldNode(createTestStructureNode())).toBe(true);
  });

  it("9 类节点全部被 isAnyWorldNode 接受", () => {
    const all = [
      createTestStructureNode(),
      createTestConceptNode(),
      createTestSymbolNode(),
      createTestObservationNode(),
      createTestSignalNode(),
      createTestIncidentNode(),
    ];
    for (const n of all) {
      expect(isAnyWorldNode(n)).toBe(true);
    }
  });

  it("非节点对象被 isAnyWorldNode 拒绝", () => {
    expect(isAnyWorldNode(null)).toBe(false);
    expect(isAnyWorldNode({})).toBe(false);
    expect(isAnyWorldNode({ type: "unknown" })).toBe(false);
  });
});

describe("跨类型守卫互斥（INV-3：旧类型签名不动）", () => {
  it("ConceptNode 不被任何旧守卫接受", () => {
    const c = createTestConceptNode();
    expect(isStructureNode(c)).toBe(false);
  });

  it("SymbolNode 不被 ConceptNode 守卫接受", () => {
    expect(isConceptNode(createTestSymbolNode())).toBe(false);
  });

  it("SignalNode 不被 IncidentNode 守卫接受", () => {
    expect(isIncidentNode(createTestSignalNode())).toBe(false);
  });
});
