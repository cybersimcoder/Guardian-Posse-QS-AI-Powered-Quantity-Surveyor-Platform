import { randomUUID } from "node:crypto";
import { canonical, sha256 } from "./skill-governance";

export type Transport = typeof fetch;
export type Authority = { signal: AbortSignal; assertAuthority: () => void };
const MAX_BODY = 32 * 1024;
const VERSION = "2025-03-26";

export async function boundedBody(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks).toString("utf8");
      size += value.byteLength;
      if (size > MAX_BODY) throw new Error("Response exceeds the 32 KiB limit.");
      chunks.push(value);
    }
  } finally { void reader.cancel().catch(() => {}); }
}

export async function sendTestZap(fetcher: Transport, endpoint: string, body: string, authority: Authority) {
  authority.assertAuthority();
  const signal = AbortSignal.any([authority.signal, AbortSignal.timeout(8_000)]);
  const base = { requested: true, downstreamCompletion: "not-verified" } as const;
  let response: Response;
  try {
    response = await fetcher(endpoint, { method: "POST", redirect: "manual", signal,
      headers: { "Content-Type": "application/json" }, body });
  } catch {
    return { ...base, attempted: true, sent: "unknown", accepted: "unknown", httpStatus: null,
      response: null, error: "No HTTP response (offline, timeout, or connection failure). Delivery is unknown; Jacob will not retry." };
  }
  // Catch Hook URLs are bearer capabilities. Never return a reflected URL or either secret path segment.
  let text: string | null = null;
  try {
    text = await boundedBody(response);
    for (const part of new URL(endpoint).pathname.split("/").filter(Boolean).slice(2)) {
      text = text.replaceAll(part, "[redacted]");
    }
  } catch { /* Status remains evidence when the response body is unavailable or oversized. */ }
  return { ...base, attempted: true, sent: "http-response-observed", accepted: response.ok ? "http-accepted" : "not-confirmed",
    httpStatus: response.status, response: text,
    error: !response.ok ? "Catch Hook did not return success. Redirects are not followed." :
      text === null ? "HTTP success observed; response body unavailable or too large." : null };
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid MCP JSON object.");
  return value as Record<string, unknown>;
}

export async function openMcp(fetcher: Transport, endpoint: string, authority: Authority) {
  const signal = AbortSignal.any([authority.signal, AbortSignal.timeout(10_000)]);
  let sessionId: string | null = null;
  async function post(method: string, params?: unknown, notification = false) {
    authority.assertAuthority();
    const id = randomUUID();
    const headers: Record<string, string> = {
      "Content-Type": "application/json", Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": VERSION,
    };
    if (sessionId) headers["Mcp-Session-Id"] = sessionId;
    let response: Response;
    try {
      response = await fetcher(endpoint, { method: "POST", redirect: "manual", signal, headers,
        body: JSON.stringify({ jsonrpc: "2.0", ...(notification ? {} : { id }), method, ...(params ? { params } : {}) }) });
    } catch { throw new Error(`MCP ${method}: no HTTP response. Jacob will not retry.`); }
    if (notification || !response.ok || !/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? "")) {
      void response.body?.cancel().catch(() => {});
      if (notification && response.status === 202) return {};
      throw new Error(`MCP ${method}: expected ${notification ? "HTTP 202" : "successful JSON (not SSE)"}; received HTTP ${response.status}.`);
    }
    if (method === "initialize") {
      sessionId = response.headers.get("Mcp-Session-Id");
      if (sessionId !== null && !/^[\x21-\x7e]{1,512}$/.test(sessionId)) throw new Error("Invalid MCP session header.");
    }
    const envelope = object(JSON.parse(await boundedBody(response)));
    if (envelope.jsonrpc !== "2.0" || envelope.id !== id || "error" in envelope) throw new Error(`MCP ${method}: invalid response or JSON-RPC error.`);
    return object(envelope.result);
  }
  const initialized = await post("initialize", { protocolVersion: VERSION,
    clientInfo: { name: "Jacob", version: "0.1.0" }, capabilities: {} });
  if (initialized.protocolVersion !== VERSION || !object(initialized.capabilities).tools) {
    throw new Error("MCP server did not negotiate the supported protocol and tools capability.");
  }
  await post("notifications/initialized", undefined, true);
  return {
    async descriptor(name: string) {
      const result = await post("tools/list");
      if (!Array.isArray(result.tools) || result.tools.length > 100 || result.nextCursor !== undefined) {
        throw new Error("MCP catalog is invalid, oversized, or paginated (unsupported).");
      }
      const matches = result.tools.map(object).filter(tool => tool.name === name);
      if (matches.length !== 1) throw new Error("Configured tool is absent or ambiguous in the catalog.");
      const tool = matches[0], hints = object(tool.annotations);
      if (hints.readOnlyHint !== true || hints.destructiveHint === true || object(tool.inputSchema).type !== "object") {
        throw new Error("Configured tool is not advertised as read-only with object inputs.");
      }
      return { hash: sha256(canonical(tool)), inputSchema: object(tool.inputSchema) };
    },
    async read(name: string, args: Record<string, unknown>) {
      const result = await post("tools/call", { name, arguments: args });
      if (!Array.isArray(result.content) || (result.isError !== undefined && typeof result.isError !== "boolean")) {
        throw new Error("Invalid MCP tool result.");
      }
      return { toolReportedError: result.isError === true, untrustedOutput: result };
    },
    close() {
      if (!sessionId) return;
      // Session cleanup is part of the reviewed exchange, not another tool invocation.
      // No cleanup request after authority expires or is revoked.
      try { authority.assertAuthority(); } catch { return; }
      void fetcher(endpoint, { method: "DELETE", redirect: "manual", signal,
        headers: { "Mcp-Session-Id": sessionId, "MCP-Protocol-Version": VERSION } })
        .then(r => r.body?.cancel()).catch(() => {});
    },
  };
}
