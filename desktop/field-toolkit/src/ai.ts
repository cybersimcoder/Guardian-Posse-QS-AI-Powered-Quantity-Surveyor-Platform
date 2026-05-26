/**
 * Spark / local-LLM integration for the Kojie Field Toolkit.
 *
 * ARCHITECTURE (procurement-relevant):
 *   Renderer (Chromium)  ──► 127.0.0.1:<random>/__ai/*  ──► Spark (Ollama)
 *                            (Electron main process,                 ▲
 *                             Node http client)                      │
 *                                                                   LAN
 *
 * The renderer NEVER talks to Spark directly. The Electron
 * `webRequest` filter in main.ts is still locked to 127.0.0.1 — the
 * browser side of the app is provably air-gapped. All Spark traffic
 * originates from the Electron main process via Node's `http` module,
 * which is auditable in this single file.
 *
 * Endpoint resolution order:
 *   1. `KOJIE_AI_ENDPOINT` env var (e.g. `http://192.168.1.50:11434`)
 *   2. `http://127.0.0.1:11434`  (Ollama on the same machine)
 *   3. `http://spark.local:11434` (Spark via mDNS / DGX OS default)
 *
 * Protocol: Ollama (`/api/tags`, `/api/chat`). NVIDIA ships Ollama as
 * the default LLM runtime on DGX Spark; NIM users can point
 * KOJIE_AI_ENDPOINT at an Ollama-compatible shim.
 *
 * If no endpoint responds within 1500ms, the toolkit runs in
 * pure-offline mode and the renderer's badge shows "AI: not detected".
 */
import http from "node:http";
import { URL } from "node:url";

export interface SparkStatus {
  available: boolean;
  endpoint: string | null;
  models: string[];
  error?: string;
  detectedAt: number;
}

const PROBE_TIMEOUT_MS = 1500;
const CHAT_TIMEOUT_MS = 120_000;

function candidateEndpoints(): string[] {
  const envEndpoint = process.env.KOJIE_AI_ENDPOINT?.trim();
  const list = [
    envEndpoint,
    "http://127.0.0.1:11434",
    "http://spark.local:11434",
  ].filter((x): x is string => !!x && x.length > 0);
  // de-duplicate while preserving order
  return Array.from(new Set(list));
}

/** Low-level JSON GET with a hard timeout. Returns parsed body or throws. */
function jsonGet<T>(urlStr: string, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port || 80,
        path: u.pathname + u.search,
        method: "GET",
        headers: { Accept: "application/json" },
      },
      (res) => {
        let buf = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { buf += chunk; });
        res.on("end", () => {
          if (!res.statusCode || res.statusCode >= 400) {
            return reject(new Error(`HTTP ${res.statusCode}`));
          }
          try { resolve(JSON.parse(buf) as T); }
          catch (e) { reject(e as Error); }
        });
      },
    );
    req.setTimeout(timeoutMs, () => { req.destroy(new Error("timeout")); });
    req.on("error", reject);
    req.end();
  });
}

/** Probe Ollama's /api/tags. Returns model name list on success. */
async function probeOllama(endpoint: string): Promise<string[]> {
  const data = await jsonGet<{ models?: Array<{ name: string }> }>(
    `${endpoint.replace(/\/$/, "")}/api/tags`,
    PROBE_TIMEOUT_MS,
  );
  return (data.models ?? []).map((m) => m.name).filter(Boolean);
}

/** Try each candidate endpoint in order. First one that answers wins. */
export async function detectSpark(): Promise<SparkStatus> {
  const now = Date.now();
  for (const endpoint of candidateEndpoints()) {
    try {
      const models = await probeOllama(endpoint);
      return {
        available: true,
        endpoint,
        models,
        detectedAt: now,
      };
    } catch {
      // try the next candidate
    }
  }
  return {
    available: false,
    endpoint: null,
    models: [],
    error: "no Ollama-compatible endpoint responded",
    detectedAt: now,
  };
}

/**
 * Forward a chat completion to the detected endpoint. Streams the
 * response back as Ollama's native NDJSON so the client can render
 * tokens as they arrive.
 */
export function proxyChat(
  endpoint: string,
  body: Buffer,
  res: http.ServerResponse,
): void {
  const u = new URL(`${endpoint.replace(/\/$/, "")}/api/chat`);
  const upstream = http.request(
    {
      hostname: u.hostname,
      port: u.port || 80,
      path: u.pathname,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": body.length.toString(),
      },
    },
    (upRes) => {
      res.statusCode = upRes.statusCode ?? 502;
      res.setHeader(
        "Content-Type",
        upRes.headers["content-type"] ?? "application/x-ndjson",
      );
      res.setHeader("Cache-Control", "no-store");
      upRes.pipe(res);
    },
  );
  upstream.setTimeout(CHAT_TIMEOUT_MS, () => {
    upstream.destroy(new Error("upstream timeout"));
  });
  upstream.on("error", (err) => {
    console.error("[field-toolkit] AI proxy error:", err.message);
    if (!res.headersSent) {
      res.statusCode = 502;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: err.message }));
    } else {
      res.end();
    }
  });
  upstream.write(body);
  upstream.end();
}
