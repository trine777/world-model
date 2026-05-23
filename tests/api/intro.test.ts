// ============================================================
// GET /world/:domain/intro · key_nodes.in_degree / out_degree by_relation
// 回归 Run 1 评测发现的 P0 bug：原 in_degree 是裸入度，混淆 references / depends_on
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../../src/api/server.js";
import type { Hono } from "hono";

const BASE = "http://localhost";

function json(body: unknown) {
  return {
    method: "POST" as const,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

describe("GET /world/:domain/intro", () => {
  let app: Hono;

  beforeEach(async () => {
    const ctx = createApp();
    app = ctx.app;

    // 建一个三类边的小图：
    //   stage_a --references--> organ_x
    //   stage_a --references--> organ_y
    //   organ_x --depends_on--> organ_y
    //   organ_y --depends_on--> organ_z
    //   organ_x --produces--> nail_1
    //   organ_x --produces--> nail_2
    // → organ_y in_degree.total=2, by_relation={references:1, depends_on:1}
    // → organ_x in_degree.total=1, by_relation={references:1}
    // → organ_x out_degree.total=3, by_relation={depends_on:1, produces:2}
    await app.request(`${BASE}/api/v1/world`, json({ domain: "intro_test", meta: { name: "test" } }));
    await app.request(`${BASE}/api/v1/world/intro_test/graph/batch`, json({
      nodes: [
        { id: "stage_a", type: "structure", structure_type: "pipeline_stage" },
        { id: "organ_x", type: "structure", structure_type: "organ" },
        { id: "organ_y", type: "structure", structure_type: "organ" },
        { id: "organ_z", type: "structure", structure_type: "organ" },
        { id: "nail_1", type: "structure", structure_type: "action_nail" },
        { id: "nail_2", type: "structure", structure_type: "action_nail" },
      ],
      edges: [
        { id: "e1", from_node_id: "stage_a", to_node_id: "organ_x", relation: "references" },
        { id: "e2", from_node_id: "stage_a", to_node_id: "organ_y", relation: "references" },
        { id: "e3", from_node_id: "organ_x", to_node_id: "organ_y", relation: "depends_on" },
        { id: "e4", from_node_id: "organ_y", to_node_id: "organ_z", relation: "depends_on" },
        { id: "e5", from_node_id: "organ_x", to_node_id: "nail_1", relation: "produces" },
        { id: "e6", from_node_id: "organ_x", to_node_id: "nail_2", relation: "produces" },
      ],
    }));
  });

  it("返回 meta + topology + key_nodes + agent_hint", async () => {
    const res = await app.request(`${BASE}/api/v1/world/intro_test/intro`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe("intro_test");
    expect(body.meta.name).toBe("test");
    expect(body.topology.node_count).toBe(6);
    expect(body.topology.edge_count).toBe(6);
    expect(body.topology.by_structure_type).toEqual({
      pipeline_stage: 1, organ: 3, action_nail: 2,
    });
    expect(body.topology.by_relation).toEqual({
      references: 2, depends_on: 2, produces: 2,
    });
  });

  it("★ key_nodes.in_degree 是 { total, by_relation } · 按 relation 拆分（修 P0 bug）", async () => {
    const res = await app.request(`${BASE}/api/v1/world/intro_test/intro`);
    const body = await res.json();
    const byId = new Map<string, any>(body.key_nodes.map((n: any) => [n.id, n]));

    // organ_y: in 来自 stage_a(references) + organ_x(depends_on) = 2
    const y = byId.get("organ_y");
    expect(y).toBeDefined();
    expect(y.in_degree.total).toBe(2);
    expect(y.in_degree.by_relation).toEqual({ references: 1, depends_on: 1 });

    // organ_x: in 仅来自 stage_a(references) = 1
    const x = byId.get("organ_x");
    expect(x).toBeDefined();
    expect(x.in_degree.total).toBe(1);
    expect(x.in_degree.by_relation).toEqual({ references: 1 });

    // organ_x: out = depends_on(→organ_y)*1 + produces(→nail_1,nail_2)*2 = 3
    expect(x.out_degree.total).toBe(3);
    expect(x.out_degree.by_relation).toEqual({ depends_on: 1, produces: 2 });
  });

  it("key_nodes 按 total_degree 排序 · top 5", async () => {
    const res = await app.request(`${BASE}/api/v1/world/intro_test/intro`);
    const body = await res.json();
    expect(body.key_nodes.length).toBeLessThanOrEqual(5);
    // organ_x: total=1+3=4 · organ_y: 2+1=3 · stage_a: 0+2=2
    expect(body.key_nodes[0].id).toBe("organ_x");
    expect(body.key_nodes[0].total_degree).toBe(4);
  });

  it("entry_points 优先用 meta.entry_points · 否则推断无入边节点", async () => {
    // 当前 world meta 无 entry_points · 应推断
    const res = await app.request(`${BASE}/api/v1/world/intro_test/intro`);
    const body = await res.json();
    // stage_a / nail_1 / nail_2 (在并入边场景: nail 有入边 produces) — 实际只有 stage_a 无入边
    // 注意 inTotal 算所有 relation · nail_1/2 有 produces 入边，所以不算 entry
    expect(body.entry_points).toContain("stage_a");
  });

  it("field_hints 含 in_degree 用法说明（防误用）", async () => {
    const res = await app.request(`${BASE}/api/v1/world/intro_test/intro`);
    const body = await res.json();
    expect(body.field_hints).toBeDefined();
    expect(body.field_hints["key_nodes[].in_degree"]).toContain("by_relation");
  });

  it("404 未知 world", async () => {
    const res = await app.request(`${BASE}/api/v1/world/unknown_world/intro`);
    expect(res.status).toBe(404);
  });
});
