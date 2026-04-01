// ============================================================
// 生产级 Agent Skills 种子数据
// 补充编排层、产物层、监控、人机协同、安全合规 skills
// ============================================================

const BASE = "http://localhost:3001";

async function main() {
  console.log("=".repeat(60));
  console.log("  注入生产级 Agent Skills");
  console.log("=".repeat(60));
  console.log();

  const domain = "coze_skills";

  // ── 1. 编排层 Skills ──
  const orchestrationSkills = [
    {
      id: "workflow_composer",
      name: "工作流编排器",
      type: "flow",
      description: "根据用户意图自动组合现有 skills 成工作流",
      io_signature: {
        input: { intent: "string", available_skills: "array<skill>" },
        output: { workflow: "FlowNode", estimated_steps: "number" },
      },
      meta: { category: "orchestration", priority: "high" },
    },
    {
      id: "conditional_router",
      name: "条件路由器",
      type: "flow",
      description: "根据运行时条件动态选择执行路径",
      io_signature: {
        input: { condition: "string", branches: "array<FlowNode>" },
        output: { selected_branch: "FlowNode", reason: "string" },
      },
      meta: { category: "orchestration", priority: "high" },
    },
    {
      id: "parallel_executor",
      name: "并行执行器",
      type: "flow",
      description: "并行执行多个独立任务并聚合结果",
      io_signature: {
        input: { tasks: "array<FlowNode>", timeout: "number" },
        output: { results: "array<any>", failed: "array<string>" },
      },
      meta: { category: "orchestration", priority: "medium" },
    },
    {
      id: "retry_handler",
      name: "重试处理器",
      type: "flow",
      description: "失败重试与降级策略",
      io_signature: {
        input: { action: "FlowNode", max_retries: "number", fallback: "FlowNode" },
        output: { result: "any", attempts: "number", used_fallback: "boolean" },
      },
      meta: { category: "orchestration", priority: "high" },
    },
  ];

  // ── 2. 产物层 Skills ──
  const artifactSkills = [
    {
      id: "code_artifact_manager",
      name: "代码产物管理器",
      type: "artifact",
      description: "管理生成的代码文件、版本、依赖",
      io_signature: {
        input: { code: "string", language: "string", metadata: "object" },
        output: { artifact_id: "string", version: "string", url: "string" },
      },
      meta: { category: "artifact_management", priority: "high" },
    },
    {
      id: "document_artifact_manager",
      name: "文档产物管理器",
      type: "artifact",
      description: "管理生成的文档、图表、报告",
      io_signature: {
        input: { content: "string", format: "string", attachments: "array<string>" },
        output: { artifact_id: "string", preview_url: "string" },
      },
      meta: { category: "artifact_management", priority: "medium" },
    },
    {
      id: "data_artifact_manager",
      name: "数据产物管理器",
      type: "artifact",
      description: "管理结构化数据、数据集、模型输出",
      io_signature: {
        input: { data: "object", schema: "object", tags: "array<string>" },
        output: { artifact_id: "string", query_endpoint: "string" },
      },
      meta: { category: "artifact_management", priority: "medium" },
    },
  ];

  // ── 3. 监控与评估 Skills ──
  const observabilitySkills = [
    {
      id: "execution_monitor",
      name: "执行监控器",
      type: "structure",
      description: "实时监控工作流执行状态、性能指标",
      io_signature: {
        input: { workflow_id: "string" },
        output: { status: "string", metrics: "object", alerts: "array<string>" },
      },
      meta: { category: "observability", priority: "high" },
    },
    {
      id: "quality_evaluator",
      name: "质量评估器",
      type: "structure",
      description: "评估 Agent 输出质量、准确性、合规性",
      io_signature: {
        input: { output: "any", criteria: "array<string>", reference: "any" },
        output: { score: "number", issues: "array<string>", suggestions: "array<string>" },
      },
      meta: { category: "observability", priority: "high" },
    },
    {
      id: "cost_tracker",
      name: "成本追踪器",
      type: "structure",
      description: "追踪 API 调用、LLM token、资源消耗成本",
      io_signature: {
        input: { workflow_id: "string", time_range: "string" },
        output: { total_cost: "number", breakdown: "object", optimization_tips: "array<string>" },
      },
      meta: { category: "observability", priority: "medium" },
    },
  ];

  // ── 4. 人机协同 Skills ──
  const humanLoopSkills = [
    {
      id: "uncertainty_escalator",
      name: "不确定性上报器",
      type: "structure",
      description: "识别高风险决策并上报人类审核",
      io_signature: {
        input: { decision: "object", confidence: "number", context: "object" },
        output: { escalation_id: "string", priority: "string", deadline: "number" },
      },
      meta: { category: "human_loop", priority: "high" },
    },
    {
      id: "feedback_integrator",
      name: "反馈集成器",
      type: "structure",
      description: "收集人类反馈并更新 Agent 行为",
      io_signature: {
        input: { feedback: "object", workflow_id: "string" },
        output: { updated_rules: "array<object>", retrain_needed: "boolean" },
      },
      meta: { category: "human_loop", priority: "medium" },
    },
  ];

  // ── 5. 安全与合规 Skills ──
  const safetySkills = [
    {
      id: "input_sanitizer",
      name: "输入净化器",
      type: "structure",
      description: "检测并过滤恶意输入、注入攻击",
      io_signature: {
        input: { raw_input: "string", context: "object" },
        output: { sanitized: "string", threats_detected: "array<string>" },
      },
      meta: { category: "safety", priority: "critical" },
    },
    {
      id: "output_validator",
      name: "输出验证器",
      type: "structure",
      description: "验证 Agent 输出符合安全策略和业务规则",
      io_signature: {
        input: { output: "any", policies: "array<string>" },
        output: { valid: "boolean", violations: "array<string>", sanitized_output: "any" },
      },
      meta: { category: "safety", priority: "critical" },
    },
    {
      id: "audit_logger",
      name: "审计日志器",
      type: "structure",
      description: "记录所有关键决策和数据访问用于合规审计",
      io_signature: {
        input: { event: "object", sensitivity: "string" },
        output: { log_id: "string", retention_days: "number" },
      },
      meta: { category: "safety", priority: "high" },
    },
  ];

  const allSkills = [
    ...orchestrationSkills,
    ...artifactSkills,
    ...observabilitySkills,
    ...humanLoopSkills,
    ...safetySkills,
  ];

  // ── 注入节点 ──
  console.log(`[1] 注入 ${allSkills.length} 个生产级 skills...`);
  for (const skill of allSkills) {
    const res = await fetch(`${BASE}/api/v1/world/${domain}/state/node`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(skill),
    });

    if (!res.ok) {
      console.error(`  ✗ ${skill.name} 失败: ${await res.text()}`);
    } else {
      console.log(`  ✓ ${skill.name} (${skill.type})`);
    }
  }

  console.log();

  // ── 建立关系边 ──
  console.log("[2] 建立 skill 之间的关系...");

  const edges = [
    // 编排层消费现有 skills
    { from: "workflow_composer", to: "coze_api_image_generation", relation: "consumes" },
    { from: "workflow_composer", to: "coze_api_text_to_speech", relation: "consumes" },
    { from: "workflow_composer", to: "coze_api_speech_to_text", relation: "consumes" },
    { from: "conditional_router", to: "workflow_composer", relation: "depends_on" },
    { from: "parallel_executor", to: "workflow_composer", relation: "depends_on" },
    { from: "retry_handler", to: "workflow_composer", relation: "depends_on" },

    // 产物层被编排层生成
    { from: "workflow_composer", to: "code_artifact_manager", relation: "produces" },
    { from: "workflow_composer", to: "document_artifact_manager", relation: "produces" },
    { from: "workflow_composer", to: "data_artifact_manager", relation: "produces" },

    // 监控层监控编排层
    { from: "execution_monitor", to: "workflow_composer", relation: "monitors" },
    { from: "execution_monitor", to: "parallel_executor", relation: "monitors" },
    { from: "quality_evaluator", to: "code_artifact_manager", relation: "evaluates" },
    { from: "quality_evaluator", to: "document_artifact_manager", relation: "evaluates" },
    { from: "cost_tracker", to: "workflow_composer", relation: "monitors" },

    // 人机协同处理不确定性
    { from: "uncertainty_escalator", to: "workflow_composer", relation: "guards" },
    { from: "feedback_integrator", to: "workflow_composer", relation: "improves" },

    // 安全层保护所有输入输出
    { from: "input_sanitizer", to: "workflow_composer", relation: "protects" },
    { from: "output_validator", to: "code_artifact_manager", relation: "validates" },
    { from: "output_validator", to: "document_artifact_manager", relation: "validates" },
    { from: "audit_logger", to: "workflow_composer", relation: "audits" },
    { from: "audit_logger", to: "uncertainty_escalator", relation: "audits" },
  ];

  for (const edge of edges) {
    const res = await fetch(`${BASE}/api/v1/world/${domain}/state/edge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(edge),
    });

    if (!res.ok) {
      console.error(`  ✗ ${edge.from} → ${edge.to} 失败`);
    } else {
      console.log(`  ✓ ${edge.from} → ${edge.to} (${edge.relation})`);
    }
  }

  console.log();

  // ── 触发推理 ──
  console.log("[3] 触发推理引擎重新分析...");
  const reasoningRes = await fetch(`${BASE}/api/v1/world/${domain}/reasoning/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });

  const reasoning = (await reasoningRes.json()) as any;
  console.log(`  缺口: ${reasoning.gaps.length} 个`);
  console.log(`  组合候选: ${reasoning.composition_candidates.length} 个`);
  console.log(`  演化候选: ${reasoning.evolution_candidates.length} 个`);
  console.log(`  涌现建议: ${reasoning.emergent_skills.length} 个`);
  console.log();

  if (reasoning.emergent_skills.length > 0) {
    console.log("LLM 建议的新 skills:");
    for (const skill of reasoning.emergent_skills) {
      console.log(`  • ${skill.name}: ${skill.description}`);
    }
  }

  console.log();
  console.log("=".repeat(60));
  console.log("  完成");
  console.log("=".repeat(60));
}

main().catch(console.error);
