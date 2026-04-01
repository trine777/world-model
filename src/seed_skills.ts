// ============================================================
// Seed: 从 skills/skill_index.yaml 加载世界图谱
// 用法: npx tsx src/seed_skills.ts
// 通过 Graph Write API 加载，不依赖事件系统
// ============================================================

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createApp } from "./api/server.js";

// ── 简易 YAML 解析 ──

interface OrganDef {
  name: string;
  english: string;
  stage: string;
  description: string;
  upstream: string[];
  downstream: string[];
  action_nails: Record<string, { atom: string; impl: string; description: string }>;
}

interface PipelineStage {
  stage: string;
  organs: string[];
}

function parseSkillIndex(yamlText: string): {
  pipeline: PipelineStage[];
  organs: Record<string, OrganDef>;
} {
  const pipeline: PipelineStage[] = [];
  const pipelineMatch = yamlText.match(/^pipeline:\n([\s\S]*?)(?=\n[a-z])/m);
  if (pipelineMatch) {
    const lines = pipelineMatch[1].split("\n");
    let current: PipelineStage | null = null;
    for (const line of lines) {
      const stageMatch = line.match(/- stage:\s*(\S+)/);
      if (stageMatch) {
        current = { stage: stageMatch[1], organs: [] };
        pipeline.push(current);
      }
      const organsMatch = line.match(/organs:\s*\[([^\]]+)\]/);
      if (organsMatch && current) {
        current.organs = organsMatch[1].split(",").map((s) => s.trim());
      }
    }
  }

  const organs: Record<string, OrganDef> = {};
  const organSectionMatch = yamlText.match(/^organs:\n([\s\S]*?)(?=\n# ─+\n# 快速查找|\nlookup:)/m);
  const organSection = organSectionMatch ? organSectionMatch[1] : "";
  const organBlocks = organSection.split(/\n  (?=[a-z_]+:\n)/);


  for (const block of organBlocks) {
    const idMatch = block.match(/^([a-z_]+):/m);
    if (!idMatch) continue;
    const id = idMatch[1];
    if (id === "name" || id === "english") continue;

    const nameMatch = block.match(/name:\s*(.+)/);
    const englishMatch = block.match(/english:\s*(.+)/);
    const stageMatch = block.match(/stage:\s*(\S+)/);
    const descMatch = block.match(/description:\s*(.+)/);
    if (!stageMatch) continue;

    const upMatch = block.match(/upstream:\s*\[([^\]]*)\]/);
    const downMatch = block.match(/downstream:\s*\[([^\]]*)\]/);
    const upstream = upMatch ? upMatch[1].split(",").map((s) => s.trim()).filter(Boolean) : [];
    const downstream = downMatch ? downMatch[1].split(",").map((s) => s.trim()).filter(Boolean) : [];

    const actionNails: Record<string, { atom: string; impl: string; description: string }> = {};
    const nailSection = block.split("action_nails:")[1]?.split(/\n    organ_file:|human_interface:/)[0] ?? "";
    const nailBlocks = nailSection.split(/\n      (?=[a-z_]+:(?:\n| ))/);
    for (const nb of nailBlocks) {
      const nailIdMatch = nb.match(/^([a-z_]+):/m);
      if (!nailIdMatch) continue;
      const nailId = nailIdMatch[1];
      if (nailId === "atom" || nailId === "impl" || nailId === "description" || nailId === "file") continue;
      const atomMatch = nb.match(/atom:\s*(.+)/);
      const implMatch = nb.match(/impl:\s*(\S+)/);
      const nailDescMatch = nb.match(/description:\s*(.+)/);
      if (atomMatch && implMatch) {
        actionNails[nailId] = {
          atom: atomMatch[1].trim(),
          impl: implMatch[1].trim(),
          description: nailDescMatch?.[1]?.trim() ?? nailId,
        };
      }
    }

    organs[id] = {
      name: nameMatch?.[1]?.trim() ?? id,
      english: englishMatch?.[1]?.trim() ?? id,
      stage: stageMatch[1],
      description: descMatch?.[1]?.trim() ?? "",
      upstream,
      downstream,
      action_nails: actionNails,
    };
  }

  return { pipeline, organs };
}

// ── Build batch payload ──

