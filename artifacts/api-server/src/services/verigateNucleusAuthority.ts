/**
 * Receiver-authenticated, challenge-bound, metadata-only authority read protocol.
 * No field envelope can assert its own canonical approval/admission/result.
 */
import { randomUUID, type KeyObject } from "node:crypto";
import { z } from "zod";
import { approvalSchema, hash, jobSchema } from "./pcmRoundTripContract.js";
import {
  parseBounded, signBody, verifyBody, type EvidenceReader, type Signer,
} from "./verigateNucleusContract.js";
import type { CanonicalExpected } from "./verigateNucleusLocalCanonical.js";
import type { ReceiverTrust } from "./verigateNucleusExchange.js";

const label = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,159}$/);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const signature = z.string().regex(/^[A-Za-z0-9+/]{86}==$/);
export const authorityQuerySchema = z.object({
  body: z.object({
    schema: z.literal("gp.verigate.nc2-host.authority-query.v1"),
    workspace: label, source: label, receiver: label, keyId: label,
    jobId: z.string().uuid(), nonce: z.string().uuid(), issuedAt: z.number().int().nonnegative(),
  }).strict(), signature,
}).strict();
const expectedSchema = z.object({
  job: jobSchema, approval: approvalSchema, admissionDigest: digest, receiptDigest: digest,
  canonical: z.object({
    approvalRowId: z.number().int().positive(), resultRowId: z.number().int().positive(),
    resultMac: digest, approvalReference: z.string().min(1).max(200),
    resultReference: z.string().min(1).max(200),
  }).strict(),
}).strict();
export const authorityReplySchema = z.object({
  body: z.object({
    schema: z.literal("gp.verigate.nc2-host.authority-reply.v1"),
    authority: label, keyId: label, queryDigest: digest,
    issuedAt: z.number().int().nonnegative(), expiresAt: z.number().int().positive(),
    expected: expectedSchema,
    productionReady: z.literal(false),
  }).strict(), signature,
}).strict();
export type AuthorityReply = z.infer<typeof authorityReplySchema>;
export type AuthorityTrust = { authority: string; keyId: string; publicKey: KeyObject };
type Scope = { workspace: string; source: string; fieldPublicKey: KeyObject };
const sameKey = (a: KeyObject, b: KeyObject) =>
  a.export({ format: "der", type: "spki" }).equals(b.export({ format: "der", type: "spki" }));

export function createNucleusAuthority(
  scope: Scope, receiver: ReceiverTrust,
  authority: AuthorityTrust, signer: Signer,
  readCanonical: (workspace: string, source: string, id: string) => Promise<CanonicalExpected | null>,
) {
  if (signer.id !== authority.keyId || sameKey(receiver.publicKey, authority.publicKey) ||
      sameKey(scope.fieldPublicKey, authority.publicKey) || sameKey(scope.fieldPublicKey, receiver.publicKey))
    throw Error("separate_authority_credential_required");
  return async (value: unknown, now = Date.now()): Promise<AuthorityReply> => {
    const query = parseBounded(value, authorityQuerySchema), q = query.body;
    if (q.workspace !== scope.workspace || q.source !== scope.source ||
        q.receiver !== receiver.receiver || q.keyId !== receiver.keyId ||
        q.issuedAt > now || now - q.issuedAt > 30_000)
      throw Error("authority_query_not_admitted");
    verifyBody(q, query.signature, receiver.publicKey);
    const expected = await readCanonical(q.workspace, q.source, q.jobId);
    if (!expected || expected.job.id !== q.jobId) throw Error("canonical_evidence_unavailable");
    const body = authorityReplySchema.shape.body.parse({
      schema: "gp.verigate.nc2-host.authority-reply.v1",
      authority: authority.authority, keyId: signer.id, queryDigest: hash(query),
      issuedAt: now, expiresAt: now + 30_000, expected, productionReady: false,
    });
    const reply = authorityReplySchema.parse({ body, signature: signBody(body, signer.key) });
    verifyBody(body, reply.signature, authority.publicKey);
    return reply;
  };
}

export function createAuthenticatedNucleusReader(
  scope: Scope, receiver: ReceiverTrust, signer: Signer,
  authority: AuthorityTrust,
  readRemote: (query: z.infer<typeof authorityQuerySchema>, signal: AbortSignal) => Promise<unknown>,
  now: () => number = Date.now,
): EvidenceReader {
  if (receiver.keyId !== signer.id || sameKey(receiver.publicKey, authority.publicKey) ||
      sameKey(scope.fieldPublicKey, authority.publicKey) || sameKey(scope.fieldPublicKey, receiver.publicKey))
    throw Error("separate_authority_credential_required");
  return async (workspace, source, id) => {
    if (workspace !== scope.workspace || source !== scope.source) return null;
    const requestedAt = now();
    const body = authorityQuerySchema.shape.body.parse({
      schema: "gp.verigate.nc2-host.authority-query.v1", workspace, source,
      receiver: receiver.receiver, keyId: signer.id, jobId: id, nonce: randomUUID(), issuedAt: requestedAt,
    });
    const query = authorityQuerySchema.parse({ body, signature: signBody(body, signer.key) });
    verifyBody(body, query.signature, receiver.publicKey);
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const value = await Promise.race([
        readRemote(query, controller.signal),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => { controller.abort(); reject(Error("authority_read_deadline")); }, 5_000);
        }),
      ]);
      const reply = parseBounded(value, authorityReplySchema), b = reply.body;
      const checkedAt = now();
      if (b.authority !== authority.authority || b.keyId !== authority.keyId ||
          b.queryDigest !== hash(query) || b.expected.job.id !== id ||
          b.issuedAt < requestedAt || b.issuedAt > checkedAt ||
          b.expiresAt !== b.issuedAt + 30_000 || b.expiresAt <= checkedAt ||
          b.expected.canonical.approvalReference !== b.expected.approval.reference ||
          b.expected.canonical.resultReference !== `pcm-host:${id}:evidence` ||
          b.expected.approval.jobDigest !== hash(b.expected.job))
        throw Error("authority_reply_binding_mismatch");
      verifyBody(b, reply.signature, authority.publicKey);
      return b.expected;
    } finally { if (timer) clearTimeout(timer); }
  };
}
