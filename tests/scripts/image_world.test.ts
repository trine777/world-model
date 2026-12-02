import { describe, it, expect } from "vitest";
import { normalizeSpec } from "../../scripts/image_world.js";

describe("image_world.normalizeSpec", () => {
  it("归一化 id、去重、过滤悬空关系与非法枚举", () => {
    const { spec, warnings } = normalizeSpec({
      world: { name: "Demo", description: "d", purpose: "p" },
      entities: [
        { id: "Web App", name: "Web App", kind: "component" },
        { id: "web_app", name: "Web App 2", kind: "service" },
        { id: "用户", name: "用户", kind: "person" },
        { id: "db", name: "DB", kind: "weird" },
      ],
      relations: [
        { from: "Web App", to: "db", relation: "depends_on" },
        { from: "ghost", to: "db", relation: "depends_on" },
        { from: "db", to: "web_app", relation: "unknown" },
      ],
      flows: [{ name: "flow", steps: ["Web App", "ghost"] }],
      observations: ["o"],
      gaps: [{ description: "g1", severity: "high" }, { description: "g2", severity: "bad" }],
      recommended_actions: [{ priority: "critical", action: "a1" }, { priority: "bad", action: "a2" }],
    });

    expect(spec.entities.map((e) => e.id)).toEqual(["web_app", "web_app_2", "entity_3", "db"]);
    expect(spec.entities[3].kind).toBe("component"); // 非法 kind 回落
    expect(spec.relations).toHaveLength(1); // 悬空 + 未知关系被过滤
    expect(spec.relations[0]).toMatchObject({ from: "web_app", to: "db", relation: "depends_on" });
    expect(spec.flows[0].steps).toEqual(["web_app"]);
    expect(spec.gaps.map((g) => g.severity)).toEqual(["high", "medium"]);
    expect(spec.recommended_actions.map((a) => a.priority)).toEqual(["critical", "medium"]);
    expect(warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("缺字段时不崩，返回空数组 + 默认世界名", () => {
    const { spec } = normalizeSpec({});
    expect(spec.world.name).toBe("Image World");
    expect(spec.entities).toEqual([]);
    expect(spec.relations).toEqual([]);
  });
});
