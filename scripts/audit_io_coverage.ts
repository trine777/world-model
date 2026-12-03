#!/usr/bin/env npx tsx
// ============================================================
// RSN-017 (A4): IO 覆盖率审计
//
// 器官/钉子类节点如果没有 IO 签名，组合推理（composition inference）
// 永远匹配不到上下游，世界就只剩"缺消费者"这一条噪音规则。
// 本脚本按世界列出覆盖率与缺 IO 的节点，供导入后立刻发现信息丢失。
//
// 用法:
//   npx tsx scripts/audit_io_coverage.ts            # 审计默认库
//   WM_DB=/path/to/other.db npx tsx scripts/audit_io_coverage.ts
// ============================================================

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createApp } from "../src/api/server.js";
import { SqliteStore } from "../src/persistence/sqlite_store.js";
import type { StructureNode } from "../src/object_layer/nodes.js";

const dbPath = process.env.WM_DB ?? resolve(process.cwd(), "data/windborne.db");

if (!existsSync(dbPath)) {
  console.error(`[audit_io] database not found: ${dbPath}`);
  process.exit(1);
}

const IO_BEARING = /(organ|nail)/;

function nonEmpty(v: unknown): boolean {
  return !!v && typeof v === "object" && Object.keys(v as object).length > 0;
}

function hasIO(node: StructureNode): boolean {
  const schema = node.schema ?? {};
  return nonEmpty(schema.inputs ?? schema.input) || nonEmpty(schema.outputs ?? schema.output);
}

async function main() {
  let sqlite: SqliteStore;
  try {
    sqlite = new SqliteStore({ path: dbPath });
  } catch (err) {
    console.error(
      `[audit_io] cannot open sqlite (${err instanceof Error ? err.message : String(err)})`
    );
    console.error(
      "[audit_io] better-sqlite3 是原生模块：若刚切换 Node 大版本，先 `npm rebuild better-sqlite3`"
    );
    process.exit(2);
  }
  const { manager } = createApp({ sqlite });
  const { restored, errors } = await manager.restoreAllWorlds();

  console.log(`[audit_io] db=${dbPath} restored=${restored} errors=${errors.length}\n`);

  const worlds = manager.list().sort((a, b) => a.domain.localeCompare(b.domain));
  if (worlds.length === 0) {
    console.log("no worlds found");
    return;
  }

  let globalBad = 0;
  for (const world of worlds) {
    const structures = world.graph
      .queryNodes({ type: "structure", domain: world.domain })
      .filter((n): n is StructureNode => n.type === "structure");
    const ioBearing = structures.filter((n) => IO_BEARING.test(n.structure_type));
    const withIO = ioBearing.filter(hasIO);
    const missing = ioBearing.filter((n) => !hasIO(n));
    globalBad += missing.length;

    const pct = ioBearing.length === 0 ? 100 : Math.round((withIO.length / ioBearing.length) * 100);
    const flag = missing.length === 0 ? "OK " : "WARN";
    console.log(
      `${flag} ${world.domain.padEnd(28)} ${withIO.length}/${ioBearing.length} 有 IO (${pct}%)`
    );

    if (missing.length > 0) {
      // 按 structure_type 分组，给最需要补的形态
      const byType = new Map<string, string[]>();
      for (const n of missing) {
        const list = byType.get(n.structure_type) ?? [];
        list.push(n.id);
        byType.set(n.structure_type, list);
      }
      for (const [type, ids] of [...byType.entries()].sort()) {
        const sample = ids.slice(0, 5).join(", ");
        const more = ids.length > 5 ? ` … +${ids.length - 5}` : "";
        console.log(`       ↳ ${type}: ${ids.length} 个缺 IO — ${sample}${more}`);
      }
    }
  }

  console.log(
    `\n[audit_io] total organ/nail nodes missing IO: ${globalBad}` +
    (globalBad > 0 ? " — 重新导入时带上 inputs/outputs 或 io_signature" : "")
  );
}

main().catch((err) => {
  console.error("[audit_io] failed:", err);
  process.exit(1);
});
