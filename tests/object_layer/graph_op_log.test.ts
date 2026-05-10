// ============================================================
// 能力 #1 测试：GraphOpLog append-only
// 验证：
//   1. 基础 append/query/history/size
//   2. WorldGraph 集成（注入后 5 类操作都被记录）
//   3. 不注入时 graph 行为不变（旁路）
//   4. before/after 双快照
//   5. maxEntries FIFO 丢弃
//   6. 时间窗口 + 操作类型聚合
// ============================================================

import { describe, it, expect } from "vitest";
import { GraphOpLog } from "../../src/object_layer/graph_op_log.js";
import { WorldGraph } from "../../src/object_layer/world_graph.js";
import {
  createTestStructureNode,
  createTestConceptNode,
  createTestObservationNode,
} from "../helpers/test_nodes.js";

describe("GraphOpLog 基础行为", () => {
  it("append 自动填 id + ts", () => {
    const log = new GraphOpLog();
    const e = log.append({
      domain: "test",
      operation: "add_node",
      target_id: "n1",
      after: createTestStructureNode({ id: "n1" }),
    });
    expect(e.id).toMatch(/^gop-\d+$/);
    expect(e.ts).toBeGreaterThan(0);
    expect(e.operation).toBe("add_node");
  });

  it("query 按 domain 过滤", () => {
    const log = new GraphOpLog();
    log.append({ domain: "a", operation: "add_node", target_id: "n1" });
    log.append({ domain: "b", operation: "add_node", target_id: "n2" });
    log.append({ domain: "a", operation: "add_node", target_id: "n3" });
    expect(log.query({ domain: "a" })).toHaveLength(2);
    expect(log.query({ domain: "b" })).toHaveLength(1);
  });

  it("query 按 operation 过滤", () => {
    const log = new GraphOpLog();
    log.append({ domain: "t", operation: "add_node", target_id: "n1" });
    log.append({ domain: "t", operation: "update_node", target_id: "n1" });
    log.append({ domain: "t", operation: "add_edge", target_id: "e1" });
    expect(log.query({ operation: "add_node" })).toHaveLength(1);
    expect(log.query({ operation: "update_node" })).toHaveLength(1);
    expect(log.query({ operation: "add_edge" })).toHaveLength(1);
  });

  it("query 按时间窗口过滤", async () => {
    const log = new GraphOpLog();
    const t0 = Date.now();
    log.append({ domain: "t", operation: "add_node", target_id: "n1" });
    await new Promise((r) => setTimeout(r, 20));
    const t1 = Date.now();
    log.append({ domain: "t", operation: "add_node", target_id: "n2" });
    expect(log.query({ since: t0, until: t1 - 1 })).toHaveLength(1);
    expect(log.query({ since: t1 })).toHaveLength(1);
  });

  it("history 返回单一 target 的全部记录", () => {
    const log = new GraphOpLog();
    log.append({ domain: "t", operation: "add_node", target_id: "n1" });
    log.append({ domain: "t", operation: "update_node", target_id: "n1" });
    log.append({ domain: "t", operation: "add_node", target_id: "n2" });
    expect(log.history("n1")).toHaveLength(2);
    expect(log.history("n2")).toHaveLength(1);
    expect(log.history("nope")).toHaveLength(0);
  });

  it("countByOperation 时间窗口聚合", () => {
    const log = new GraphOpLog();
    const t0 = Date.now();
    log.append({ domain: "t", operation: "add_node", target_id: "n1" });
    log.append({ domain: "t", operation: "add_node", target_id: "n2" });
    log.append({ domain: "t", operation: "update_node", target_id: "n1" });
    log.append({ domain: "t", operation: "remove_node", target_id: "n1" });
    const t1 = Date.now() + 1000;
    const counts = log.countByOperation("t", t0, t1);
    expect(counts.add_node).toBe(2);
    expect(counts.update_node).toBe(1);
    expect(counts.remove_node).toBe(1);
  });

  it("maxEntries 触发 FIFO 丢弃", () => {
    const log = new GraphOpLog(3);
    for (let i = 0; i < 5; i++) {
      log.append({ domain: "t", operation: "add_node", target_id: `n${i}` });
    }
    expect(log.size()).toBe(3);
    expect(log.history("n0")).toHaveLength(0); // 最旧的被丢
    expect(log.history("n4")).toHaveLength(1); // 最新的还在
  });

  it("limit 取最近 N 条", () => {
    const log = new GraphOpLog();
    for (let i = 0; i < 10; i++) {
      log.append({ domain: "t", operation: "add_node", target_id: `n${i}` });
    }
    const recent = log.query({ limit: 3 });
    expect(recent).toHaveLength(3);
    expect(recent[2].target_id).toBe("n9"); // 最新
  });
});

