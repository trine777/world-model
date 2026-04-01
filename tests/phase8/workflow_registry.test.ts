import { describe, it, expect, beforeEach } from "vitest";
import {
  parseOrganWorkflow,
  WorkflowRegistry,
} from "../../src/runtime/workflow_registry.js";
import type { FlowNode, FlowStep } from "../../src/object_layer/nodes.js";
import { createTestFlowNode } from "../helpers/test_nodes.js";

// ── YAML fixtures ──

// Format A: sequential (release_chronicler style)
const YAML_SEQUENTIAL = `
nail:
  id: release_chronicler
  type: organ_nail
  version: S0.1-E0-A0-L1

  orchestration:
    type: sequential
    steps:
      - step: 1
        action_nail: generate_release_notes
        description: 生成发布说明
      - step: 2
        action_nail: update_changelog
        description: 更新变更日志
      - step: 3
        action_nail: create_version_tag
        description: 创建版本标签
      - step: 4
        action_nail: notify_stakeholders
        description: 通知干系人
      - step: 5
        action_nail: archive_release_artifacts
        description: 归档发布产物
`;

// Format A: with condition (deployment_conductor style)
const YAML_CONDITION = `
nail:
  id: deployment_conductor
  type: organ_nail
  version: S0.1-E0-A0-L1

  orchestration:
    type: sequential
    steps:
      - step: 1
        action_nail: build_deployment_package
      - step: 2
        action_nail: deploy_to_staging
      - step: 3
        action_nail: run_smoke_tests
      - step: 4
        action_nail: deploy_to_production
      - step: 5
        action_nail: perform_health_check
      - step: 6
        action_nail: execute_rollback
        condition: \${step5.health_check_failed}
`;

// Format A: with input/output (code_forge style)
const YAML_INPUT_OUTPUT = `
nail:
  id: code_forge
  type: organ_nail
  version: S0.1-E0-A0-L1

  orchestration:
    type: iterative
    steps:
      - step: 1
        action_nail: generate_code_skeleton
        description: 生成代码骨架
        input:
          design_document: \${input.design_document}
          tech_stack: \${input.tech_stack}
        output: code_skeleton
      - step: 2
        action_nail: implement_business_logic
        description: 实现业务逻辑
        input:
          code_skeleton: \${step1.code_skeleton}
          requirements: \${input.requirements}
        output: implemented_code
`;

// Format A: parallel type (test_automation_engine style)
const YAML_PARALLEL = `
nail:
  id: test_automation_engine
  type: organ_nail
  version: S0.1-E0-A0-L1

  orchestration:
    type: parallel
    steps:
      - step: 1
        action_nail: run_unit_tests
        input:
          code_artifacts: \${input.code_artifacts}
        output: unit_tests
      - step: 2
        action_nail: run_integration_tests
        input:
          code_artifacts: \${input.code_artifacts}
        output: integration_tests
      - step: 3
        action_nail: run_e2e_tests
        input:
          code_artifacts: \${input.code_artifacts}
        output: e2e_tests
      - step: 4
        action_nail: run_performance_tests
        input:
          code_artifacts: \${input.code_artifacts}
        output: performance_tests
      - step: 5
        action_nail: run_security_tests
        input:
          code_artifacts: \${input.code_artifacts}
        output: security_tests
      - step: 6
        action_nail: generate_test_report
        input:
          unit_tests: \${step1.unit_tests}
          integration_tests: \${step2.integration_tests}
        output: test_report
      - step: 7
        action_nail: analyze_test_coverage
        input:
          test_results: \${step6.test_report}
        output: coverage_analysis
`;

// Format A: with human_interface (solution_approver style)
const YAML_HUMAN_INTERFACE = `
nail:
  id: solution_approver
  type: organ_nail
  version: S0.1-E0-A0-L1

  orchestration:
    type: sequential
    steps:
      - step: 1
        action_nail: review_technical_design
        description: 审查技术设计
      - step: 2
        action_nail: validate_requirement_alignment
        description: 验证需求符合度
      - step: 3
        action_nail: collect_stakeholder_feedback
        description: 收集干系人反馈
        human_interface:
          timeout: 48h
          fallback: auto_approve_with_risk_flag
      - step: 4
        action_nail: make_approval_decision
        description: 生成审批决策
`;

