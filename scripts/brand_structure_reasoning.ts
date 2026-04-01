#!/usr/bin/env npx tsx
// ============================================================
// 品牌结构推演：用世界模型分析标杆品牌结构，推演风隐品牌手册
// 用法: npx tsx scripts/brand_structure_reasoning.ts
// ============================================================

import { createApp } from "../src/api/server.js";
import { Logger } from "../src/shared/logger.js";

const DOMAIN = "brand_structure_world";

// ── 标杆品牌结构建模 ──

interface BrandComponent {
  id: string;
  name: string;
  category: string; // voice | visual | naming | messaging | content | governance | experience
  description: string;
  io_input?: Record<string, string>;
  io_output?: Record<string, string>;
}

interface BrandModel {
  id: string;
  name: string;
  positioning: string;
  type: string; // ai_infra | dev_tool | ai_product | workflow_system
  audience: string;
  components: BrandComponent[];
  strengths: string[];
  weaknesses_for_windborne: string[];
}

// ── 标杆品牌数据 ──

const brands: BrandModel[] = [
  {
    id: "anthropic",
    name: "Anthropic (Claude)",
    positioning: "AI safety research company, building reliable AI",
    type: "ai_product",
    audience: "developers, enterprises, consumers",
    components: [
      { id: "anth_voice", name: "Voice System", category: "voice", description: "Thoughtful, honest, humble tone. Avoids hype. 'We think about what could go wrong'", io_output: { tone_matrix: "object", writing_rules: "array" } },
      { id: "anth_visual", name: "Visual Identity", category: "visual", description: "Warm earth tones (tan/brown), not typical tech blue. Organic shapes, hand-drawn feel. Anti-corporate aesthetic", io_output: { color_system: "object", typography: "object", illustration_style: "string" } },
      { id: "anth_naming", name: "Naming System", category: "naming", description: "Simple human names (Claude). Product tiers: Haiku/Sonnet/Opus (poetry metaphor). Features: Artifacts, Projects, Memory", io_output: { naming_rules: "object", glossary: "array" } },
      { id: "anth_messaging", name: "Messaging Architecture", category: "messaging", description: "Mission-led: 'AI safety'. Value prop: reliable + helpful + honest. Anti-hype positioning", io_output: { mission: "string", value_props: "array", taglines: "array" } },
      { id: "anth_content", name: "Content Strategy", category: "content", description: "Research papers, safety reports, model cards. Transparency-first. Technical blog with accessible language", io_output: { content_types: "array", editorial_calendar: "object" } },
      { id: "anth_ethics", name: "Ethics Framework", category: "governance", description: "Constitutional AI, responsible scaling policy. Public commitments. Capability boundaries explicitly stated", io_output: { ethics_policy: "object", boundary_statements: "array" } },
      { id: "anth_trust", name: "Trust Architecture", category: "experience", description: "Transparency reports, model evals published, usage policies. Trust through openness", io_output: { trust_signals: "array" } },
    ],
    strengths: ["Ethics-first positioning creates trust moat", "Anti-hype tone is distinctive in AI space", "Warm visual breaks tech blue convention"],
    weaknesses_for_windborne: ["Consumer-facing, not builder/operator-facing", "Brand built around model, not production system"],
  },
  {
    id: "linear",
    name: "Linear",
    positioning: "The issue tracking tool you'll enjoy using",
    type: "dev_tool",
    audience: "engineering teams, product teams",
    components: [
      { id: "lin_voice", name: "Voice System", category: "voice", description: "Opinionated, confident, minimal. 'Built for speed'. No hedging, no enterprise-speak", io_output: { tone_matrix: "object", writing_rules: "array" } },
      { id: "lin_visual", name: "Visual Identity", category: "visual", description: "Dark mode default. Purple-blue gradients. Sharp geometric icons. Ultra-clean typography. Feels like premium software", io_output: { color_system: "object", typography: "object", motion_system: "object" } },
      { id: "lin_naming", name: "Naming System", category: "naming", description: "Product name is a concept (Linear = streamlined). Features named directly: Cycles, Projects, Views. No metaphors needed", io_output: { naming_rules: "object" } },
      { id: "lin_messaging", name: "Messaging Architecture", category: "messaging", description: "Speed + quality + opinion. 'Linear is purpose-built'. Anti-bloat positioning vs Jira", io_output: { mission: "string", value_props: "array", competitor_framing: "object" } },
      { id: "lin_content", name: "Content Strategy", category: "content", description: "Changelog as marketing. Blog about craft. Customer stories showing speed gains. Method pages", io_output: { content_types: "array" } },
      { id: "lin_experience", name: "Product Experience Brand", category: "experience", description: "The product IS the brand. Every interaction (keyboard shortcuts, animations, speed) reinforces brand promise", io_output: { experience_principles: "array" } },
    ],
    strengths: ["Product experience IS the brand", "Opinionated positioning against incumbent", "Changelog-as-marketing is brilliant"],
    weaknesses_for_windborne: ["B2B SaaS with single product focus, not a system", "Less relevant for multi-product/ecosystem brand"],
  },
  {
    id: "vercel",
    name: "Vercel",
    positioning: "Frontend cloud. Develop. Preview. Ship.",
    type: "dev_tool",
    audience: "frontend developers, full-stack teams",
    components: [
      { id: "ver_voice", name: "Voice System", category: "voice", description: "Terse, developer-native. Imperative verbs: Build, Ship, Deploy. Code-like precision in copy", io_output: { tone_matrix: "object", writing_rules: "array" } },
      { id: "ver_visual", name: "Visual Identity", category: "visual", description: "Black & white dominant. Triangle logo. Monospace headings. Terminal aesthetic. Dark mode native", io_output: { color_system: "object", typography: "object", logo_system: "object" } },
      { id: "ver_naming", name: "Naming System", category: "naming", description: "Vercel = universal + accelerate. Next.js, Turbopack, v0. Short, punchy, technical names", io_output: { naming_rules: "object", product_hierarchy: "object" } },
      { id: "ver_messaging", name: "Messaging Architecture", category: "messaging", description: "Three-word formula: Develop. Preview. Ship. Performance metrics as proof. Framework-first ecosystem", io_output: { mission: "string", value_props: "array" } },
      { id: "ver_ecosystem", name: "Ecosystem Brand", category: "governance", description: "Open source (Next.js) as brand foundation. Conference (Next Conf). Templates marketplace. Community-built", io_output: { ecosystem_components: "array" } },
      { id: "ver_content", name: "Content Strategy", category: "content", description: "Templates, docs, blog, conf talks. Developer education as marketing. Showcase sites", io_output: { content_types: "array" } },
    ],
    strengths: ["Three-word framework instantly memorable", "Open source project as brand anchor", "Black/white visual is unmistakable"],
    weaknesses_for_windborne: ["Pure developer audience, WindBorne also targets non-dev builders", "Framework-centric, less about business outcomes"],
  },
  {
    id: "stripe",
    name: "Stripe",
    positioning: "Financial infrastructure for the internet",
    type: "dev_tool",
    audience: "developers, businesses of all sizes",
    components: [
      { id: "str_voice", name: "Voice System", category: "voice", description: "Precise, warm-professional. Complex made simple. 'Payments, simplified' but never dumbed down", io_output: { tone_matrix: "object", writing_rules: "array", audience_segments: "object" } },
      { id: "str_visual", name: "Visual Identity", category: "visual", description: "Gradient-rich, vibrant. Purple-blue-green spectrum. Playful geometric patterns. Premium but approachable", io_output: { color_system: "object", typography: "object", pattern_system: "object" } },
      { id: "str_naming", name: "Naming System", category: "naming", description: "Stripe = a line of connection. Products: Atlas, Radar, Connect, Treasury. Evocative single-word names", io_output: { naming_rules: "object", product_hierarchy: "object" } },
      { id: "str_messaging", name: "Messaging Architecture", category: "messaging", description: "'Infrastructure for the internet'. Not a payment processor, infrastructure. Aspiration + precision", io_output: { mission: "string", value_props: "array", positioning_framework: "object" } },
      { id: "str_docs", name: "Documentation as Brand", category: "content", description: "Docs ARE the product experience. Best-in-class API docs. Interactive examples. Copy-paste ready", io_output: { doc_standards: "object", content_types: "array" } },
      { id: "str_trust", name: "Trust Architecture", category: "governance", description: "PCI compliance, uptime pages, transparent pricing. Trust through reliability proof", io_output: { trust_signals: "array", compliance_framework: "object" } },
      { id: "str_ecosystem", name: "Ecosystem Brand", category: "governance", description: "Stripe Press (books), Stripe Sessions (conf), Atlas (startup tools). Brand extends beyond product", io_output: { ecosystem_components: "array" } },
    ],
    strengths: ["'Infrastructure' framing elevated entire category", "Docs-as-brand is the gold standard", "Multi-product naming system (Atlas/Radar/Connect) is elegant"],
    weaknesses_for_windborne: ["Massive scale, WindBorne is earlier stage", "Financial domain, different trust dynamics"],
  },
  {
    id: "temporal",
    name: "Temporal",
    positioning: "Durable execution for distributed systems",
    type: "workflow_system",
    audience: "backend engineers, platform teams",
    components: [
      { id: "tmp_voice", name: "Voice System", category: "voice", description: "Technical authority. 'Durable execution' as coined term. Confident, engineering-first", io_output: { tone_matrix: "object", writing_rules: "array" } },
      { id: "tmp_visual", name: "Visual Identity", category: "visual", description: "Dark UI, blue accents. Clean technical aesthetic. Diagrams and architecture views as visual language", io_output: { color_system: "object", typography: "object" } },
      { id: "tmp_naming", name: "Naming System", category: "naming", description: "Temporal = relating to time. Workflows, Activities, Workers. Domain-driven naming from distributed systems", io_output: { naming_rules: "object", glossary: "array" } },
      { id: "tmp_messaging", name: "Messaging Architecture", category: "messaging", description: "'Durable execution' coined category. Eliminates failure modes. Reliability as core promise", io_output: { mission: "string", value_props: "array", category_creation: "object" } },
      { id: "tmp_content", name: "Content Strategy", category: "content", description: "Technical deep dives, case studies with metrics, conference talks. Education-heavy", io_output: { content_types: "array" } },
    ],
    strengths: ["Coined 'durable execution' — category creation", "Technical credibility is absolute", "Closest analogy to WindBorne's 'governance' positioning"],
    weaknesses_for_windborne: ["Pure infrastructure, no business outcome language", "Only speaks to deep backend engineers"],
  },
  {
    id: "notion",
    name: "Notion",
    positioning: "The connected workspace",
    type: "ai_product",
    audience: "teams, individuals, startups, enterprises",
    components: [
      { id: "not_voice", name: "Voice System", category: "voice", description: "Friendly, empowering, slightly playful. 'Your wiki, docs, and projects. Together.' Inclusive language", io_output: { tone_matrix: "object", writing_rules: "array" } },
      { id: "not_visual", name: "Visual Identity", category: "visual", description: "Black/white + accent colors. Hand-drawn illustrations. Friendly geometric shapes. Approachable", io_output: { color_system: "object", illustration_system: "object" } },
      { id: "not_naming", name: "Naming System", category: "naming", description: "Notion = concept/idea. Features: Blocks, Databases, Templates. Building-block metaphor throughout", io_output: { naming_rules: "object" } },
      { id: "not_messaging", name: "Messaging Architecture", category: "messaging", description: "'All-in-one workspace'. Replaces multiple tools. Flexibility + structure. Template gallery as proof", io_output: { mission: "string", value_props: "array" } },
      { id: "not_community", name: "Community Brand", category: "experience", description: "Template marketplace, ambassadors, community events. User-generated content as brand proof", io_output: { community_programs: "array" } },
      { id: "not_templates", name: "Template Ecosystem", category: "content", description: "Templates as both product feature and marketing. Users create and share. Self-reinforcing loop", io_output: { template_strategy: "object" } },
    ],
    strengths: ["Template ecosystem = users build the brand for you", "Building-block metaphor extends perfectly", "Community-first growth"],
    weaknesses_for_windborne: ["Consumer-ish tone, WindBorne needs more engineering credibility", "All-in-one positioning may dilute clarity"],
  },
];

