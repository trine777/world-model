#!/usr/bin/env node
// ============================================================
// image_world — 图片 → 世界模型
//
// 用法：
//   npx tsx scripts/image_world.ts ./diagram.png
//   npx tsx scripts/image_world.ts --write --domain demo_world ./a.png ./b.png
//
// 流程：
//   1. 多模态 LLM 读图，抽取 world / entities / relations / flows / gaps / actions
//   2. 可选：写入 WM（POST /world/register），补 references 边
//   3. 可选：跑 reasoning + guidance，输出"可能要做什么"
// ============================================================

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { extname, basename } from "node:path";
import { pathToFileURL } from "node:url";
import { loadConfig } from "../src/shared/config.js";
import { LLMService } from "../src/shared/llm_service.js";
import { OpenAICompatibleClient } from "../src/shared/openai_compatible_client.js";
import type { LlmImage } from "../src/shared/llm_service.js";

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export type EntityKind =
  | "component" | "service" | "database" | "external" | "person" | "process" | "artifact";

export interface WorldSpec {
  world: { name: string; description: string; purpose: string };
  entities: Array<{ id: string; name: string; kind: EntityKind; description?: string }>;
  relations: Array<{ from: string; to: string; relation: "depends_on" | "produces" | "references"; label?: string }>;
  flows: Array<{ name: string; steps: string[] }>;
  observations: string[];
  gaps: Array<{ description: string; severity: "low" | "medium" | "high"; evidence?: string }>;
  recommended_actions: Array<{ priority: "critical" | "high" | "medium" | "low"; action: string; rationale?: string }>;
}

interface CliArgs {
  files: string[];
  write: boolean;
  domain?: string;
  apiUrl: string;
  apiKey?: string;
  out?: string;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    files: [],
    write: false,
    apiUrl: process.env.WORLD_MODEL_URL ?? "http://localhost:3001",
    apiKey: process.env.API_KEY,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--write") args.write = true;
    else if (a === "--domain") args.domain = argv[++i];
    else if (a === "--api-url") args.apiUrl = argv[++i];
    else if (a === "--api-key") args.apiKey = argv[++i];
    else if (a === "--out") args.out = argv[++i];
    else if (a === "--help" || a === "-h") {
      printHelp();
      process.exit(0);
    } else if (a.startsWith("-")) {
      throw new Error(`未知参数: ${a}`);
    } else {
      args.files.push(a);
    }
  }
  return args;
}

function printHelp(): void {
  console.log(`图片 → 世界模型

用法:
  npx tsx scripts/image_world.ts [options] <image...>

Options:
  --write              写入 WM（默认只分析，不建图）
  --domain <name>      写入时的 world domain（默认由世界名生成）
  --api-url <url>      WM 地址，默认 http://localhost:3001
  --api-key <key>      API Key，默认读 API_KEY 环境变量 / .env
  --out <path>         把抽取结果 + 推理结果保存为 JSON
`);
}

function buildPrompt(fileCount: number): string {
  return `你是世界建模器。阅读用户提供的 ${fileCount} 张图片（可能是架构图、流程图、白板、UI 截图或文档照片）。
这些图片可能从不同角度描述同一个“世界”。请合并信息，抽取它描述的世界。

只输出严格 JSON，不要 Markdown 代码块，不要解释。格式：
{
  "world": {"name": "...", "description": "...", "purpose": "..."},
  "entities": [{"id": "ascii_snake_case", "name": "...", "kind": "component|service|database|external|person|process|artifact", "description": "..."}],
  "relations": [{"from": "entity_id", "to": "entity_id", "relation": "depends_on|produces|references", "label": "..."}],
  "flows": [{"name": "...", "steps": ["entity_id"]}],
  "observations": ["图中可见的客观事实"],
  "gaps": [{"description": "...", "severity": "low|medium|high", "evidence": "..."}],
  "recommended_actions": [{"priority": "critical|high|medium|low", "action": "...", "rationale": "..."}]
}

约束：
- entity id 必须唯一、ASCII snake_case；所有自然语言字段（name/description/gaps/actions 等）用中文。
- relations 只能引用已定义的 entity id。
- 不要臆测图中不存在的东西；不确定的写入 observations 或 gaps。
- recommended_actions 要是可执行的下一步，而不是泛泛建议。`;
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : trimmed).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(candidate.slice(start, end + 1));
    throw new Error("模型没有返回可解析的 JSON");
  }
}