// Format B: with loop (requirement_harvester style)
const YAML_LOOP = `
nail:
  id: requirement_harvester
  type: organ_nail
  version: S0.1-E0-A0-L1

  implementation:
    type: orchestration

    workflow:
      - step: harvest
        action: harvest_multi_source
        input: [sources, time_range, filters]
        description: 从多源采集原始需求
      - step: cluster
        action: cluster_requirements
        input: raw_requirements
        description: 自动聚类相似需求
      - step: decompose
        action: decompose_requirements
        input: clustered_requirements
        description: 需求拆解与分类
      - step: assess
        action: assess_priority
        input: decomposed_requirements
        description: 评估优先级
      - step: retry_if_failed
        condition: priority_assessment_confidence < 0.7
        loop:
          actions: [decompose_requirements, assess_priority]
          max_iterations: 2
        description: 优先级评估置信度低时重试
      - step: generate_doc
        action: generate_requirement_doc
        input: [assessed_requirements, schedule_constraints]
        description: 生成需求文档和排期

    dependencies:
      - harvest_multi_source
      - cluster_requirements
`;

// Format B: with parallel block (architecture_designer style)
const YAML_PARALLEL_B = `
nail:
  id: architecture_designer
  type: organ_nail
  version: S0.1-E0-A0-L1

  implementation:
    type: orchestration

    workflow:
      - step: analyze_boundary
        action: analyze_system_boundary
        input: requirements
        description: 系统边界划分与模块拆分
      - step: select_tech
        action: select_tech_stack
        input: [system_boundary, constraints, preferences]
        description: 技术选型
      - step: parallel_design
        parallel:
          - action: design_database_schema
            input: [system_boundary, tech_stack]
          - action: design_api_contract
            input: [system_boundary, tech_stack]
          - action: design_nfr_strategy
            input: [requirements, tech_stack]
        description: 并行设计数据库、API、NFR
      - step: compose_solutions
        action: compose_candidate_solutions
        input: [database_design, api_design, nfr_strategy]
        description: 组装多个候选方案
      - step: generate_doc
        action: generate_design_doc
        input: candidate_solutions
        description: 生成设计文档

    dependencies:
      - analyze_system_boundary
`;

// Format B: with slot: human_interface (requirement_clarifier style)
const YAML_SLOT = `
nail:
  id: requirement_clarifier
  type: organ_nail
  version: S0.1-E0-A0-L1

  implementation:
    type: orchestration

    workflow:
      - step: detect_ambiguity
        action: detect_ambiguity
        input: requirements
        description: 识别歧义需求
      - step: generate_questions
        action: generate_clarification
        input: ambiguous_requirements
        description: 生成澄清问题
        condition: has_ambiguous_requirements
      - step: wait_for_human
        slot: human_interface
        input: clarification_questions
        timeout: 86400
        description: 等待人类响应
      - step: validate_input
        action: validate_human_input
        input: human_responses
        description: 验证人类输入

    dependencies:
      - detect_ambiguity
`;

// ── Helper ──

function makeFlow(id: string, steps: FlowStep[], meta?: Record<string, any>): FlowNode {
  return createTestFlowNode({
    id,
    version: "S0.1-E0-A0-L1",
    domain: "test",
    created_at: 0,
    updated_at: 0,
    meta: meta ?? { organ_id: id.replace("flow_", "") },
    steps,
    status: "active",
  });
}

// ── Tests ──

