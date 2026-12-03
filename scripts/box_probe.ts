#!/usr/bin/env npx tsx
// ============================================================
// RSN-018 (R17): box × world-model 端到端探针
//
// 跑通一条真实链路：
//   1. box: 上传字节 → box_store → 拿到 item_id
//   2. wm:  注册 artifact 节点, content_ref = box://km-wm-artifacts/<item_id>
//   3. 双向验证：wm 读回节点 / 用 item_id 从 box 下载并逐字节比对
//
// 前置：box-mcp 在 :7777 运行；world-model/.env 里有 BOX_ENDPOINT/BOX_TOKEN
// 用法：npx tsx scripts/box_probe.ts
// ============================================================

import { createApp } from "../src/api/server.js";
import { loadConfig } from "../src/shared/config.js";
import { BoxClient, boxRef, parseBoxRef } from "../src/shared/box_client.js";

// 先把 .env 里的 BOX_ENDPOINT / BOX_TOKEN 读进 process.env
loadConfig();

const DOMAIN = "box_probe";
const BOX_KEY = "km-wm-artifacts";
const BASE = "http://localhost";

function findBoxId(node: unknown, key: string): string | undefined {
  if (!node || typeof node !== "object") return undefined;
  const obj = node as Record<string, any>;
  if (obj.key === key && typeof obj.id === "string") return obj.id;
  for (const v of Object.values(obj)) {
    const hit = findBoxId(v, key);
    if (hit) return hit;
  }
  return undefined;
}

async function main() {
  const box = new BoxClient();

  // 0) 健康检查
  const health = await fetch(`${process.env.BOX_ENDPOINT ?? "http://127.0.0.1:7777"}/healthz`);
  console.log(`[1] box healthz: ${health.status}`);

  // 1) 解析 box id
  const globes = await box.callTool("box_globes", {});
  const boxId = findBoxId(globes, BOX_KEY);
  if (!boxId) throw new Error(`box "${BOX_KEY}" not found — run box_create_box first`);
  console.log(`[2] box id: ${boxId}`);

  // 2) 上传 + 登记
  const payload = new TextEncoder().encode(
    `# box × wm probe\n\ngenerated at ${new Date().toISOString()}\n`
  );
  const up = await box.upload(payload, "text/markdown");
  console.log(`[3] upload: sha256=${up.sha256.slice(0, 12)}… deduped=${up.deduped}`);

  const item = await box.storeArtifact({
    boxId,
    idemKey: `wm:${DOMAIN}:probe:${up.sha256.slice(0, 16)}`,
    storageUri: up.storage_uri,
    format: "markdown",
    sourceRef: { domain: DOMAIN, node_id: "a_probe" },
    symbols: [
      { kind: "kind", value: "X" },
      { kind: "domain", value: "wm:box_probe" },
    ],
  });
  console.log(`[4] item: ${item.id}`);

  // 3) wm 注册指向该 item 的 artifact 节点
  const contentRef = boxRef(BOX_KEY, item.id);
  const { app } = createApp();
  const auth = { Authorization: `Bearer ${process.env.API_KEY ?? ""}` };
  const reg = await app.request(`${BASE}/api/v1/world/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...auth },
    body: JSON.stringify({
      domain: DOMAIN,
      items: [{
        id: "a_probe",
        name: "box 集成探针",
        type_hint: "artifact",
        artifact_type: "report",
        content_ref: contentRef,
        source: "ai",
      }],
    }),
  });
  if (!reg.ok) throw new Error(`wm register failed: ${reg.status} ${await reg.text()}`);
  console.log(`[5] wm registered: ${contentRef}`);

  // 4) 读回 wm 节点
  const graphRes = await app.request(`${BASE}/api/v1/world/${DOMAIN}/graph`, {
    headers: auth,
  });
  const graph = (await graphRes.json()) as { nodes: Array<Record<string, any>> };
  const node = graph.nodes.find((n) => n.id === "a_probe");
  if (node?.content_ref !== contentRef) {
    throw new Error(`wm content_ref mismatch: ${JSON.stringify(node?.content_ref)}`);
  }
  const parsed = parseBoxRef(node.content_ref);
  if (!parsed) throw new Error(`unparsable content_ref: ${node.content_ref}`);

  // 5) 用 item_id 下载并比对
  const back = await box.getItemBlob(parsed.itemId);
  const same = Buffer.compare(Buffer.from(back), Buffer.from(payload)) === 0;
  if (!same) throw new Error("blob round-trip mismatch");

  console.log(`[6] wm graph node content_ref: ${node.content_ref}`);
  console.log(`[7] blob round-trip: ${back.length} bytes, identical=${same}`);
  console.log("\nPROBE OK");
}

main().catch((err) => {
  console.error("\nPROBE FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
