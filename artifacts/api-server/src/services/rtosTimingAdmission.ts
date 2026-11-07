import { createHash, createPublicKey, randomUUID, verify } from "node:crypto";
import type { PublicationPool, PublicationSql } from "./publicationSql.js";
import { z } from "zod/v4";
import { SubmitRtosTimingBody, type LandingTelemetryEvent } from "@workspace/api-zod";
import { canonicalPublicTelemetry, retainCommittedTimingObservation } from "./landingTelemetry.js";
import { publicationEnvironment } from "./landingTelemetryStore.js";

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const id = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
// Orval's date-time validator expects a Date, but HTTP JSON and the signed
// preimage contain an ISO string. Preserve its exact bytes; never coerce it.
export const timingSubmission = SubmitRtosTimingBody.extend({
  measurement: SubmitRtosTimingBody.shape.measurement.extend({
    observedAt: z.iso.datetime({ offset: true }),
  }).strict(),
}).strict();
export const timingApproval = z.object({
  schema: z.literal("gp.rtos.timing.approval.v1"),
  environment: z.enum(["sandbox", "platform"]),
  sourceId: id, ownerId: id, workspaceId: id, projectId: id,
  nodePublicKey: z.string().min(40).max(1024),
  binarySha256: hash, policySha256: hash,
  scope: z.enum(["hosted_posix", "target_native"]),
  deadlineMs: z.number().finite().gt(0).max(60000),
  issuedAt: z.iso.datetime({ offset: true }), expiresAt: z.iso.datetime({ offset: true }),
  sequence: z.number().int().positive().max(2147483647),
  enabled: z.boolean(), publicTimingApproved: z.literal(true),
}).strict();
export const signedTimingApproval = z.object({
  body: timingApproval, signature: z.string().regex(/^[A-Za-z0-9+/]{86}==$/),
}).strict();
export type SignedTimingApproval = z.infer<typeof signedTimingApproval>;
export class TimingAdmissionError extends Error {
  constructor(public readonly status: 400 | 403 | 409, message = "Timing admission rejected") { super(message); }
}
export const timingPreimage = (domain: "approval" | "measurement", body: unknown) =>
  Buffer.from(`gp.rtos.timing.${domain}.v1\n${canonicalPublicTelemetry(body)}`);
export const timingApprovalDigest = (approval: SignedTimingApproval) =>
  createHash("sha256").update(canonicalPublicTelemetry(approval)).digest("hex");
export function publicKeyId(pem: string) {
  if (!/^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END PUBLIC KEY-----\r?\n?$/.test(pem))
    throw new TimingAdmissionError(403);
  const key = createPublicKey(pem);
  if (key.asymmetricKeyType !== "ed25519") throw new TimingAdmissionError(403);
  return createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex");
}
export function validateTimingApproval(input: unknown, authorityPem: string, pinnedId: string, now = Date.now()) {
  const approval = signedTimingApproval.parse(input);
  const a = approval.body;
  if (!/^[a-f0-9]{64}$/.test(pinnedId) || publicKeyId(authorityPem) !== pinnedId ||
      publicKeyId(a.nodePublicKey) === pinnedId ||
      !verify(null, timingPreimage("approval", a), createPublicKey(authorityPem), Buffer.from(approval.signature, "base64")) ||
      Date.parse(a.issuedAt) > now || Date.parse(a.expiresAt) <= now ||
      Date.parse(a.expiresAt) - Date.parse(a.issuedAt) > 7 * 86400000)
    throw new TimingAdmissionError(403);
  return approval;
}
export function verifyTimingSubmission(input: unknown, approval: SignedTimingApproval, now = Date.now()) {
  const parsed = timingSubmission.safeParse(input);
  if (!parsed.success) throw new TimingAdmissionError(400);
  const { measurement: m, signature } = parsed.data, a = approval.body;
  if (!a.enabled || m.approvalSha256 !== timingApprovalDigest(approval) ||
      ["environment", "sourceId", "ownerId", "workspaceId", "projectId", "binarySha256", "policySha256", "scope", "deadlineMs"]
        .some(key => m[key as keyof typeof m] !== a[key as keyof typeof a]) ||
      Date.parse(m.observedAt) > now || now - Date.parse(m.observedAt) > 300000 ||
      Date.parse(m.observedAt) < Date.parse(a.issuedAt) ||
      Date.parse(a.expiresAt) <= now ||
      !verify(null, timingPreimage("measurement", m), createPublicKey(a.nodePublicKey), Buffer.from(signature, "base64")))
    throw new TimingAdmissionError(403);
  return parsed.data;
}
export function publicTimingEvent(input: z.infer<typeof timingSubmission>): LandingTelemetryEvent {
  const m = input.measurement;
  const decision = m.outcome === "timeout" ? "TIMEOUT" : m.outcome === "failed" ? "FAILED"
    : m.durationMs > m.deadlineMs ? "DEADLINE_MISSED" : "WITHIN_DECLARED_BUDGET";
  return {
    id: randomUUID(), occurredAt: m.observedAt, kind: "rtos",
    label: m.scope === "hosted_posix" ? "Signed hosted POSIX timing observed" : "Signed target-native timing observed",
    policy: `Approved timing publication; declared budget ${m.deadlineMs.toFixed(3)} ms`,
    decision: `${decision} · ${m.durationMs.toFixed(3)} ms`,
    receipt: "Pinned-source Ed25519 measurement retained",
    assurance: "Signature and source admission verified. Elapsed time is target-reported, not hardware-clock attestation, WCET or bare-metal qualification.",
  };
}
export const RTOS_TIMING_DDL = `
CREATE TABLE IF NOT EXISTS rtos_timing_sources (
 environment text NOT NULL, source_id text NOT NULL, authority_key_id text NOT NULL,
 authority_public_key text NOT NULL, approval jsonb NOT NULL,
 PRIMARY KEY(environment,source_id));
CREATE TABLE IF NOT EXISTS rtos_timing_receipts (
 environment text NOT NULL, source_id text NOT NULL, run_id uuid NOT NULL,
 receipt jsonb NOT NULL, received_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(environment,source_id,run_id));`;
