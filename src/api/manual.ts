// ============================================================
// 操作手册（Operations Manual）
// agent 一来就要问的全部：枚举 / 字段 / 工作流 / 示例 / 当前状态
//
// 端点：
//   GET /api/v1/manual              · 完整手册（含动态部分，需认证）
//   GET /manual/quick               · 精简手册（免认证，仅静态参考）
// MCP 工具：get_manual
// ============================================================

import type { WorldManager } from "./world_manager.js";

export interface ManualSnapshot {
  meta: {
    name: string;
    version: string;
    generated_at: number;
    base_url: string;
    auth: { type: string; header: string; note: string };
  };
  architecture: {
    layers: { layer: string; role: string; key_outputs: string[] }[];
    flow_diagram: string;
    capabilities_landed: { id: string; title: string; status: string; user_value: string }[];
  };
  enums: {
    NodeType: { value: string; layer: string; purpose: string }[];
    NodeStatus: string[];
    NodeSource: string[];
    EdgeRelation: { value: string; semantic: string; morphism_kind: string }[];
    BehaviorType: { value: string; c_symbol: string; semantic: string }[];
    SignalType: string[];
    IncidentCategory: string[];
    IncidentStatus: string[];
  };
  c_language: {
    description: string;
    symbols: { surface: string; class: string; semantic_zh: string; semantic_en: string }[];
    bidirectional_mapping: string;
  };
  http_endpoints: {
    group: string;
    routes: { method: string; path: string; auth: boolean; desc: string; body_example?: any; response_shape?: string }[];
  }[];
  mcp_tools: { name: string; desc: string; required_params: string[]; optional_params?: string[] }[];
  workflows: {
    id: string;
    name: string;
    steps: { step: string; call: string; produces: string }[];
  }[];
  current_state?: {
    worlds: { domain: string; node_count: number; edge_count: number; rules_count: number }[];
    total_worlds: number;
  };
  errors: { code: string; http_status: number; meaning: string }[];
  limits: Record<string, string | number>;
  hard_constraints: string[];
}

