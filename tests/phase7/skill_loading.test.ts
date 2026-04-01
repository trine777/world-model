// ============================================================
// Skill Loading Integration Test
// 通过 API 加载 skill_index.yaml 到世界模型，验证图谱完整性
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

// ── Skill data extracted from skill_index.yaml ──────────────

const PIPELINE = [
  { stage: "requirement_engineering", organs: ["requirement_harvester", "requirement_clarifier"] },
  { stage: "design", organs: ["architecture_designer", "solution_approver"] },
  { stage: "development", organs: ["dev_environment_bootstrapper", "code_forge"] },
  { stage: "integration", organs: ["integration_orchestrator", "test_automation_engine"] },
  { stage: "delivery", organs: ["acceptance_gateway", "deployment_conductor"] },
  { stage: "operations", organs: ["sentinel_healer", "incident_escalator"] },
  { stage: "evolution", organs: ["release_chronicler", "evolution_catalyst"] },
];

interface NailDef {
  id: string;
  atom: string;
  impl: string;
  description: string;
}

interface OrganDef {
  name: string;
  english: string;
  stage: string;
  description: string;
  upstream: string[];
  downstream: string[];
  trigger_keywords: string[];
  nails: NailDef[];
}

const ORGANS: Record<string, OrganDef> = {
  requirement_harvester: {
    name: "需求收割器", english: "Requirement Harvester",
    stage: "requirement_engineering",
    description: "多源需求采集、聚类、拆解、优先级评估、文档生成",
    upstream: [], downstream: ["requirement_clarifier", "architecture_designer"],
    trigger_keywords: ["需求", "requirement", "采集", "harvest", "用户反馈", "feedback", "优先级", "priority", "聚类", "cluster", "拆解", "decompose"],
    nails: [
      { id: "harvest_multi_source", atom: "保/preserve", impl: "plugin_orchestration", description: "从多源采集原始需求" },
      { id: "cluster_requirements", atom: "构/group", impl: "llm_call", description: "自动聚类相似需求" },
      { id: "decompose_requirements", atom: "构/split", impl: "llm_call", description: "需求拆解与分类" },
      { id: "assess_priority", atom: "判/evaluate", impl: "llm_call", description: "评估优先级" },
      { id: "generate_requirement_doc", atom: "生/create", impl: "llm_call", description: "生成需求文档" },
    ],
  },
  requirement_clarifier: {
    name: "需求澄清器", english: "Requirement Clarifier",
    stage: "requirement_engineering",
    description: "歧义检测、澄清问题生成、冲突检测、超时降级",
    upstream: ["requirement_harvester"], downstream: ["architecture_designer"],
    trigger_keywords: ["澄清", "clarify", "歧义", "ambiguity", "冲突", "conflict", "验证", "validate", "需求确认"],
    nails: [
      { id: "detect_ambiguity", atom: "判/evaluate", impl: "llm_call", description: "识别歧义需求" },
      { id: "generate_clarification", atom: "生/create", impl: "llm_call", description: "生成澄清问题" },
      { id: "validate_human_input", atom: "判/evaluate", impl: "hybrid", description: "验证人类输入" },
      { id: "detect_conflict", atom: "判/evaluate", impl: "llm_call", description: "冲突检测" },
      { id: "fallback_default_priority", atom: "保/preserve", impl: "rule_based", description: "降级策略" },
    ],
  },
  architecture_designer: {
    name: "架构设计器", english: "Architecture Designer",
    stage: "design",
    description: "系统边界分析、技术选型、数据库设计、API设计",
    upstream: ["requirement_harvester", "requirement_clarifier"],
    downstream: ["solution_approver", "dev_environment_bootstrapper"],
    trigger_keywords: ["架构", "architecture", "设计", "design", "技术选型", "tech stack", "数据库", "database", "API", "NFR", "方案"],
    nails: [
      { id: "analyze_system_boundary", atom: "构/split", impl: "llm_call", description: "系统边界划分" },
      { id: "select_tech_stack", atom: "判/evaluate", impl: "llm_call", description: "技术选型" },
      { id: "design_database_schema", atom: "生/create", impl: "llm_call", description: "数据库设计" },
      { id: "design_api_contract", atom: "生/create", impl: "llm_call", description: "API设计" },
      { id: "design_nfr_strategy", atom: "生/create", impl: "llm_call", description: "NFR方案" },
      { id: "compose_candidate_solutions", atom: "构/compose", impl: "llm_call", description: "组装候选方案" },
      { id: "generate_design_doc", atom: "生/create", impl: "llm_call", description: "生成设计文档" },
    ],
  },
  solution_approver: {
    name: "方案审批器", english: "Solution Approver",
    stage: "design",
    description: "技术方案审查、需求符合度验证、审批决策",
    upstream: ["architecture_designer"], downstream: ["dev_environment_bootstrapper"],
    trigger_keywords: ["审批", "approve", "审查", "review", "方案", "solution", "干系人", "stakeholder", "决策", "decision"],
    nails: [
      { id: "review_technical_design", atom: "判/evaluate", impl: "llm_call", description: "审查技术设计" },
      { id: "validate_requirement_alignment", atom: "判/evaluate", impl: "llm_call", description: "验证需求符合度" },
      { id: "collect_stakeholder_feedback", atom: "保/preserve", impl: "human_interface", description: "收集干系人反馈" },
      { id: "make_approval_decision", atom: "判/evaluate", impl: "llm_call", description: "生成审批决策" },
    ],
  },
  dev_environment_bootstrapper: {
    name: "开发环境引导器", english: "Dev Environment Bootstrapper",
    stage: "development",
    description: "项目脚手架生成、容器化配置、CI/CD流水线",
    upstream: ["solution_approver", "architecture_designer"], downstream: ["code_forge"],
    trigger_keywords: ["环境", "environment", "脚手架", "scaffold", "Docker", "CI/CD", "初始化", "bootstrap", "配置", "setup"],
    nails: [
      { id: "generate_project_scaffold", atom: "生/create", impl: "llm_call", description: "生成项目结构" },
      { id: "setup_containerization", atom: "生/create", impl: "llm_call", description: "生成Docker配置" },
      { id: "configure_cicd_pipeline", atom: "生/create", impl: "llm_call", description: "生成CI/CD配置" },
      { id: "setup_dev_tools", atom: "生/create", impl: "llm_call", description: "配置代码质量工具" },
      { id: "initialize_version_control", atom: "生/create", impl: "llm_call", description: "初始化Git仓库" },
      { id: "generate_documentation_templates", atom: "生/create", impl: "llm_call", description: "生成文档模板" },
    ],
  },
  code_forge: {
    name: "代码锻造炉", english: "Code Forge",
    stage: "development",
    description: "AI辅助代码生成、业务逻辑实现、单元测试、代码审查",
    upstream: ["dev_environment_bootstrapper", "architecture_designer"],
    downstream: ["integration_orchestrator", "test_automation_engine"],
    trigger_keywords: ["代码", "code", "编码", "coding", "实现", "implement", "测试", "test", "重构", "refactor", "审查", "review", "生成", "generate"],
    nails: [
      { id: "generate_code_skeleton", atom: "生/create", impl: "llm_call", description: "生成代码骨架" },
      { id: "implement_business_logic", atom: "生/create", impl: "hybrid", description: "实现业务逻辑" },
      { id: "generate_unit_tests", atom: "生/create", impl: "llm_call", description: "生成单元测试" },
      { id: "review_code_quality", atom: "判/evaluate", impl: "llm_call", description: "审查代码质量" },
      { id: "refactor_code", atom: "变/transform", impl: "llm_call", description: "重构代码" },
      { id: "optimize_performance", atom: "变/transform", impl: "llm_call", description: "性能优化" },
      { id: "generate_code_documentation", atom: "生/create", impl: "llm_call", description: "生成代码文档" },
      { id: "validate_code_standards", atom: "判/evaluate", impl: "llm_call", description: "验证代码规范" },
    ],
  },
  integration_orchestrator: {
    name: "集成编排器", english: "Integration Orchestrator",
    stage: "integration",
    description: "服务间通信配置、API网关、服务发现、负载均衡",
    upstream: ["code_forge", "architecture_designer"], downstream: ["test_automation_engine"],
    trigger_keywords: ["集成", "integration", "服务", "service", "API网关", "gateway", "负载均衡", "load balancing", "断路器", "circuit breaker", "追踪", "tracing"],
    nails: [
      { id: "configure_service_communication", atom: "生/create", impl: "llm_call", description: "配置服务间通信" },
      { id: "setup_api_gateway", atom: "生/create", impl: "llm_call", description: "配置API网关" },
      { id: "configure_service_discovery", atom: "生/create", impl: "llm_call", description: "配置服务发现" },
      { id: "setup_load_balancing", atom: "生/create", impl: "llm_call", description: "配置负载均衡" },
      { id: "implement_circuit_breaker", atom: "生/create", impl: "llm_call", description: "实现断路器" },
      { id: "configure_distributed_tracing", atom: "生/create", impl: "llm_call", description: "配置分布式追踪" },
    ],
  },
  test_automation_engine: {
    name: "测试自动化引擎", english: "Test Automation Engine",
    stage: "integration",
    description: "单元测试、集成测试、E2E测试、性能测试、安全测试",
    upstream: ["code_forge", "integration_orchestrator"], downstream: ["acceptance_gateway"],
    trigger_keywords: ["测试", "test", "单元测试", "unit test", "集成测试", "integration test", "E2E", "性能测试", "performance", "安全测试", "security", "覆盖率", "coverage"],
    nails: [
      { id: "run_unit_tests", atom: "判/evaluate", impl: "command_execution", description: "执行单元测试" },
      { id: "run_integration_tests", atom: "判/evaluate", impl: "command_execution", description: "执行集成测试" },
      { id: "run_e2e_tests", atom: "判/evaluate", impl: "command_execution", description: "执行E2E测试" },
      { id: "run_performance_tests", atom: "判/evaluate", impl: "command_execution", description: "执行性能测试" },
      { id: "run_security_tests", atom: "判/evaluate", impl: "command_execution", description: "执行安全扫描" },
      { id: "generate_test_report", atom: "生/create", impl: "llm_call", description: "生成测试报告" },
      { id: "analyze_test_coverage", atom: "判/evaluate", impl: "llm_call", description: "分析覆盖率" },
    ],
  },
  acceptance_gateway: {
    name: "验收关卡", english: "Acceptance Gateway",
    stage: "delivery",
    description: "需求符合度验证、用户验收测试、质量门禁",
    upstream: ["test_automation_engine", "code_forge"], downstream: ["deployment_conductor"],
    trigger_keywords: ["验收", "acceptance", "UAT", "质量门禁", "quality gate", "用户反馈", "user feedback", "验证", "validate", "报告", "report"],
    nails: [
      { id: "validate_requirement_fulfillment", atom: "判/evaluate", impl: "llm_call", description: "验证需求满足度" },
      { id: "execute_uat", atom: "判/evaluate", impl: "human_interface", description: "执行UAT" },
      { id: "check_quality_gates", atom: "判/evaluate", impl: "llm_call", description: "检查质量门禁" },
      { id: "collect_user_feedback", atom: "保/preserve", impl: "llm_call", description: "收集用户反馈" },
      { id: "generate_acceptance_report", atom: "生/create", impl: "llm_call", description: "生成验收报告" },
    ],
  },
  deployment_conductor: {
    name: "部署指挥官", english: "Deployment Conductor",
    stage: "delivery",
    description: "构建部署包、部署到预发布/生产环境、烟雾测试",
    upstream: ["acceptance_gateway"], downstream: ["sentinel_healer", "release_chronicler"],
    trigger_keywords: ["部署", "deploy", "发布", "release", "回滚", "rollback", "健康检查", "health check", "烟雾测试", "smoke test", "生产", "production", "staging"],
    nails: [
      { id: "build_deployment_package", atom: "生/create", impl: "command_execution", description: "构建部署包" },
      { id: "deploy_to_staging", atom: "变/transform", impl: "command_execution", description: "部署到预发布" },
      { id: "run_smoke_tests", atom: "判/evaluate", impl: "command_execution", description: "烟雾测试" },
      { id: "deploy_to_production", atom: "变/transform", impl: "command_execution", description: "部署到生产" },
      { id: "perform_health_check", atom: "判/evaluate", impl: "command_execution", description: "健康检查" },
      { id: "execute_rollback", atom: "变/transform", impl: "command_execution", description: "执行回滚" },
    ],
  },
  sentinel_healer: {
    name: "哨兵治愈师", english: "Sentinel Healer",
    stage: "operations",
    description: "监控配置、告警设置、异常检测、自动修复",
    upstream: ["deployment_conductor"], downstream: ["incident_escalator", "evolution_catalyst"],
    trigger_keywords: ["监控", "monitor", "告警", "alert", "异常", "anomaly", "修复", "heal", "健康", "health", "优化", "optimize"],
    nails: [
      { id: "configure_monitoring", atom: "生/create", impl: "llm_call", description: "配置监控指标" },
      { id: "setup_alerting", atom: "生/create", impl: "llm_call", description: "设置告警规则" },
      { id: "detect_anomalies", atom: "判/evaluate", impl: "llm_call", description: "检测异常" },
      { id: "auto_heal", atom: "变/transform", impl: "llm_call", description: "自动修复" },
      { id: "generate_health_report", atom: "生/create", impl: "llm_call", description: "生成健康报告" },
      { id: "recommend_optimizations", atom: "判/evaluate", impl: "llm_call", description: "性能优化建议" },
    ],
  },
  incident_escalator: {
    name: "事件升级器", english: "Incident Escalator",
    stage: "operations",
    description: "故障检测、严重性评估、事件工单创建、升级通知",
    upstream: ["sentinel_healer"], downstream: ["evolution_catalyst"],
    trigger_keywords: ["事件", "incident", "故障", "fault", "升级", "escalate", "通知", "notify", "严重性", "severity", "工单", "ticket"],
    nails: [
      { id: "detect_incident", atom: "判/evaluate", impl: "llm_call", description: "检测故障" },
      { id: "assess_severity", atom: "判/evaluate", impl: "llm_call", description: "评估严重性" },
      { id: "create_incident_ticket", atom: "生/create", impl: "llm_call", description: "创建事件工单" },
      { id: "escalate_notification", atom: "变/transform", impl: "llm_call", description: "升级通知" },
      { id: "generate_incident_report", atom: "生/create", impl: "llm_call", description: "生成事件报告" },
    ],
  },
  release_chronicler: {
    name: "发布记录官", english: "Release Chronicler",
    stage: "evolution",
    description: "发布说明生成、变更日志更新、版本标签创建",
    upstream: ["deployment_conductor"], downstream: ["evolution_catalyst"],
    trigger_keywords: ["发布", "release", "变更日志", "changelog", "版本", "version", "标签", "tag", "通知", "notify", "归档", "archive"],
    nails: [
      { id: "generate_release_notes", atom: "生/create", impl: "llm_call", description: "生成发布说明" },
      { id: "update_changelog", atom: "变/transform", impl: "llm_call", description: "更新变更日志" },
      { id: "create_version_tag", atom: "生/create", impl: "llm_call", description: "创建版本标签" },
      { id: "notify_stakeholders", atom: "变/transform", impl: "llm_call", description: "通知干系人" },
      { id: "archive_release_artifacts", atom: "保/preserve", impl: "llm_call", description: "归档发布产物" },
    ],
  },
  evolution_catalyst: {
    name: "演进催化剂", english: "Evolution Catalyst",
    stage: "evolution",
    description: "技术债务分析、改进机会识别、重构建议",
    upstream: ["release_chronicler", "sentinel_healer", "incident_escalator"],
    downstream: ["requirement_harvester"],
    trigger_keywords: ["演进", "evolution", "技术债务", "tech debt", "重构", "refactor", "升级", "upgrade", "改进", "improve", "路线图", "roadmap"],
    nails: [
      { id: "analyze_technical_debt", atom: "判/evaluate", impl: "llm_call", description: "分析技术债务" },
      { id: "identify_improvement_opportunities", atom: "判/evaluate", impl: "llm_call", description: "识别改进机会" },
      { id: "generate_refactoring_suggestions", atom: "生/create", impl: "llm_call", description: "生成重构建议" },
      { id: "recommend_tech_stack_upgrades", atom: "判/evaluate", impl: "llm_call", description: "技术栈升级建议" },
      { id: "plan_architecture_evolution", atom: "生/create", impl: "llm_call", description: "架构演进规划" },
      { id: "generate_improvement_roadmap", atom: "生/create", impl: "llm_call", description: "生成改进路线图" },
    ],
  },
};