// ── 风隐当前品牌结构 ──

const windborne: BrandModel = {
  id: "windborne",
  name: "WindBorne",
  positioning: "AI production system: governable, reusable, deliverable Rooms",
  type: "workflow_system",
  audience: "solo builders, service team leads, product builders",
  components: [
    { id: "wb_voice", name: "Voice System", category: "voice", description: "Composed, pragmatic, deep. Like a seasoned engineering partner", io_input: { brand_dna: "object" }, io_output: { tone_matrix: "object", writing_rules: "array" } },
    { id: "wb_visual", name: "Visual Direction", category: "visual", description: "Deep gray-green / rock tones. Warm amber accent. Structured geometry with organic connections", io_input: { brand_dna: "object" }, io_output: { color_direction: "object", typography_personality: "object", graphic_language: "object" } },
    { id: "wb_naming", name: "Naming System", category: "naming", description: "Metaphorical: Room, Organ Nail. Chinese imagery + function. Verb-first for features", io_input: { brand_dna: "object" }, io_output: { naming_rules: "object", glossary: "array" } },
    { id: "wb_messaging", name: "Messaging Architecture", category: "messaging", description: "Mission: turn AI work from ad-hoc to sustainable. Three-layer: market/brand/civilization", io_input: { brand_dna: "object" }, io_output: { mission: "string", value_props: "array", taglines: "array", three_layer: "object" } },
  ],
  strengths: ["Unique 'governance+delivery' position", "Rich civilization layer for depth", "Room metaphor is distinctive"],
  weaknesses_for_windborne: [],
};

