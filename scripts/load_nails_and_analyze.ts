#!/usr/bin/env npx tsx
// ============================================================
// 从灵钉冶坊成品库加载器官钉到世界模型，运行推理分析
// 用法: npx tsx scripts/load_nails_and_analyze.ts
// ============================================================

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { createApp } from "../src/api/server.js";
import { Logger } from "../src/shared/logger.js";

const NAIL_LIB = "/Users/trine/风隐元枢/灵钉冶坊/成品库";
const DOMAIN = "organ_nail_world";

// ── Nail info ──

interface NailInfo {
  id: string;
  type: string;
  version: string;
  family: string;
  organ: string;
  domainGroup: string;
  filePath: string;
  ioInputFields: Record<string, string>;
  ioOutputFields: Record<string, string>;
  scopeIncludes: string[];
  scopeExcludes: string[];
  actionNails: string[];
  description: string;
  status: string;
  atomFormula: string;
  structure: string;
}

// ── Better IO extraction using grep-style approach ──

function extractIOFields(text: string): {
  input: Record<string, string>;
  output: Record<string, string>;
} {
  const result = { input: {} as Record<string, string>, output: {} as Record<string, string> };

  // Find io_schema or signature block, then extract input/output properties
  const ioStart = text.search(/^\s+(io_schema|signature):\s*$/m);
  if (ioStart === -1) return result;

  const ioText = text.slice(ioStart);
  const lines = ioText.split("\n");

  // Track state: which direction (input/output) and whether we're in properties
  let direction: "input" | "output" | null = null;
  let inProps = false;
  let propsIndent = -1;
  let currentField: string | null = null;
  let currentFieldIndent = -1;

  for (const line of lines) {
    const trimmed = line.trimStart();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const indent = line.length - trimmed.length;

    // Detect input:/output: at a reasonable indent level
    if (/^input:\s*$/.test(trimmed) || trimmed === "input:") {
      direction = "input";
      inProps = false;
      continue;
    }
    if (/^output:\s*$/.test(trimmed) || trimmed === "output:") {
      direction = "output";
      inProps = false;
      continue;
    }

    if (!direction) continue;

    // Detect properties:
    if (trimmed === "properties:") {
      inProps = true;
      propsIndent = indent;
      currentField = null;
      continue;
    }

    if (!inProps) continue;

    // Exit properties if dedented back
    if (indent <= propsIndent && trimmed !== "properties:") {
      // Could be a new input/output section
      if (/^(input|output|required|type):/.test(trimmed)) {
        if (trimmed.startsWith("output")) { direction = "output"; inProps = false; }
        else if (trimmed.startsWith("input")) { direction = "input"; inProps = false; }
        else { inProps = false; }
      }
      continue;
    }

    // Field detection: word at propsIndent + 2..6
    const fieldMatch = trimmed.match(/^(\w+):\s*$/);
    if (fieldMatch && indent > propsIndent && indent <= propsIndent + 6) {
      const name = fieldMatch[1];
      if (!["items", "required", "properties", "enum"].includes(name)) {
        currentField = name;
        currentFieldIndent = indent;
        result[direction][name] = "any"; // default
      }
      continue;
    }

    // Type detection under a field
    if (currentField && indent > currentFieldIndent) {
      const typeMatch = trimmed.match(/^type:\s*(\w+)/);
      if (typeMatch) {
        result[direction][currentField] = typeMatch[1];
      }
      // If we hit description, that's fine, keep going
    }

    // If we hit something at currentField's indent, reset currentField
    if (currentField && indent <= currentFieldIndent && trimmed.match(/^\w+:/)) {
      const newField = trimmed.match(/^(\w+):\s*$/);
      if (newField && !["items", "required", "properties", "enum"].includes(newField[1])) {
        currentField = newField[1];
        currentFieldIndent = indent;
        result[direction][currentField] = "any";
      } else {
        currentField = null;
      }
    }
  }

  return result;
}

