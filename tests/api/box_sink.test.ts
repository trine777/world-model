// ============================================================
// RSN-019 (R17.1): register → box 自动落盘
// ============================================================

import { describe, it, expect, beforeEach } from "vitest";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../../src/api/server.js";
import { BoxSink, domainNamespace, isArtifactItem } from "../../src/api/box_sink.js";
import type { BoxClient } from "../../src/shared/box_client.js";
import type { RegisterItem } from "../../src/api/schemas.js";

const BASE = "http://localhost";
const BOX_KEY = "km-wm-artifacts";

class FakeBox {
  uploads: Array<{ bytes: Uint8Array; contentType: string }> = [];
  stores: Array<Record<string, any>> = [];
  failStore = false;
  deduped = false;
  nextItemId = "item_test01";

  async upload(bytes: Uint8Array, contentType: string) {
    this.uploads.push({ bytes, contentType });
    return {
      sha256: "a".repeat(64),
      size: bytes.length,
      deduped: this.deduped,
      storage_uri: `blob://sha256/${"a".repeat(64)}`,
    };
  }

  async storeArtifact(params: Record<string, any>) {
    if (this.failStore) throw new Error("forbidden: caller_owner_mismatch");
    this.stores.push(params);
    return { id: this.nextItemId, storage_uri: params.storageUri };
  }

  async callTool(name: string) {
    if (name === "box_get_box_by_key") return { id: "box_fake" };
    throw new Error(`unexpected tool ${name}`);
  }
}

function sinkWith(fake: FakeBox): BoxSink {
  return new BoxSink({ client: fake as unknown as BoxClient, boxKey: BOX_KEY });
}

describe("BoxSink", () => {
  let fake: FakeBox;

  beforeEach(() => {
    fake = new FakeBox();
  });

  it("only treats artifact-ish items as sink candidates", () => {
    expect(isArtifactItem({ id: "a", name: "a", type_hint: "artifact" })).toBe(true);
    expect(isArtifactItem({ id: "a", name: "a", artifact_type: "report" })).toBe(true);
    expect(isArtifactItem({ id: "a", name: "a", type_hint: "structure" })).toBe(false);
  });

  it("uploads inline content and rewrites content_ref to box://", async () => {
    const outcome = await sinkWith(fake).sink("probe", [{
      id: "a1", name: "报告", type_hint: "artifact", artifact_type: "report",
      content: "# hello", format: "markdown",
    }]);

    expect(outcome.stored).toHaveLength(1);
    expect(outcome.stored[0].content_ref).toBe(`box://${BOX_KEY}/item_test01`);
    expect(outcome.items[0].content_ref).toBe(`box://${BOX_KEY}/item_test01`);
    expect(fake.uploads[0].contentType).toBe("text/markdown");
    expect(fake.stores[0].idemKey).toContain("wm:probe:a1:");
  });

  it("decodes content_base64 as raw bytes", async () => {
    const outcome = await sinkWith(fake).sink("probe", [{
      id: "a2", name: "图片", type_hint: "artifact", artifact_type: "image",
      content_base64: Buffer.from([1, 2, 3]).toString("base64"), format: "bin",
    }]);

    expect(outcome.stored).toHaveLength(1);
    expect(Array.from(fake.uploads[0].bytes)).toEqual([1, 2, 3]);
    expect(fake.uploads[0].contentType).toBe("application/octet-stream");
  });

  it("reads file:// refs before uploading", async () => {
    const dir = mkdtempSync(join(tmpdir(), "wm-box-"));
    const file = join(dir, "note.md");
    writeFileSync(file, "# from disk");

    const outcome = await sinkWith(fake).sink("probe", [{
      id: "a3", name: "磁盘文件", type_hint: "artifact", artifact_type: "note",
      content_ref: `file://${file}`,
    }]);

    expect(outcome.stored).toHaveLength(1);
    expect(new TextDecoder().decode(fake.uploads[0].bytes)).toBe("# from disk");
  });

  it("passes through an existing box:// ref without re-uploading", async () => {
    const outcome = await sinkWith(fake).sink("probe", [{
      id: "a4", name: "已存在", type_hint: "artifact", artifact_type: "report",
      content_ref: "box://km-wm-artifacts/item_existing",
    }]);

    expect(fake.uploads).toHaveLength(0);
    expect(fake.stores).toHaveLength(0);
    expect(outcome.items[0].content_ref).toBe("box://km-wm-artifacts/item_existing");
    expect(outcome.stored[0].deduped).toBe(true);
  });

  it("never blocks registration when box fails", async () => {
    fake.failStore = true;
    const outcome = await sinkWith(fake).sink("probe", [{
      id: "a5", name: "失败", type_hint: "artifact", artifact_type: "report",
      content: "x",
    }]);

    expect(outcome.stored).toHaveLength(0);
    expect(outcome.warnings[0]).toContain("box sink skipped for 'a5'");
    expect(outcome.items[0].content_ref).toBe("ref://probe/a5");
  });

  it("keeps non-artifact items untouched", async () => {
    const items: RegisterItem[] = [{ id: "s1", name: "页面", type_hint: "structure" }];
    const outcome = await sinkWith(fake).sink("probe", items);
    expect(outcome.items[0]).toEqual(items[0]);
    expect(fake.uploads).toHaveLength(0);
  });

  it("sanitizes domain namespaces for box symbols", () => {
    expect(domainNamespace("Digital-Infra")).toBe("digital_infra");
    expect(domainNamespace("9lives")).toBe("lives");
    expect(domainNamespace("---")).toBe("wm");
  });
});

describe("POST /world/register with box sink", () => {
  function json(body: unknown) {
    return {
      method: "POST" as const,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    };
  }

  it("stores inline artifact content and returns box_stored", async () => {
    const fake = new FakeBox();
    const { app } = createApp({ boxSink: sinkWith(fake) });

    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "sink_probe",
      items: [{
        id: "art1", name: "自动落盘报告", type_hint: "artifact",
        artifact_type: "report", content: '{"ok":true}', format: "json",
      }],
    }));

    expect(res.status).toBe(201);
    const body = (await res.json()) as any;
    expect(body.box_stored).toHaveLength(1);
    expect(body.box_stored[0].content_ref).toBe(`box://${BOX_KEY}/item_test01`);
    expect(fake.stores[0].symbols).toEqual([
      { kind: "kind", value: "X" },
      { kind: "domain", value: "wm:sink_probe" },
    ]);

    const graph = (await (await app.request(`${BASE}/api/v1/world/sink_probe/graph`)).json()) as any;
    expect(graph.nodes.find((n: any) => n.id === "art1").content_ref)
      .toBe(`box://${BOX_KEY}/item_test01`);
  });

  it("still registers the world when box is down", async () => {
    const fake = new FakeBox();
    fake.failStore = true;
    const { app } = createApp({ boxSink: sinkWith(fake) });

    const res = await app.request(`${BASE}/api/v1/world/register`, json({
      domain: "sink_down",
      items: [{ id: "art2", name: "降级", type_hint: "artifact", artifact_type: "report", content: "x" }],
    }));

    expect(res.status).toBe(201);
    const body = (await res.json()) as any;
    expect(body.box_stored).toHaveLength(0);
    expect(body.warnings.some((w: string) => w.includes("box sink skipped"))).toBe(true);
  });
});