const STATIC_PARTS = {
  meta: {
    name: "WindborneOS World Model · Operations Manual",
    version: "v1",
    base_url: "/api/v1",
    auth: {
      type: "Bearer token",
      header: "Authorization: Bearer <API_KEY>",
      note: "全部 /api/v1/* 需认证；/health · /api · /manual/quick · /dashboard 免认证",
    },
  },

  architecture: {
    layers: [
      {
        layer: "Behavior",
        role: "事件 → 行为归约（双通道：规则 + LLM）",
        key_outputs: ["BehaviorRecord (含 c_expression / reasoning_trace)"],
      },
      {
        layer: "Object",
        role: "World Graph (9 类节点 + 9 类边 + 6 类 MorphismKind)",
        key_outputs: ["WorldNode", "WorldEdge", "GraphOpEntry (写入审计)"],
      },
      {
        layer: "Law",
        role: "约束校验（Coherence + Composition + Evolution 三引擎）",
        key_outputs: ["LawCheckResult", "Adapter 建议"],
      },
      {
        layer: "Reasoning",
        role: "缺口/组合/演化/涌现推理（只读对象层）",
        key_outputs: ["ReasoningReport", "SummarySignals"],
      },
      {
        layer: "Intent",
        role: "意图张量计算（自主+注入混合）",
        key_outputs: ["IntentTensor (7 维 + c_summary)", "IntentSnapshotNode"],
      },
    ],
    flow_diagram:
      "ExecutionEvent → Behavior(rule|llm) → BehaviorRecord → ObjectGraph 写入 → Law 校验 → Reasoning 推理 → IntentTensor 重算 → 周期/重大变更 → IntentSnapshot 写回",
    capabilities_landed: [
      { id: "A1", title: "NodeType 扩 9 类", status: "shipped", user_value: "agent 可创建 concept/symbol/observation/signal/incident 节点" },
      { id: "#1", title: "GraphOpLog append-only", status: "shipped", user_value: "解锁时间维度：节点变更历史 + 时间窗口聚合 + caller/trace 过滤" },
      { id: "#2", title: "决策追溯字段", status: "shipped", user_value: "BehaviorRecord 自带 reasoning_trace + evidence_refs + confidence_breakdown" },
      { id: "#3", title: "C-Language 入主链", status: "shipped", user_value: "BehaviorRecord 自带 c_expression · IntentTensor 自带 c_summary" },
    ],
  },

  enums: {
    NodeType: [
      { value: "structure", layer: "Object", purpose: "结构定义（schema/接口/形式规范）" },
      { value: "flow", layer: "Object", purpose: "过程定义（流程/拓扑/步骤序列）" },
      { value: "artifact", layer: "Object", purpose: "可消费产物（文档/数据集/配置）" },
      { value: "intent_snapshot", layer: "Object", purpose: "意图历史快照（仅审计/演化分析）" },
      { value: "concept", layer: "Layer 1 内容层", purpose: "★ 领域所指概念（如 search_intent）" },
      { value: "symbol", layer: "Layer 1 表达层", purpose: "★ 约定符号载体（如 C-Language 字符）" },
      { value: "observation", layer: "Layer 3", purpose: "★ 原子观测单元（含 observer_id + frame + 双时间轴）" },
      { value: "signal", layer: "Layer 4A", purpose: "★ 显著事件（6 类 signal_type + confidence）" },
      { value: "incident", layer: "Layer 4A", purpose: "★ 风险实例化（6 类 category + 6 状态）" },
    ],
    NodeStatus: ["draft", "active", "deprecated", "completed", "failed", "archived"],
    NodeSource: ["human", "ai", "imported", "autonomous", "injected", "blended"],
    EdgeRelation: [
      { value: "depends_on", semantic: "A 依赖 B", morphism_kind: "dependency" },
      { value: "produces", semantic: "A 产出 B", morphism_kind: "production" },
      { value: "references", semantic: "A 引用 B", morphism_kind: "structural" },
      { value: "evolves_from", semantic: "A 从 B 演化", morphism_kind: "evolution" },
      { value: "evaluated_by", semantic: "A 被 B 评估", morphism_kind: "production" },
      { value: "feedback_to", semantic: "A 反馈到 B", morphism_kind: "production" },
      { value: "cross_ref", semantic: "跨世界弱引用", morphism_kind: "structural" },
      { value: "cross_depends", semantic: "跨世界依赖", morphism_kind: "dependency" },
      { value: "identity", semantic: "恒等态射", morphism_kind: "identity" },
    ],
    BehaviorType: [
      { value: "interpret", c_symbol: "⟐", semantic: "解释 = 澈空重置（清空旧框架）" },
      { value: "generate", c_symbol: "⟡", semantic: "生成 = 成形显现（新形态）" },
      { value: "act", c_symbol: "≈◇", semantic: "执行 = 流转变形" },
      { value: "evaluate", c_symbol: "⬒·", semantic: "评估 = 深探本质" },
      { value: "plan", c_symbol: "↟", semantic: "规划 = 跃迁突破" },
      { value: "remember", c_symbol: "⊶⊷", semantic: "记忆 = 联网共振" },
    ],
    SignalType: [
      "threshold_crossed", "pattern_matched", "anomaly_detected",
      "drift_detected", "silent_failure", "human_flagged",
    ],
    IncidentCategory: [
      "anomaly", "drift", "regression", "saturation", "contradiction", "silent_failure",
    ],
    IncidentStatus: [
      "open", "investigating", "mitigated", "closed", "false_alarm", "auto_archived",
    ],
  },

  c_language: {
    description:
      "澄界语言（C-Language）：6 动力 + 6 基础指带 + 7 系统指带 = 19 个 Unicode 符号，作为世界模型的元语言。Behavior/Intent 自动生成 C-Expression（能力 #3）。",
    symbols: [
      // 动力符号（generation_factor）
      { surface: "⟐", class: "generation_factor", semantic_zh: "澈 · 清空旧框架", semantic_en: "Clear" },
      { surface: "⟡", class: "generation_factor", semantic_zh: "形 · 形态显现", semantic_en: "Form" },
      { surface: "≈◇", class: "generation_factor", semantic_zh: "流 · 流动变形", semantic_en: "Flux" },
      { surface: "⬒·", class: "generation_factor", semantic_zh: "深 · 深层结构", semantic_en: "Depth" },
      { surface: "↟", class: "generation_factor", semantic_zh: "跃 · 相位突破", semantic_en: "Leap" },
      { surface: "⊶⊷", class: "generation_factor", semantic_zh: "联 · 网络共振", semantic_en: "Link" },
      // 基础指带（directive_base）
      { surface: "〽️", class: "directive_base", semantic_zh: "意图锚定", semantic_en: "Intent" },
      { surface: "〔〕", class: "directive_base", semantic_zh: "范围/容器", semantic_en: "Carrier" },
      { surface: "↣", class: "directive_base", semantic_zh: "未来牵引", semantic_en: "Pull" },
      { surface: "◎", class: "directive_base", semantic_zh: "枢纽转折", semantic_en: "Pivot" },
      { surface: "⚓", class: "directive_base", semantic_zh: "稳定锚定", semantic_en: "Anchor" },
      { surface: "⤳", class: "directive_base", semantic_zh: "路径导向", semantic_en: "Path" },
      // 系统指带（directive_plus）
      { surface: "⥴", class: "directive_plus", semantic_zh: "因源触发", semantic_en: "Cause" },
      { surface: "⥵", class: "directive_plus", semantic_zh: "果落结点", semantic_en: "Effect" },
      { surface: "✦", class: "directive_plus", semantic_zh: "条件成立", semantic_en: "Trigger" },
      { surface: "⤱", class: "directive_plus", semantic_zh: "分支岔路", semantic_en: "Branch" },
      { surface: "⟲", class: "directive_plus", semantic_zh: "循环迭代", semantic_en: "Loop" },
      { surface: "⋄", class: "directive_plus", semantic_zh: "反射映照", semantic_en: "Mirror" },
      { surface: "↺", class: "directive_plus", semantic_zh: "回归闭环", semantic_en: "Return" },
    ],
    bidirectional_mapping:
      "BehaviorType ↔ generation_factor / NodeType ↔ directive / IntentTensor 7 维 ↔ symbols",
  },

  http_endpoints: [
    {
      group: "系统",
      routes: [
        { method: "GET", path: "/health", auth: false, desc: "健康检查（含 sqlite/llm 状态）" },
        { method: "GET", path: "/api", auth: false, desc: "简版 API 文档（端点列表）" },
        { method: "GET", path: "/api/v1/manual", auth: true, desc: "★ 完整操作手册（本端点 · 含运行时状态）" },
        { method: "GET", path: "/manual/quick", auth: false, desc: "★ 精简手册（仅静态参考）" },
        { method: "GET", path: "/dashboard", auth: false, desc: "可视化面板（HTML）" },
      ],
    },
    {
      group: "世界管理",
      routes: [
        { method: "POST", path: "/api/v1/world", auth: true, desc: "创建世界", body_example: { domain: "seo", meta: {} } },
        { method: "GET", path: "/api/v1/world", auth: true, desc: "列出世界" },
        { method: "GET", path: "/api/v1/world/:domain/meta", auth: true, desc: "获取元数据" },
      ],
    },
    {
      group: "图谱（含 9 类节点）",
      routes: [
        { method: "GET", path: "/api/v1/world/:domain/graph", auth: true, desc: "查询图（支持 ?limit=&offset=）" },
        { method: "GET", path: "/api/v1/world/:domain/node/:id", auth: true, desc: "查询单一节点" },
        {
          method: "POST",
          path: "/api/v1/world/:domain/graph/node",
          auth: true,
          desc: "添加节点（discriminated union，按 type 字段分发）",
          body_example: {
            id: "c1",
            type: "concept",
            concept_id: "search_intent",
            definition: "用户的搜索意图",
            domain: "seo",
            version: "1.0",
          },
          response_shape: "AnyWorldNode（含 type-specific 字段）",
        },
        {
          method: "POST",
          path: "/api/v1/world/:domain/graph/edge",
          auth: true,
          desc: "添加边",
          body_example: {
            id: "e1",
            from_node_id: "c1",
            to_node_id: "c2",
            relation: "references",
          },
        },
        {
          method: "POST",
          path: "/api/v1/world/:domain/graph/batch",
          auth: true,
          desc: "批量添加（max nodes=500, edges=1000）",
        },
      ],
    },
    {
      group: "事件",
      routes: [
        {
          method: "POST",
          path: "/api/v1/event",
          auth: true,
          desc: "发送事件（触发 Behavior 归约）",
          body_example: {
            id: "evt-1",
            domain: "seo",
            type: "artifact_created",
            source: { kind: "agent", id: "writer-1" },
            payload: { article_id: "a-100" },
            timestamp: 1715000000000,
          },
          response_shape: "{ records: BehaviorRecord[] (含 c_expression + reasoning_trace + evidence_refs + confidence_breakdown), law_violations, intent_updated }",
        },
        { method: "POST", path: "/api/v1/event/batch", auth: true, desc: "批量事件（max 100）" },
      ],
    },
    {
      group: "意图（含 c_summary）",
      routes: [
        {
          method: "GET",
          path: "/api/v1/world/:domain/intent",
          auth: true,
          desc: "★ 当前意图张量（自动含 c_summary 字段）",
          response_shape: "IntentTensor { 7 维 + c_summary?: { symbols: ['〽️', '⚓', '⤳', '↺'] } }",
        },
        {
          method: "POST",
          path: "/api/v1/world/:domain/intent/inject",
          auth: true,
          desc: "注入意图覆盖",
          body_example: {
            overrides: { exploration: 0.8, stability: 0.2 },
            mode: "override",
            reason: "需要更激进探索",
            ttl: 3600,
          },
        },
      ],
    },
    {
      group: "推理",
      routes: [
        { method: "POST", path: "/api/v1/world/:domain/reasoning/run", auth: true, desc: "触发推理（缺口/组合/演化/涌现）" },
        { method: "GET", path: "/api/v1/world/:domain/reasoning", auth: true, desc: "缓存的推理报告" },
        { method: "GET", path: "/api/v1/world/:domain/guidance", auth: true, desc: "翻译后的操作指导（健康评分 + 建议）" },
      ],
    },
    {
      group: "C-Language（澄界语言）",
      routes: [
        {
          method: "POST",
          path: "/api/v1/world/:domain/clanguage/interpret",
          auth: true,
          desc: "解读 C-Expression",
          body_example: { expression: { symbols: ["⟐", "⟡", "⊶⊷"], structure: "linear" } },
        },
        {
          method: "POST",
          path: "/api/v1/world/:domain/clanguage/generate",
          auth: true,
          desc: "从 intent/reasoning/events/node 生成 C-Expression",
          body_example: { source: "intent" },
        },
        { method: "POST", path: "/api/v1/world/:domain/clanguage/apply", auth: true, desc: "应用 C-Expression 到图" },
        { method: "GET", path: "/api/v1/world/:domain/clanguage/trajectory", auth: true, desc: "轨迹（symbol 出现序列）" },
      ],
    },
    {
      group: "规则",
      routes: [
        { method: "GET", path: "/api/v1/world/:domain/rules", auth: true, desc: "列出 event_type → behaviors 映射" },
        { method: "POST", path: "/api/v1/world/:domain/rules", auth: true, desc: "注册映射规则" },
      ],
    },
    {
      group: "人类接口（升级与决策）",
      routes: [
        { method: "POST", path: "/api/v1/human/escalation", auth: true, desc: "创建升级（疑似价值判断必须 escalate）" },
        { method: "POST", path: "/api/v1/human/decision", auth: true, desc: "提交人类决策" },
      ],
    },
    {
      group: "时间维度（GraphOpLog）",
      routes: [
        {
          method: "GET",
          path: "/api/v1/world/:domain/events",
          auth: true,
          desc: "★ 查询图操作历史（支持 since/until/operation/target_id/caller_id/limit 过滤）",
          response_shape: "{ domain, total, entries: GraphOpEntry[] }",
        },
        {
          method: "GET",
          path: "/api/v1/world/:domain/node/:id/history",
          auth: true,
          desc: "★ 单一节点全部变更链（含 before/after 双快照）",
          response_shape: "{ domain, node_id, operations_count, entries: GraphOpEntry[] }",
        },
      ],
    },
  ],

  mcp_tools: [
    { name: "list_worlds", desc: "列出所有世界", required_params: [] },
    { name: "create_world", desc: "创建世界", required_params: ["domain"] },
    { name: "get_state", desc: "状态快照", required_params: ["domain"] },
    { name: "get_graph", desc: "查询图（支持 ?limit）", required_params: ["domain"], optional_params: ["limit", "offset"] },
    {
      name: "add_node",
      desc: "★ 9 类节点（structure/flow/artifact/intent_snapshot/concept/symbol/observation/signal/incident）",
      required_params: ["domain", "id", "type"],
      optional_params: [
        "name", "description", "version",
        "structure_type", "schema",
        "concept_id", "definition",
        "symbol_form", "surface", "paradigmatic_class", "stipulated_semantics",
        "observation_type", "observer_id", "observation_frame", "event_time", "ingest_time",
        "signal_type", "severity", "confidence", "subject_node_ids",
        "incident_status", "category", "triggering_signal_ids", "opened_at",
      ],
    },
    { name: "add_edge", desc: "添加边", required_params: ["domain", "id", "from_node_id", "to_node_id", "relation"] },
    { name: "batch_graph", desc: "批量节点+边", required_params: ["domain", "nodes", "edges"] },
    { name: "send_event", desc: "发送事件触发 Behavior 归约", required_params: ["domain", "id", "type"] },
    { name: "run_reasoning", desc: "触发推理引擎", required_params: ["domain"] },
    { name: "get_intent", desc: "★ 当前意图（含 c_summary）", required_params: ["domain"] },
    { name: "inject_intent", desc: "注入意图覆盖", required_params: ["domain", "overrides", "mode", "reason"] },
    { name: "get_guidance", desc: "健康评分 + 建议", required_params: ["domain"] },
    { name: "list_rules", desc: "列出归约规则", required_params: ["domain"] },
    { name: "register_rule", desc: "注册 event_type → behaviors", required_params: ["domain", "event_type", "behaviors"] },
    { name: "register_world", desc: "智能注册（自动推断 NodeType）", required_params: ["domain", "items"] },
    {
      name: "query_graph_ops",
      desc: "★ 查询图操作历史（时间维度 · '昨天发生了什么'）",
      required_params: ["domain"],
      optional_params: ["operation", "target_id", "caller_id", "since", "until", "limit"],
    },
    {
      name: "get_node_history",
      desc: "★ 单一节点的全部变更链（before/after 双快照）",
      required_params: ["domain", "node_id"],
    },
    { name: "get_manual", desc: "★ 获取本操作手册（agent 自助）", required_params: [] },
  ],

  workflows: [
    {
      id: "create-world-and-seed-concepts",
      name: "创建世界并 seed 概念",
      steps: [
        { step: "1", call: "POST /api/v1/world  body={domain:'seo'}", produces: "{ domain: 'seo' }" },
        { step: "2", call: "POST /api/v1/world/seo/graph/node  body={id:'c1',type:'concept',concept_id:'search_intent',definition:'用户搜索意图'}", produces: "ConceptNode" },
        { step: "3", call: "POST /api/v1/world/seo/graph/node  body={id:'c2',type:'concept',concept_id:'authority_signal',definition:'权威性信号'}", produces: "ConceptNode" },
      ],
    },
    {
      id: "send-event-and-read-c-expression",
      name: "发事件后读 BehaviorRecord 的 C-Expression",
      steps: [
        { step: "1", call: "POST /api/v1/event  body={id:'evt-1',type:'artifact_created',...}", produces: "{ records: [{ behavior_type: 'generate', c_expression: { symbols: ['⟡',...] }, reasoning_trace: '...' }] }" },
        { step: "2", call: "GET /api/v1/world/:domain/intent", produces: "{ ...7维, c_summary: { symbols: ['〽️','⚓','⤳','↺'] } }" },
      ],
    },
    {
      id: "ask-why-degraded",
      name: "agent 想知道为什么 BehaviorRecord 被 degrade",
      steps: [
        { step: "1", call: "查 BehaviorRecord（来自 send_event 响应）", produces: "{ degraded: true, reasoning_trace: 'LLM 归约降级到 remember · 原因: low_confidence(min=0.45)', evidence_refs: ['event:evt-1','degrade_reason:low_confidence(min=0.45)'] }" },
      ],
    },
    {
      id: "interpret-symbols",
      name: "agent 用 C-Language 解读自己的状态",
      steps: [
        { step: "1", call: "GET /api/v1/world/seo/intent", produces: "{ c_summary: { symbols: [...] } }" },
        { step: "2", call: "POST /api/v1/world/seo/clanguage/interpret  body={expression: <c_summary>}", produces: "{ structural_reading, emergent_meaning, applied_interpretation, world_model_mapping }" },
      ],
    },
    {
      id: "query-yesterday",
      name: "agent 问'昨天发生了什么'",
      steps: [
        { step: "1", call: "query_graph_ops(domain, since=YESTERDAY_TS)", produces: "GraphOpEntry[]（按时间窗口过滤）" },
        { step: "2", call: "get_node_history(domain, node_id=...)", produces: "single node full chain（含 before/after 快照）" },
      ],
    },
  ],

  errors: [
    { code: "INVALID_JSON", http_status: 400, meaning: "请求体不是合法 JSON" },
    { code: "VALIDATION_ERROR", http_status: 400, meaning: "Zod schema 校验失败（含字段路径）" },
    { code: "NOT_FOUND", http_status: 404, meaning: "资源（World / Node / Edge / Injection）不存在" },
    { code: "ALREADY_EXISTS", http_status: 409, meaning: "资源已存在（如 add_node 同 id）" },
    { code: "BAD_REQUEST", http_status: 400, meaning: "通用语义错误（如 unlock 非 lock 类型）" },
    { code: "UNAUTHORIZED", http_status: 401, meaning: "缺 / 错 Authorization 头" },
    { code: "INTERNAL_ERROR", http_status: 500, meaning: "服务器异常（已脱敏）" },
  ],

  limits: {
    max_body_size: "1MB",
    batch_events_max: 100,
    batch_nodes_max: 500,
    batch_edges_max: 1000,
    idempotency: "事件 id + payload hash 去重，持久化 SQLite",
  },

  hard_constraints: [
    "疑似价值判断必须 escalate（POST /human/escalation），禁止自动决策",
    "5 层依赖链不可绕：Behavior → Object → Law → Reasoning → Intent",
    "Reasoning 层只读对象层，不可改 World Graph",
    "节点 id / type / domain 一旦创建不可变（updateNode 拒绝改这 3 字段）",
    "DELETE /world/:domain 已禁用（等权限系统）",
    "Behavior degrade 必须带 reason（能力 #2 已强制）",
  ],
};

