// ============================================================
// RSN-019 (R17.1): register → box 自动落盘
//
// 目标：agent 只写 world-model，物理产物自动进入 box，
// 并且 artifact 节点的 content_ref 直接变成可解析的 box:// 引用。
//
// 三种输入形态（优先级从高到低）：
//   1. content          — 内联文本（JSON / markdown / 任意字符串）
//   2. content_base64   — 内联二进制
//   3. content_ref      — file://<path> 或绝对路径，读文件后上传
// 已经是 box:// 的引用直接放行（幂等），其余 legacy 引用原样保留。
//
// 失败策略：**永不阻断注册**。box 不可用 → 保留原 content_ref（或
// ref://<domain>/<id>），并把原因写进 warnings。
// ============================================================

import { readFile } from "node:fs/promises";
import { isAbsolute, extname } from "node:path";
import { BoxClient, boxRef, parseBoxRef } from "../shared/box_client.js";
import type { RegisterItem } from "./schemas.js";

export interface BoxSinkOptions {
  client?: BoxClient;
  /** 目标 box 的 key（默认 $BOX_BOX_KEY 或 km-wm-artifacts） */
  boxKey?: string;
  /** false = 完全跳过（预览、测试、离线场景） */
  enabled?: boolean;
}

export interface StoredArtifact {
  item_id: string;
  node_id: string;
  content_ref: string;
  deduped: boolean;
}

export interface BoxSinkOutcome {
  items: RegisterItem[];
  warnings: string[];
  stored: StoredArtifact[];
}

interface Payload {
  bytes: Uint8Array;
  format: string;
  contentType: string;
}

/** 只有 artifact 类节点才需要落物理层 */
export function isArtifactItem(item: RegisterItem): boolean {
  return item.type_hint === "artifact" || !!item.artifact_type;
}

/** domain → box 的 SymDomain namespace（^[a-z][a-z0-9_]{0,15}$） */
export function domainNamespace(domain: string): string {
  const clean = domain
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^[^a-z]+/, "")
    .slice(0, 16);
  return clean.length > 0 ? clean : "wm";
}

function guessFormat(item: RegisterItem): "json" | "markdown" | "text" {
  if (item.format === "json" || item.format === "markdown" || item.format === "text") {
    return item.format;
  }
  const ref = item.content_ref ?? "";
  const ext = extname(ref).toLowerCase();
  if (ext === ".json") return "json";
  if (ext === ".md" || ext === ".markdown") return "markdown";
  return "text";
}

function contentTypeOf(format: string): string {
  switch (format) {
    case "json": return "application/json";
    case "markdown": return "text/markdown";
    default: return "text/plain";
  }
}

/** 按 key 解析 box id（sink 与 trace 共用） */
export async function resolveBoxId(client: BoxClient, boxKey: string): Promise<string> {
  const box = await client.callTool("box_get_box_by_key", { key: boxKey });
  const id = box?.id ?? box?.box?.id;
  if (typeof id !== "string" || id.length === 0) {
    throw new Error(`box '${boxKey}' not found (create it with box_create_box first)`);
  }
  return id;
}

export class BoxSink {
  private readonly client?: BoxClient;
  private readonly boxKey: string;
  private boxId?: string;

  constructor(options: BoxSinkOptions = {}) {
    const enabled = options.enabled ?? process.env.BOX_SINK !== "0";
    this.boxKey = options.boxKey ?? process.env.BOX_BOX_KEY ?? "km-wm-artifacts";
    this.client = enabled ? (options.client ?? new BoxClient()) : undefined;
  }

  get enabled(): boolean {
    return !!this.client;
  }

  /** 改写 items 的 content_ref；返回新的 items（不改原数组） */
  async sink(domain: string, items: RegisterItem[]): Promise<BoxSinkOutcome> {
    if (!this.client) return { items, warnings: [], stored: [] };

    const out: RegisterItem[] = [];
    const warnings: string[] = [];
    const stored: StoredArtifact[] = [];

    for (const item of items) {
      const rewritten: RegisterItem = { ...item };
      try {
        const result = await this.sinkOne(domain, item);
        if (result) {
          rewritten.content_ref = result.content_ref;
          stored.push(result);
        } else if (isArtifactItem(item) && !rewritten.content_ref) {
          // artifact 但没给内容 → 保持 wm 的 legacy 默认，避免节点缺字段
          rewritten.content_ref = `ref://${domain}/${item.id}`;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`box sink skipped for '${item.id}': ${msg}`);
        if (isArtifactItem(item) && !rewritten.content_ref) {
          rewritten.content_ref = `ref://${domain}/${item.id}`;
        }
      }
      out.push(rewritten);
    }

    return { items: out, warnings, stored };
  }

  private async sinkOne(domain: string, item: RegisterItem): Promise<StoredArtifact | undefined> {
    if (!isArtifactItem(item)) return undefined;

    // 已经是 box:// → 幂等放行
    if (item.content_ref && parseBoxRef(item.content_ref)) {
      const parsed = parseBoxRef(item.content_ref)!;
      return {
        item_id: parsed.itemId,
        node_id: item.id,
        content_ref: item.content_ref,
        deduped: true,
      };
    }

    const payload = await this.payloadOf(item);
    if (!payload) return undefined;

    const uploaded = await this.client!.upload(payload.bytes, payload.contentType);
    const boxId = await this.resolveBoxId();
    const stored = await this.client!.storeArtifact({
      boxId,
      idemKey: `wm:${domain}:${item.id}:${uploaded.sha256.slice(0, 16)}`,
      storageUri: uploaded.storage_uri,
      format: payload.format,
      sourceRef: { domain, node_id: item.id },
      symbols: [
        { kind: "kind", value: "X" },
        { kind: "domain", value: `wm:${domainNamespace(domain)}` },
      ],
    });

    return {
      item_id: stored.id,
      node_id: item.id,
      content_ref: boxRef(this.boxKey, stored.id),
      deduped: uploaded.deduped,
    };
  }

  private async payloadOf(item: RegisterItem): Promise<Payload | undefined> {
    if (typeof item.content === "string") {
      const format = guessFormat(item);
      return { bytes: new TextEncoder().encode(item.content), format, contentType: contentTypeOf(format) };
    }
    if (typeof item.content_base64 === "string") {
      const format = item.format ?? "bin";
      return {
        bytes: new Uint8Array(Buffer.from(item.content_base64, "base64")),
        format,
        contentType: "application/octet-stream",
      };
    }
    const ref = item.content_ref;
    if (ref && (ref.startsWith("file://") || isAbsolute(ref))) {
      const path = ref.startsWith("file://") ? ref.slice("file://".length) : ref;
      const format = guessFormat(item);
      return { bytes: new Uint8Array(await readFile(path)), format, contentType: contentTypeOf(format) };
    }
    return undefined;
  }

  private async resolveBoxId(): Promise<string> {
    if (this.boxId) return this.boxId;
    this.boxId = await resolveBoxId(this.client!, this.boxKey);
    return this.boxId;
  }
}
