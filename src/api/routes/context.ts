// ============================================================
// 上下文 API：GET /context
// 返回静态文档 + 动态世界概要
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";

export function contextRoutes(manager: WorldManager): Hono {
  const app = new Hono();

  app.get("/context", (c) => {
    const worlds = manager.list();
    const worlds_summary = worlds.map((w) => ({
      domain: w.domain,
      node_count: w.graph.queryNodes({}).length,
      edge_count: w.graph.snapshot().edges.length,
      created_at: w.created_at,
    }));

    return c.json({
      what_is_world_model:
        "世界模型是一个基于图谱的领域建模引擎，将任意业务领域抽象为节点（实体）和边（关系）组成的有向图，并在此基础上提供意图推理、行为调度、一致性校验等能力。",
      core_concepts: {
        world: "一个独立的领域模型，由 domain 唯一标识，包含节点、边、意图向量和推理引擎",
        node: "世界中的实体，分为 structure / flow / artifact / intent_snapshot 四种类型",
        edge: "节点间的关系，支持 depends_on / produces / references / cross_ref 等",
        intent: "7 维意图向量，描述世界当前的方向和状态",
        reasoning: "基于图谱的推理引擎，支持 gap / composition / evolution / emergence 分析",
      },
      available_apis: [
        { method: "GET", path: "/api/v1/context", description: "获取世界模型上下文信息（本接口）" },
        { method: "GET", path: "/api/v1/world", description: "列出所有世界" },
        { method: "GET", path: "/api/v1/world/:domain/state", description: "获取世界状态快照" },
        { method: "GET", path: "/api/v1/world/:domain/viz/graph", description: "获取可视化图谱数据" },
        { method: "GET", path: "/api/v1/world/:domain/intent", description: "获取世界意图向量" },
        { method: "GET", path: "/api/v1/world/:domain/reasoning", description: "获取推理结果" },
        { method: "POST", path: "/api/v1/feedback", description: "提交反馈" },
        { method: "GET", path: "/api/v1/feedback/:domain", description: "查询某世界的反馈列表" },
      ],
      worlds_summary,
    });
  });

  return app;
}