export function buildManual(manager?: WorldManager): ManualSnapshot {
  const manual: ManualSnapshot = {
    meta: {
      ...STATIC_PARTS.meta,
      generated_at: Date.now(),
    },
    architecture: STATIC_PARTS.architecture,
    enums: STATIC_PARTS.enums,
    c_language: STATIC_PARTS.c_language,
    http_endpoints: STATIC_PARTS.http_endpoints,
    mcp_tools: STATIC_PARTS.mcp_tools,
    workflows: STATIC_PARTS.workflows,
    errors: STATIC_PARTS.errors,
    limits: STATIC_PARTS.limits,
    hard_constraints: STATIC_PARTS.hard_constraints,
  };

  // 动态部分（如有 manager）
  if (manager) {
    const worlds = manager.list();
    manual.current_state = {
      worlds: worlds.map((w) => {
        const snapshot = w.graph.snapshot();
        const rulesCount = w.ruleEngine.getRuleRegistry().size;
        return {
          domain: w.domain,
          node_count: snapshot.nodes.length,
          edge_count: snapshot.edges.length,
          rules_count: rulesCount,
        };
      }),
      total_worlds: worlds.length,
    };
  }

  return manual;
}

/** 精简版（免认证）：去掉 current_state + workflows 详细 + http_endpoints 中具体路由示例 */
export function buildQuickManual(): Pick<ManualSnapshot, "meta" | "architecture" | "enums" | "c_language" | "hard_constraints"> {
  return {
    meta: { ...STATIC_PARTS.meta, generated_at: Date.now() },
    architecture: STATIC_PARTS.architecture,
    enums: STATIC_PARTS.enums,
    c_language: STATIC_PARTS.c_language,
    hard_constraints: STATIC_PARTS.hard_constraints,
  };
}
