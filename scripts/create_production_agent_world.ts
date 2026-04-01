// ============================================================
// 创建生产级 Agent 世界模型
// 1. 创建新的 domain: production_agent_skills
// 2. 注入 5 层架构的 skills（编排、产物、监控、人机、安全）
// 3. 建立 skill 之间的关系
// 4. 触发推理生成缺口分析
// 5. 保存快照到 SQLite
// ============================================================

const BASE = "http://localhost:3001";

async function main() {
  console.log("=".repeat(60));
  console.log("  创建生产级 Agent 世界模型");
  console.log("=".repeat(60));
  console.log();

  const domain = "production_agent_skills";

  // ── 1. 创建世界 ──
  console.log("[1] 创建世界模型实例...");
  const createRes = await fetch(`${BASE}/api/v1/world`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ domain }),
  });

  if (!createRes.ok) {
    console.error(`创建失败: ${await createRes.text()}`);
    return;
  }

  console.log(`  ✓ 世界 '${domain}' 已创建`);
  console.log();

  // ── 2. 定义 5 层架构的 skills ──
  console.log("[2] 定义生产级 Agent 的 5 层架构...");

  const skills = {
    // 编排层 - 解决孤立工具问题
    orchestration: [
      {
        id: "workflow_composer",
        name: "工作流编排器",
        type: "flow",
        domain,
        description: "根据用户意图自动组合现有 skills 成端到端工作流",
        io_signature: {
          input: { intent: "string", available_skills: "array<skill>" },
          output: { workflow: "FlowNode", estimated_steps: "number" },
        },
        meta: { layer: "orchestration", priority: "critical", c_language: "⟡" },
      },
      {
        id: "conditional_router",
        name: "条件路由器",
        type: "flow",
        domain,
        description: "根据运行时条件动态选择执行路径",
        io_signature: {
          input: { condition: "string", branches: "array<FlowNode>" },
          output: { selected_branch: "FlowNode", reason: "string" },
        },
        meta: { layer: "orchestration", priority: "high", c_language: "✦" },
      },
      {
        id: "parallel_executor",
        name: "并行执行器",
        type: "flow",
        domain,
        description: "并行执行多个独立任务并聚合结果",
        io_signature: {
          input: { tasks: "array<FlowNode>", timeout: "number" },
          output: { results: "array<any>", failed: "array<string>" },
        },
        meta: { layer: "orchestration", priority: "high", c_language: "⤱" },
      },
      {
        id: "retry_handler",
        name: "重试处理器",
        type: "flow",
        domain,
        description: "失败重试与降级策略",
        io_signature: {
          input: { action: "FlowNode", max_retries: "number", fallback: "FlowNode" },
          output: { result: "any", attempts: "number", used_fallback: "boolean" },
        },
        meta: { layer: "orchestration", priority: "critical", c_language: "⟲" },
      },
    ],

    // 产物层 - 管理中间产物
    artifact: [
      {
        id: "code_artifact_manager",
        name: "代码产物管理器",
        type: "artifact",
        domain,
        artifact_type: "code_manager",
        content_ref: "system://artifact_managers/code",
        eval_metrics: {},
        description: "管理生成的代码文件、版本、依赖",
        io_signature: {
          input: { code: "string", language: "string", metadata: "object" },
          output: { artifact_id: "string", version: "string", url: "string" },
        },
        meta: { layer: "artifact", priority: "high", c_language: "⚓" },
      },
      {
        id: "document_artifact_manager",
        name: "文档产物管理器",
        type: "artifact",
        domain,
        artifact_type: "document_manager",
        content_ref: "system://artifact_managers/document",
        eval_metrics: {},
        description: "管理生成的文档、图表、报告",
        io_signature: {
          input: { content: "string", format: "string", attachments: "array<string>" },
          output: { artifact_id: "string", preview_url: "string" },
        },
        meta: { layer: "artifact", priority: "medium", c_language: "⚓" },
      },
      {
        id: "data_artifact_manager",
        name: "数据产物管理器",
        type: "artifact",
        domain,
        artifact_type: "data_manager",
        content_ref: "system://artifact_managers/data",
        eval_metrics: {},
        description: "管理结构化数据、数据集、模型输出",
        io_signature: {
          input: { data: "object", schema: "object", tags: "array<string>" },
          output: { artifact_id: "string", query_endpoint: "string" },
        },
        meta: { layer: "artifact", priority: "medium", c_language: "⚓" },
      },
    ],

    // 监控层 - 可观测性
    observability: [
      {
        id: "execution_monitor",
        name: "执行监控器",
        type: "structure",
        domain,
        structure_type: "monitor",
        schema: {
          metrics: ["status", "duration", "error_rate", "throughput"],
          alert_rules: [],
        },
        description: "实时监控工作流执行状态、性能指标",
        io_signature: {
          input: { workflow_id: "string" },
          output: { status: "string", metrics: "object", alerts: "array<string>" },
        },
        meta: { layer: "observability", priority: "high", c_language: "⬒·" },
      },
      {
        id: "quality_evaluator",
        name: "质量评估器",
        type: "structure",
        domain,
        structure_type: "evaluator",
        schema: {
          criteria: ["accuracy", "completeness", "compliance"],
          scoring_method: "weighted_average",
        },
        description: "评估 Agent 输出质量、准确性、合规性",
        io_signature: {
          input: { output: "any", criteria: "array<string>", reference: "any" },
          output: { score: "number", issues: "array<string>", suggestions: "array<string>" },
        },
        meta: { layer: "observability", priority: "high", c_language: "⬒·" },
      },
      {
        id: "cost_tracker",
        name: "成本追踪器",
        type: "structure",
        domain,
        structure_type: "tracker",
        schema: {
          tracked_resources: ["llm_tokens", "api_calls", "storage"],
          billing_model: "pay_as_you_go",
        },
        description: "追踪 API 调用、LLM token、资源消耗成本",
        io_signature: {
          input: { workflow_id: "string", time_range: "string" },
          output: { total_cost: "number", breakdown: "object", optimization_tips: "array<string>" },
        },
        meta: { layer: "observability", priority: "medium", c_language: "⬒·" },
      },
    ],

    // 人机协同层 - 处理不确定性
    human_loop: [
      {
        id: "uncertainty_escalator",
        name: "不确定性上报器",
        type: "structure",
        domain,
        structure_type: "escalator",
        schema: {
          escalation_threshold: 0.7,
          priority_levels: ["low", "medium", "high", "critical"],
        },
        description: "识别高风险决策并上报人类审核",
        io_signature: {
          input: { decision: "object", confidence: "number", context: "object" },
          output: { escalation_id: "string", priority: "string", deadline: "number" },
        },
        meta: { layer: "human_loop", priority: "critical", c_language: "◎" },
      },
      {
        id: "feedback_integrator",
        name: "反馈集成器",
        type: "structure",
        domain,
        structure_type: "integrator",
        schema: {
          feedback_types: ["correction", "approval", "rejection"],
          learning_mode: "incremental",
        },
        description: "收集人类反馈并更新 Agent 行为",
        io_signature: {
          input: { feedback: "object", workflow_id: "string" },
          output: { updated_rules: "array<object>", retrain_needed: "boolean" },
        },
        meta: { layer: "human_loop", priority: "high", c_language: "↺" },
      },
    ],

    // 安全合规层 - 生产护栏
    safety: [
      {
        id: "input_sanitizer",
        name: "输入净化器",
        type: "structure",
        domain,
        structure_type: "sanitizer",
        schema: {
          threat_patterns: ["sql_injection", "xss", "command_injection"],
          sanitization_rules: [],
        },
        description: "检测并过滤恶意输入、注入攻击",
        io_signature: {
          input: { raw_input: "string", context: "object" },
          output: { sanitized: "string", threats_detected: "array<string>" },
        },
        meta: { layer: "safety", priority: "critical", c_language: "〔〕" },
      },
      {
        id: "output_validator",
        name: "输出验证器",
        type: "structure",
        domain,
        structure_type: "validator",
        schema: {
          validation_policies: ["no_pii", "no_harmful_content", "business_rules"],
          enforcement_mode: "strict",
        },
        description: "验证 Agent 输出符合安全策略和业务规则",
        io_signature: {
          input: { output: "any", policies: "array<string>" },
          output: { valid: "boolean", violations: "array<string>", sanitized_output: "any" },
        },
        meta: { layer: "safety", priority: "critical", c_language: "〔〕" },
      },
      {
        id: "audit_logger",
        name: "审计日志器",
        type: "structure",
        domain,
        structure_type: "logger",
        schema: {
          log_levels: ["info", "warning", "critical"],
          retention_policy: "90_days",
        },
        description: "记录所有关键决策和数据访问用于合规审计",
        io_signature: {
          input: { event: "object", sensitivity: "string" },
          output: { log_id: "string", retention_days: "number" },
        },
        meta: { layer: "safety", priority: "high", c_language: "⚓" },
      },
    ],
  };

  const allSkills = [
    ...skills.orchestration,
    ...skills.artifact,
    ...skills.observability,
    ...skills.human_loop,
    ...skills.safety,
  ];

  console.log(`  定义了 ${allSkills.length} 个 skills，分为 5 层：`);
  console.log(`    - 编排层: ${skills.orchestration.length} 个`);
  console.log(`    - 产物层: ${skills.artifact.length} 个`);
  console.log(`    - 监控层: ${skills.observability.length} 个`);
  console.log(`    - 人机协同层: ${skills.human_loop.length} 个`);
  console.log(`    - 安全合规层: ${skills.safety.length} 个`);
  console.log();

  // ── 3. 注入 skills ──
  console.log("[3] 注入 skills 到世界模型...");
  for (const skill of allSkills) {
    const res = await fetch(`${BASE}/api/v1/world/${domain}/graph/node`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(skill),
    });

    if (!res.ok) {
      console.error(`  ✗ ${skill.name} 失败: ${await res.text()}`);
    } else {
      console.log(`  ✓ ${skill.name} (${skill.meta.layer})`);
    }
  }
  console.log();

  // ── 4. 建立关系边 ──
  console.log("[4] 建立 skills 之间的关系...");

  const edges = [
    // 编排层内部依赖
    { from_node_id: "conditional_router", to_node_id: "workflow_composer", relation: "depends_on" },
    { from_node_id: "parallel_executor", to_node_id: "workflow_composer", relation: "depends_on" },
    { from_node_id: "retry_handler", to_node_id: "workflow_composer", relation: "depends_on" },

    // 编排层生成产物
    { from_node_id: "workflow_composer", to_node_id: "code_artifact_manager", relation: "produces" },
    { from_node_id: "workflow_composer", to_node_id: "document_artifact_manager", relation: "produces" },
    { from_node_id: "workflow_composer", to_node_id: "data_artifact_manager", relation: "produces" },

    // 监控层监控编排层
    { from_node_id: "execution_monitor", to_node_id: "workflow_composer", relation: "evaluated_by" },
    { from_node_id: "execution_monitor", to_node_id: "parallel_executor", relation: "evaluated_by" },
    { from_node_id: "quality_evaluator", to_node_id: "code_artifact_manager", relation: "evaluated_by" },
    { from_node_id: "quality_evaluator", to_node_id: "document_artifact_manager", relation: "evaluated_by" },
    { from_node_id: "cost_tracker", to_node_id: "workflow_composer", relation: "evaluated_by" },

    // 人机协同保护编排层
    { from_node_id: "uncertainty_escalator", to_node_id: "workflow_composer", relation: "feedback_to" },
    { from_node_id: "feedback_integrator", to_node_id: "workflow_composer", relation: "feedback_to" },

    // 安全层保护所有层
    { from_node_id: "input_sanitizer", to_node_id: "workflow_composer", relation: "depends_on" },
    { from_node_id: "output_validator", to_node_id: "code_artifact_manager", relation: "evaluated_by" },
    { from_node_id: "output_validator", to_node_id: "document_artifact_manager", relation: "evaluated_by" },
    { from_node_id: "audit_logger", to_node_id: "workflow_composer", relation: "evaluated_by" },
    { from_node_id: "audit_logger", to_node_id: "uncertainty_escalator", relation: "evaluated_by" },
  ];

  for (const edge of edges) {
    const edgeId = `${edge.from_node_id}_to_${edge.to_node_id}`;
    const res = await fetch(`${BASE}/api/v1/world/${domain}/graph/edge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: edgeId, ...edge, domain }),
    });

    if (!res.ok) {
      console.error(`  ✗ ${edge.from_node_id} → ${edge.to_node_id} 失败`);
    } else {
      console.log(`  ✓ ${edge.from_node_id} → ${edge.to_node_id} (${edge.relation})`);
    }
  }
  console.log();

  // ── 5. 应用 C-Language 意图 ──
  console.log("[5] 应用 C-Language 意图表达式...");
  const clangRes = await fetch(`${BASE}/api/v1/world/${domain}/clanguage/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      expression: {
        symbols: ["〽️", "⟐", "⟡", "⬒·", "↟", "⊶⊷", "⟲", "↺"],
        structure: "linear",
      },
    }),
  });

  if (clangRes.ok) {
    const applied = (await clangRes.json()) as any;
    console.log(`  ✓ 意图已调整`);
    console.log(`    建议行为: ${applied.applied.suggested_behaviors.join(", ")}`);
  } else {
    console.error(`  ✗ 应用失败: ${await clangRes.text()}`);
  }
  console.log();

  // ── 6. 触发推理 ──
  console.log("[6] 触发推理引擎分析...");
  const reasoningRes = await fetch(`${BASE}/api/v1/world/${domain}/reasoning/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });

  if (reasoningRes.ok) {
    const reasoning = (await reasoningRes.json()) as any;
    console.log(`  ✓ 推理完成`);
    console.log(`    缺口: ${reasoning.gaps.length} 个`);
    console.log(`    组合候选: ${reasoning.composition_candidates.length} 个`);
    console.log(`    演化候选: ${reasoning.evolution_candidates.length} 个`);
    console.log(`    涌现建议: ${reasoning.emergent_skills.length} 个`);

    if (reasoning.emergent_skills.length > 0) {
      console.log();
      console.log("  LLM 建议的新 skills:");
      for (const skill of reasoning.emergent_skills.slice(0, 3)) {
        console.log(`    • ${skill.name}: ${skill.description}`);
      }
    }
  } else {
    console.error(`  ✗ 推理失败: ${await reasoningRes.text()}`);
  }
  console.log();

  // ── 7. 保存快照 ──
  console.log("[7] 保存世界模型快照到 SQLite...");
  const snapshotRes = await fetch(`${BASE}/api/v1/world/${domain}/state/snapshot`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      reason: "生产级 Agent 5 层架构初始化",
    }),
  });

  if (snapshotRes.ok) {
    const snapshot = (await snapshotRes.json()) as any;
    console.log(`  ✓ 快照已保存: ${snapshot.snapshot_id}`);
    console.log(`    节点数: ${snapshot.node_count}`);
    console.log(`    边数: ${snapshot.edge_count}`);
  } else {
    console.error(`  ✗ 快照失败: ${await snapshotRes.text()}`);
  }
  console.log();

  // ── 8. 生成访问指南 ──
  console.log("=".repeat(60));
  console.log("  世界模型已创建并持久化");
  console.log("=".repeat(60));
  console.log();
  console.log("其他人可以通过以下方式访问和推理：");
  console.log();
  console.log("1. 查看世界状态:");
  console.log(`   GET ${BASE}/api/v1/world/${domain}/state`);
  console.log();
  console.log("2. 查看推理报告:");
  console.log(`   POST ${BASE}/api/v1/world/${domain}/reasoning/report`);
  console.log();
  console.log("3. 查看 C-Language 轨迹:");
  console.log(`   GET ${BASE}/api/v1/world/${domain}/clanguage/trajectory`);
  console.log();
  console.log("4. 查看快照历史:");
  console.log(`   GET ${BASE}/api/v1/world/${domain}/state/snapshots`);
  console.log();
  console.log("5. 可视化 Dashboard:");
  console.log(`   ${BASE}/dashboard/${domain}`);
  console.log();
}

main().catch(console.error);
