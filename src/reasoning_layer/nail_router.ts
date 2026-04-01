// ============================================================
// NailRouter: 任务→器官钉推理引擎
// 三层匹配：关键词匹配 + Atom类型过滤 + 拓扑排序
// ============================================================

import type { WorldGraph } from "../object_layer/world_graph.js";
import type { AnyWorldNode } from "../object_layer/nodes.js";

// ── 请求/响应类型 ──────────────────────────────────────────

export interface NailRouteRequest {
  task: string;
  context?: string;
  max_nails?: number;
}

export interface NailRouteResult {
  recommended_nails: RecommendedNail[];
  execution_plan: ExecutionStep[];
  matched_organs: MatchedOrgan[];
  reasoning: string;
}

export interface RecommendedNail {
  nail_id: string;
  organ_id: string;
  stage: string;
  atom: string;
  impl: string;
  description: string;
  score: number;
  match_reasons: string[];
}

export interface ExecutionStep {
  order: number;
  stage: string;
  organ_id: string;
  organ_name: string;
  nails: string[];
}

export interface MatchedOrgan {
  organ_id: string;
  score: number;
  keyword_hits: string[];
}

// ── Atom 意图映射 ──────────────────────────────────────────

const ATOM_INTENT_MAP: Record<string, string[]> = {
  "生/create":    ["生成", "创建", "写", "create", "generate", "write", "build", "produce", "配置", "设置", "setup", "configure"],
  "判/evaluate":  ["检查", "验证", "测试", "审查", "评估", "检测", "分析", "check", "verify", "test", "review", "evaluate", "detect", "analyze", "validate", "assess"],
  "变/transform": ["重构", "优化", "部署", "迁移", "回滚", "修复", "更新", "通知", "refactor", "optimize", "deploy", "migrate", "rollback", "heal", "update", "transform", "notify"],
  "保/preserve":  ["收集", "保存", "归档", "采集", "collect", "save", "archive", "harvest", "preserve", "feedback"],
  "构/split":     ["拆解", "拆分", "分解", "split", "decompose", "break down"],
  "构/group":     ["聚类", "分组", "归类", "group", "cluster", "classify"],
  "构/compose":   ["组装", "组合", "合并", "compose", "assemble", "combine"],
};

// ── 停用词 ─────────────────────────────────────────────────

const STOP_WORDS = new Set([
  "的", "了", "和", "是", "在", "我", "有", "这", "个", "们", "中",
  "来", "上", "大", "为", "不", "要", "能", "到", "会", "也", "就",
  "说", "去", "做", "可以", "需要", "一个", "进行", "使用", "通过",
  "the", "a", "an", "is", "are", "was", "were", "be", "been",
  "have", "has", "had", "do", "does", "did", "will", "would",
  "could", "should", "may", "might", "shall", "can",
  "i", "we", "you", "he", "she", "it", "they",
  "my", "our", "your", "his", "her", "its", "their",
  "this", "that", "these", "those",
  "in", "on", "at", "to", "for", "of", "with", "by", "from",
  "and", "or", "but", "not", "no", "if", "then", "so",
  "want", "need", "please", "help",
]);

// ── 核心推理引擎 ──────────────────────────────────────────

export class NailRouter {
  constructor(
    private readonly graph: WorldGraph,
    private readonly domain: string,
  ) {}

