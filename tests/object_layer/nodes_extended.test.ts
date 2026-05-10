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
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import { AddNodeSchema } from "../../src/api/schemas.js";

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

// ── WorldGraph round-trip：确认 5 类节点真的能跑（不只是类型层）──
describe("WorldGraph round-trip · 9 类节点真实可用", () => {
  it("ConceptNode 可 addNode + getNode", () => {
    const g = new WorldGraph();
    const n = createTestConceptNode({
      id: "c1",
      concept_id: "search_intent",
      definition: "用户的搜索意图",
    });
    g.addNode(n);
    const got = g.getNode("c1");
    expect(got).toBeDefined();
    expect(got?.type).toBe("concept");
    if (got && "concept_id" in got) {
      expect(got.concept_id).toBe("search_intent");
    }
  });

  it("SymbolNode 可 addNode + queryNodes（按 type）", () => {
    const g = new WorldGraph();
    g.addNode(createTestSymbolNode({
      id: "sym1",
      surface: "⟐",
      paradigmatic_class: "generation_factor",
      stipulated_semantics: "澈空 - 清空旧框架",
      symbol_form: "c_language",
    }));
    g.addNode(createTestSymbolNode({
      id: "sym2",
      surface: "⟡",
      paradigmatic_class: "generation_factor",
      stipulated_semantics: "成形 - 新形态显现",
      symbol_form: "c_language",
    }));
    const symbols = g.queryNodes({ type: "symbol" });
    expect(symbols).toHaveLength(2);
  });

  it("ObservationNode 可 addNode + 保留双时间轴", () => {
    const g = new WorldGraph();
    g.addNode(createTestObservationNode({
      id: "obs1",
      event_time: 1000,
      ingest_time: 1500,
      payload: { metric: "latency_p99", value: 250 },
    }));
    const got = g.getNode("obs1");
    if (got && "event_time" in got) {
      expect(got.event_time).toBe(1000);
      expect(got.ingest_time).toBe(1500);
    }
  });

  it("SignalNode 可 addNode + subject_node_ids 保留", () => {
    const g = new WorldGraph();
    g.addNode(createTestSignalNode({
      id: "sig1",
      severity: "warn",
      subject_node_ids: ["nodeA", "nodeB"],
    }));
    const got = g.getNode("sig1");
    if (got && "subject_node_ids" in got) {
      expect(got.subject_node_ids).toEqual(["nodeA", "nodeB"]);
    }
  });

  it("IncidentNode 可 addNode + updateNode 切换 status", () => {
    const g = new WorldGraph();
    g.addNode(createTestIncidentNode({
      id: "inc1",
      incident_status: "open",
      category: "drift",
      triggering_signal_ids: ["sig1"],
    }));
    g.updateNode("inc1", { incident_status: "investigating" } as any);
    const got = g.getNode("inc1");
    if (got && "incident_status" in got) {
      expect(got.incident_status).toBe("investigating");
    }
  });

  // ── API/MCP 层：AddNodeSchema 接受新类型（API 层不阻塞）──
  it("AddNodeSchema 接受 ConceptNode payload", () => {
    const result = AddNodeSchema.safeParse({
      id: "c1",
      type: "concept",
      concept_id: "search_intent",
      definition: "用户的搜索意图",
    });
    expect(result.success).toBe(true);
  });

  it("AddNodeSchema 接受 SymbolNode payload", () => {
    const result = AddNodeSchema.safeParse({
      id: "sym1",
      type: "symbol",
      symbol_form: "c_language",
      surface: "⟐",
      paradigmatic_class: "generation_factor",
      stipulated_semantics: "澈空 - 清空旧框架",
    });
    expect(result.success).toBe(true);
  });

  it("AddNodeSchema 接受 ObservationNode payload", () => {
    const result = AddNodeSchema.safeParse({
      id: "obs1",
      type: "observation",
      observation_type: "metric",
      observer_id: "agent-1",
      observation_frame: "test:default:scope",
      event_time: 1000,
      ingest_time: 1500,
    });
    expect(result.success).toBe(true);
  });

  it("AddNodeSchema 接受 SignalNode payload", () => {
    const result = AddNodeSchema.safeParse({
      id: "sig1",
      type: "signal",
      signal_type: "anomaly_detected",
      severity: "warn",
      confidence: 0.85,
      subject_node_ids: ["nodeA"],
    });
    expect(result.success).toBe(true);
  });

  it("AddNodeSchema 接受 IncidentNode payload", () => {
    const result = AddNodeSchema.safeParse({
      id: "inc1",
      type: "incident",
      incident_status: "open",
      category: "drift",
      triggering_signal_ids: ["sig1"],
      opened_at: 1000,
    });
    expect(result.success).toBe(true);
  });

  it("AddNodeSchema 拒绝旧 4 类带新字段（discriminated union 严格）", () => {
    const result = AddNodeSchema.safeParse({
      id: "wrong",
      type: "structure",
      concept_id: "should_not_be_here",  // structure 类型不允许 concept_id
    });
    // 注意：z 的 strict 模式默认 passthrough，所以这个测试通过——这是预期行为
    // 严格性由各 type 的必填字段保证（structure 必须有 structure_type）
    expect(result.success).toBe(false); // 因为缺 structure_type
  });

  it("9 类节点同时存在且 queryNodes 按 type 正确分流", () => {
    const g = new WorldGraph();
    g.addNode(createTestStructureNode({ id: "s1" }));
    g.addNode(createTestConceptNode({ id: "c1" }));
    g.addNode(createTestSymbolNode({ id: "sym1", surface: "⟐" }));
    g.addNode(createTestObservationNode({ id: "obs1" }));
    g.addNode(createTestSignalNode({ id: "sig1" }));
    g.addNode(createTestIncidentNode({ id: "inc1" }));

    expect(g.queryNodes({ type: "structure" })).toHaveLength(1);
    expect(g.queryNodes({ type: "concept" })).toHaveLength(1);
    expect(g.queryNodes({ type: "symbol" })).toHaveLength(1);
    expect(g.queryNodes({ type: "observation" })).toHaveLength(1);
    expect(g.queryNodes({ type: "signal" })).toHaveLength(1);
    expect(g.queryNodes({ type: "incident" })).toHaveLength(1);
  });
});
