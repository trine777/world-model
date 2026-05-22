// ============================================================
// Sprint B · GraphOpLog API 路由测试
// GET /api/v1/world/:domain/events
// GET /api/v1/world/:domain/node/:id/history
// + WorldManager 注入验证
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { createApp } from "../../src/api/server.js";
import type { Hono } from "hono";
import type { WorldManager } from "../../src/api/world_manager.js";

const BASE = "http://localhost";

function json(body: unknown) {
  return {
    method: "POST" as const,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

describe("GraphOpLog API · WorldManager 注入", () => {
  it("create(domain) 自动配 graphOpLog 字段", () => {
    const ctx = createApp();
    const manager: WorldManager = ctx.manager;
    const world = manager.create("inj_test");
    expect(world.graphOpLog).toBeDefined();
    expect(typeof world.graphOpLog.append).toBe("function");
    expect(typeof world.graphOpLog.query).toBe("function");
    expect(typeof world.graphOpLog.history).toBe("function");
  });

  it("WorldGraph 写入会被 graphOpLog 自动记录", () => {
    const ctx = createApp();
    const world = ctx.manager.create("auto_log");
    expect(world.graphOpLog.size()).toBe(0);
    world.graph.addNode({
      id: "n1",
      type: "structure",
      domain: "auto_log",
      version: "1.0",
      structure_type: "schema",
      schema: {},
    } as any);
    expect(world.graphOpLog.size()).toBe(1);
    const entries = world.graphOpLog.query();
    expect(entries[0].operation).toBe("add_node");
    expect(entries[0].target_id).toBe("n1");
  });
});

describe("GET /api/v1/world/:domain/events", () => {
  let app: Hono;
  let manager: WorldManager;
  const domain = "ev_test";

  beforeEach(() => {
    const ctx = createApp();
    app = ctx.app;
    manager = ctx.manager;
    const world = manager.create(domain);

    // 种 4 条不同类型的 entries 便于过滤测试
    world.graphOpLog.append({
      domain,
      operation: "add_node",
      target_id: "n1",
      caller_id: "agent-A",
    });
    world.graphOpLog.append({
      domain,
      operation: "update_node",
      target_id: "n1",
      caller_id: "agent-B",
    });
    world.graphOpLog.append({
      domain,
      operation: "add_edge",
      target_id: "e1",
      caller_id: "agent-A",
    });
    world.graphOpLog.append({
      domain,
      operation: "remove_node",
      target_id: "n2",
      caller_id: "agent-B",
    });
  });

  it("无参数 → 返回全部 entries", async () => {
    const res = await app.request(`${BASE}/api/v1/world/${domain}/events`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe(domain);
    expect(body.total).toBe(4);
    expect(body.entries).toHaveLength(4);
    expect(body.entries[0].id).toMatch(/^gop-/);
    expect(typeof body.entries[0].ts).toBe("number");
  });

  it("?operation=add_node 过滤", async () => {
    const res = await app.request(`${BASE}/api/v1/world/${domain}/events?operation=add_node`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.entries[0].operation).toBe("add_node");
    expect(body.entries[0].target_id).toBe("n1");
  });

  it("?since=&until= 时间窗口过滤", async () => {
    // 在窗口内的写一条，窗口外的写一条
    const world = manager.get(domain)!;
    const before = Date.now();
    world.graphOpLog.append({
      domain,
      operation: "add_node",
      target_id: "n_window",
    });
    const after = Date.now();

    const res = await app.request(
      `${BASE}/api/v1/world/${domain}/events?since=${before}&until=${after}&target_id=n_window`
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.entries[0].target_id).toBe("n_window");
  });

  it("?target_id=&caller_id= 复合过滤", async () => {
    const res = await app.request(
      `${BASE}/api/v1/world/${domain}/events?target_id=n1&caller_id=agent-A`
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.entries[0].target_id).toBe("n1");
    expect(body.entries[0].caller_id).toBe("agent-A");
    expect(body.entries[0].operation).toBe("add_node");
  });

  it("?since=10&until=5 → 400 VALIDATION_ERROR", async () => {
    const res = await app.request(`${BASE}/api/v1/world/${domain}/events?since=10&until=5`);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("?limit=2000 → 400 VALIDATION_ERROR", async () => {
    const res = await app.request(`${BASE}/api/v1/world/${domain}/events?limit=2000`);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("不存在的 world → 404 NOT_FOUND", async () => {
    const res = await app.request(`${BASE}/api/v1/world/no_such_domain/events`);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("NOT_FOUND");
  });
});

describe("GET /api/v1/world/:domain/node/:id/history", () => {
  let app: Hono;
  let manager: WorldManager;
  const domain = "hist_test";

  beforeEach(() => {
    const ctx = createApp();
    app = ctx.app;
    manager = ctx.manager;
    const world = manager.create(domain);

    // 同一节点 3 次操作
    world.graphOpLog.append({
      domain,
      operation: "add_node",
      target_id: "node-x",
      after: { id: "node-x", type: "structure" } as any,
    });
    world.graphOpLog.append({
      domain,
      operation: "update_node",
      target_id: "node-x",
      before: { id: "node-x", type: "structure", version: "1.0" } as any,
      after: { id: "node-x", type: "structure", version: "1.1" } as any,
    });
    world.graphOpLog.append({
      domain,
      operation: "remove_node",
      target_id: "node-x",
      before: { id: "node-x", type: "structure", version: "1.1" } as any,
    });
    // 一条无关条目
    world.graphOpLog.append({
      domain,
      operation: "add_node",
      target_id: "other",
    });
  });

  it("返回该节点的全部历史（按 ts 升序）", async () => {
    const res = await app.request(`${BASE}/api/v1/world/${domain}/node/node-x/history`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe(domain);
    expect(body.node_id).toBe("node-x");
    expect(body.operations_count).toBe(3);
    expect(body.entries).toHaveLength(3);
    expect(body.entries[0].operation).toBe("add_node");
    expect(body.entries[1].operation).toBe("update_node");
    expect(body.entries[2].operation).toBe("remove_node");
    // ts 升序
    expect(body.entries[0].ts).toBeLessThanOrEqual(body.entries[1].ts);
    expect(body.entries[1].ts).toBeLessThanOrEqual(body.entries[2].ts);
    // before/after 快照保留
    expect(body.entries[1].before).toBeDefined();
    expect(body.entries[1].after).toBeDefined();
  });

  it("不存在的节点 → 200 + 空数组（节点可能存在过）", async () => {
    const res = await app.request(`${BASE}/api/v1/world/${domain}/node/notexist/history`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.operations_count).toBe(0);
    expect(body.entries).toEqual([]);
  });

  it("不存在的 world → 404 NOT_FOUND", async () => {
    const res = await app.request(`${BASE}/api/v1/world/ghost_world/node/anything/history`);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("NOT_FOUND");
  });
});

describe("Manual 同步（capability #1 + 新端点 + 新工具 + 新 workflow）", () => {
  it("capabilities_landed[#1] 不再含'待暴露' + status=shipped", async () => {
    const { buildManual } = await import("../../src/api/manual.js");
    const m = buildManual();
    const cap1 = m.architecture.capabilities_landed.find((c) => c.id === "#1");
    expect(cap1).toBeDefined();
    expect(cap1!.status).toBe("shipped");
    expect(cap1!.status).not.toContain("待暴露");
    expect(cap1!.user_value).toContain("时间维度");
  });

  it("http_endpoints 含'时间维度（GraphOpLog）'组", async () => {
    const { buildManual } = await import("../../src/api/manual.js");
    const m = buildManual();
    const group = m.http_endpoints.find((g) => g.group === "时间维度（GraphOpLog）");
    expect(group).toBeDefined();
    const paths = group!.routes.map((r) => r.path);
    expect(paths).toContain("/api/v1/world/:domain/events");
    expect(paths).toContain("/api/v1/world/:domain/node/:id/history");
  });

  it("mcp_tools 含 query_graph_ops + get_node_history", async () => {
    const { buildManual } = await import("../../src/api/manual.js");
    const m = buildManual();
    const names = m.mcp_tools.map((t) => t.name);
    expect(names).toContain("query_graph_ops");
    expect(names).toContain("get_node_history");
    const q = m.mcp_tools.find((t) => t.name === "query_graph_ops")!;
    expect(q.required_params).toEqual(["domain"]);
    expect(q.optional_params).toContain("operation");
    expect(q.optional_params).toContain("since");
    expect(q.optional_params).toContain("until");
    const h = m.mcp_tools.find((t) => t.name === "get_node_history")!;
    expect(h.required_params).toEqual(["domain", "node_id"]);
  });

  it("workflows 含 query-yesterday", async () => {
    const { buildManual } = await import("../../src/api/manual.js");
    const m = buildManual();
    const wf = m.workflows.find((w) => w.id === "query-yesterday");
    expect(wf).toBeDefined();
    expect(wf!.steps.length).toBeGreaterThanOrEqual(2);
  });
});