describe("WorldGraph 集成", () => {
  it("不注入 graphOpLog 时行为不变", () => {
    const g = new WorldGraph();
    expect(() => g.addNode(createTestStructureNode({ id: "n1" }))).not.toThrow();
    expect(g.getNode("n1")).toBeDefined();
  });

  it("addNode 触发 add_node 记录（含 after 快照）", () => {
    const log = new GraphOpLog();
    const g = new WorldGraph({ graphOpLog: log });
    g.addNode(createTestConceptNode({
      id: "c1",
      concept_id: "search_intent",
      definition: "用户搜索意图",
    }));
    const records = log.query({ target_id: "c1" });
    expect(records).toHaveLength(1);
    expect(records[0].operation).toBe("add_node");
    expect(records[0].after).toBeDefined();
    expect(records[0].before).toBeUndefined();
  });

  it("updateNode 触发 update_node 记录（含 before+after 双快照）", () => {
    const log = new GraphOpLog();
    const g = new WorldGraph({ graphOpLog: log });
    g.addNode(createTestConceptNode({ id: "c1", definition: "v1" }));
    g.updateNode("c1", { description: "updated" });
    const records = log.query({ target_id: "c1" });
    expect(records).toHaveLength(2);
    const updateRec = records.find((r) => r.operation === "update_node")!;
    expect(updateRec.before).toBeDefined();
    expect(updateRec.after).toBeDefined();
    expect((updateRec.before as any).description).toBe("");
    expect((updateRec.after as any).description).toBe("updated");
  });

  it("removeNode 触发 update_node + remove_node 双记录", () => {
    const log = new GraphOpLog();
    const g = new WorldGraph({ graphOpLog: log });
    g.addNode(createTestStructureNode({ id: "n1" }));
    g.removeNode("n1");
    const records = log.query({ target_id: "n1" });
    // add + update（archived 写入）+ remove（语义化记录）
    expect(records).toHaveLength(3);
    expect(records.map((r) => r.operation)).toEqual([
      "add_node",
      "update_node",
      "remove_node",
    ]);
  });

  it("addEdge / removeEdge 触发对应记录", () => {
    const log = new GraphOpLog();
    const g = new WorldGraph({ graphOpLog: log });
    g.addNode(createTestStructureNode({ id: "a", domain: "x" }));
    g.addNode(createTestStructureNode({ id: "b", domain: "x" }));
    g.addEdge({
      id: "e1",
      from_node_id: "a",
      to_node_id: "b",
      relation: "references",
      domain: "x",
      created_at: Date.now(),
    });
    g.removeEdge("e1");
    const edgeRecords = log.query({ target_id: "e1" });
    expect(edgeRecords).toHaveLength(2);
    expect(edgeRecords.map((r) => r.operation)).toEqual([
      "add_edge",
      "remove_edge",
    ]);
    expect(edgeRecords[0].after).toBeDefined();
    expect(edgeRecords[1].before).toBeDefined();
  });

  it("时间维度查询：可问'过去某节点的状态'", () => {
    const log = new GraphOpLog();
    const g = new WorldGraph({ graphOpLog: log });
    g.addNode(createTestObservationNode({
      id: "obs1",
      payload: { metric: "latency_p99", value: 250 },
    }));
    g.updateNode("obs1", { description: "首次更新" });
    g.updateNode("obs1", { description: "二次更新" });

    const history = log.history("obs1");
    expect(history).toHaveLength(3);
    // 最早的状态：description 为空
    expect((history[0].after as any).description).toBe("");
    // 最近的状态：description 为 "二次更新"
    expect((history[2].after as any).description).toBe("二次更新");
  });

  it("countByOperation 输出图操作 metrics", () => {
    const log = new GraphOpLog();
    const g = new WorldGraph({ graphOpLog: log });
    const t0 = Date.now() - 1;
    g.addNode(createTestStructureNode({ id: "a", domain: "x" }));
    g.addNode(createTestStructureNode({ id: "b", domain: "x" }));
    g.updateNode("a", { description: "u1" });
    const t1 = Date.now() + 1000;
    const counts = log.countByOperation("x", t0, t1);
    expect(counts.add_node).toBe(2);
    expect(counts.update_node).toBe(1);
  });

  it("caller_id + trace_id 透传（agent 追踪）", () => {
    const log = new GraphOpLog();
    log.append({
      domain: "t",
      operation: "add_node",
      target_id: "n1",
      caller_id: "agent-7",
      trace_id: "trace-abc",
    });
    const records = log.query({ caller_id: "agent-7" });
    expect(records).toHaveLength(1);
    expect(records[0].trace_id).toBe("trace-abc");
  });
});