  route(request: NailRouteRequest): NailRouteResult {
    const { task, context, max_nails = 10 } = request;

    if (!task || !task.trim()) {
      return { recommended_nails: [], execution_plan: [], matched_organs: [], reasoning: "空任务，无法推理" };
    }

    const fullText = context ? `${task} ${context}` : task;

    // [1] Tokenize
    const tokens = this.tokenize(fullText);

    // [2] 获取所有 organ 节点
    const organNodes = this.graph.queryNodes({
      type: "structure",
      domain: this.domain,
    }).filter(n => (n as any).structure_type === "organ");

    if (organNodes.length === 0) {
      return { recommended_nails: [], execution_plan: [], matched_organs: [], reasoning: "未找到任何器官节点" };
    }

    // [3] 关键词匹配 → organ scores
    const matchedOrgans = this.matchOrgans(organNodes, tokens, fullText);

    // [4] Atom 意图推断
    const inferredAtoms = this.inferAtoms(fullText);

    // [5] 获取候选 nails 并打分
    const scoredNails: RecommendedNail[] = [];
    const stageOrderMap = this.buildStageOrderMap();

    for (const mo of matchedOrgans) {
      if (mo.score <= 0) continue;

      const organNode = organNodes.find(n => n.id === mo.organ_id);
      if (!organNode) continue;

      const nailNodes = this.graph.getNeighbors(mo.organ_id, "out", "produces")
        .filter(n => (n as any).structure_type === "action_nail");

      const stage = (organNode as any).schema?.stage ?? "";

      for (const nail of nailNodes) {
        const nailAtom = (nail as any).schema?.atom ?? "";
        const nailImpl = (nail as any).schema?.impl ?? "";
        const nailDesc = nail.meta?.description ?? "";
        const nailOrgan = nail.meta?.organ ?? mo.organ_id.replace("organ_", "");

        // Atom match bonus
        const atomMatch = inferredAtoms.length === 0 || inferredAtoms.includes(nailAtom) ? 0.3 : 0;

        // Description substring match
        const descMatch = this.descriptionMatch(fullText, tokens, nailDesc);

        // Combined score
        const score = Math.min(1, mo.score * 0.5 + atomMatch + descMatch * 0.2);

        const reasons: string[] = [];
        if (mo.keyword_hits.length > 0) reasons.push(`关键词命中: ${mo.keyword_hits.join(", ")}`);
        if (atomMatch > 0) reasons.push(`原子类型匹配: ${nailAtom}`);
        if (descMatch > 0) reasons.push(`描述匹配`);

        if (score > 0.05) {
          scoredNails.push({
            nail_id: nail.id,
            organ_id: mo.organ_id,
            stage,
            atom: nailAtom,
            impl: nailImpl,
            description: nailDesc,
            score: Math.round(score * 1000) / 1000,
            match_reasons: reasons,
          });
        }
      }
    }

    // [6] Sort by score desc, take top N
    scoredNails.sort((a, b) => b.score - a.score);
    const topNails = scoredNails.slice(0, max_nails);

    // [7] Topological sort → execution plan
    const executionPlan = this.buildExecutionPlan(topNails, organNodes, stageOrderMap);

    // [8] Build reasoning string
    const reasoning = this.buildReasoning(tokens, inferredAtoms, matchedOrgans, topNails);

    return {
      recommended_nails: topNails,
      execution_plan: executionPlan,
      matched_organs: matchedOrgans.filter(m => m.score > 0),
      reasoning,
    };
  }

  // ── 分词 ─────────────────────────────────────────────────

  private tokenize(text: string): string[] {
    const lower = text.toLowerCase();
    // Split on whitespace, punctuation, Chinese characters boundaries
    const raw = lower.match(/[\u4e00-\u9fff]+|[a-z0-9_/]+/g) ?? [];
    const tokens: string[] = [];

    for (const r of raw) {
      if (/[\u4e00-\u9fff]/.test(r)) {
        // Chinese: split into individual chars + bigrams
        for (let i = 0; i < r.length; i++) {
          tokens.push(r[i]);
          if (i + 1 < r.length) tokens.push(r.slice(i, i + 2));
        }
        // Also keep the full segment
        if (r.length > 2) tokens.push(r);
      } else {
        tokens.push(r);
      }
    }

    return [...new Set(tokens.filter(t => !STOP_WORDS.has(t) && t.length > 0))];
  }

  // ── 关键词匹配 ──────────────────────────────────────────

  private matchOrgans(organNodes: AnyWorldNode[], tokens: string[], fullText: string): MatchedOrgan[] {
    const lower = fullText.toLowerCase();
    return organNodes.map(organ => {
      const keywords: string[] = (organ.meta?.trigger_keywords as string[]) ?? [];
      const hits: string[] = [];

      for (const kw of keywords) {
        const kwLower = kw.toLowerCase();
        // Direct substring match in full text
        if (lower.includes(kwLower)) {
          hits.push(kw);
          continue;
        }
        // Token intersection
        if (tokens.some(t => kwLower.includes(t) || t.includes(kwLower))) {
          hits.push(kw);
        }
      }

      // Also check organ description
      const organDesc = (organ.meta?.description as string ?? "").toLowerCase();
      let descBonus = 0;
      for (const t of tokens) {
        if (organDesc.includes(t)) descBonus += 0.05;
      }

      // Jaccard-like score: hits / total keywords
      const keywordScore = keywords.length > 0 ? hits.length / keywords.length : 0;
      const score = Math.min(1, keywordScore + Math.min(descBonus, 0.3));

      return {
        organ_id: organ.id,
        score: Math.round(score * 1000) / 1000,
        keyword_hits: hits,
      };
    }).sort((a, b) => b.score - a.score);
  }