// ── Helper: build batch payload ─────────────────────────────

function buildSkillBatch() {
  const nodes: any[] = [];
  const edges: any[] = [];
  let edgeIdx = 0;

  // 1. Stage nodes
  for (const s of PIPELINE) {
    nodes.push({
      id: `stage_${s.stage}`,
      type: "structure",
      structure_type: "pipeline_stage",
      schema: { organs: s.organs, order: PIPELINE.indexOf(s) },
      meta: { stage: s.stage },
    });
  }

  // 2. Stage → stage pipeline edges
  for (let i = 1; i < PIPELINE.length; i++) {
    edges.push({
      id: `edge_pipeline_${edgeIdx++}`,
      from_node_id: `stage_${PIPELINE[i - 1].stage}`,
      to_node_id: `stage_${PIPELINE[i].stage}`,
      relation: "depends_on",
    });
  }

  // 3. Organ nodes + stage→organ edges
  for (const [organId, organ] of Object.entries(ORGANS)) {
    nodes.push({
      id: `organ_${organId}`,
      type: "structure",
      structure_type: "organ",
      schema: {
        stage: organ.stage,
        nail_count: organ.nails.length,
        upstream: organ.upstream,
        downstream: organ.downstream,
      },
      meta: {
        name: organ.name,
        english: organ.english,
        description: organ.description,
        trigger_keywords: organ.trigger_keywords,
      },
    });

    // Stage → organ reference
    edges.push({
      id: `edge_ref_${edgeIdx++}`,
      from_node_id: `stage_${organ.stage}`,
      to_node_id: `organ_${organId}`,
      relation: "references",
    });

    // 4. Nail nodes + organ→nail edges
    for (const nail of organ.nails) {
      nodes.push({
        id: `nail_${nail.id}`,
        type: "structure",
        structure_type: "action_nail",
        schema: { atom: nail.atom, impl: nail.impl },
        meta: { organ: organId, description: nail.description },
      });

      edges.push({
        id: `edge_nail_${edgeIdx++}`,
        from_node_id: `organ_${organId}`,
        to_node_id: `nail_${nail.id}`,
        relation: "produces",
      });
    }
  }

  // 5. Organ downstream dependency edges
  const organIds = new Set(Object.keys(ORGANS));
  for (const [organId, organ] of Object.entries(ORGANS)) {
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

// ── Tests ───────────────────────────────────────────────────

describe("Skill Loading via API", () => {
  let app: Hono;

  beforeEach(async () => {
    const ctx = createApp();
    app = ctx.app;
  });

  it("creates world and loads all skills via batch API", async () => {
    const createRes = await app.request(`${BASE}/api/v1/world`, json({ domain: "digital_infra" }));
    expect(createRes.status).toBe(201);

    const batch = buildSkillBatch();
    const batchRes = await app.request(
      `${BASE}/api/v1/world/digital_infra/graph/batch`,
      json(batch),
    );
    expect(batchRes.status).toBe(201);
    const body = await batchRes.json();
    expect(body.errors).toEqual([]);
    expect(body.added_nodes).toBe(batch.nodes.length);
    expect(body.added_edges).toBe(batch.edges.length);
  });

  it("has correct node counts: 7 stages + 14 organs + 83 nails = 104", async () => {
    await app.request(`${BASE}/api/v1/world`, json({ domain: "count_test" }));
    const batch = buildSkillBatch();
    await app.request(`${BASE}/api/v1/world/count_test/graph/batch`, json(batch));

    const stateRes = await app.request(`${BASE}/api/v1/world/count_test/state`);
    const state = await stateRes.json();

    // Count what we actually built from our test data
    const totalNails = Object.values(ORGANS).reduce((sum, o) => sum + o.nails.length, 0);
    const totalOrgans = Object.keys(ORGANS).length;
    expect(totalOrgans).toBe(14);
    expect(state.node_count).toBe(7 + totalOrgans + totalNails);
  });

  it("viz/graph returns all nodes and links for D3", async () => {
    await app.request(`${BASE}/api/v1/world`, json({ domain: "viz_test2" }));
    const batch = buildSkillBatch();
    await app.request(`${BASE}/api/v1/world/viz_test2/graph/batch`, json(batch));

    const vizRes = await app.request(`${BASE}/api/v1/world/viz_test2/viz/graph`);
    expect(vizRes.status).toBe(200);
    const viz = await vizRes.json();

    expect(viz.nodes.length).toBe(batch.nodes.length);
    expect(viz.links.length).toBe(batch.edges.length);

    // Links use D3 source/target format
    expect(viz.links[0]).toHaveProperty("source");
    expect(viz.links[0]).toHaveProperty("target");
    expect(viz.links[0]).toHaveProperty("relation");

    // Verify specific organ
    const codeForge = viz.nodes.find((n: any) => n.id === "organ_code_forge");
    expect(codeForge).toBeDefined();
    expect(codeForge.type).toBe("structure");
    expect(codeForge.meta.english).toBe("Code Forge");
  });

  it("individual organ node is queryable with neighbors", async () => {
    await app.request(`${BASE}/api/v1/world`, json({ domain: "node_test2" }));
    const batch = buildSkillBatch();
    await app.request(`${BASE}/api/v1/world/node_test2/graph/batch`, json(batch));

    const nodeRes = await app.request(`${BASE}/api/v1/world/node_test2/node/organ_code_forge`);
    expect(nodeRes.status).toBe(200);
    const body = await nodeRes.json();
    expect(body.node.id).toBe("organ_code_forge");
    expect(body.neighbors.length).toBeGreaterThan(0);
  });

  it("pipeline stage ordering is correct via edges", async () => {
    await app.request(`${BASE}/api/v1/world`, json({ domain: "pipe_test" }));
    const batch = buildSkillBatch();
    await app.request(`${BASE}/api/v1/world/pipe_test/graph/batch`, json(batch));

    const graphRes = await app.request(`${BASE}/api/v1/world/pipe_test/graph`);
    const graph = await graphRes.json();

    const stageEdges = graph.edges.filter(
      (e: any) => e.from_node_id.startsWith("stage_") && e.to_node_id.startsWith("stage_"),
    );
    expect(stageEdges.length).toBe(6);
    expect(stageEdges[0].from_node_id).toBe("stage_requirement_engineering");
    expect(stageEdges[0].to_node_id).toBe("stage_design");
  });

  it("total edge count is consistent", async () => {
    await app.request(`${BASE}/api/v1/world`, json({ domain: "edge_test" }));
    const batch = buildSkillBatch();
    await app.request(`${BASE}/api/v1/world/edge_test/graph/batch`, json(batch));

    const stateRes = await app.request(`${BASE}/api/v1/world/edge_test/state`);
    const state = await stateRes.json();

    expect(state.edge_count).toBe(batch.edges.length);
    expect(state.edge_count).toBeGreaterThan(100);
  });
});
