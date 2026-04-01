// 最小复现：直接测试 extractIOSignature
import { IOMatchEngine } from "../src/shared/io_match_engine.js";

// 模拟 schema
const apiSchema = {
  outputs: {
    world_list: "json"
  }
};

const pageSchema = {
  inputs: {
    world_list: "json"
  },
  outputs: {
    selected_domain: "string"
  }
};

// 模拟 extractIOSignature 逻辑
function extractIO(schema: any, direction: "input" | "output") {
  const fields = schema[direction] ?? schema[`${direction}s`] ?? schema[`io_${direction}`];
  if (!fields || typeof fields !== "object") {
    console.log(`  ❌ ${direction}: 没有找到字段（尝试了 ${direction}, ${direction}s, io_${direction}）`);
    return undefined;
  }

  const ioFields: Record<string, string | string[]> = {};
  for (const [key, val] of Object.entries(fields)) {
    if (typeof val === "string") {
      ioFields[key] = val;
    } else if (Array.isArray(val)) {
      ioFields[key] = val as string[];
    } else if (typeof val === "object" && val !== null && "type" in (val as any)) {
      ioFields[key] = (val as any).type;
    }
  }

  if (Object.keys(ioFields).length === 0) {
    console.log(`  ❌ ${direction}: 字段存在但提取后为空`);
    return undefined;
  }

  console.log(`  ✅ ${direction}: 提取到`, ioFields);
  return { fields: ioFields };
}

console.log("=== api_world_list ===");
const apiOutput = extractIO(apiSchema, "output");

console.log("\n=== page_home ===");
const pageInput = extractIO(pageSchema, "input");
const pageOutput = extractIO(pageSchema, "output");

if (apiOutput && pageInput) {
  console.log("\n=== IOMatchEngine.match() ===");
  const matcher = new IOMatchEngine();
  const result = matcher.match(apiOutput, pageInput, "loose");
  console.log("  compatible:", result.compatible);
  console.log("  match_score:", result.match_score);
  console.log("  field_matches:", result.field_matches);
  console.log("  missing_fields:", result.missing_fields);
  console.log("  type_mismatches:", result.type_mismatches);

  if (!result.compatible) {
    console.log("\n⚠️  loose 模式不兼容！");
    console.log("  原因：overlapRatio =", result.field_matches.length, "/", Object.keys(pageInput.fields).length);
    console.log("  loose 要求：overlapRatio >= 0.7 且 type_mismatches.length === 0");
  }
}