  // ── Atom 意图推断 ────────────────────────────────────────

  private inferAtoms(text: string): string[] {
    const lower = text.toLowerCase();
    const matched: string[] = [];

    for (const [atom, keywords] of Object.entries(ATOM_INTENT_MAP)) {
      for (const kw of keywords) {
        if (lower.includes(kw)) {
          matched.push(atom);
          break;
        }
      }
    }

    return matched;
  }

  // ── 描述匹配 ────────────────────────────────────────────

  private descriptionMatch(fullText: string, tokens: string[], description: string): number {
    const descLower = description.toLowerCase();
    const textLower = fullText.toLowerCase();
    let score = 0;

    // Substring match
    for (const t of tokens) {
      if (t.length >= 2 && descLower.includes(t)) score += 0.3;
    }

    // Check if description words appear in task
    const descTokens = this.tokenize(description);
    for (const dt of descTokens) {
      if (dt.length >= 2 && textLower.includes(dt)) score += 0.2;
    }

    return Math.min(1, score);
  }

  // ── Stage order map ──────────────────────────────────────

  private buildStageOrderMap(): Map<string, number> {
    const map = new Map<string, number>();
    const stages = this.graph.queryNodes({
      type: "structure",
      domain: this.domain,
    }).filter(n => (n as any).structure_type === "pipeline_stage");

    for (const s of stages) {
      const order = (s as any).schema?.order ?? 0;
      const stage = s.meta?.stage as string ?? s.id.replace("stage_", "");
      map.set(stage, order);
    }

    return map;
  }

  // ── 执行计划（拓扑排序）──────────────────────────────────

  private buildExecutionPlan(
    nails: RecommendedNail[],
    organNodes: AnyWorldNode[],
    stageOrderMap: Map<string, number>,
  ): ExecutionStep[] {
    // Group nails by organ
    const organNailMap = new Map<string, string[]>();
    for (const nail of nails) {
      const list = organNailMap.get(nail.organ_id) ?? [];
      list.push(nail.nail_id);
      organNailMap.set(nail.organ_id, list);
    }

    // Build steps
    const steps: ExecutionStep[] = [];
    for (const [organId, nailIds] of organNailMap) {
      const organNode = organNodes.find(n => n.id === organId);
      const stage = (organNode as any)?.schema?.stage ?? "";
      const stageOrder = stageOrderMap.get(stage) ?? 99;
      const organName = (organNode?.meta?.name as string) ?? organId;

      steps.push({
        order: stageOrder,
        stage,
        organ_id: organId,
        organ_name: organName,
        nails: nailIds,
      });
    }

    // Sort by stage order, then organ_id for determinism
    steps.sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.organ_id.localeCompare(b.organ_id);
    });

    // Re-number
    steps.forEach((s, i) => { s.order = i + 1; });

    return steps;
  }

  // ── 推理说明 ─────────────────────────────────────────────

  private buildReasoning(
    tokens: string[],
    inferredAtoms: string[],
    matchedOrgans: MatchedOrgan[],
    nails: RecommendedNail[],
  ): string {
    const parts: string[] = [];
    parts.push(`提取关键词: [${tokens.slice(0, 15).join(", ")}]`);
    if (inferredAtoms.length > 0) {
      parts.push(`推断意图类型: [${inferredAtoms.join(", ")}]`);
    }
    const topOrgans = matchedOrgans.filter(m => m.score > 0).slice(0, 5);
    if (topOrgans.length > 0) {
      parts.push(`匹配器官: ${topOrgans.map(o => `${o.organ_id}(${o.score})`).join(", ")}`);
    }
    parts.push(`推荐 ${nails.length} 个器官钉`);
    return parts.join(" → ");
  }
}
