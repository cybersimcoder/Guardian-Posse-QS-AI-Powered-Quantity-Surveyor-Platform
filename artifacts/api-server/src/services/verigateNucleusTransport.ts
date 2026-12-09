/**
 * Narrow JSON transport. Loopback HTTP or verified HTTPS only, no redirects,
 * cookies, proxy credentials, caller-selected routes or unrestricted URLs.
 */
import { parseStrictJson } from "./localAcceptanceRequest.js";
import type { DeliveryEnvelope } from "./verigateNucleusContract.js";
import type { RetainedAcceptance } from "./verigateNucleusExchange.js";
import type { authorityQuerySchema } from "./verigateNucleusAuthority.js";
import type { z } from "zod";
export const PEER_PATHS = {
  authority: "/v1/nucleus/expected", accept: "/v1/nucleus/accept", readback: "/v1/nucleus/readback",
} as const;
type PeerPath = typeof PEER_PATHS[keyof typeof PEER_PATHS];

export function peerOrigin(value: string): string {
  const u = new URL(value);
  const local = u.protocol === "http:" && ["127.0.0.1", "[::1]"].includes(u.hostname);
  if ((!local && u.protocol !== "https:") || u.username || u.password ||
      u.pathname !== "/" || u.search || u.hash)
    throw Error("exact_https_or_loopback_origin_required");
  return u.origin;
}
export function createNucleusJsonTransport(origin: string, request: typeof fetch = fetch) {
  const base = peerOrigin(origin);
  return async (path: PeerPath, value: unknown, signal: AbortSignal): Promise<unknown> => {
    if (!Object.values(PEER_PATHS).includes(path)) throw Error("peer_route_not_allowed");
    const body = JSON.stringify(value);
    if (Buffer.byteLength(body) > 32_768) throw Error("peer_request_size_limit");
    const response = await request(base + path, {
      method: "POST", redirect: "error", credentials: "omit", signal,
      headers: { "content-type": "application/json", accept: "application/json" }, body,
    });
    if (response.status !== 200 || response.redirected ||
        !/^application\/json(?:\s*;|$)/i.test(response.headers.get("content-type") ?? ""))
      throw Error("peer_reply_not_json_success");
    if (response.headers.has("content-length") &&
        (!/^\d+$/.test(response.headers.get("content-length")!) ||
         Number(response.headers.get("content-length")) > 32_768))
      throw Error("peer_reply_size_limit");
    if (!response.body) throw Error("peer_reply_body_required");
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = []; let bytes = 0;
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > 32_768) throw Error("peer_reply_size_limit");
        chunks.push(chunk.value);
      }
    } finally { await reader.cancel(); reader.releaseLock(); }
    return parseStrictJson(Buffer.concat(chunks).toString("utf8"), 32_768);
  };
}
export function nucleusPeerClients(origin: string, request: typeof fetch = fetch) {
  const post = createNucleusJsonTransport(origin, request);
  return {
    authority: (query: z.infer<typeof authorityQuerySchema>, signal: AbortSignal) =>
      post(PEER_PATHS.authority, query, signal),
    accept: (envelope: DeliveryEnvelope, signal: AbortSignal) =>
      post(PEER_PATHS.accept, envelope, signal),
    readback: async (envelope: DeliveryEnvelope, signal: AbortSignal): Promise<RetainedAcceptance | null> => {
      const result = await post(PEER_PATHS.readback, envelope, signal);
      // Cryptographic/schema validation remains in the outbox; a raw JSON object is not acceptance.
      if (result === null) return null;
      if (!result || typeof result !== "object" || Array.isArray(result) ||
          Object.keys(result).sort().join(",") !== "ack,envelope") throw Error("invalid_peer_readback");
      return result as RetainedAcceptance;
    },
  };
}
