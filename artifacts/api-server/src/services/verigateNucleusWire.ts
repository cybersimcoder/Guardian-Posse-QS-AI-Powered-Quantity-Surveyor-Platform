/** Signed, owner-scoped RPC. No cookies, bearer fallback, redirects or raw logs. */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { canonical, hash } from "./pcmRoundTripContract.js";
import { signBody, verifyBody, type Signer } from "./verigateNucleusContract.js";
import { NucleusEnrollment, trustLabel, httpsEndpoint, type Purpose } from "./verigateNucleusEnrollment.js";

const requestBody = z.object({
  schema: z.literal("gp.verigate.nc2-host.rpc.v1"),
  owner: trustLabel, workspace: trustLabel, source: trustLabel, keyId: trustLabel,
  audience: httpsEndpoint, issuedAt: z.number().int().nonnegative(), nonce: z.string().uuid(),
  operation: z.enum(["expected", "accept", "readback"]), payload: z.unknown(),
}).strict();
const signature = z.string().regex(/^[A-Za-z0-9+/]{86}==$/);
export const rpcRequestSchema = z.object({ body: requestBody, signature }).strict();
const responseBody = z.object({
  schema: z.literal("gp.verigate.nc2-host.rpc-response.v1"),
  requestDigest: z.string().regex(/^[a-f0-9]{64}$/), keyId: trustLabel,
  issuedAt: z.number().int().nonnegative(), result: z.unknown(),
}).strict();
const responseSchema = z.object({ body: responseBody, signature }).strict();
export const MAX_WIRE_BYTES = 32_768;

/** Canonical-only wire rejects duplicate keys rather than silently discarding them. */
export function decodeWire(bytes: Buffer): unknown {
  if (bytes.length > MAX_WIRE_BYTES) throw Error("wire_size_limit");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const value: unknown = JSON.parse(text);
  if (canonical(value) !== text) throw Error("noncanonical_or_duplicate_json");
  return value;
}
export function encodeWire(value: unknown): Buffer {
  const bytes = Buffer.from(canonical(value));
  if (bytes.length > MAX_WIRE_BYTES) throw Error("wire_size_limit");
  return bytes;
}
export async function readWire(stream: AsyncIterable<Uint8Array>) {
  const parts: Buffer[] = []; let total = 0;
  for await (const part of stream) {
    total += part.byteLength;
    if (total > MAX_WIRE_BYTES) throw Error("wire_size_limit");
    parts.push(Buffer.from(part));
  }
  return decodeWire(Buffer.concat(parts));
}
export function createRpcEndpoint(options: {
  enrollment: NucleusEnrollment; role: "receiver" | "authority"; signer: Signer;
  handle: (operation: "expected" | "accept" | "readback", payload: unknown) => Promise<unknown>;
}) {
  const { enrollment: trust, role, signer } = options;
  trust.assertSigner(role, signer);
  const endpoint = role === "receiver" ? trust.body.receiverEndpoint : trust.body.authorityEndpoint;
  return async (value: unknown, now = Date.now()) => {
    const request = rpcRequestSchema.parse(value), b = request.body;
    trust.assertScope(b.owner, b.workspace, b.source);
    if (b.audience !== endpoint || !Number.isSafeInteger(now) || b.issuedAt > now ||
        now - b.issuedAt > 30_000) throw Error("rpc_audience_or_freshness");
    if ((role === "authority") !== (b.operation === "expected")) throw Error("rpc_operation_denied");
    const callers: Purpose[] = role === "receiver" ? ["source"] : ["receiver", "source"];
    const purpose = callers.find(p => trust.body.keys.some(k => k.id === b.keyId && k.purpose === p));
    if (!purpose) throw Error("rpc_caller_not_authorized");
    verifyBody(b, request.signature, trust.key(purpose, b.keyId, b.issuedAt));
    // Expired/retired keys cannot authorize a fresh RPC, even if its timestamp is recent.
    trust.key(purpose, b.keyId, now);
    const result = await options.handle(b.operation, b.payload);
    const issuedAt = Date.now();
    trust.assertSigner(role, signer, issuedAt);
    const body = responseBody.parse({
      schema: "gp.verigate.nc2-host.rpc-response.v1", requestDigest: hash(request),
      keyId: signer.id, issuedAt, result,
    });
    return responseSchema.parse({ body, signature: signBody(body, signer.key) });
  };
}
export function createRpcClient(options: {
  enrollment: NucleusEnrollment; caller: "source" | "receiver"; signer: Signer;
  role: "receiver" | "authority";
  fetch?: typeof fetch;
}) {
  const { enrollment: trust, signer, caller, role } = options;
  const endpoint = role === "receiver" ? trust.body.receiverEndpoint : trust.body.authorityEndpoint;
  const requestFetch = options.fetch ?? fetch;
  return async (operation: "expected" | "accept" | "readback", payload: unknown, signal?: AbortSignal) => {
    trust.assertSigner(caller, signer);
    const body = requestBody.parse({
      schema: "gp.verigate.nc2-host.rpc.v1", owner: trust.body.owner,
      workspace: trust.body.workspace, source: trust.body.source, keyId: signer.id,
      audience: endpoint, issuedAt: Date.now(), nonce: randomUUID(), operation, payload,
    });
    const request = { body, signature: signBody(body, signer.key) };
    const timeout = AbortSignal.timeout(5000);
    const bounded = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const response = await requestFetch(endpoint, {
      method: "POST", redirect: "error", credentials: "omit", cache: "no-store",
      headers: { "content-type": "application/json" }, body: encodeWire(request).toString("utf8"),
      signal: bounded,
    });
    if (response.status !== 200 || !/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? "") ||
        !response.body) throw Error("rpc_response_not_json_success");
    const reader = response.body.getReader();
    const parts: Buffer[] = []; let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_WIRE_BYTES) throw Error("wire_size_limit");
        parts.push(Buffer.from(value));
      }
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    const reply = responseSchema.parse(decodeWire(Buffer.concat(parts)));
    if (reply.body.requestDigest !== hash(request) || reply.body.issuedAt < body.issuedAt ||
        reply.body.issuedAt > Date.now() || Date.now() - reply.body.issuedAt > 30_000)
      throw Error("rpc_response_binding");
    verifyBody(reply.body, reply.signature, trust.key(role, reply.body.keyId, reply.body.issuedAt));
    return reply.body.result;
  };
}
