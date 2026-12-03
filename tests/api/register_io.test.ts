// ============================================================
// RSN-017 (A4): 注册时保留 io_signature
// ============================================================

import { describe, it, expect } from "vitest";
import { inferWorld } from "../../src/api/inference_engine.js";

const DOMAIN = "io_world";

function structureOf(nodes: ReturnType<typeof inferWorld>["nodes"], id: string) {
  const found = nodes.find((n) => n.id === id);
  expect(found).toBeDefined();
  return found as any;
}

describe("A4 io_signature survives registration", () => {
  it("keeps top-level io_signature as schema inputs/outputs", () => {
    const { nodes } = inferWorld(DOMAIN, [{
      id: "organ_x",
      name: "器官 X",
      structure_type: "organ",
      io_signature: {
        inputs: { requirement_baseline: "RequirementBaseline[]" },
        outputs: { design_package: "DesignInputPackage" },
      },
    }]);

    const organ = structureOf(nodes, "organ_x");
    expect(organ.schema.inputs).toEqual({ requirement_baseline: "RequirementBaseline[]" });
    expect(organ.schema.outputs).toEqual({ design_package: "DesignInputPackage" });
  });

  it("flattens nested schema.io_signature", () => {
    const { nodes } = inferWorld(DOMAIN, [{
      id: "nail_y",
      name: "钉子 Y",
      structure_type: "action_nail",
      schema: { atom: "构/compose", io_signature: { outputs: { report: "Report" } } },
    }]);

    const nail = structureOf(nodes, "nail_y");
    expect(nail.schema.atom).toBe("构/compose"); // 原有 schema 字段不丢
    expect(nail.schema.outputs).toEqual({ report: "Report" });
  });

  it("explicit inputs/outputs win over io_signature", () => {
    const { nodes } = inferWorld(DOMAIN, [{
      id: "nail_z",
      name: "钉子 Z",
      structure_type: "action_nail",
      io_signature: { outputs: { legacy: "string" } },
      outputs: [{ name: "typed", type: "json" }],
    }]);

    expect(structureOf(nodes, "nail_z").schema.outputs).toEqual({ typed: "json" });
  });

  it("warns once (aggregated) when organ/nail nodes have no IO", () => {
    const items = Array.from({ length: 7 }, (_, i) => ({
      id: `nail_${i}`,
      name: `无 IO 钉子 ${i}`,
      structure_type: "action_nail",
      schema: { atom: "保/preserve" },
    }));

    const { warnings } = inferWorld(DOMAIN, items);
    const ioWarnings = warnings.filter((w) => w.includes("缺 IO 签名"));
    expect(ioWarnings).toHaveLength(1);
    expect(ioWarnings[0]).toContain("7 个");
  });

  it("does not warn for non organ/nail structures", () => {
    const { warnings } = inferWorld(DOMAIN, [{
      id: "page_home", name: "首页", structure_type: "page",
    }]);
    expect(warnings.filter((w) => w.includes("缺 IO 签名"))).toHaveLength(0);
  });
});