function buildBatch(pipeline: PipelineStage[], organs: Record<string, OrganDef>) {
  const nodes: any[] = [];
  const edges: any[] = [];
  let edgeIdx = 0;

  // Stage nodes
  for (const s of pipeline) {
    nodes.push({
      id: `stage_${s.stage}`,
      type: "structure",
      structure_type: "pipeline_stage",
      schema: { organs: s.organs, order: pipeline.indexOf(s) },
      meta: { stage: s.stage },
    });
  }

  // Stage pipeline edges
  for (let i = 1; i < pipeline.length; i++) {
    edges.push({
      id: `edge_pipeline_${edgeIdx++}`,
      from_node_id: `stage_${pipeline[i - 1].stage}`,
      to_node_id: `stage_${pipeline[i].stage}`,
      relation: "depends_on",
    });
  }

  // Organ nodes + edges
  const organIds = new Set(Object.keys(organs));
  for (const [organId, organ] of Object.entries(organs)) {
    nodes.push({
      id: `organ_${organId}`,
      type: "structure",
      structure_type: "organ",
      schema: {
        stage: organ.stage,
        nail_count: Object.keys(organ.action_nails).length,
        upstream: organ.upstream,
        downstream: organ.downstream,
      },
      meta: {
        name: organ.name,
        english: organ.english,
        description: organ.description,
      },
    });

    // Stage → organ
    edges.push({
      id: `edge_ref_${edgeIdx++}`,
      from_node_id: `stage_${organ.stage}`,
      to_node_id: `organ_${organId}`,
      relation: "references",
    });

    // Nail nodes + organ → nail
    for (const [nailId, nail] of Object.entries(organ.action_nails)) {
      nodes.push({
        id: `nail_${nailId}`,
        type: "structure",
        structure_type: "action_nail",
        schema: { atom: nail.atom, impl: nail.impl },
        meta: { organ: organId, description: nail.description },
      });
      edges.push({
        id: `edge_nail_${edgeIdx++}`,
        from_node_id: `organ_${organId}`,
        to_node_id: `nail_${nailId}`,
        relation: "produces",
      });
    }

    // Organ downstream dependencies
    for (const down of organ.downstream) {
      if (organIds.has(down)) {
        edges.push({
          id: `edge_dep_${edgeIdx++}`,
          from_node_id: `organ_${organId}`,
          to_node_id: `organ_${down}`,
          relation: "depends_on",
        });
      }
    }
  }

  return { nodes, edges };
}

// ── Main ──

async function main() {
  const yamlPath = resolve(process.cwd(), "skills/skill_index.yaml");
  const yamlText = readFileSync(yamlPath, "utf-8");
  const { pipeline, organs } = parseSkillIndex(yamlText);

  const totalNails = Object.values(organs).reduce((sum, o) => sum + Object.keys(o.action_nails).length, 0);
  console.log(`📋 Parsed: ${pipeline.length} stages, ${Object.keys(organs).length} organs, ${totalNails} nails`);

  const { app } = createApp();
  const BASE = "http://localhost";
  const json = (body: unknown) => ({
    method: "POST" as const,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  // 1. Create world
  const createRes = await app.request(`${BASE}/api/v1/world`, json({
    domain: "digital_infrastructure",
    meta: {
      name: "数字基础设施器官系统",
      english: "Digital Infrastructure Organ System",
    },
  }));
  console.log(`🌍 Create world: ${createRes.status}`);

  // 2. Batch load graph
  const batch = buildBatch(pipeline, organs);
  console.log(`📦 Batch: ${batch.nodes.length} nodes, ${batch.edges.length} edges`);

  const batchRes = await app.request(
    `${BASE}/api/v1/world/digital_infrastructure/graph/batch`,
    json(batch),
  );
  const batchBody = await batchRes.json() as any;
  console.log(`✅ Loaded: ${batchBody.added_nodes} nodes, ${batchBody.added_edges} edges`);
  if (batchBody.errors?.length > 0) {
    console.log(`⚠️  Errors: ${batchBody.errors.length}`);
    for (const err of batchBody.errors) {
      console.log(`   ${err.kind}[${err.index}]: ${err.message}`);
    }
  }

  // 3. Verify
  const stateRes = await app.request(`${BASE}/api/v1/world/digital_infrastructure/state`);
  const state = await stateRes.json() as any;
  console.log(`\n📊 World state: ${state.node_count} nodes, ${state.edge_count} edges`);

  const vizRes = await app.request(`${BASE}/api/v1/world/digital_infrastructure/viz/graph`);
  const viz = await vizRes.json() as any;
  console.log(`🎯 Viz graph: ${viz.nodes.length} nodes, ${viz.links.length} links`);
  console.log(`\n🚀 Done! Start server with: npx tsx src/main.ts`);
  console.log(`   Then open: http://localhost:3001/dashboard`);
}

main().catch(console.error);
