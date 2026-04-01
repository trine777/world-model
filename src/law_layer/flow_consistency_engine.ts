import type { FlowNode } from "../object_layer/nodes.js";
import type { LawCheckResult } from "../shared/types.js";
import { hasCycle } from "../shared/graph_utils.js";

export class FlowConsistencyEngine {
  /**
   * 检查流程一致性：
   * - 分支引用（next_if_pass/fail/uncertain）必须指向存在的 step
   * - 循环体（loop.actions）必须指向存在的 step，且必须有 max_iterations >= 1
   * - 正向边（数据流 + next_if_pass）保持 DAG
   * - 反馈边（next_if_fail 回退）允许形成环（受 max_iterations 约束）
   */
  checkFlowDAG(flow: FlowNode): LawCheckResult {
    const violations: string[] = [];
    const stepIds = new Set(flow.steps.map((s) => s.step_id));

    for (const step of flow.steps) {
      // 验证分支引用合法
      if (step.next_if_pass && !stepIds.has(step.next_if_pass))
        violations.push(`[LAW-003] step=${step.step_id} next_if_pass references unknown step '${step.next_if_pass}'`);
      if (step.next_if_fail && !stepIds.has(step.next_if_fail))
        violations.push(`[LAW-003] step=${step.step_id} next_if_fail references unknown step '${step.next_if_fail}'`);
      if (step.next_if_uncertain && !stepIds.has(step.next_if_uncertain))
        violations.push(`[LAW-003] step=${step.step_id} next_if_uncertain references unknown step '${step.next_if_uncertain}'`);

      // 验证循环体引用合法 + 必须有 max_iterations
      if (step.loop) {
        for (const aid of step.loop.actions) {
          if (!stepIds.has(aid))
            violations.push(`[LAW-003] step=${step.step_id} loop references unknown step '${aid}'`);
        }
        if (!step.loop.max_iterations || step.loop.max_iterations < 1)
          violations.push(`[LAW-003] step=${step.step_id} loop must have max_iterations >= 1`);
      }
    }

    // 正向边（数据流 + next_if_pass）检查 DAG
    // next_if_fail 是反馈边，不加入正向图
    const forwardEdges = new Map<string, string[]>();
    for (const id of stepIds) forwardEdges.set(id, []);

    for (const from of flow.steps) {
      // next_if_pass 是正向边
      if (from.next_if_pass) {
        forwardEdges.get(from.step_id)?.push(from.next_if_pass);
      }
      // 数据流边：output → input 匹配
      for (const to of flow.steps) {
        if (from.step_id === to.step_id) continue;
        if (from.outputs.some((out) => to.inputs.includes(out))) {
          forwardEdges.get(from.step_id)?.push(to.step_id);
        }
      }
    }

    if (hasCycle(forwardEdges)) {
      violations.push(`[LAW-003] flow=${flow.id} has cycle in forward step graph`);
    }

    return { passed: violations.length === 0, violations };
  }
}
