import { createHash, createPublicKey, verify } from "node:crypto";
import { z } from "zod";

const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const instant = z.iso.datetime({ offset: true });
const identity = z.object({ subject: identifier, email: z.email().max(254).toLowerCase() }).strict();
export const genesis = "0".repeat(64);
export const authoritySchema = z.object({
  host: z.string().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/),
  workspace: identifier,
  deploymentId: z.uuid(),
  suspended: z.boolean(),
  owner: identity,
  hub: z.object({
    id: identifier, keyId: identifier, publicKey: z.string().max(256), expiresAt: instant,
    approvedDigests: z.array(digest).max(500),
  }).strict().nullable(),
  support: z.object({ identity, ticket: identifier, startsAt: instant, expiresAt: instant }).strict().nullable(),
  checkpoint: z.object({ count: z.number().int().min(0).max(500), head: digest }).strict(),
}).strict().superRefine((a, ctx) => {
  if ((a.checkpoint.count === 0) !== (a.checkpoint.head === genesis)) {
    ctx.addIssue({ code: "custom", path: ["checkpoint"], message: "Invalid evidence checkpoint" });
  }
  if (a.hub) {
    try {
      if (!/^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END PUBLIC KEY-----\r?\n?$/.test(a.hub.publicKey) ||
          createPublicKey(a.hub.publicKey).asymmetricKeyType !== "ed25519") throw new Error();
    } catch {
      ctx.addIssue({ code: "custom", path: ["hub", "publicKey"], message: "Expected Ed25519 public key" });
    }
  }
  if (a.support) {
    const duration = Date.parse(a.support.expiresAt) - Date.parse(a.support.startsAt);
    if (duration <= 0 || duration > 15 * 60_000 || a.support.identity.subject === a.owner.subject) {
      ctx.addIssue({ code: "custom", path: ["support"], message: "Support requires a separate identity and a lease of at most 15 minutes" });
    }
  }
});

export const submissionSchema = z.object({
  id: identifier, workspace: identifier, hubId: identifier, keyId: identifier,
  kind: z.enum(["installation-observation", "governance-observation"]),
  outcome: z.enum(["reported", "incomplete"]),
  observedAt: instant,
  signature: z.string().regex(/^[A-Za-z0-9_-]{86}$/),
}).strict();

export type Authority = z.infer<typeof authoritySchema>;
export type Identity = z.infer<typeof identity>;
export type Submission = z.infer<typeof submissionSchema>;
export type Projection = Pick<Submission, "id" | "hubId" | "kind" | "outcome" | "observedAt"> & {
  digest: string;
  receivedAt: string;
};

export const sha256 = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");

export function evidenceBytes(deploymentId: string, body: Omit<Submission, "signature">) {
  return JSON.stringify(["gp.white-label-pilot.evidence.v1", deploymentId, body.workspace,
    body.hubId, body.keyId, body.id, body.kind, body.outcome, body.observedAt]);
}

export function checkSubmission(a: Authority, body: Submission, now: number): Projection | null {
  const hub = a.hub;
  const age = now - Date.parse(body.observedAt);
  if (a.suspended || !hub || Date.parse(hub.expiresAt) <= now || age < -30_000 || age > 300_000 ||
      body.workspace !== a.workspace || body.hubId !== hub.id || body.keyId !== hub.keyId) return null;
  const bytes = evidenceBytes(a.deploymentId, body);
  const digest = sha256(bytes);
  if (!hub.approvedDigests.includes(digest)) return null;
  const signature = Buffer.from(body.signature, "base64url");
  if (signature.toString("base64url") !== body.signature || !verify(null, Buffer.from(bytes), hub.publicKey, signature)) return null;
  return { id: body.id, hubId: body.hubId, kind: body.kind, outcome: body.outcome,
    observedAt: body.observedAt, digest, receivedAt: new Date(now).toISOString() };
}

export function sameIdentity(expected: Identity, actual: Identity) {
  return expected.subject === actual.subject && expected.email === actual.email;
}

export function evidenceHead(records: Projection[], count: number) {
  return records.slice(0, count).reduce((head, row) => sha256(JSON.stringify([
    head, row.id, row.hubId, row.kind, row.outcome, row.observedAt, row.receivedAt, row.digest,
  ])), genesis);
}