function slug(raw: unknown, fallback: string): string {
  const s = String(raw ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return s || fallback;
}

const KINDS = new Set<EntityKind>([
  "component", "service", "database", "external", "person", "process", "artifact",
]);
const RELATIONS = new Set(["depends_on", "produces", "references"]);
const PRIORITIES = new Set(["critical", "high", "medium", "low"]);
const SEVERITIES = new Set(["low", "medium", "high"]);

/** 把模型输出归一化：id、去重、过滤悬空关系 */
export function normalizeSpec(raw: any): { spec: WorldSpec; warnings: string[] } {
  const warnings: string[] = [];
  const worldRaw = raw?.world ?? {};
  const world = {
    name: String(worldRaw.name ?? "Image World"),
    description: String(worldRaw.description ?? ""),
    purpose: String(worldRaw.purpose ?? ""),
  };

  const idMap = new Map<string, string>();
  const used = new Set<string>();
  const entities: WorldSpec["entities"] = [];

  (Array.isArray(raw?.entities) ? raw.entities : []).forEach((e: any, i: number) => {
    const originalId = String(e?.id ?? "");
    let id = slug(originalId || e?.name, `entity_${i + 1}`);
    while (used.has(id)) id = `${id}_${i + 1}`;
    used.add(id);
    if (originalId && originalId !== id) idMap.set(originalId, id);
    const kind: EntityKind = KINDS.has(e?.kind) ? e.kind : "component";
    entities.push({
      id,
      name: String(e?.name ?? id),
      kind,
      description: String(e?.description ?? ""),
    });
  });

  const resolve = (id: unknown): string | undefined => {
    const s = String(id ?? "");
    return idMap.get(s) ?? (used.has(s) ? s : undefined);
  };

  const relations: WorldSpec["relations"] = [];
  for (const r of Array.isArray(raw?.relations) ? raw.relations : []) {
    const from = resolve(r?.from);
    const to = resolve(r?.to);
    if (!from || !to) {
      warnings.push(`跳过悬空关系: ${r?.from} -> ${r?.to}`);
      continue;
    }
    if (!RELATIONS.has(r?.relation)) {
      warnings.push(`跳过未知关系类型: ${r?.relation}`);
      continue;
    }
    relations.push({ from, to, relation: r.relation, label: String(r?.label ?? "") });
  }

  const flows: WorldSpec["flows"] = [];
  for (const f of Array.isArray(raw?.flows) ? raw.flows : []) {
    const steps = (Array.isArray(f?.steps) ? f.steps : [])
      .map(resolve)
      .filter((x: string | undefined): x is string => Boolean(x));
    if (steps.length > 0) flows.push({ name: String(f?.name ?? "flow"), steps });
  }

  const gaps = (Array.isArray(raw?.gaps) ? raw.gaps : [])
    .filter((g: any) => g && typeof g.description === "string")
    .map((g: any) => ({
      description: g.description,
      severity: (SEVERITIES.has(g.severity) ? g.severity : "medium") as WorldSpec["gaps"][number]["severity"],
      evidence: g.evidence ? String(g.evidence) : undefined,
    }));

  const actions = (Array.isArray(raw?.recommended_actions) ? raw.recommended_actions : [])
    .filter((a: any) => a && typeof a.action === "string")
    .map((a: any) => ({
      priority: (PRIORITIES.has(a.priority) ? a.priority : "medium") as WorldSpec["recommended_actions"][number]["priority"],
      action: a.action,
      rationale: a.rationale ? String(a.rationale) : undefined,
    }));

  return {
    spec: {
      world,
      entities,
      relations,
      flows,
      observations: (Array.isArray(raw?.observations) ? raw.observations : []).map(String),
      gaps,
      recommended_actions: actions,
    },
    warnings,
  };
}

function toItems(spec: WorldSpec): any[] {
  const entityIds = new Set(spec.entities.map((e) => e.id));
  const items: any[] = [];
  const flowIds = new Set<string>();

  for (const e of spec.entities) {
    const typeHint = e.kind === "process" ? "flow" : e.kind === "artifact" ? "artifact" : "structure";
    const item: any = {
      id: e.id,
      name: e.name,
      short_label: e.id.slice(0, 20),
      description: e.description,
      source: "ai",
      category: e.kind,
      type_hint: typeHint,
      depends_on: spec.relations
        .filter((r) => r.from === e.id && r.relation === "depends_on")
        .map((r) => r.to),
      produces: spec.relations
        .filter((r) => r.from === e.id && r.relation === "produces")
        .map((r) => r.to),
    };
    if (typeHint === "structure") {
      item.structure_type =
        e.kind === "database" ? "database"
        : e.kind === "external" ? "external_system"
        : e.kind === "person" ? "actor"
        : e.kind === "service" ? "service"
        : "component";
      item.schema = {};
    }
    if (typeHint === "artifact") {
      item.artifact_type = "image_extracted";
      item.content_ref = `image://${e.id}`;
    }
    items.push(item);
  }

  // 流程节点：把 flows 也建模成 flow 节点，并引用步骤实体
  for (const f of spec.flows) {
    let id = `flow_${slug(f.name, "process")}`;
    while (entityIds.has(id) || flowIds.has(id)) id = `${id}_x`;
    flowIds.add(id);
    items.push({
      id,
      name: f.name,
      short_label: f.name.slice(0, 20),
      description: `流程：${f.steps.join(" → ")}`,
      source: "ai",
      category: "process",
      type_hint: "flow",
      inputs: [],
      outputs: [],
    });
  }

  // 建议动作：作为 draft structure 存进世界，agent 可直接查询"要做什么"
  spec.recommended_actions.forEach((a, i) => {
    items.push({
      id: `action_${i + 1}`,
      name: a.action.slice(0, 100),
      short_label: `action_${i + 1}`,
      description: a.rationale ?? a.action,
      source: "ai",
      category: "action",
      type_hint: "structure",
      structure_type: "action_item",
      status: "draft",
      tags: [a.priority],
    });
  });

  return items;
}

async function callApi(baseUrl: string, apiKey: string | undefined, method: string, path: string, body?: unknown): Promise<any> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: any;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status}: ${String(text).slice(0, 300)}`);
  }
  return data;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.files.length === 0) {
    printHelp();
    process.exit(2);
  }
  for (const f of args.files) {
    if (!existsSync(f)) throw new Error(`文件不存在: ${f}`);
  }

  const config = loadConfig();
  const wmApiKey = args.apiKey ?? process.env.API_KEY;
  const { provider, apiKey, baseUrl, model } = config.llm;
  if (provider === "none" || !apiKey) throw new Error("未配置 LLM（LLM_PROVIDER / LLM_API_KEY）");
  if (provider === "anthropic") throw new Error("image_world 目前需要 OpenAI 兼容 provider（openai / dashscope / kimi）");

  const images: LlmImage[] = args.files.map((f) => {
    const ext = extname(f).toLowerCase();
    const mime = MIME[ext];
    if (!mime) throw new Error(`不支持的图片格式: ${f}`);
    return { mime, data: readFileSync(f).toString("base64") };
  });

  console.log(`🖼  读取 ${args.files.length} 张图片 · provider=${provider} model=${model}`);

  const client = new OpenAICompatibleClient({
    apiKey,
    baseUrl,
    model,
    maxTokens: 4096,
  });
  const service = new LLMService(client);
  const res = await service.complete({
    priority: "reasoning",
    prompt: buildPrompt(args.files.length),
    images,
    timeout_ms: 180000,
    // DeepSeek Flash 默认 thinking 很重；low 足够做结构化抽取
    ...(provider === "openai" ? { reasoning_effort: "low" as const } : {}),
  });

  if (!res.content.trim()) {
    throw new Error("模型返回空内容（可能是思考 token 耗尽；可调大 max_tokens）");
  }

  let parsed: unknown;
  try {
    parsed = extractJson(res.content);
  } catch (err) {
    const rawPath = args.out ? `${args.out}.raw.txt` : "/tmp/image_world_raw.txt";
    writeFileSync(rawPath, res.content);
    throw new Error(`${(err as Error).message}；原始输出已保存到 ${rawPath}`);
  }

  const { spec, warnings } = normalizeSpec(parsed);
  if (spec.entities.length === 0) throw new Error("模型没有抽取到任何实体");

  console.log(`\n🌍 ${spec.world.name}`);
  if (spec.world.description) console.log(`   ${spec.world.description}`);
  if (spec.world.purpose) console.log(`   目的：${spec.world.purpose}`);
  console.log(`\n实体 ${spec.entities.length} · 关系 ${spec.relations.length} · 流程 ${spec.flows.length} · 缺口 ${spec.gaps.length} · 建议 ${spec.recommended_actions.length}`);
  if (warnings.length) console.log(`⚠️  ${warnings.length} 条警告：${warnings.slice(0, 3).join("；")}`);

  console.log("\n实体：");
  for (const e of spec.entities) console.log(`  - ${e.id} [${e.kind}] ${e.name}`);

  if (spec.gaps.length) {
    console.log("\n缺口：");
    for (const g of spec.gaps) console.log(`  - [${g.severity}] ${g.description}`);
  }
  if (spec.recommended_actions.length) {
    console.log("\n建议动作：");
    for (const a of spec.recommended_actions) console.log(`  - [${a.priority}] ${a.action}`);
  }

  let result: any = { spec, warnings };

  if (args.write) {
    const domain = args.domain ?? (slug(spec.world.name, `image_world_${Date.now()}`));
    const items = toItems(spec);
    const meta = {
      name: spec.world.name,
      description: spec.world.description,
      purpose: spec.world.purpose,
      source: "image",
      source_images: args.files.map((f) => basename(f)),
      extracted_at: Date.now(),
      vision_model: model,
      observations: spec.observations,
    };

    console.log(`\n📦 写入世界 '${domain}'（${items.length} 个节点）...`);
    const reg = await callApi(args.apiUrl, wmApiKey, "POST", "/world/register", { domain, meta, items });
    console.log(`   节点 ${reg.nodes_created} · 边 ${reg.edges_created} · 自动分类 ${reg.categories_auto_created}`);

    // references 边（register 只接受 depends_on / produces）
    const refs = spec.relations.filter((r) => r.relation === "references");
    for (let i = 0; i < refs.length; i++) {
      await callApi(args.apiUrl, wmApiKey, "POST", `/world/${encodeURIComponent(domain)}/graph/edge`, {
        id: `img_ref_${Date.now()}_${i}`,
        from_node_id: refs[i].from,
        to_node_id: refs[i].to,
        relation: "references",
      }).catch((err) => console.log(`   ⚠️  references 边跳过: ${err.message}`));
    }

    // flow 节点 → steps 的 references
    const flowItems = items.filter((i) => i.type_hint === "flow" && i.id.startsWith("flow_"));
    for (let i = 0; i < flowItems.length; i++) {
      const flow = spec.flows[i];
      if (!flow) continue;
      for (let j = 0; j < flow.steps.length; j++) {
        await callApi(args.apiUrl, wmApiKey, "POST", `/world/${encodeURIComponent(domain)}/graph/edge`, {
          id: `img_flow_ref_${Date.now()}_${i}_${j}`,
          from_node_id: flowItems[i].id,
          to_node_id: flow.steps[j],
          relation: "references",
        }).catch(() => {});
      }
    }

    // 把图片语义缺口写成 signal 节点（WM 的观测层）
    let signalCount = 0;
    const gapSignalIds: string[] = [];
    const stamp = Date.now();
    for (let i = 0; i < spec.gaps.length; i++) {
      const g = spec.gaps[i];
      const haystack = `${g.description} ${g.evidence ?? ""}`.toLowerCase();
      const subjects = spec.entities
        .filter((e) => haystack.includes(e.name.toLowerCase()) || haystack.includes(e.id))
        .map((e) => e.id);
      const signalId = `gap_signal_${i + 1}`;
      try {
        await callApi(args.apiUrl, wmApiKey, "POST", `/world/${encodeURIComponent(domain)}/graph/node`, {
          id: signalId,
          type: "signal",
          name: g.description.slice(0, 80),
          short_label: `gap_${i + 1}`,
          description: g.description,
          status: "active",
          source: "ai",
          signal_type: "anomaly_detected",
          severity: g.severity === "high" ? "critical" : g.severity === "medium" ? "warn" : "info",
          confidence: 0.7,
          subject_node_ids: subjects,
          payload: {
            evidence: g.evidence ?? "",
            origin: "image_world",
            image_files: args.files.map((f) => basename(f)),
          },
          meta: { origin: "image_world" },
        });
        signalCount++;
        gapSignalIds.push(signalId);

        // 把 gap 信号挂到相关实体，避免成为孤立节点
        for (let s = 0; s < subjects.length; s++) {
          await callApi(args.apiUrl, wmApiKey, "POST", `/world/${encodeURIComponent(domain)}/graph/edge`, {
            id: `img_gap_ref_${stamp}_${i + 1}_${s + 1}`,
            from_node_id: signalId,
            to_node_id: subjects[s],
            relation: "references",
          }).catch(() => {});
        }
      } catch (err) {
        console.log(`   ⚠️  signal 写入跳过: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (signalCount > 0) console.log(`   signal 节点 ${signalCount}（图片语义缺口）`);

    // 建议动作 → 对应缺口（按顺序），让 action 不是孤立节点
    const actionCount = spec.recommended_actions.length;
    for (let i = 0; i < Math.min(actionCount, gapSignalIds.length); i++) {
      await callApi(args.apiUrl, wmApiKey, "POST", `/world/${encodeURIComponent(domain)}/graph/edge`, {
        id: `img_action_ref_${stamp}_${i + 1}`,
        from_node_id: `action_${i + 1}`,
        to_node_id: gapSignalIds[i],
        relation: "references",
      }).catch(() => {});
    }

    const reasoning = await callApi(args.apiUrl, wmApiKey, "POST", `/world/${encodeURIComponent(domain)}/reasoning/run`, {
      modules: ["gap", "composition", "evolution"],
    });
    const guidance = await callApi(args.apiUrl, wmApiKey, "GET", `/world/${encodeURIComponent(domain)}/guidance`);
    const report = reasoning?.report ?? {};

    console.log(`\n🧠 推理：gaps=${report.gaps?.length ?? 0} composition=${report.composition_candidates?.length ?? 0} evolution=${report.evolution_candidates?.length ?? 0}`);
    console.log(`📊 健康：${guidance?.health?.score ?? "?"}/100 · ${guidance?.health?.label ?? ""}`);
    for (const a of (guidance?.actions ?? []).slice(0, 5)) {
      console.log(`  - [${a.priority}] ${a.title}`);
    }
    result = { spec, warnings, domain, register: reg, signals: signalCount, reasoning: report, guidance };
  }

  if (args.out) {
    writeFileSync(args.out, JSON.stringify(result, null, 2));
    console.log(`\n💾 结果已保存：${args.out}`);
  }
  if (!args.write) console.log("\n（dry-run；加 --write 可写入 WM 并跑推理）");
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((err) => {
    console.error(`❌ ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