function extractNailInfo(yamlText: string, filePath: string, domainGroup: string, organ: string): NailInfo | null {
  const idMatch = yamlText.match(/^\s+id:\s*(.+)/m);
  const typeMatch = yamlText.match(/^\s+type:\s*(organ_nail|action_nail)/m);
  if (!idMatch || !typeMatch) return null;

  const versionMatch = yamlText.match(/^\s+version:\s*(.+)/m);
  const familyMatch = yamlText.match(/^\s+family:\s*(.+)/m);
  const statusMatch = yamlText.match(/status:\s*(active|deprecated|draft)/m);
  const formulaMatch = yamlText.match(/formula:\s*["']?(.+?)["']?\s*$/m);
  const structureMatch = yamlText.match(/structure:\s*(.+)/m);

  const io = extractIOFields(yamlText);

  // Scope
  const scopeIncludes: string[] = [];
  const scopeExcludes: string[] = [];
  const incBlock = yamlText.match(/includes:\s*\n((?:\s+-\s*.+\n)+)/);
  if (incBlock) for (const m of incBlock[1].matchAll(/-\s*["']?(.+?)["']?\s*$/gm)) scopeIncludes.push(m[1]);
  const excBlock = yamlText.match(/excludes:\s*\n((?:\s+-\s*.+\n)+)/);
  if (excBlock) for (const m of excBlock[1].matchAll(/-\s*["']?(.+?)["']?\s*$/gm)) scopeExcludes.push(m[1]);

  // Action nails
  const actionNails: string[] = [];
  const actBlock = yamlText.match(/action_nails:\s*\n([\s\S]*?)(?=\n\s{4}call_chain:|\n\s{2}\w+:)/);
  if (actBlock) for (const m of actBlock[1].matchAll(/id:\s*(\w+)/g)) actionNails.push(m[1]);

  const descMatch = yamlText.match(/scope:\s*\n\s+description:\s*(.+)/);
  const desc2 = yamlText.match(/^\s+description:\s*(.+)/m);

  return {
    id: idMatch[1].trim(),
    type: typeMatch[1].trim(),
    version: versionMatch?.[1]?.trim() ?? "unknown",
    family: familyMatch?.[1]?.trim() ?? idMatch[1].trim(),
    organ,
    domainGroup,
    filePath,
    ioInputFields: io.input,
    ioOutputFields: io.output,
    scopeIncludes,
    scopeExcludes,
    actionNails,
    description: descMatch?.[1]?.trim() ?? desc2?.[1]?.trim() ?? "",
    status: statusMatch?.[1]?.trim() ?? "active",
    atomFormula: formulaMatch?.[1]?.trim() ?? "",
    structure: structureMatch?.[1]?.trim() ?? "",
  };
}

// ── Scan library ──

function scanNailLibrary(libPath: string): NailInfo[] {
  const nails: NailInfo[] = [];

  function scanDir(dir: string, domainGroup: string, organ: string) {
    const versionsDir = resolve(dir, "versions");
    if (existsSync(versionsDir) && statSync(versionsDir).isDirectory()) {
      for (const file of readdirSync(versionsDir).filter(f => f.endsWith(".yaml"))) {
        try {
          const text = readFileSync(resolve(versionsDir, file), "utf-8");
          const info = extractNailInfo(text, resolve(versionsDir, file), domainGroup, organ);
          if (info) nails.push(info);
        } catch { /* skip */ }
      }
    }
    // Recurse into subdirectories (e.g. contract_c/alignment_chamber/gap_reporter)
    for (const sub of readdirSync(dir).filter(d => {
      const p = resolve(dir, d);
      return statSync(p).isDirectory() && d !== "versions" && d !== "output" && d !== "docs" && d !== "flow_city" && d !== "missing_nails";
    })) {
      scanDir(resolve(dir, sub), domainGroup, `${organ}/${sub}`);
    }
  }

  for (const domain of readdirSync(libPath).filter(d => {
    const p = resolve(libPath, d);
    return statSync(p).isDirectory() && !d.startsWith("_") && d !== "tools";
  })) {
    for (const organ of readdirSync(resolve(libPath, domain)).filter(d => {
      const p = resolve(libPath, domain, d);
      return statSync(p).isDirectory();
    })) {
      scanDir(resolve(libPath, domain, organ), domain, organ);
    }
  }

  return nails;
}

// ── Build graph ──

function buildGraphPayload(nails: NailInfo[]) {
  const nodes: any[] = [];
  const edges: any[] = [];
  let ei = 0;
  const nailIdSet = new Set<string>();

  // Domain group nodes
  for (const d of [...new Set(nails.map(n => n.domainGroup))]) {
    nodes.push({
      id: `domain_${d}`, type: "structure", version: "1.0.0",
      structure_type: "domain_group", schema: { domain: d },
      meta: { name: d },
    });
  }

  // Nail nodes
  for (const nail of nails) {
    const nodeId = `nail_${nail.id}`;
    if (nailIdSet.has(nodeId)) continue;
    nailIdSet.add(nodeId);

    nodes.push({
      id: nodeId, type: "structure", version: nail.version,
      structure_type: nail.type === "organ_nail" ? "organ_nail_io" : "action_nail_io",
      schema: {
        input: Object.keys(nail.ioInputFields).length > 0 ? nail.ioInputFields : undefined,
        output: Object.keys(nail.ioOutputFields).length > 0 ? nail.ioOutputFields : undefined,
      },
      meta: {
        name: nail.id,
        description: nail.description,
        family: nail.family,
        domain: nail.domainGroup,
        organ: nail.organ,
        nail_type: nail.type,
      },
    });

    // Link to domain
    edges.push({
      id: `e_${ei++}`, from_node_id: `domain_${nail.domainGroup}`,
      to_node_id: nodeId, relation: "references" as const,
    });

    // Organ nail → action nail dependencies
    if (nail.type === "organ_nail") {
      for (const actionId of nail.actionNails) {
        if (nails.some(n => n.id === actionId)) {
          edges.push({
            id: `e_${ei++}`, from_node_id: nodeId,
            to_node_id: `nail_${actionId}`, relation: "depends_on" as const,
          });
        }
      }
    }
  }

  // Flow nodes from organ nail compositions
  for (const nail of nails) {
    if (nail.type !== "organ_nail" || nail.actionNails.length === 0) continue;
    const nodeId = `nail_${nail.id}`;
    if (!nailIdSet.has(nodeId)) continue;

    // Only create flow if all action nails exist
    const allExist = nail.actionNails.every(a => nailIdSet.has(`nail_${a}`));
    if (!allExist) continue;

    const flowId = `flow_${nail.id}`;
    const lastAction = nail.actionNails[nail.actionNails.length - 1];
    nodes.push({
      id: flowId, type: "flow", version: "1.0.0",
      inputs: [nodeId], outputs: [`nail_${lastAction}`],
      steps: nail.actionNails.map((a, i) => ({
        step_id: `s${i + 1}`, name: a,
        inputs: i === 0 ? [nodeId] : [`nail_${nail.actionNails[i - 1]}`],
        outputs: [`nail_${a}`],
      })),
      status: "active",
      meta: { name: `${nail.id} 调用链`, domain: nail.domainGroup },
    });

    edges.push({ id: `e_${ei++}`, from_node_id: flowId, to_node_id: nodeId, relation: "depends_on" as const });
    edges.push({ id: `e_${ei++}`, from_node_id: flowId, to_node_id: `nail_${lastAction}`, relation: "produces" as const });
  }

  return { nodes, edges };
}

// ── Direct analysis (doesn't rely on reasoning engine) ──

function analyzeDirectly(nails: NailInfo[]) {
  const organNails = nails.filter(n => n.type === "organ_nail");
  const actionNails = nails.filter(n => n.type === "action_nail");

  // ── 1. Cross-reference analysis: who mentions whom in excludes ──
  const upstreamMap = new Map<string, string[]>(); // nail → [nails it feeds]
  const downstreamMap = new Map<string, string[]>(); // nail → [nails that feed it]

  for (const nail of organNails) {
    for (const exc of nail.scopeExcludes) {
      const lower = exc.toLowerCase();
      // Look for references to other nail IDs or families
      for (const other of organNails) {
        if (other.id === nail.id) continue;
        if (lower.includes(other.id) || lower.includes(other.family)) {
          if (!upstreamMap.has(nail.id)) upstreamMap.set(nail.id, []);
          upstreamMap.get(nail.id)!.push(other.id);
          if (!downstreamMap.has(other.id)) downstreamMap.set(other.id, []);
          downstreamMap.get(other.id)!.push(nail.id);
        }
      }
    }
    // Also check scope_includes for "下游" / "上游" patterns
    for (const inc of nail.scopeIncludes) {
      const lower = inc.toLowerCase();
      for (const other of organNails) {
        if (other.id === nail.id) continue;
        if (lower.includes(other.id) || lower.includes(other.family)) {
          if (!downstreamMap.has(nail.id)) downstreamMap.set(nail.id, []);
          downstreamMap.get(nail.id)!.push(other.id);
        }
      }
    }
  }

  // ── 2. IO overlap detection ──
  const ioOverlaps: { producer: string; consumer: string; fields: string[] }[] = [];
  for (const producer of organNails) {
    const outFields = Object.keys(producer.ioOutputFields);
    if (outFields.length === 0) continue;
    for (const consumer of organNails) {
      if (producer.id === consumer.id) continue;
      const inFields = Object.keys(consumer.ioInputFields);
      if (inFields.length === 0) continue;
      const overlap = outFields.filter(f => inFields.includes(f));
      if (overlap.length >= 1) {
        ioOverlaps.push({ producer: producer.id, consumer: consumer.id, fields: overlap });
      }
    }
  }

  // ── 3. Structural gaps per domain ──
  const domainNails = new Map<string, NailInfo[]>();
  for (const n of organNails) {
    if (!domainNails.has(n.domainGroup)) domainNails.set(n.domainGroup, []);
    domainNails.get(n.domainGroup)!.push(n);
  }

  // Atom types per domain
  const atomCategories = {
    "构(extract": "提取/解析",
    "生(generate": "生成/创建",
    "生(design": "设计/规划",
    "判(evaluate": "评估/校验",
    "判(validate": "验证",
    "判(classify": "分类",
    "判(detect": "检测",
    "変(format": "格式化/转换",
    "生(compose": "组合/编排",
  };

  // ── 4. Orphan action nails (defined but not used by any organ) ──
  const usedActions = new Set<string>();
  for (const n of organNails) {
    for (const a of n.actionNails) usedActions.add(a);
  }
  const orphanActions = actionNails.filter(n => !usedActions.has(n.id));

  return {
    organNails,
    actionNails,
    upstreamMap,
    downstreamMap,
    ioOverlaps,
    domainNails,
    orphanActions,
  };
}

// ── Main ──

async function main() {
  console.log("📂 扫描灵钉冶坊成品库...\n");
  const nails = scanNailLibrary(NAIL_LIB);

  const organNails = nails.filter(n => n.type === "organ_nail");
  const actionNails = nails.filter(n => n.type === "action_nail");
  const domains = [...new Set(nails.map(n => n.domainGroup))];
  const withIO = nails.filter(n => Object.keys(n.ioInputFields).length > 0 || Object.keys(n.ioOutputFields).length > 0);

  console.log(`📊 成品库总览:`);
  console.log(`   ${domains.length} 个域 | ${organNails.length} 器官钉 | ${actionNails.length} 行械钉 | 合计 ${nails.length}`);
  console.log(`   ${withIO.length}/${nails.length} 个钉有 IO 签名\n`);

  for (const d of domains.sort()) {
    const organs = organNails.filter(n => n.domainGroup === d);
    const actions = actionNails.filter(n => n.domainGroup === d);
    console.log(`   ${d}: ${organs.length} 器官钉, ${actions.length} 行械钉`);
  }

  // ── Load into world model ──
  console.log(`\n🔨 构建世界图并加载...`);
  const { nodes, edges } = buildGraphPayload(nails);
  const logger = new Logger({ level: "error" });
  const { app, manager } = createApp({ logger });

  const BASE = "http://localhost";
  const json = (body: unknown) => ({
    method: "POST" as const,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  await app.request(`${BASE}/api/v1/world`, json({ domain: DOMAIN, meta: { name: "器官钉世界" } }));
  const batchRes = await app.request(`${BASE}/api/v1/world/${DOMAIN}/graph/batch`, json({ nodes, edges }));
  const batchBody = await batchRes.json() as any;
  console.log(`   加载: ${batchBody.added_nodes} 节点, ${batchBody.added_edges} 边 (${batchBody.errors?.length ?? 0} 错误)`);

  // Run reasoning
  const reasonRes = await app.request(
    `${BASE}/api/v1/world/${DOMAIN}/reasoning/run`,
    json({ modules: ["gap", "composition", "evolution"] })
  );
  const report = await reasonRes.json() as any;

  // ── Direct analysis ──
  const analysis = analyzeDirectly(nails);

  // ══════════════════════════════════════════════════════
  //   OUTPUT REPORT
  // ══════════════════════════════════════════════════════

  console.log(`\n${"═".repeat(70)}`);
  console.log(`  🌍 器官钉世界 · 推理分析报告`);
  console.log(`${"═".repeat(70)}`);

  // ── World Model Reasoning Results ──
  const gaps = report.gaps ?? [];
  const comps = report.composition_candidates ?? [];
  const evos = report.evolution_candidates ?? [];

  if (gaps.length > 0 || comps.length > 0 || evos.length > 0) {
    if (report.summary_signals) {
      const s = report.summary_signals;
      console.log(`\n📡 世界模型信号:`);
      console.log(`   完备度: ${s.completeness_signal?.toFixed(2)}  探索空间: ${s.exploration_space?.toFixed(2)}  扩张潜力: ${s.expansion_potential?.toFixed(2)}  演化压力: ${s.evolution_pressure?.toFixed(2)}`);
    }

    if (gaps.length > 0) {
      console.log(`\n🕳️  世界模型缺口 (${gaps.length}):`);
      for (const g of gaps.slice(0, 20)) {
        const sev = g.severity === "high" ? "🔴" : g.severity === "medium" ? "🟡" : "⚪";
        console.log(`   ${sev} ${g.description}`);
      }
    }

    if (comps.length > 0) {
      console.log(`\n🧩 组合候选 (${comps.length}):`);
      for (const c of comps.slice(0, 15)) {
        console.log(`   ${c.producer_node_id} → ${c.consumer_node_id}  (匹配度: ${c.match_score?.toFixed(2)}, 字段: ${c.matched_fields?.join(", ")})`);
      }
    }
  }

  // ── 1. IO 串联分析 ──
  if (analysis.ioOverlaps.length > 0) {
    console.log(`\n${"─".repeat(70)}`);
    console.log(`  🔗 IO 串联候选 (${analysis.ioOverlaps.length} 对 IO 字段重叠)`);
    console.log(`${"─".repeat(70)}`);
    // Sort by overlap count
    analysis.ioOverlaps.sort((a, b) => b.fields.length - a.fields.length);
    for (const o of analysis.ioOverlaps.slice(0, 20)) {
      console.log(`   ${o.producer} ──► ${o.consumer}  [${o.fields.join(", ")}]`);
    }
    if (analysis.ioOverlaps.length > 20) console.log(`   ... 还有 ${analysis.ioOverlaps.length - 20} 对`);
  }

  // ── 2. Scope 交叉引用 ──
  if (analysis.upstreamMap.size > 0 || analysis.downstreamMap.size > 0) {
    console.log(`\n${"─".repeat(70)}`);
    console.log(`  🔄 已知上下游关系 (从 scope.excludes 提取)`);
    console.log(`${"─".repeat(70)}`);

    const allRefs = new Set([...analysis.upstreamMap.keys(), ...analysis.downstreamMap.keys()]);
    for (const id of allRefs) {
      const feeds = analysis.upstreamMap.get(id) ?? [];
      const fedBy = analysis.downstreamMap.get(id) ?? [];
      if (feeds.length > 0) console.log(`   ${id} 的 excludes 提到: ${feeds.join(", ")}`);
    }
  }

  // ── 3. Coverage analysis ──
  console.log(`\n${"─".repeat(70)}`);
  console.log(`  📊 能力域覆盖分析`);
  console.log(`${"─".repeat(70)}`);

  const categories: Record<string, { domains: string[]; nails: string[] }> = {
    "内容生产": { domains: ["content_workshop", "seo_engine"], nails: [] },
    "设计系统": { domains: ["design_studio"], nails: [] },
    "前端构建": { domains: ["frontend_forge"], nails: [] },
    "后端构建": { domains: ["backend_forge"], nails: [] },
    "SaaS 搭建": { domains: ["saas_builder"], nails: [] },
    "运行时/基建": { domains: ["runtime_forge", "system_core"], nails: [] },
    "契约治理": { domains: ["contract_c"], nails: [] },
    "插件体系": { domains: ["plugin_forge"], nails: [] },
  };

  for (const [cat, info] of Object.entries(categories)) {
    info.nails = organNails.filter(n => info.domains.includes(n.domainGroup)).map(n => n.id);
    console.log(`\n  【${cat}】${info.nails.length} 器官钉`);
    for (const id of info.nails) {
      const nail = organNails.find(n => n.id === id)!;
      const atoms = nail.actionNails.length;
      const struct = nail.structure || "未知构型";
      console.log(`     • ${id} (${struct}, ${atoms} 原子)`);
    }
  }

  // ── 4. GAP DETECTION: Missing capabilities ──
  console.log(`\n${"─".repeat(70)}`);
  console.log(`  🕳️  能力空白分析`);
  console.log(`${"─".repeat(70)}`);

  const allNailIds = new Set(organNails.map(n => n.id));
  const allNailDescs = organNails.map(n => `${n.id} ${n.description} ${n.scopeIncludes.join(" ")}`).join(" ").toLowerCase();

  const missingCapabilities = [
    {
      category: "测试与质量保障",
      exists: organNails.some(n => n.id.includes("test") || n.domainGroup === "backend_forge" && n.id.includes("test")),
      existingNails: organNails.filter(n => n.id.includes("test")).map(n => n.id),
      gaps: [
        { name: "e2e_test_generator", desc: "端到端浏览器测试生成（Playwright/Cypress）", reason: "api_test_generator 明确排除了前端 E2E 测试" },
        { name: "visual_regression_tester", desc: "视觉回归测试（截图对比）", reason: "前端组件有 component_architect 但无视觉验收" },
        { name: "integration_test_orchestrator", desc: "集成测试编排（多服务联调测试）", reason: "当前只有单 API 测试，缺多服务集成场景" },
      ],
    },
    {
      category: "数据与分析",
      exists: allNailDescs.includes("data pipeline") || allNailDescs.includes("数据"),
      existingNails: organNails.filter(n => n.id.includes("data") || n.id.includes("analyt")).map(n => n.id),
      gaps: [
        { name: "data_pipeline_builder", desc: "ETL/数据管道构建器", reason: "现有钉不涉及数据层构建" },
        { name: "analytics_dashboard_generator", desc: "分析仪表盘生成", reason: "dashboard_architect 面向 SaaS UI，非数据分析" },
        { name: "database_migration_planner", desc: "数据库迁移规划器", reason: "model_migration_builder 生成代码，但缺规划/风险评估" },
      ],
    },
    {
      category: "安全",
      exists: allNailDescs.includes("security") || allNailDescs.includes("安全") || allNailDescs.includes("auth"),
      existingNails: organNails.filter(n => n.id.includes("secur") || n.id.includes("auth")).map(n => n.id),
      gaps: [
        { name: "security_auditor", desc: "代码安全审计器（OWASP Top 10）", reason: "code_forge 不含安全扫描" },
        { name: "auth_flow_generator", desc: "认证鉴权流程生成器（OAuth/JWT/RBAC）", reason: "api_test_generator 假设 JWT 但无生成端" },
        { name: "dependency_vulnerability_scanner", desc: "依赖漏洞扫描器", reason: "无供应链安全能力" },
      ],
    },
    {
      category: "文档",
      exists: allNailDescs.includes("documentation") || allNailDescs.includes("文档"),
      existingNails: organNails.filter(n => n.id.includes("doc")).map(n => n.id),
      gaps: [
        { name: "api_doc_generator", desc: "API 文档自动生成（OpenAPI/Swagger）", reason: "有 api_test_generator 但无 API 文档生成" },
        { name: "architecture_doc_writer", desc: "架构文档生成器", reason: "architecture_designer 设计架构但不生成文档" },
        { name: "changelog_generator", desc: "变更日志生成器", reason: "release_chronicler 在 digital_infrastructure，但成品库无通用版" },
      ],
    },
    {
      category: "运维与监控",
      exists: allNailDescs.includes("devops") || allNailDescs.includes("monitor") || allNailDescs.includes("运维"),
      existingNails: organNails.filter(n => n.id.includes("monitor") || n.id.includes("devops")).map(n => n.id),
      gaps: [
        { name: "infra_as_code_generator", desc: "基础设施即代码生成（Terraform/Pulumi）", reason: "部署在 digital_infrastructure 但无通用 IaC" },
        { name: "observability_setup", desc: "可观测性配置器（日志/指标/链路追踪）", reason: "无监控配置能力" },
        { name: "incident_response_playbook", desc: "事故响应手册生成器", reason: "incident_escalator 在 digital_infrastructure，但缺自动化手册" },
      ],
    },
    {
      category: "性能",
      exists: allNailDescs.includes("performance") || allNailDescs.includes("性能") || allNailDescs.includes("benchmark"),
      existingNails: organNails.filter(n => n.id.includes("perf") || n.id.includes("benchmark")).map(n => n.id),
      gaps: [
        { name: "load_test_generator", desc: "负载测试脚本生成（k6/Locust）", reason: "api_test_generator 排除了性能测试" },
        { name: "frontend_performance_auditor", desc: "前端性能审计（Core Web Vitals）", reason: "前端 forge 无性能分析" },
        { name: "bundle_analyzer", desc: "构建产物分析器", reason: "无构建优化能力" },
      ],
    },
    {
      category: "国际化/本地化",
      exists: allNailDescs.includes("i18n") || allNailDescs.includes("国际化") || allNailDescs.includes("locali"),
      existingNails: [],
      gaps: [
        { name: "i18n_extractor", desc: "国际化文案提取器", reason: "前端/内容钉均不含 i18n 处理" },
        { name: "translation_pipeline", desc: "翻译管道（多语言内容生产）", reason: "seo_engine 有多语言关键词但无翻译管道" },
      ],
    },
    {
      category: "AI/ML 工程",
      exists: allNailDescs.includes("ml") || allNailDescs.includes("model training") || allNailDescs.includes("机器学习"),
      existingNails: [],
      gaps: [
        { name: "prompt_engineer", desc: "Prompt 工程器官钉", reason: "大量钉使用 LLM 但无 prompt 质量管理" },
        { name: "eval_pipeline_builder", desc: "LLM 评估管道构建器", reason: "无 LLM 输出质量评估自动化" },
      ],
    },
  ];

  for (const cap of missingCapabilities) {
    const icon = cap.exists ? "✅" : "❌";
    console.log(`\n  ${icon} ${cap.category}`);
    if (cap.existingNails.length > 0) {
      console.log(`     已有: ${cap.existingNails.join(", ")}`);
    }
    if (cap.gaps.length > 0 && !cap.exists) {
      console.log(`     建议锻造:`);
      for (const g of cap.gaps) {
        console.log(`       🔧 ${g.name} — ${g.desc}`);
        console.log(`          理由: ${g.reason}`);
      }
    } else if (cap.gaps.length > 0) {
      console.log(`     补充建议:`);
      for (const g of cap.gaps) {
        console.log(`       🔧 ${g.name} — ${g.desc}`);
      }
    }
  }

  // ── 5. Broken chain detection ──
  console.log(`\n${"─".repeat(70)}`);
  console.log(`  🔗 调用链完整性检查`);
  console.log(`${"─".repeat(70)}`);

  let brokenCount = 0;
  for (const nail of organNails) {
    if (nail.actionNails.length === 0) continue;
    const missing = nail.actionNails.filter(a => !nails.some(n => n.id === a));
    if (missing.length > 0) {
      brokenCount++;
      console.log(`   ⚠ ${nail.id}: 缺少行械钉 ${missing.join(", ")}`);
    }
  }
  if (brokenCount === 0) {
    console.log(`   ✅ 所有器官钉调用链完整`);
  }

  // ── 6. Version analysis ──
  console.log(`\n${"─".repeat(70)}`);
  console.log(`  📦 版本分析`);
  console.log(`${"─".repeat(70)}`);

  const versionDist: Record<string, number> = {};
  for (const n of organNails) {
    versionDist[n.version] = (versionDist[n.version] ?? 0) + 1;
  }
  console.log(`   版本分布:`);
  for (const [v, count] of Object.entries(versionDist)) {
    console.log(`     ${v}: ${count} 器官钉`);
  }

  const allV01 = organNails.every(n => n.version.startsWith("S0.1"));
  if (allV01) {
    console.log(`   ⚠ 全部器官钉均为创世版本 (S0.1)，无任何演化迭代`);
    console.log(`   建议优先演化高使用量的钉（如 seo_article_writer, component_architect）`);
  }

  // ── 7. Domain balance ──
  console.log(`\n${"─".repeat(70)}`);
  console.log(`  ⚖️  域均衡度`);
  console.log(`${"─".repeat(70)}`);

  const domainSizes = domains.map(d => ({
    domain: d,
    organs: organNails.filter(n => n.domainGroup === d).length,
    actions: actionNails.filter(n => n.domainGroup === d).length,
  })).sort((a, b) => b.organs - a.organs);

  const maxOrgans = Math.max(...domainSizes.map(d => d.organs));
  for (const d of domainSizes) {
    const bar = "█".repeat(Math.round(d.organs / maxOrgans * 20));
    const ratio = d.actions / Math.max(1, d.organs);
    console.log(`   ${d.domain.padEnd(20)} ${String(d.organs).padStart(2)} 器官  ${bar}  (${d.actions} 行械, 比=${ratio.toFixed(1)})`);
  }

  // ── Summary ──
  const totalGaps = missingCapabilities.filter(c => !c.exists).reduce((s, c) => s + c.gaps.length, 0);

  console.log(`\n${"═".repeat(70)}`);
  console.log(`  📋 总结`);
  console.log(`${"═".repeat(70)}`);
  console.log(`   ✅ 已有: ${organNails.length} 器官钉，覆盖 ${domains.length} 个能力域`);
  console.log(`   ❌ 缺失: ${missingCapabilities.filter(c => !c.exists).length} 个能力域完全空白`);
  console.log(`   🔧 建议锻造: ${totalGaps} 个新器官钉`);
  console.log(`   🔄 建议演化: 全部 ${organNails.length} 个钉均为创世版本，需规划 v2`);
  if (analysis.ioOverlaps.length > 0)
    console.log(`   🔗 发现 ${analysis.ioOverlaps.length} 对 IO 可串联的器官钉组合`);
  console.log();
}

main().catch(console.error);
