// ============================================================
// API-011: Smart World Registration — 推断引擎
// 纯函数，无副作用：从 RegisterItem[] 推断节点类型 + 自动生成边
// ============================================================

import type { RegisterItem } from "./schemas.js";
import type { AnyWorldNode } from "../object_layer/nodes.js";
import type { WorldEdge } from "../object_layer/edges.js";
import type { NodeType } from "../object_layer/nodes.js";

export interface InferenceResult {
  nodes: AnyWorldNode[];
  edges: WorldEdge[];
  categories_auto_created: number;
  warnings: string[];
}

// ── Node Type Inference ──────────────────────────────────────

function inferNodeType(item: RegisterItem): NodeType {
  if (item.type_hint) return item.type_hint;
  if (item.structure_type || item.schema) return "structure";
  if (item.artifact_type || item.content_ref) return "artifact";
  return "structure"; // default
}

// ── Slug helper ──────────────────────────────────────────────

function toSlug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

// ── Main Inference ───────────────────────────────────────────

export function inferWorld(
  domain: string,
  items: RegisterItem[],
): InferenceResult {
  const now = Date.now();
  const warnings: string[] = [];
  const nodes: AnyWorldNode[] = [];
  const edges: WorldEdge[] = [];
  const itemIds = new Set(items.map((i) => i.id));
  let edgeSeq = 0;

  function nextEdgeId(relation: string): string {
    return `${domain}_edge_${relation}_${edgeSeq++}`;
  }

  // ── 1. Build nodes from items ──────────────────────────────

  for (const item of items) {
    const type = inferNodeType(item);
    const base = {
      id: item.id,
      name: item.name,
      short_label: item.short_label || item.name.slice(0, 20),
      description: item.description || "",
      status: (item.status || "active") as "draft" | "active" | "deprecated",
      source: (item.source || "human") as "human" | "ai" | "imported",
      version: item.version || "1.0",
      domain,
      created_at: now,
      updated_at: now,
      meta: {
        ...(item.tags ? { tags: item.tags } : {}),
        ...(item.category ? { category: item.category } : {}),
        _registered: true,
      },
      ...(item.children ? { children: item.children } : {}),
    };

    switch (type) {
      case "structure": {
        const ioSchema: Record<string, any> = { ...(item.schema ?? {}) };
        if (item.inputs?.length) {
          ioSchema.inputs = Object.fromEntries(item.inputs.map((io) => [io.name, io.type]));
        }
        if (item.outputs?.length) {
          ioSchema.outputs = Object.fromEntries(item.outputs.map((io) => [io.name, io.type]));
        }
        nodes.push({
          ...base,
          type: "structure",
          structure_type: item.structure_type ?? "generic",
          schema: ioSchema,
        } as AnyWorldNode);
        break;
      }
      case "flow":
        nodes.push({
          ...base,
          type: "flow",
          inputs: (item.inputs ?? []).map((io) => io.name),
          outputs: (item.outputs ?? []).map((io) => io.name),
          steps: [],
          status: "draft",
        } as AnyWorldNode);
        break;
      case "artifact":
        nodes.push({
          ...base,
          type: "artifact",
          artifact_type: item.artifact_type ?? "generic",
          content_ref: item.content_ref ?? `ref://${domain}/${item.id}`,
          eval_metrics: {},
        } as AnyWorldNode);
        break;
    }
  }

  // ── 2. Explicit depends_on edges ───────────────────────────

  for (const item of items) {
    if (!item.depends_on) continue;
    for (const dep of item.depends_on) {
      if (!itemIds.has(dep)) {
        warnings.push(`item '${item.id}' has depends_on '${dep}' but '${dep}' not in items, skipped`);
        continue;
      }
      edges.push({
        id: nextEdgeId("depends_on"),
        from_node_id: item.id,
        to_node_id: dep,
        relation: "depends_on",
        domain,
        created_at: now,
      });
    }
  }

  // ── 3. Explicit produces edges ─────────────────────────────

  for (const item of items) {
    if (!item.produces) continue;
    for (const target of item.produces) {
      if (!itemIds.has(target)) {
        warnings.push(`item '${item.id}' has produces '${target}' but '${target}' not in items, skipped`);
        continue;
      }
      edges.push({
        id: nextEdgeId("produces"),
        from_node_id: item.id,
        to_node_id: target,
        relation: "produces",
        domain,
        created_at: now,
      });
    }
  }

  // ── 4. Category auto-creation + references edges ───────────

  const categoryMap = new Map<string, string[]>(); // category → item ids
  for (const item of items) {
    if (!item.category) continue;
    const list = categoryMap.get(item.category) ?? [];
    list.push(item.id);
    categoryMap.set(item.category, list);
  }

  let categoriesCreated = 0;
  for (const [category, memberIds] of categoryMap) {
    const slug = `category_${toSlug(category)}`;
    // Only create if no item already has this id
    if (!itemIds.has(slug)) {
      nodes.push({
        id: slug,
        type: "structure",
        name: category,
        short_label: category.slice(0, 20),
        description: `Auto-generated category: ${category}`,
        status: "active" as const,
        source: "ai" as const,
        version: "1.0",
        domain,
        created_at: now,
        updated_at: now,
        meta: { name: category, _auto_category: true },
        structure_type: "category",
        schema: {},
      } as AnyWorldNode);
      categoriesCreated++;
    }
    for (const memberId of memberIds) {
      edges.push({
        id: nextEdgeId("references"),
        from_node_id: slug,
        to_node_id: memberId,
        relation: "references",
        domain,
        created_at: now,
      });
    }
  }

  // ── 5. IO signature matching → produces edges ──────────────

  // Build output index: key = "name:type" → item id
  const outputIndex = new Map<string, string>();
  for (const item of items) {
    if (!item.outputs) continue;
    for (const out of item.outputs) {
      outputIndex.set(`${out.name}:${out.type}`, item.id);
    }
  }

  for (const item of items) {
    if (!item.inputs) continue;
    for (const inp of item.inputs) {
      const key = `${inp.name}:${inp.type}`;
      const producerId = outputIndex.get(key);
      if (producerId && producerId !== item.id) {
        edges.push({
          id: nextEdgeId("produces"),
          from_node_id: producerId,
          to_node_id: item.id,
          relation: "produces",
          domain,
          created_at: now,
        });
      }
    }
  }

  // ── 6. Shared tags (2+) → cross_ref edges ─────────────────

  const edgeSet = new Set<string>(); // dedup "a->b" and "b->a"
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    if (!a.tags || a.tags.length === 0) continue;
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      if (!b.tags || b.tags.length === 0) continue;
      const shared = a.tags.filter((t) => b.tags!.includes(t));
      if (shared.length >= 2) {
        const pairKey = [a.id, b.id].sort().join("|");
        if (!edgeSet.has(pairKey)) {
          edgeSet.add(pairKey);
          edges.push({
            id: nextEdgeId("cross_ref"),
            from_node_id: a.id,
            to_node_id: b.id,
            relation: "cross_ref",
            domain,
            meta: { shared_tags: shared },
            created_at: now,
          });
        }
      }
    }
  }

  return {
    nodes,
    edges,
    categories_auto_created: categoriesCreated,
    warnings,
  };
}
