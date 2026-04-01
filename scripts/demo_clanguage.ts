// ============================================================
// C-Language Demo
// 演示澄界语言与世界模型的交互
// ============================================================

const BASE = "http://localhost:3001";

async function main() {
  console.log("=" .repeat(60));
  console.log("  澄界语言（C-Language）× 世界模型 演示");
  console.log("=" .repeat(60));
  console.log();

  // ── 1. 解读澄界表达式 ──
  console.log("[1] 解读澄界表达式：⟐ → ⟡ → ↟ → ⊶⊷");
  console.log();

  const interpretRes = await fetch(`${BASE}/api/v1/world/coze_skills/clanguage/interpret`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      expression: {
        symbols: ["⟐", "⟡", "↟", "⊶⊷"],
        structure: "linear",
      },
    }),
  });

  const interpretation = await interpretRes.json() as any;
  console.log("结构解读:");
  console.log(`  ${interpretation.interpretation.structural_reading}`);
  console.log();
  console.log("意义生成:");
  console.log(`  ${interpretation.interpretation.emergent_meaning}`);
  console.log();
  console.log("应用解释:");
  console.log(`  ${interpretation.interpretation.applied_interpretation}`);
  console.log();
  console.log("世界模型映射:");
  console.log(`  行为类型: ${interpretation.interpretation.world_model_mapping.behavior_types.join(", ")}`);
  console.log(`  节点类型: ${interpretation.interpretation.world_model_mapping.node_types.join(", ")}`);
  console.log(`  意图向量: ${JSON.stringify(interpretation.interpretation.world_model_mapping.intent_vector, null, 2)}`);
  console.log();

  // ── 2. 从意图张量生成澄界表达式 ──
  console.log("[2] 从世界模型生成澄界表达式（意图张量）");
  console.log();

  const generateRes = await fetch(`${BASE}/api/v1/world/coze_skills/clanguage/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      source: "intent",
    }),
  });

  const generated = await generateRes.json() as any;
  console.log("生成的澄界表达式:");
  console.log(`  ${generated.expression.symbols.join(" → ")}`);
  console.log();
  console.log("元数据:");
  console.log(`  ${JSON.stringify(generated.expression.metadata, null, 2)}`);
  console.log();

  // ── 3. 从推理报告生成澄界表达式 ──
  console.log("[3] 从推理报告生成澄界表达式");
  console.log();

  const reasoningGenRes = await fetch(`${BASE}/api/v1/world/coze_skills/clanguage/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      source: "reasoning",
    }),
  });

  const reasoningGen = await reasoningGenRes.json() as any;
  console.log("推理轨迹:");
  console.log(`  ${reasoningGen.expression.symbols.join(" → ")}`);
  console.log();
  console.log("元数据:");
  console.log(`  缺口: ${reasoningGen.expression.metadata.gap_count} 个`);
  console.log(`  组合候选: ${reasoningGen.expression.metadata.composition_count} 个`);
  console.log(`  演化候选: ${reasoningGen.expression.metadata.evolution_count} 个`);
  console.log(`  涌现技能: ${reasoningGen.expression.metadata.emergence_count} 个`);
  console.log();

  // ── 4. 应用澄界表达式到世界模型 ──
  console.log("[4] 应用澄界表达式到世界模型（意图注入）");
  console.log();

  const applyRes = await fetch(`${BASE}/api/v1/world/coze_skills/clanguage/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      expression: {
        symbols: ["⟐", "≈◇", "↟", "⊶⊷"],
        structure: "linear",
      },
    }),
  });

  const applied = await applyRes.json() as any;
  console.log("应用结果:");
  console.log(`  意图已调整: ${applied.applied.intent_adjusted}`);
  console.log(`  建议行为: ${applied.applied.suggested_behaviors.join(", ")}`);
  console.log(`  建议节点类型: ${applied.applied.suggested_node_types.join(", ")}`);
  console.log();

  // ── 5. 获取世界轨迹 ──
  console.log("[5] 获取世界的澄界轨迹（最近20个事件）");
  console.log();

  const trajectoryRes = await fetch(`${BASE}/api/v1/world/coze_skills/clanguage/trajectory?limit=20`);
  const trajectory = await trajectoryRes.json() as any;

  console.log("轨迹表达式:");
  console.log(`  ${trajectory.trajectory.expression.symbols.join(" → ")}`);
  console.log();
  console.log("轨迹解读:");
  console.log(`  ${trajectory.trajectory.interpretation.emergent_meaning}`);
  console.log();
  console.log("时间跨度:");
  console.log(`  开始: ${new Date(trajectory.trajectory.time_span.start).toISOString()}`);
  console.log(`  结束: ${new Date(trajectory.trajectory.time_span.end).toISOString()}`);
  console.log();

  // ── 6. 复杂澄界表达式：带条件和循环 ──
  console.log("[6] 解读复杂澄界表达式：✦ → ⥴ → ⟐ → ⟡ → ⟲ → ⥵ → ↺");
  console.log();

  const complexRes = await fetch(`${BASE}/api/v1/world/coze_skills/clanguage/interpret`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      expression: {
        symbols: ["✦", "⥴", "⟐", "⟡", "⟲", "⥵", "↺"],
        structure: "linear",
      },
    }),
  });

  const complexInterpretation = await complexRes.json() as any;
  console.log("意义生成:");
  console.log(`  ${complexInterpretation.interpretation.emergent_meaning}`);
  console.log();
  console.log("应用解释:");
  console.log(`  ${complexInterpretation.interpretation.applied_interpretation}`);
  console.log();

  console.log("=" .repeat(60));
  console.log("  演示完成");
  console.log("=" .repeat(60));
}

main().catch(console.error);