// ── 构建世界图 ──

function buildBrandWorld() {
  const nodes: any[] = [];
  const edges: any[] = [];
  let ei = 0;

  // Brand category components (what a complete brand should have)
  const componentCategories = [
    { id: "cat_voice", name: "Voice System", category: "voice", description: "Tone matrix, writing rules, audience-specific adjustments" },
    { id: "cat_visual", name: "Visual Identity", category: "visual", description: "Color system, typography, illustration style, motion design" },
    { id: "cat_naming", name: "Naming System", category: "naming", description: "Product naming, feature naming, glossary, forbidden terms" },
    { id: "cat_messaging", name: "Messaging Architecture", category: "messaging", description: "Mission, value props, elevator pitch, taglines, key messages" },
    { id: "cat_content", name: "Content Strategy", category: "content", description: "Content types, editorial calendar, distribution channels" },
    { id: "cat_governance", name: "Brand Governance", category: "governance", description: "Ethics framework, trust architecture, ecosystem strategy, compliance" },
    { id: "cat_experience", name: "Experience Brand", category: "experience", description: "Product experience principles, onboarding brand, community programs" },
  ];

  // Add category nodes as Structure
  for (const cat of componentCategories) {
    nodes.push({
      id: cat.id, type: "structure", version: "1.0.0",
      structure_type: "brand_component_category",
      schema: { category: cat.category },
      meta: { name: cat.name, description: cat.description },
    });
  }

  // Add all brands
  const allBrands = [...brands, windborne];

  for (const brand of allBrands) {
    // Brand node
    nodes.push({
      id: `brand_${brand.id}`, type: "structure", version: "1.0.0",
      structure_type: "brand_entity",
      schema: {
        positioning: brand.positioning,
        brand_type: brand.type,
        audience: brand.audience,
        component_count: brand.components.length,
      },
      meta: {
        name: brand.name,
        strengths: brand.strengths,
        windborne_gaps: brand.weaknesses_for_windborne,
      },
    });

    // Component nodes with IO
    for (const comp of brand.components) {
      const compNodeId = `${brand.id}_${comp.id}`;
      nodes.push({
        id: compNodeId, type: "structure", version: "1.0.0",
        structure_type: "brand_component",
        schema: {
          input: comp.io_input ?? {},
          output: comp.io_output ?? {},
        },
        meta: {
          name: comp.name,
          brand: brand.id,
          category: comp.category,
          description: comp.description,
        },
      });

      // Edge: brand -> component
      edges.push({
        id: `e_${ei++}`, from_node_id: `brand_${brand.id}`,
        to_node_id: compNodeId, relation: "produces" as const,
      });

      // Edge: component -> category
      const catId = `cat_${comp.category}`;
      if (componentCategories.some(c => c.id === catId)) {
        edges.push({
          id: `e_${ei++}`, from_node_id: compNodeId,
          to_node_id: catId, relation: "references" as const,
        });
      }
    }
  }

  // Add inter-component dependencies (universal brand structure patterns)
  const brandDeps: [string, string][] = [
    ["cat_voice", "cat_messaging"],      // voice shapes messaging
    ["cat_messaging", "cat_content"],     // messaging drives content
    ["cat_visual", "cat_experience"],     // visual feeds experience
    ["cat_naming", "cat_messaging"],      // naming used in messaging
    ["cat_governance", "cat_voice"],      // governance constrains voice
    ["cat_governance", "cat_content"],    // governance constrains content
  ];

  for (const [from, to] of brandDeps) {
    edges.push({
      id: `e_${ei++}`, from_node_id: from,
      to_node_id: to, relation: "depends_on" as const,
    });
  }

  return { nodes, edges };
}