describe("Phase 8c — Workflow Registry", () => {
  // ═══════════════════════════════════════════
  // Format A 解析测试
  // ═══════════════════════════════════════════

  describe("Format A: orchestration.steps", () => {
    // 1
    it("parses sequential organ → 5 FlowSteps, all sequential", () => {
      const flow = parseOrganWorkflow("release_chronicler", YAML_SEQUENTIAL);

      expect(flow.id).toBe("flow_release_chronicler");
      expect(flow.type).toBe("flow");
      expect(flow.version).toBe("S0.1-E0-A0-L1");
      expect(flow.status).toBe("active");
      expect(flow.meta.organ_id).toBe("release_chronicler");
      expect(flow.meta.orchestration_type).toBe("sequential");
      expect(flow.steps).toHaveLength(5);

      expect(flow.steps[0].step_id).toBe("release_chronicler_step_1");
      expect(flow.steps[0].executor).toBe("generate_release_notes");
      expect(flow.steps[0].name).toBe("生成发布说明");
      expect(flow.steps[4].step_id).toBe("release_chronicler_step_5");
      expect(flow.steps[4].executor).toBe("archive_release_artifacts");

      // No execution_mode set for sequential type
      for (const step of flow.steps) {
        expect(step.execution_mode).toBeUndefined();
      }
    });

    // 2
    it("parses organ with condition → last step has condition", () => {
      const flow = parseOrganWorkflow("deployment_conductor", YAML_CONDITION);

      expect(flow.steps).toHaveLength(6);
      const lastStep = flow.steps[5];
      expect(lastStep.step_id).toBe("deployment_conductor_step_6");
      expect(lastStep.executor).toBe("execute_rollback");
      expect(lastStep.condition).toBe("${step5.health_check_failed}");

      // Other steps have no condition
      for (let i = 0; i < 5; i++) {
        expect(flow.steps[i].condition).toBeUndefined();
      }
    });

    // 3
    it("parses organ with input/output templates → executor correctly mapped", () => {
      const flow = parseOrganWorkflow("code_forge", YAML_INPUT_OUTPUT);

      expect(flow.steps).toHaveLength(2);

      const step1 = flow.steps[0];
      expect(step1.executor).toBe("generate_code_skeleton");
      expect(step1.inputs).toContain("input.design_document");
      expect(step1.inputs).toContain("input.tech_stack");
      expect(step1.outputs).toEqual(["code_skeleton"]);

      const step2 = flow.steps[1];
      expect(step2.executor).toBe("implement_business_logic");
      expect(step2.inputs).toContain("step1.code_skeleton");
      expect(step2.inputs).toContain("input.requirements");
      expect(step2.outputs).toEqual(["implemented_code"]);
    });

    // 4
    it("parses parallel type organ → steps 1-5 parallel, 6-7 sequential", () => {
      const flow = parseOrganWorkflow("test_automation_engine", YAML_PARALLEL);

      expect(flow.steps).toHaveLength(7);

      // Steps 1-5: parallel (no inter-step refs, only ${input.xxx})
      for (let i = 0; i < 5; i++) {
        expect(flow.steps[i].execution_mode).toBe("parallel");
      }

      // Steps 6-7: sequential (reference ${stepN.xxx})
      expect(flow.steps[5].execution_mode).toBe("sequential");
      expect(flow.steps[6].execution_mode).toBe("sequential");
    });

    // 5
    it("parses organ with human_interface → config contains human_interface", () => {
      const flow = parseOrganWorkflow("solution_approver", YAML_HUMAN_INTERFACE);

      expect(flow.steps).toHaveLength(4);

      const step3 = flow.steps[2];
      expect(step3.executor).toBe("collect_stakeholder_feedback");
      expect(step3.config).toBeDefined();
      expect(step3.config!.human_interface).toEqual({
        timeout: "48h",
        fallback: "auto_approve_with_risk_flag",
      });

      // Other steps have no config
      expect(flow.steps[0].config).toBeUndefined();
      expect(flow.steps[1].config).toBeUndefined();
      expect(flow.steps[3].config).toBeUndefined();
    });
  });

  // ═══════════════════════════════════════════
  // Format B 解析测试
  // ═══════════════════════════════════════════

  describe("Format B: implementation.workflow", () => {
    // 6
    it("parses organ with loop → loop step has actions + max_iterations", () => {
      const flow = parseOrganWorkflow("requirement_harvester", YAML_LOOP);

      expect(flow.id).toBe("flow_requirement_harvester");
      expect(flow.meta.orchestration_type).toBe("implementation");
      expect(flow.steps.length).toBeGreaterThanOrEqual(6);

      const loopStep = flow.steps.find((s) => s.step_id === "retry_if_failed");
      expect(loopStep).toBeDefined();
      expect(loopStep!.loop).toBeDefined();
      expect(loopStep!.loop!.actions).toEqual(["decompose_requirements", "assess_priority"]);
      expect(loopStep!.loop!.max_iterations).toBe(2);
    });

    // 7
    it("parses organ with parallel block → expanded to multiple parallel FlowSteps", () => {
      const flow = parseOrganWorkflow("architecture_designer", YAML_PARALLEL_B);

      expect(flow.id).toBe("flow_architecture_designer");

      // Find parallel steps
      const parallelSteps = flow.steps.filter((s) => s.execution_mode === "parallel");
      expect(parallelSteps).toHaveLength(3);

      const executors = parallelSteps.map((s) => s.executor);
      expect(executors).toContain("design_database_schema");
      expect(executors).toContain("design_api_contract");
      expect(executors).toContain("design_nfr_strategy");

      // Each parallel step has inputs from the YAML
      const dbStep = parallelSteps.find((s) => s.executor === "design_database_schema");
      expect(dbStep!.inputs).toEqual(["system_boundary", "tech_stack"]);
    });

    // 8
    it("parses organ with slot: human_interface → config.slot = true", () => {
      const flow = parseOrganWorkflow("requirement_clarifier", YAML_SLOT);

      const humanStep = flow.steps.find((s) => s.step_id === "wait_for_human");
      expect(humanStep).toBeDefined();
      expect(humanStep!.executor).toBe("human_interface");
      expect(humanStep!.config).toBeDefined();
      expect(humanStep!.config!.slot).toBe(true);
      expect(humanStep!.config!.timeout).toBe("86400");
    });

    // 9
    it("condition expressions auto-wrapped with ${}", () => {
      const flow = parseOrganWorkflow("requirement_harvester", YAML_LOOP);

      const loopStep = flow.steps.find((s) => s.step_id === "retry_if_failed");
      expect(loopStep!.condition).toBe("${priority_assessment_confidence < 0.7}");

      // Format B: generate_questions has bare condition
      const flow2 = parseOrganWorkflow("requirement_clarifier", YAML_SLOT);
      const genStep = flow2.steps.find((s) => s.step_id === "generate_questions");
      expect(genStep!.condition).toBe("${has_ambiguous_requirements}");
    });
  });

  // ═══════════════════════════════════════════
  // Registry CRUD 测试
  // ═══════════════════════════════════════════

  describe("Registry CRUD", () => {
    let registry: WorkflowRegistry;

    beforeEach(() => {
      registry = new WorkflowRegistry();
    });

    // 10
    it("add → get returns the flow", () => {
      const flow = makeFlow("flow_test", [
        { step_id: "s1", name: "Step 1", inputs: [], outputs: [] },
      ]);

      const added = registry.add(flow);
      expect(added.id).toBe("flow_test");

      const found = registry.get("flow_test");
      expect(found).toBeDefined();
      expect(found!.id).toBe("flow_test");
    });

    // 11
    it("add duplicate ID → throws", () => {
      const flow = makeFlow("flow_dup", []);
      registry.add(flow);

      expect(() => registry.add(flow)).toThrow('Workflow "flow_dup" already exists');
    });

    // 12
    it("remove → get returns undefined", () => {
      const flow = makeFlow("flow_rm", []);
      registry.add(flow);

      const removed = registry.remove("flow_rm");
      expect(removed.id).toBe("flow_rm");
      expect(registry.get("flow_rm")).toBeUndefined();
    });

    // 13
    it("remove non-existent → throws", () => {
      expect(() => registry.remove("flow_nope")).toThrow('Workflow "flow_nope" not found');
    });

    // 14
    it("update steps → steps updated, updated_at changes", () => {
      const flow = makeFlow("flow_upd", [
        { step_id: "s1", name: "Old", inputs: [], outputs: [] },
      ]);
      registry.add(flow);

      const before = registry.get("flow_upd")!.updated_at;
      const newSteps: FlowStep[] = [
        { step_id: "s1", name: "New", inputs: [], outputs: [] },
        { step_id: "s2", name: "Added", inputs: [], outputs: [] },
      ];

      const updated = registry.update("flow_upd", { steps: newSteps });
      expect(updated.steps).toHaveLength(2);
      expect(updated.steps[0].name).toBe("New");
      expect(updated.steps[1].name).toBe("Added");
      expect(updated.updated_at).toBeGreaterThanOrEqual(before);
    });

    // 15
    it("update status → status updated", () => {
      const flow = makeFlow("flow_status", []);
      registry.add(flow);

      const updated = registry.update("flow_status", { status: "archived" });
      expect(updated.status).toBe("archived");
    });

    // 16
    it("list → returns all workflows", () => {
      registry.add(makeFlow("flow_a", []));
      registry.add(makeFlow("flow_b", []));
      registry.add(makeFlow("flow_c", []));

      const all = registry.list();
      expect(all).toHaveLength(3);
      const ids = all.map((f) => f.id).sort();
      expect(ids).toEqual(["flow_a", "flow_b", "flow_c"]);
    });

    // 17
    it("getByOrgan → finds by organ_id in meta", () => {
      const flow = makeFlow("flow_organ_test", [], { organ_id: "my_organ" });
      registry.add(flow);

      const found = registry.getByOrgan("my_organ");
      expect(found).toBeDefined();
      expect(found!.id).toBe("flow_organ_test");

      expect(registry.getByOrgan("nonexistent")).toBeUndefined();
    });
  });

  // ═══════════════════════════════════════════
  // 批量加载测试
  // ═══════════════════════════════════════════

  describe("Batch loading", () => {
    let registry: WorkflowRegistry;

    beforeEach(() => {
      registry = new WorkflowRegistry();
    });

    // 18
    it("loadFromYamlFiles → batch loads multiple organs", () => {
      const yamls = new Map<string, string>([
        ["release_chronicler", YAML_SEQUENTIAL],
        ["deployment_conductor", YAML_CONDITION],
        ["requirement_harvester", YAML_LOOP],
      ]);

      const result = registry.loadFromYamlFiles(yamls);

      expect(result.loaded).toBe(3);
      expect(result.failed).toBe(0);
      expect(result.errors).toHaveLength(0);
      expect(registry.list()).toHaveLength(3);
    });

    // 19
    it("loadFromYamlFiles with invalid YAML → partial success, errors recorded", () => {
      const yamls = new Map<string, string>([
        ["release_chronicler", YAML_SEQUENTIAL],
        ["bad_organ", "this is not valid organ yaml at all"],
        ["requirement_harvester", YAML_LOOP],
      ]);

      const result = registry.loadFromYamlFiles(yamls);

      expect(result.loaded).toBe(2);
      expect(result.failed).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].organId).toBe("bad_organ");
      expect(result.errors[0].message).toContain("No orchestration or implementation");
    });

    // 20
    it("toBatchPayload → generates correct nodes + edges", () => {
      const yamls = new Map<string, string>([
        ["release_chronicler", YAML_SEQUENTIAL],
        ["requirement_harvester", YAML_LOOP],
      ]);
      registry.loadFromYamlFiles(yamls);

      const payload = registry.toBatchPayload();

      expect(payload.nodes).toHaveLength(2);
      expect(payload.edges).toHaveLength(2);

      // Nodes are FlowNodes
      const nodeIds = payload.nodes.map((n) => n.id).sort();
      expect(nodeIds).toEqual(["flow_release_chronicler", "flow_requirement_harvester"]);

      // Edges are organ → flow produces edges
      for (const edge of payload.edges) {
        expect(edge.relation).toBe("produces");
        expect(edge.from_node_id).toMatch(/^organ_/);
        expect(edge.to_node_id).toMatch(/^flow_/);
      }

      const chroniclerEdge = payload.edges.find((e) => e.to_node_id === "flow_release_chronicler");
      expect(chroniclerEdge!.from_node_id).toBe("organ_release_chronicler");
    });
  });

  // ═══════════════════════════════════════════
  // Edge cases
  // ═══════════════════════════════════════════

  describe("Edge cases", () => {
    it("parseOrganWorkflow throws for YAML without workflow", () => {
      const yaml = `
nail:
  id: empty_organ
  version: S0.1-E0-A0-L1
  lifecycle:
    status: active
`;
      expect(() => parseOrganWorkflow("empty_organ", yaml)).toThrow(
        "No orchestration or implementation",
      );
    });

    it("update non-existent flow → throws", () => {
      const registry = new WorkflowRegistry();
      expect(() => registry.update("nope", { status: "draft" })).toThrow(
        'Workflow "nope" not found',
      );
    });
  });
});
