import { randomUUID } from "node:crypto";
import type { CybersecurityResponseInput, CybersecurityResponseRecord, CybersecurityResponseTransition,
  LandingTelemetryEvent, PublicCybersecurityResponse } from "@workspace/api-zod";
import type { PublicationPool, PublicationSql } from "./publicationSql.js";

export const RESPONSE_ASSURANCE = "Independently attested response metadata; evidence bytes are not publicly verified. Not execution authority, attack attribution, or incident closure.";
export class ResponseEvidenceError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
// Also represented in the managed Drizzle schema. This publication subsystem
// initializes alongside the existing public observation store, not tenant ledgers.
export const CYBER_RESPONSE_DDL = `
CREATE TABLE IF NOT EXISTS cybersecurity_response_records (
 environment text NOT NULL, id uuid NOT NULL, observation_id uuid NOT NULL,
 owner_email text NOT NULL, reviewer_email text NOT NULL, record jsonb NOT NULL,
 PRIMARY KEY(environment,id), UNIQUE(environment,observation_id),
 CHECK(owner_email <> reviewer_email));
CREATE TABLE IF NOT EXISTS public_cybersecurity_responses (
 environment text NOT NULL, observation_id uuid NOT NULL, metadata jsonb NOT NULL,
 PRIMARY KEY(environment,observation_id));`;

function fail(status: number, message: string): never { throw new ResponseEvidenceError(status, message); }
function instant(value: string | undefined) {
  // Reject ambiguous local times and permissively normalized dates.
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
    !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) fail(400, "Canonical UTC timestamp required");
  return Date.parse(value);
}

export function transitionResponse(record: CybersecurityResponseRecord, actor: string,
  input: CybersecurityResponseTransition, now = new Date()): CybersecurityResponseRecord {
  if (actor !== record.ownerEmail && actor !== record.reviewerEmail) fail(404, "Response not found");
  const r = { ...record };
  const t = now.getTime();
  const reviewer = actor === r.reviewerEmail;
  if (input.action === "revoke") {
    if (r.state === "revoked") fail(409, "Already revoked");
    r.state = "revoked";
    delete r.mitigationAt;
    return r;
  }
  if (r.state === "revoked" || r.state === "rejected") fail(409, "Response is terminal");
  if (input.action === "approve_action" || input.action === "reject") {
    if (!reviewer) fail(403, "Nominated independent reviewer required");
    if (input.attestation !== true) fail(400, "Explicit human review attestation required");
    if (input.action === "approve_action") {
      if (r.state !== "unverified") fail(409, "Action already reviewed");
      r.approvedAt = now.toISOString();
      r.state = "action_approved";
    } else {
      if (!["unverified", "evidence_pending_review"].includes(r.state)) fail(409, "No pending review");
      r.reviewedAt = now.toISOString();
      r.state = "rejected";
    }
    return r;
  }
  if (input.action === "record_evidence") {
    if (reviewer) fail(403, "Only the response owner can record performed actions");
    if (r.state !== "action_approved") fail(409, "Action approval required");
    const performed = instant(input.actionAt);
    const until = instant(input.validUntil);
    if (performed < instant(r.approvedAt) || performed > t || until <= t || until > t + 86_400_000 ||
      !input.evidenceId || !input.evidenceSha256) fail(400, "Actual action time, evidence reference and freshness window required");
    r.actionAt = input.actionAt;
    r.evidenceId = input.evidenceId;
    r.evidenceSha256 = input.evidenceSha256;
    r.validUntil = input.validUntil;
    r.evidenceRecordedAt = now.toISOString();
    r.state = "evidence_pending_review";
    return r;
  }
  if (!reviewer) fail(403, "Nominated independent reviewer required");
  if (r.state !== "evidence_pending_review") fail(409, "Recorded action evidence required");
  if (input.attestation !== true || !r.evidenceId || !r.evidenceSha256 ||
    instant(r.evidenceRecordedAt) > t || instant(r.validUntil) <= t) fail(400, "Fresh evidence and explicit independent review required");
  if (input.action === "verify_mitigated") {
    const mitigated = instant(input.mitigationAt);
    if (mitigated < instant(r.actionAt) || mitigated > t) fail(400, "Mitigation time must follow the action and not be in the future");
    r.mitigationAt = input.mitigationAt;
    r.state = "verified_mitigated";
  } else if (input.action === "verify_not_mitigated") {
    r.state = "verified_not_mitigated";
  } else fail(400, "Unknown transition");
  r.reviewedAt = now.toISOString();
  return r;
}

/** Reconstruct every field explicitly: never spread private records into public output. */
export function publicResponse(r: CybersecurityResponseRecord): PublicCybersecurityResponse {
  const metadata: PublicCybersecurityResponse = {
    id: r.id, action: r.action, state: r.state, proposedAt: r.proposedAt, assurance: RESPONSE_ASSURANCE,
  };
  for (const key of ["approvedAt", "actionAt", "evidenceId", "evidenceRecordedAt", "reviewedAt", "validUntil"] as const)
    if (r[key]) metadata[key] = r[key];
  if (r.state === "verified_mitigated" && r.mitigationAt) metadata.mitigationAt = r.mitigationAt;
  return metadata;
}

