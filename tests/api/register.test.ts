// ============================================================
// Smart World Registration API 测试
// POST /world/register, /world/register/preview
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

describe("Smart World Registration API", () => {
  let app: Hono;

  beforeEach(() => {
    const ctx = createApp();
    app = ctx.app;
  });

  // ── Minimal registration ───────────────────────────────────

  it("registers a world with minimal items (id + name only)", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "minimal_test",
      items: [
        { id: "a", name: "Alpha" },
        { id: "b", name: "Beta" },
      ],
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.domain).toBe("minimal_test");
    expect(body.nodes_created).toBe(2);
    expect(body.edges_created).toBe(0);
    expect(body.categories_auto_created).toBe(0);
    // All default to structure type
    expect(body.nodes.every((n: any) => n.type === "structure")).toBe(true);
  });

  // ── Category auto-creation ─────────────────────────────────

  it("auto-creates category nodes and references edges", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "cat_test",
      items: [
        { id: "a", name: "Collector", category: "ETL" },
        { id: "b", name: "Cleaner", category: "ETL" },
        { id: "c", name: "Reporter", category: "Output" },
      ],
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    // 3 items + 2 category nodes
    expect(body.nodes_created).toBe(5);
    expect(body.categories_auto_created).toBe(2);
    // 2 refs from category_etl + 1 ref from category_output
    expect(body.edges_created).toBe(3);
    expect(body.edges.every((e: any) => e.relation === "references")).toBe(true);
    // Verify category nodes exist
    const catNodes = body.nodes.filter((n: any) => n.id.startsWith("category_"));
    expect(catNodes.length).toBe(2);
  });

  // ── IO signature matching → produces edges ─────────────────

  it("auto-creates produces edges from IO signature matching", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "io_test",
      items: [
        { id: "a", name: "Producer", outputs: [{ name: "raw_data", type: "object" }] },
        { id: "b", name: "Consumer", inputs: [{ name: "raw_data", type: "object" }], outputs: [{ name: "clean_data", type: "object" }] },
        { id: "c", name: "Final", inputs: [{ name: "clean_data", type: "object" }] },
      ],
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.nodes_created).toBe(3);
    // a→b (raw_data match) + b→c (clean_data match)
    const producesEdges = body.edges.filter((e: any) => e.relation === "produces");
    expect(producesEdges.length).toBe(2);
    expect(producesEdges).toContainEqual({ from: "a", to: "b", relation: "produces" });
    expect(producesEdges).toContainEqual({ from: "b", to: "c", relation: "produces" });
  });

  // ── Shared tags → cross_ref edges ──────────────────────────

  it("auto-creates cross_ref edges for 2+ shared tags", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "tag_test",
      items: [
        { id: "a", name: "A", tags: ["ml", "python", "data"] },
        { id: "b", name: "B", tags: ["ml", "python"] },
        { id: "c", name: "C", tags: ["ml", "java"] },  // only 1 shared with a → no edge
      ],
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    const crossRefs = body.edges.filter((e: any) => e.relation === "cross_ref");
    // a↔b share "ml" + "python" (2+) → 1 edge
    // a↔c share only "ml" (1) → no edge
    // b↔c share only "ml" (1) → no edge
    expect(crossRefs.length).toBe(1);
    expect(crossRefs[0].from).toBe("a");
    expect(crossRefs[0].to).toBe("b");
  });

  // ── Explicit depends_on / produces ─────────────────────────

  it("creates explicit depends_on and produces edges", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "explicit_test",
      items: [
        { id: "a", name: "A" },
        { id: "b", name: "B", depends_on: ["a"] },
        { id: "c", name: "C", produces: ["a"] },
      ],
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    const depEdges = body.edges.filter((e: any) => e.relation === "depends_on");
    const prodEdges = body.edges.filter((e: any) => e.relation === "produces");
    expect(depEdges.length).toBe(1);
    expect(depEdges[0]).toEqual({ from: "b", to: "a", relation: "depends_on" });
    expect(prodEdges.length).toBe(1);
    expect(prodEdges[0]).toEqual({ from: "c", to: "a", relation: "produces" });
  });

  // ── Warnings for missing depends_on targets ────────────────

  it("warns when depends_on references non-existent item", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "warn_test",
      items: [
        { id: "a", name: "A", depends_on: ["ghost"] },
      ],
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.warnings.length).toBeGreaterThan(0);
    expect(body.warnings[0]).toContain("ghost");
    expect(body.warnings[0]).toContain("not in items");
    // Edge should not be created
    expect(body.edges_created).toBe(0);
  });

  // ── Type hint inference ────────────────────────────────────

  it("respects type_hint for node type", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "hint_test",
      items: [
        { id: "a", name: "A", type_hint: "flow" },
        { id: "b", name: "B", type_hint: "artifact" },
        { id: "c", name: "C", structure_type: "config" },
        { id: "d", name: "D", artifact_type: "report", content_ref: "/reports/d" },
      ],
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    const nodeMap = Object.fromEntries(body.nodes.map((n: any) => [n.id, n.type]));
    expect(nodeMap.a).toBe("flow");
    expect(nodeMap.b).toBe("artifact");
    expect(nodeMap.c).toBe("structure");
    expect(nodeMap.d).toBe("artifact");
  });

  // ── Preview mode ───────────────────────────────────────────
  it("preview returns inferred result without persisting", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register/preview`, json({
      domain: "preview_test",
      items: [
        { id: "x", name: "X", category: "Cat1" },
        { id: "y", name: "Y", category: "Cat1" },
      ],
    }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.domain).toBe("preview_test");
    // 2 items + 1 category node = 3
    expect(body.nodes_created).toBe(3);
    expect(body.categories_auto_created).toBe(1);

    // World should NOT exist after preview
    const getRes = await app.request(`${BASE}/api/v1/world/preview_test`);
    expect(getRes.status).toBe(404);
  });

  // ── Domain conflict → 409 ──────────────────────────────────

  it("returns 409 when domain already exists", async () => {
    // Create world first
    await app.request(`${BASE}/api/v1/world`, json({ domain: "dup_domain" }));

    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "dup_domain",
      items: [{ id: "a", name: "A" }],
    }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("CONFLICT");
  });

  // ── Validation errors ──────────────────────────────────────

  it("returns 400 for empty items array", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "empty_test",
      items: [],
    }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 for missing domain", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      items: [{ id: "a", name: "A" }],
    }));
    expect(res.status).toBe(400);
  });

  it("returns 400 for invalid domain format", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "has spaces!",
      items: [{ id: "a", name: "A" }],
    }));
    expect(res.status).toBe(400);
  });

  // ── Full integration: category + IO + tags combined ────────

  it("handles combined category, IO matching, and tags", async () => {
    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "full_test",
      items: [
        {
          id: "a", name: "数据采集", category: "ETL",
          outputs: [{ name: "raw_data", type: "object" }],
          tags: ["data", "pipeline", "etl"],
        },
        {
          id: "b", name: "数据清洗", category: "ETL",
          inputs: [{ name: "raw_data", type: "object" }],
          outputs: [{ name: "clean_data", type: "object" }],
          tags: ["data", "pipeline", "cleaning"],
        },
        {
          id: "c", name: "报告生成", category: "Output",
          inputs: [{ name: "clean_data", type: "object" }],
        },
      ],
    }));
    expect(res.status).toBe(201);
    const body = await res.json();

    // 3 items + 2 categories = 5 nodes
    expect(body.nodes_created).toBe(5);
    expect(body.categories_auto_created).toBe(2);

    // Edges: 3 references (ETL→a, ETL→b, Output→c) + 2 produces (a→b, b→c) + 1 cross_ref (a↔b share data+pipeline)
    const refs = body.edges.filter((e: any) => e.relation === "references");
    const prods = body.edges.filter((e: any) => e.relation === "produces");
    const xrefs = body.edges.filter((e: any) => e.relation === "cross_ref");
    expect(refs.length).toBe(3);
    expect(prods.length).toBe(2);
    expect(xrefs.length).toBe(1);
    expect(body.edges_created).toBe(6);
  });

  // ── Verify graph state after registration ──────────────────

  it("registered nodes are queryable via graph API", async () => {
    await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "query_test",
      items: [
        { id: "n1", name: "Node 1" },
        { id: "n2", name: "Node 2" },
      ],
    }));

    const res = await app.request(`${BASE}/api/v1/world/query_test/graph`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total_nodes).toBe(2);
    const ids = body.nodes.map((n: any) => n.id).sort();
    expect(ids).toEqual(["n1", "n2"]);
  });
});
