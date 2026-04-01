// ============================================================
// C-Language API Routes
// 澄界语言的 REST API 接口
// ============================================================

import { Hono } from "hono";
import type { WorldManager } from "../world_manager.js";
import { CLanguageInterpreter } from "../../clanguage/interpreter.js";
import { CLanguageGenerator } from "../../clanguage/generator.js";
import type { CExpression, CGraph } from "../../clanguage/types.js";

export function clanguageRoutes(manager: WorldManager) {
  const app = new Hono();
  const interpreter = new CLanguageInterpreter();
  const generator = new CLanguageGenerator();

  // ── POST /world/:domain/clanguage/interpret ──
  // 解读澄界表达式
  app.post("/:domain/clanguage/interpret", async (c) => {
    const { domain } = c.req.param();
    const body = await c.req.json() as { expression?: CExpression; graph?: CGraph };

    if (!body.expression && !body.graph) {
      return c.json({ error: "expression or graph required" }, 400);
    }

    try {
      const result = body.expression
        ? interpreter.interpret(body.expression)
        : interpreter.interpretGraph(body.graph!);

      return c.json({
        domain,
        interpretation: result,
        timestamp: Date.now(),
      });
    } catch (err) {
      return c.json({
        error: err instanceof Error ? err.message : String(err),
      }, 400);
    }
  });

  // ── POST /world/:domain/clanguage/generate ──
  // 从世界模型生成澄界表达式
  app.post("/:domain/clanguage/generate", async (c) => {
    const { domain } = c.req.param();
    const instance = manager.get(domain);

    if (!instance) {
      return c.json({ error: `World '${domain}' not found` }, 404);
    }

    const body = await c.req.json() as {
      source: "intent" | "reasoning" | "events" | "node" | "workflow";
      node_id?: string;
      event_limit?: number;
    };

    try {
      let expression: CExpression | CGraph;

      if (body.source === "intent") {
        const intent = instance.intentEngine.getCurrentIntent(domain);
        expression = generator.fromIntentTensor(intent);
      } else if (body.source === "reasoning") {
        const report = instance.reasoningEngine.getCachedReport(domain);
        if (!report) {
          return c.json({ error: "No reasoning report available" }, 404);
        }
        expression = generator.fromReasoningReport(report);
      } else if (body.source === "events") {
        const limit = body.event_limit || 10;
        const events = instance.eventLog.list().slice(-limit);
        const records = events
          .filter((e) => e.processing_result?.behavior_record_ids)
          .flatMap((e) => e.processing_result!.behavior_record_ids)
          .map((id) => {
            // 从 eventLog 重建 BehaviorRecord（简化版）
            return {
              id,
              event_id: "",
              domain,
              behavior_type: "interpret" as const,
              target_objects: [],
              payload: {},
              interpretation_path: "rule" as const,
              timestamp: Date.now(),
            };
          });
        expression = generator.fromEventSequence(records);
      } else if (body.source === "node") {
        if (!body.node_id) {
          return c.json({ error: "node_id required for node source" }, 400);
        }
        const node = instance.graph.getNode(body.node_id);
        if (!node) {
          return c.json({ error: `Node '${body.node_id}' not found` }, 404);
        }
        if (node.type === "flow") {
          expression = generator.fromWorkflow(node);
        } else {
          const symbol = generator.fromNode(node);
          expression = { symbols: [symbol], structure: "linear" };
        }
      } else if (body.source === "workflow") {
        if (!body.node_id) {
          return c.json({ error: "node_id required for workflow source" }, 400);
        }
        const node = instance.graph.getNode(body.node_id);
        if (!node || node.type !== "flow") {
          return c.json({ error: `Flow node '${body.node_id}' not found` }, 404);
        }
        expression = generator.fromWorkflow(node);
      } else {
        return c.json({ error: "Invalid source type" }, 400);
      }

      return c.json({
        domain,
        source: body.source,
        expression,
        timestamp: Date.now(),
      });
    } catch (err) {
      return c.json({
        error: err instanceof Error ? err.message : String(err),
      }, 500);
    }
  });

  // ── POST /world/:domain/clanguage/apply ──
  // 将澄界表达式应用到世界模型（生成意图注入或行为建议）
  app.post("/:domain/clanguage/apply", async (c) => {
    const { domain } = c.req.param();
    const instance = manager.get(domain);

    if (!instance) {
      return c.json({ error: `World '${domain}' not found` }, 404);
    }

    const body = await c.req.json() as { expression: CExpression };

    if (!body.expression) {
      return c.json({ error: "expression required" }, 400);
    }

    try {
      // 1. 解读表达式
      const interpretation = interpreter.interpret(body.expression);

      // 2. 提取世界模型映射
      const mapping = interpretation.world_model_mapping;

      if (!mapping) {
        return c.json({
          error: "No world model mapping generated",
          interpretation,
        }, 400);
      }

      // 3. 应用到意图层（如果有 intent_vector）
      if (mapping.intent_vector) {
        // 注入意图调整
        instance.intentEngine.inject({
          domain,
          mode: "nudge",
          overrides: mapping.intent_vector,
          reason: `C-Language expression: ${body.expression.symbols.join(" → ")}`,
          ttl: 300, // 5分钟（秒）
        });
      }

      // 4. 返回建议的行为序列
      const suggestedBehaviors = mapping.behavior_types || [];

      return c.json({
        domain,
        interpretation,
        applied: {
          intent_adjusted: !!mapping.intent_vector,
          suggested_behaviors: suggestedBehaviors,
          suggested_node_types: mapping.node_types || [],
        },
        timestamp: Date.now(),
      });
    } catch (err) {
      return c.json({
        error: err instanceof Error ? err.message : String(err),
      }, 500);
    }
  });

  // ── GET /world/:domain/clanguage/trajectory ──
  // 获取世界的澄界轨迹（最近的行为序列转换为澄界表达式）
  app.get("/:domain/clanguage/trajectory", async (c) => {
    const { domain } = c.req.param();
    const instance = manager.get(domain);

    if (!instance) {
      return c.json({ error: `World '${domain}' not found` }, 404);
    }

    const limit = parseInt(c.req.query("limit") || "20", 10);

    try {
      // 从事件日志提取最近的行为记录
      const events = instance.eventLog.list().slice(-limit);

      // 简化：直接从事件类型推断行为
      const records = events.map((e) => ({
        id: e.event.id,
        event_id: e.event.id,
        domain: e.event.domain,
        behavior_type: inferBehaviorType(e.event.type),
        target_objects: [],
        payload: e.event.payload,
        interpretation_path: "rule" as const,
        timestamp: e.event.timestamp,
      }));

      const expression = generator.fromEventSequence(records);
      const interpretation = interpreter.interpret(expression);

      return c.json({
        domain,
        trajectory: {
          expression,
          interpretation,
          event_count: events.length,
          time_span: {
            start: events[0]?.event.timestamp,
            end: events[events.length - 1]?.event.timestamp,
          },
        },
        timestamp: Date.now(),
      });
    } catch (err) {
      return c.json({
        error: err instanceof Error ? err.message : String(err),
      }, 500);
    }
  });

  return app;

  // Helper
  function inferBehaviorType(eventType: string): "interpret" | "generate" | "act" | "evaluate" | "plan" | "remember" {
    if (eventType.includes("created") || eventType.includes("generated")) return "generate";
    if (eventType.includes("updated") || eventType.includes("defined")) return "interpret";
    if (eventType.includes("completed") || eventType.includes("executed")) return "act";
    if (eventType.includes("evaluated") || eventType.includes("reported")) return "evaluate";
    if (eventType.includes("planned") || eventType.includes("started")) return "plan";
    if (eventType.includes("remembered") || eventType.includes("resolved")) return "remember";
    return "interpret";
  }
}