export async function initializeRtosTimingSchema(pool: PublicationSql) {
  await pool.query(RTOS_TIMING_DDL);
}
// Local database-operator operation, not a public enrollment API. The authority
// fingerprint is pinned out of band; the node cannot authorize its own source.
export async function installTimingApproval(pool: PublicationSql, input: unknown, authorityPem: string, pinnedId: string) {
  const approval = validateTimingApproval(input, authorityPem, pinnedId);
  const a = approval.body;
  if (a.environment !== publicationEnvironment()) throw new TimingAdmissionError(403);
  const result = await pool.query(`INSERT INTO rtos_timing_sources
    (environment,source_id,authority_key_id,authority_public_key,approval) VALUES($1,$2,$3,$4,$5::jsonb)
    ON CONFLICT(environment,source_id) DO UPDATE SET approval=EXCLUDED.approval
    WHERE rtos_timing_sources.authority_key_id=EXCLUDED.authority_key_id
      AND (rtos_timing_sources.approval->'body'->>'sequence')::integer < $6
      AND rtos_timing_sources.approval->'body'->>'ownerId'=$7
      AND rtos_timing_sources.approval->'body'->>'workspaceId'=$8
      AND rtos_timing_sources.approval->'body'->>'projectId'=$9
    RETURNING source_id`, [a.environment, a.sourceId, pinnedId, authorityPem,
    JSON.stringify(approval), a.sequence, a.ownerId, a.workspaceId, a.projectId]);
  if (result.rowCount !== 1) throw new TimingAdmissionError(409);
}
export async function admitRtosTiming(pool: PublicationPool, input: unknown) {
  const parsed = timingSubmission.safeParse(input);
  if (!parsed.success) throw new TimingAdmissionError(400);
  const m = parsed.data.measurement;
  if (m.environment !== publicationEnvironment()) throw new TimingAdmissionError(403);
  const client = await pool.connect();
  let committed = false;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout='1500ms'");
    await client.query("SET LOCAL lock_timeout='1000ms'");
    const source = await client.query(`SELECT approval,authority_key_id,authority_public_key
      FROM rtos_timing_sources WHERE environment=$1 AND source_id=$2 FOR UPDATE`,
    [m.environment, m.sourceId]);
    const row = source.rows[0];
    if (!row) throw new TimingAdmissionError(403);
    const approval = validateTimingApproval(row.approval, row.authority_public_key, row.authority_key_id);
    const submission = verifyTimingSubmission(parsed.data, approval);
    const receipt = await client.query(`INSERT INTO rtos_timing_receipts(environment,source_id,run_id,receipt)
      VALUES($1,$2,$3,$4::jsonb) ON CONFLICT DO NOTHING RETURNING run_id`,
    [m.environment, m.sourceId, m.runId, JSON.stringify({
      submission, approval, authorityPublicKey: row.authority_public_key, authorityKeyId: row.authority_key_id,
    })]);
    if (receipt.rowCount !== 1) throw new TimingAdmissionError(409);
    const event = publicTimingEvent(submission);
    await client.query(`INSERT INTO public_landing_observations(environment,id,occurred_at,event)
      VALUES($1,$2,$3,$4::jsonb)`, [m.environment, event.id, event.occurredAt, JSON.stringify(event)]);
    await client.query("COMMIT");
    committed = true;
    retainCommittedTimingObservation(event);
  } finally {
    if (!committed) await client.query("ROLLBACK").catch(() => {});
    client.release();
  }
}