/** Fail closed even for inconsistent publication rows. Never infer success from HTTP. */
export function currentPublicResponse(r: PublicCybersecurityResponse, now: Date): PublicCybersecurityResponse {
  const result = publicResponse(r as CybersecurityResponseRecord);
  if (["verified_mitigated", "verified_not_mitigated", "evidence_pending_review"].includes(r.state)) {
    const expiry = Date.parse(r.validUntil ?? "");
    const action = Date.parse(r.actionAt ?? "");
    const approved = Date.parse(r.approvedAt ?? "");
    const evidence = Date.parse(r.evidenceRecordedAt ?? "");
    const review = Date.parse(r.reviewedAt ?? "");
    if (!r.evidenceId || !Number.isFinite(expiry) || !Number.isFinite(action) ||
      !Number.isFinite(approved) || !Number.isFinite(evidence) ||
      action < approved || evidence < action || evidence > now.getTime() ||
      (r.state.startsWith("verified_") && (!Number.isFinite(review) || review < evidence || review > now.getTime())) ||
      (r.state === "verified_mitigated" && (!Number.isFinite(Date.parse(r.mitigationAt ?? "")) ||
        Date.parse(r.mitigationAt!) < action || Date.parse(r.mitigationAt!) > review))) result.state = "unverified";
    else if (expiry <= now.getTime()) result.state = "stale";
  }
  if (result.state !== "verified_mitigated") delete result.mitigationAt;
  return result;
}

export class CybersecurityResponses {
  constructor(private pool: PublicationSql & PublicationPool, private environment: string) {}
  async list(actor: string): Promise<CybersecurityResponseRecord[]> {
    const { rows } = await this.pool.query<{ record: CybersecurityResponseRecord }>({
      text: `SELECT record FROM cybersecurity_response_records
        WHERE environment=$1 AND (owner_email=$2 OR reviewer_email=$2) ORDER BY record->>'proposedAt' DESC LIMIT 100`,
      values: [this.environment, actor], query_timeout: 1000,
    });
    return rows.map(row => ({ ...row.record, state: currentPublicResponse(publicResponse(row.record), new Date()).state }));
  }
  private async transaction<T>(work: (client: PublicationSql) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL statement_timeout='1500ms'");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (e) { await client.query("ROLLBACK"); throw e; }
    finally { client.release(); }
  }
  async create(actor: string, input: CybersecurityResponseInput): Promise<CybersecurityResponseRecord> {
    const reviewer = input.reviewerEmail.trim().toLowerCase();
    if (actor === reviewer || input.publishApprovedMetadata !== true) fail(400, "Distinct reviewer and publication consent required");
    return this.transaction(async client => {
      const found = await client.query({ text: `SELECT id FROM public_landing_observations
        WHERE environment=$1 AND id=$2 AND event->>'kind'='cybersecurity'
        AND occurred_at BETWEEN now()-interval '15 minutes' AND now()`,
        values: [this.environment, input.observationId] });
      if (!found.rows.length) fail(404, "Observation not found");
      const r: CybersecurityResponseRecord = { id: randomUUID(), observationId: input.observationId,
        ownerEmail: actor, reviewerEmail: reviewer, action: input.action,
        state: "unverified", proposedAt: new Date().toISOString(), assurance: RESPONSE_ASSURANCE };
      const inserted = await client.query({ text: `INSERT INTO cybersecurity_response_records
        (environment,id,observation_id,owner_email,reviewer_email,record) VALUES($1,$2,$3,$4,$5,$6::jsonb)
        ON CONFLICT(environment,observation_id) DO NOTHING RETURNING id`,
        values: [this.environment, r.id, r.observationId, actor, reviewer, JSON.stringify(r)] });
      if (!inserted.rows.length) fail(409, "Response already linked");
      return r;
    });
  }
  async transition(actor: string, id: string, input: CybersecurityResponseTransition): Promise<CybersecurityResponseRecord> {
    return this.transaction(async client => {
      const { rows } = await client.query<{ record: CybersecurityResponseRecord }>({
        text: `SELECT record FROM cybersecurity_response_records WHERE environment=$1 AND id=$2
          AND (owner_email=$3 OR reviewer_email=$3) FOR UPDATE`, values: [this.environment, id, actor] });
      if (!rows.length) fail(404, "Response not found");
      const r = transitionResponse(rows[0].record, actor, input);
      await client.query({ text: `UPDATE cybersecurity_response_records SET record=$3::jsonb
        WHERE environment=$1 AND id=$2`, values: [this.environment, id, JSON.stringify(r)] });
      // Both actors approved publication of the bounded fields at action approval.
      // Pending/rejected initial proposals disclose nothing to public readers.
      if (r.approvedAt) await client.query({ text: `INSERT INTO public_cybersecurity_responses
        (environment,observation_id,metadata) VALUES($1,$2,$3::jsonb)
        ON CONFLICT(environment,observation_id) DO UPDATE SET metadata=excluded.metadata`,
        values: [this.environment, r.observationId, JSON.stringify(publicResponse(r))] });
      return r;
    });
  }
}

/** Publication table only. No owner identities, digest, ledger or network queries. */
export async function attachPublicResponses(pool: PublicationSql, environment: string,
  events: LandingTelemetryEvent[], now: Date): Promise<LandingTelemetryEvent[]> {
  const ids = events.filter(e => e.kind === "cybersecurity").map(e => e.id);
  if (!ids.length) return events.map(({ response: _ignored, ...event }) => event);
  const { rows } = await pool.query<{ observation_id: string; metadata: PublicCybersecurityResponse }>({
    text: `SELECT observation_id,metadata FROM public_cybersecurity_responses
      WHERE environment=$1 AND observation_id=ANY($2::uuid[])`, values: [environment, ids], query_timeout: 700 });
  const byId = new Map(rows.map(row => [row.observation_id, currentPublicResponse(row.metadata, now)]));
  return events.map(event => {
    // Ignore embedded response data: only the separately approved projection is trusted.
    const { response: _ignored, ...observation } = event;
    const response = byId.get(event.id);
    return event.kind === "cybersecurity" && response ? { ...observation, response } : observation;
  });
}