// ── 分析逻辑 ──

function analyzePatterns() {
  const allBrands = [...brands, windborne];
  const categories = ["voice", "visual", "naming", "messaging", "content", "governance", "experience"];

  // 1. Coverage matrix
  console.log("\n" + "=".repeat(70));
  console.log("  Brand Structure Coverage Matrix");
  console.log("=".repeat(70));

  const header = "Brand".padEnd(14) + categories.map(c => c.slice(0, 7).padEnd(8)).join("");
  console.log(`\n  ${header}`);
  console.log("  " + "-".repeat(header.length));

  const coverageByCategory: Record<string, number> = {};
  for (const cat of categories) coverageByCategory[cat] = 0;

  for (const brand of allBrands) {
    const row = brand.id.padEnd(14) + categories.map(cat => {
      const has = brand.components.some(c => c.category === cat);
      if (has) coverageByCategory[cat]++;
      return (has ? "  *  " : "  -  ").padEnd(8);
    }).join("");
    const isWB = brand.id === "windborne";
    console.log(`  ${isWB ? ">>> " : "    "}${row}${isWB ? " <<<" : ""}`);
  }

  // 2. Gap detection for WindBorne
  console.log("\n" + "=".repeat(70));
  console.log("  WindBorne Brand Gaps (vs benchmark brands)");
  console.log("=".repeat(70));

  const wbCategories = new Set(windborne.components.map(c => c.category));
  const missingCategories = categories.filter(c => !wbCategories.has(c));

  if (missingCategories.length > 0) {
    console.log("\n  MISSING brand components:");
    for (const missing of missingCategories) {
      const brandsWithIt = brands.filter(b => b.components.some(c => c.category === missing));
      const coverage = brandsWithIt.length;
      const examples = brandsWithIt.slice(0, 3).map(b => {
        const comp = b.components.find(c => c.category === missing)!;
        return `${b.id}: ${comp.description.slice(0, 60)}`;
      });

      console.log(`\n  [GAP] ${missing.toUpperCase()} (${coverage}/${brands.length} benchmarks have it)`);
      for (const ex of examples) {
        console.log(`    ref: ${ex}`);
      }
    }
  }

  // 3. Pattern extraction: what do ALL strong brands share?
  console.log("\n" + "=".repeat(70));
  console.log("  Universal Patterns (found in 4+ brands)");
  console.log("=".repeat(70));

  for (const cat of categories) {
    if (coverageByCategory[cat] >= 4) {
      const exemplars = brands.filter(b => b.components.some(c => c.category === cat));
      const descs = exemplars.map(b => {
        const comp = b.components.find(c => c.category === cat)!;
        return { brand: b.id, desc: comp.description };
      });

      console.log(`\n  [UNIVERSAL] ${cat.toUpperCase()} (${coverageByCategory[cat]}/${allBrands.length})`);
      for (const d of descs.slice(0, 4)) {
        console.log(`    ${d.brand.padEnd(12)} ${d.desc.slice(0, 70)}`);
      }
    }
  }

  // 4. Distinctive strategies worth learning
  console.log("\n" + "=".repeat(70));
  console.log("  Strategies Worth Learning");
  console.log("=".repeat(70));

  const strategies = [
    {
      pattern: "Category Creation",
      from: "Temporal",
      detail: "Coined 'durable execution' to own the category. WindBorne should own 'AI production system' or 'AI governance'",
      applicability: "HIGH - WindBorne has no established category to compete in",
    },
    {
      pattern: "Docs as Brand",
      from: "Stripe",
      detail: "API docs are so good they became a competitive moat. Every docs page reinforces 'we make complex things simple'",
      applicability: "HIGH - WindBorne's Room/Nail concepts need excellent docs to overcome learning curve",
    },
    {
      pattern: "Product as Brand",
      from: "Linear",
      detail: "Every interaction (speed, shortcuts, animations) proves the brand promise. The product doesn't need marketing to sell",
      applicability: "MEDIUM - WindBorne is a system not a single product, but Room experience should embody the brand",
    },
    {
      pattern: "Three-Word Framework",
      from: "Vercel",
      detail: "'Develop. Preview. Ship.' Three imperative verbs that capture the entire workflow. Instant recall",
      applicability: "HIGH - WindBorne could use: 'Build. Govern. Deliver.' or similar",
    },
    {
      pattern: "Anti-Hype Tone",
      from: "Anthropic",
      detail: "In a sea of AI hype, restraint becomes distinctive. 'We think about what could go wrong' builds trust",
      applicability: "HIGH - Already aligned with WindBorne's composed tone",
    },
    {
      pattern: "Template/Room Ecosystem",
      from: "Notion",
      detail: "Users create and share templates. User-generated content proves the product and grows the brand",
      applicability: "HIGH - WindBorne Rooms are natural templates. Room marketplace = Notion template gallery",
    },
    {
      pattern: "Open Source as Brand Anchor",
      from: "Vercel",
      detail: "Next.js gives Vercel credibility and community. The framework IS the marketing",
      applicability: "MEDIUM - Organ Nails could be the open element, but requires community strategy",
    },
    {
      pattern: "Ecosystem Extension",
      from: "Stripe",
      detail: "Stripe Press, Stripe Sessions, Atlas. Brand extends far beyond the product into thought leadership",
      applicability: "LOW for now - WindBorne needs core brand first, ecosystem later",
    },
  ];

  for (const s of strategies) {
    console.log(`\n  [${s.applicability.split(" ")[0]}] ${s.pattern} (from ${s.from})`);
    console.log(`    ${s.detail}`);
    console.log(`    -> WindBorne: ${s.applicability.split(" - ")[1] ?? ""}`);
  }

  // 5. Synthesize: what WindBorne brand handbook must include
  console.log("\n" + "=".repeat(70));
  console.log("  WindBorne Brand Handbook: Required Components");
  console.log("=".repeat(70));

  const handbookSpec = [
    {
      section: "1. Brand DNA",
      status: "DONE",
      content: "Core values, differentiation, personality, audience personas",
    },
    {
      section: "2. Voice System",
      status: "DONE",
      content: "4-dimension tone matrix, scene adjustments, DO/DON'T",
    },
    {
      section: "3. Messaging Architecture",
      status: "PARTIAL",
      content: "Mission, value prop, elevator pitch, taglines, key messages",
      gap: "Need three-word framework (like Vercel's). Candidate: 'Build. Govern. Deliver.'",
    },
    {
      section: "4. Visual Direction",
      status: "PARTIAL",
      content: "Color direction, typography personality, graphic language",
      gap: "Need concrete design tokens, not just direction",
    },
    {
      section: "5. Naming & Glossary",
      status: "DONE",
      content: "Product naming, feature naming, term translations, forbidden terms",
    },
    {
      section: "6. Content Strategy",
      status: "MISSING",
      content: "Content types, editorial calendar, distribution",
      gap: "ALL benchmarks have this. Must define: what content WindBorne produces, for whom, where",
      reference: "Stripe: docs-as-brand. Temporal: technical deep dives. Linear: changelog-as-marketing",
    },
    {
      section: "7. Brand Governance & Trust",
      status: "MISSING",
      content: "Ethics framework, trust signals, capability boundaries, compliance positioning",
      gap: "Critical for AI production system. Anthropic leads here. WindBorne needs: Room audit trail, governance dashboard, public reliability metrics",
      reference: "Anthropic: constitutional AI, responsible scaling. Stripe: uptime page, PCI compliance",
    },
    {
      section: "8. Experience Brand",
      status: "MISSING",
      content: "Onboarding brand experience, Room creation UX principles, community strategy",
      gap: "Linear's 'product IS brand' insight applies. Room creation/running experience must embody governance+delivery promise",
      reference: "Linear: product interactions prove brand. Notion: template community. Vercel: deploy experience",
    },
    {
      section: "9. Three-Layer Integration",
      status: "UNIQUE",
      content: "Market layer / Brand layer / Civilization layer mapping",
      gap: "No benchmark has this. It's WindBorne's unique depth. Need clear rules for when each layer surfaces",
    },
  ];

  for (const section of handbookSpec) {
    const icon = section.status === "DONE" ? "[OK]" :
                 section.status === "PARTIAL" ? "[~~]" :
                 section.status === "MISSING" ? "[!!]" : "[**]";
    console.log(`\n  ${icon} ${section.section} — ${section.status}`);
    console.log(`      ${section.content}`);
    if ("gap" in section && section.gap) {
      console.log(`      GAP: ${section.gap}`);
    }
    if ("reference" in section && section.reference) {
      console.log(`      REF: ${section.reference}`);
    }
  }

  // 6. Three-word framework candidates
  console.log("\n" + "=".repeat(70));
  console.log("  Three-Word Framework Candidates");
  console.log("=".repeat(70));

  const frameworks = [
    { words: "Build. Govern. Deliver.", score: 9, rationale: "Directly maps to WindBorne's three differentiators. Imperative verbs like Vercel" },
    { words: "Assemble. Run. Deliver.", score: 7, rationale: "More concrete actions, but 'assemble' is less inspiring" },
    { words: "Room. Flow. Delivery.", score: 6, rationale: "Uses WindBorne terms, but nouns don't have Vercel's punch" },
    { words: "Structure. Govern. Grow.", score: 8, rationale: "Captures the hidden structure angle + organic growth" },
    { words: "Define. Execute. Compound.", score: 7, rationale: "'Compound' is distinctive — value accumulates, not just runs" },
  ];

  for (const f of frameworks) {
    console.log(`\n  [${f.score}/10] ${f.words}`);
    console.log(`         ${f.rationale}`);
  }

  return { missingCategories, handbookSpec, strategies };
}

