// ============================================================
// RSN-018 (R17): Box 客户端契约测试
// ============================================================

import { describe, it, expect } from "vitest";
import {
  BoxClient,
  boxRef,
  parseBoxRef,
  parseJsonRpcPayload,
} from "../../src/shared/box_client.js";

function sse(payload: unknown, sid?: string): Response {
  const headers: Record<string, string> = { "content-type": "text/event-stream" };
  if (sid) headers["mcp-session-id"] = sid;
  return new Response(`event: message\ndata: ${JSON.stringify(payload)}\n\n`, { headers });
}

function toolResult(obj: unknown): Response {
  return sse({
    jsonrpc: "2.0",
    id: 3,
    result: { content: [{ type: "text", text: JSON.stringify(obj) }] },
  });
}

describe("box ref", () => {
  it("round-trips a canonical ref", () => {
    expect(boxRef("km-wm-artifacts", "item_abc123")).toBe("box://km-wm-artifacts/item_abc123");
    expect(parseBoxRef("box://km-wm-artifacts/item_abc123")).toEqual({
      boxKey: "km-wm-artifacts",
      itemId: "item_abc123",
    });
  });

  it("rejects legacy ref:// and malformed refs", () => {
    expect(parseBoxRef("ref://digital_infrastructure/a1")).toBeUndefined();
    expect(parseBoxRef("box://km-wm-artifacts/not-an-item")).toBeUndefined();
    expect(parseBoxRef("")).toBeUndefined();
    expect(parseBoxRef(undefined)).toBeUndefined();
  });
});

describe("parseJsonRpcPayload", () => {
  it("reads the last SSE data block", () => {
    const raw = 'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n\n';
    expect(parseJsonRpcPayload(raw).result).toEqual({ ok: true });
  });

  it("falls back to plain JSON", () => {
    expect(parseJsonRpcPayload('{"result":{"ok":1}}').result).toEqual({ ok: 1 });
  });

  it("returns undefined for garbage", () => {
    expect(parseJsonRpcPayload("not json")).toBeUndefined();
  });
});

describe("BoxClient", () => {
  it("handshakes once and parses the tool result", async () => {
    const calls: string[] = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      calls.push(`${url.split("/").pop()}:${body.method ?? "upload"}`);
      if (body.method === "initialize") {
        return sse({ jsonrpc: "2.0", id: 1, result: { protocolVersion: "2024-11-05" } }, "sess-1");
      }
      if (body.method === "notifications/initialized") {
        return new Response("", { status: 202 });
      }
      if (body.method === "tools/call") {
        expect(body.params.name).toBe("box_store");
        return toolResult({ id: "item_deadbeef", storage_uri: "blob://sha256/abc" });
      }
      throw new Error(`unexpected ${url}`);
    };

    const client = new BoxClient({ endpoint: "http://box.test", token: "t", fetchImpl: fakeFetch });
    const item = await client.storeArtifact({
      boxId: "box_1",
      idemKey: "wm:probe:v1",
      storageUri: "blob://sha256/abc",
      format: "markdown",
    });

    expect(item.id).toBe("item_deadbeef");
    expect(calls.filter((c) => c.includes("initialize"))).toHaveLength(2); // initialize + notifications
  });

  it("surfaces box tool errors with the sentinel text", async () => {
    const fakeFetch: typeof fetch = async (_input, init) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (body.method === "notifications/initialized") return new Response("", { status: 202 });
      if (body.method === "initialize") return sse({ jsonrpc: "2.0", id: 1, result: {} }, "s");
      return sse({
        jsonrpc: "2.0",
        id: 3,
        result: { isError: true, content: [{ type: "text", text: "forbidden: caller_owner_mismatch" }] },
      });
    };

    const client = new BoxClient({ endpoint: "http://box.test", fetchImpl: fakeFetch });
    await expect(client.callTool("box_store", {})).rejects.toThrow(/caller_owner_mismatch/);
  });

  it("re-handshakes once after a box restart (stale session)", async () => {
    let inits = 0;
    const fakeFetch: typeof fetch = async (_input, init) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (body.method === "initialize") {
        inits += 1;
        return sse({ jsonrpc: "2.0", id: 1, result: {} }, `sess-${inits}`);
      }
      if (body.method === "notifications/initialized") return new Response("", { status: 202 });
      if (body.method === "tools/call") {
        if (inits === 1) return new Response("session not found", { status: 404 });
        return toolResult({ ok: true });
      }
      throw new Error("unexpected");
    };

    const client = new BoxClient({ endpoint: "http://box.test", fetchImpl: fakeFetch });
    const out = await client.callTool("box_globes");
    expect(out).toEqual({ ok: true });
    expect(inits).toBe(2);
  });

  it("downloads raw bytes by item id", async () => {
    const fakeFetch: typeof fetch = async (input) => {
      expect(String(input)).toContain("/items/item_x/blob");
      return new Response(new Uint8Array([1, 2, 3]));
    };
    const client = new BoxClient({ endpoint: "http://box.test", fetchImpl: fakeFetch });
    const bytes = await client.getItemBlob("item_x");
    expect(Array.from(bytes)).toEqual([1, 2, 3]);
  });

  it("uploads bytes and returns dedup metadata", async () => {
    const fakeFetch: typeof fetch = async (input, init) => {
      expect(String(input)).toContain("/blob/upload");
      expect(init?.method).toBe("POST");
      return Response.json({
        sha256: "abc", size: 3, deduped: true, storage_uri: "blob://sha256/abc",
      });
    };
    const client = new BoxClient({ endpoint: "http://box.test", fetchImpl: fakeFetch });
    const up = await client.upload(new Uint8Array([1, 2, 3]), "text/markdown");
    expect(up.deduped).toBe(true);
    expect(up.storage_uri).toBe("blob://sha256/abc");
  });
});
