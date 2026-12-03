// ============================================================
// RSN-018 (R17): Box 客户端 — world-model 侧的唯一物理层入口
//
// 契约见 box-model 仓库 docs/world_model_integration.md：
//   content_ref = "box://<box_key>/<item_id>"
//
// 设计约束：
//   - 不引入新依赖（用全局 fetch + 手写最小 MCP SSE 握手）
//   - 不缓存字节，只缓存 MCP session id
//   - 任何网络/协议错误都抛 typed error，由调用方决定降级
// ============================================================

export interface BoxRef {
  boxKey: string;
  itemId: string;
}

/** 解析 box://<box_key>/<item_id>；非法输入返回 undefined（调用方应降级） */
export function parseBoxRef(ref: string | undefined | null): BoxRef | undefined {
  if (!ref) return undefined;
  const m = /^box:\/\/([a-z0-9][a-z0-9-]*)\/(item_[a-z0-9]+)$/i.exec(ref.trim());
  if (!m) return undefined;
  return { boxKey: m[1], itemId: m[2] };
}

/** 构造规范的 content_ref */
export function boxRef(boxKey: string, itemId: string): string {
  return `box://${boxKey}/${itemId}`;
}

export interface BoxClientOptions {
  endpoint?: string;
  token?: string;
  /** 注入点，便于测试 */
  fetchImpl?: typeof fetch;
}

export interface StoreArtifactParams {
  boxId: string;
  idemKey: string;
  storageUri: string;
  format?: string;
  kind?: string;
  sourceRef?: Record<string, string>;
  symbols?: Array<{ kind: string; value: string; ref?: string }>;
  labels?: Record<string, string>;
}

export interface StoredItem {
  id: string;
  storage_uri: string;
}

export interface UploadResult {
  sha256: string;
  size: number;
  deduped: boolean;
  storage_uri: string;
}

export class BoxClient {
  private readonly endpoint: string;
  private readonly token?: string;
  private readonly fetchImpl: typeof fetch;
  private sessionId?: string;
  private seq = 0;

  constructor(options: BoxClientOptions = {}) {
    this.endpoint = (options.endpoint ?? process.env.BOX_ENDPOINT ?? "http://127.0.0.1:7777").replace(/\/+$/, "");
    this.token = options.token ?? process.env.BOX_TOKEN;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  /** 上传字节，box 负责 sha256 去重 */
  async upload(bytes: Uint8Array, contentType = "application/octet-stream"): Promise<UploadResult> {
    const headers: Record<string, string> = { "content-type": contentType };
    if (this.token) headers.authorization = `Bearer ${this.token}`;
    // 用精确的 ArrayBuffer 切片，避免 Uint8Array<ArrayBufferLike> 与 BodyInit 的类型冲突
    const body = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const res = await this.fetchImpl(`${this.endpoint}/blob/upload`, {
      method: "POST",
      headers,
      body,
    });
    if (!res.ok) throw new Error(`box upload HTTP ${res.status}: ${await res.text()}`);
    return (await res.json()) as UploadResult;
  }

  /** 登记 item（幂等：同一 idem_key 返回同一 item） */
  async storeArtifact(params: StoreArtifactParams): Promise<StoredItem> {
    const result = await this.callTool("box_store", {
      box_id: params.boxId,
      idem_key: params.idemKey,
      kind: params.kind ?? "artifact",
      source_type: "world-model",
      source_ref: params.sourceRef,
      storage_uri: params.storageUri,
      format: params.format ?? "json",
      symbols: params.symbols,
      labels: params.labels,
    });
    return { id: result.id as string, storage_uri: result.storage_uri as string };
  }

  /** 只凭 item id 下载字节（不要求知道 box_key） */
  async getItemBlob(itemId: string): Promise<Uint8Array> {
    const headers: Record<string, string> = {};
    if (this.token) headers.authorization = `Bearer ${this.token}`;
    const res = await this.fetchImpl(`${this.endpoint}/items/${itemId}/blob`, { headers });
    if (!res.ok) throw new Error(`box blob HTTP ${res.status}: ${await res.text()}`);
    return new Uint8Array(await res.arrayBuffer());
  }

  /** 调用任意 MCP tool，返回 result 对象（非文本包装） */
  async callTool(name: string, args: Record<string, unknown> = {}): Promise<Record<string, any>> {
    try {
      return await this.callToolOnce(name, args);
    } catch (err) {
      // box 重启会清空进程内 session（不变式 #11）——重新握手并重试一次
      if (isSessionGone(err)) {
        this.sessionId = undefined;
        return this.callToolOnce(name, args);
      }
      throw err;
    }
  }

  private async callToolOnce(name: string, args: Record<string, unknown>): Promise<Record<string, any>> {
    await this.ensureSession();
    const { payload } = await this.rpc("tools/call", { name, arguments: args }, this.sessionId);
    const result = payload?.result;
    if (result?.isError) {
      const text = result?.content?.[0]?.text ?? "unknown box error";
      throw new Error(`box tool ${name} failed: ${text}`);
    }
    const text = result?.content?.[0]?.text;
    if (typeof text !== "string") return {};
    try {
      return JSON.parse(text);
    } catch {
      return { text };
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.sessionId) return;
    const { sid } = await this.rpc("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "world-model", version: "0.1.0" },
    });
    if (!sid) throw new Error("box mcp: initialize did not return Mcp-Session-Id");
    this.sessionId = sid;
    await this.rpc("notifications/initialized", {}, sid, true);
  }

  private async rpc(
    method: string,
    params: unknown,
    sessionId?: string,
    notify = false
  ): Promise<{ payload?: any; sid?: string }> {
    const body: Record<string, unknown> = { jsonrpc: "2.0", method, params };
    if (!notify) body.id = ++this.seq;

    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    };
    if (this.token) headers.authorization = `Bearer ${this.token}`;
    if (sessionId) headers["mcp-session-id"] = sessionId;

    const res = await this.fetchImpl(`${this.endpoint}/mcp`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`box mcp ${method} HTTP ${res.status}: ${await res.text()}`);
    }
    const sid = res.headers.get("mcp-session-id") ?? sessionId;
    if (notify) return { sid };

    const raw = await res.text();
    const payload = parseJsonRpcPayload(raw);
    if (payload?.error) {
      throw new Error(`box mcp ${method} error: ${JSON.stringify(payload.error)}`);
    }
    return { payload, sid };
  }
}

/** box 重启后旧 session 失效：识别并让调用方重新握手 */
export function isSessionGone(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /session not found|HTTP 404/i.test(msg);
}

/** SSE ("data: {...}") 或普通 JSON 都能解析；取最后一个 data 块 */
export function parseJsonRpcPayload(raw: string): any {
  const lines = raw.split(/\r?\n/).filter((l) => l.startsWith("data:"));
  if (lines.length > 0) {
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        return JSON.parse(lines[i].slice(5).trim());
      } catch {
        // 继续尝试更早的块
      }
    }
    return undefined;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}