// ── Main ──

async function main() {
  console.log("Loading brand structures into world model...\n");

  const { nodes, edges } = buildBrandWorld();
  const logger = new Logger({ level: "error" });
  const { app } = createApp({ logger });

  const BASE = "http://localhost";
  const json = (body: unknown) => ({
    method: "POST" as const,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  await app.request(`${BASE}/api/v1/world`, json({ domain: DOMAIN, meta: { name: "Brand Structure World" } }));
  const batchRes = await app.request(`${BASE}/api/v1/world/${DOMAIN}/graph/batch`, json({ nodes, edges }));
  const batchBody = await batchRes.json() as any;
  console.log(`Loaded: ${batchBody.added_nodes} nodes, ${batchBody.added_edges} edges`);

  // Run world model reasoning
  const reasonRes = await app.request(
    `${BASE}/api/v1/world/${DOMAIN}/reasoning/run`,
    json({ modules: ["gap", "composition", "evolution"] })
  );
  const report = await reasonRes.json() as any;

  // World model signals
  if (report.summary_signals) {
    const s = report.summary_signals;
    console.log(`\nWorld Model Signals:`);
    console.log(`  completeness: ${s.completeness_signal?.toFixed(2)}  exploration: ${s.exploration_space?.toFixed(2)}  expansion: ${s.expansion_potential?.toFixed(2)}  evolution: ${s.evolution_pressure?.toFixed(2)}`);
  }

  // World model gaps
  if (report.gaps?.length > 0) {
    console.log(`\nWorld Model Gaps (${report.gaps.length}):`);
    for (const g of report.gaps.slice(0, 15)) {
      const sev = g.severity === "high" ? "!!" : g.severity === "medium" ? "~~" : "..";
      console.log(`  [${sev}] ${g.description}`);
    }
  }

  // World model composition candidates
  if (report.composition_candidates?.length > 0) {
    console.log(`\nWorld Model Composition Candidates (${report.composition_candidates.length}):`);
    for (const c of report.composition_candidates.slice(0, 10)) {
      console.log(`  ${c.producer_node_id} -> ${c.consumer_node_id} (score: ${c.match_score?.toFixed(2)}, fields: ${c.matched_fields?.join(", ")})`);
    }
  }

  // Run pattern analysis
  analyzePatterns();

  console.log("\n" + "=".repeat(70));
  console.log("  Done. Use results to generate brand handbook.");
  console.log("=".repeat(70) + "\n");
}

main().catch(console.error);
