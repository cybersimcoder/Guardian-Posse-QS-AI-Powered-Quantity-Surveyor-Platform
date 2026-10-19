import { randomUUID } from "node:crypto";
import type {
  ObserverBindingRequestInput, ObserverBindingReviewInput,
  ObserverBindingRequest, ObserverBindingRequestList,
} from "@workspace/api-zod";
import {
  ObserverError, observerCanonical, observerHash, observerTransaction,
  type ObserverPool, type ObserverClient,
} from "./governanceObserver.js";

export const HUMAN_REVIEW_POLICY = "gp-observer-human-review-v1" as const;
export const LOCAL_POSSESSION_POLICY = "gp-observer-local-possession-v1" as const;
export const LOCAL_POSSESSION_TERMS = "Authorize up to three manually requested Ed25519 challenges, each at most 15 minutes within this scope, using the existing Pi1 key ONLY over GP-OBSERVER-KEY-POSSESSION-V1 domain-separated metadata. Public key/signature metadata may return to this GP review; no private keys, raw receipts or trust bundles leave local custody. No key rotation, historical ownership, production observation authority, capture, remote execution or Zo access is granted.";
const SUBJECT = /^clerk:[A-Za-z0-9_-]{1,128}$/;
const QUALIFICATION_GATES = [
  "source-key-use-protocol-not-approved",
  "independent-local-device-witness-not-verified",
  "custody-policy-bytes-and-retention-not-verified",
  "trusted-time-and-signed-activation-authority-not-established",
  "capture-and-external-disclosure-not-authorized",
];
/** Isolated/offline schema fixtures only; managed schema lives in lib/db. */
export const bindingRequestDdl = [
  `CREATE TABLE IF NOT EXISTS observer_binding_requests (
    id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, reviewer_id TEXT NOT NULL,
    canonical_scope TEXT NOT NULL, scope_digest TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
    review_decision TEXT,
    reviewed_at TIMESTAMPTZ, withdrawn_at TIMESTAMPTZ, owner_attested_at TIMESTAMPTZ,
    CONSTRAINT observer_binding_requests_distinct_actors CHECK(owner_id<>reviewer_id),
    CONSTRAINT observer_binding_requests_valid_window CHECK(expires_at>created_at),
    CONSTRAINT observer_binding_requests_valid_decision CHECK(review_decision IN ('APPROVE','REJECT')),
    CONSTRAINT observer_binding_requests_review_timestamp CHECK((review_decision IS NULL)=(reviewed_at IS NULL))
  )`,
  `CREATE INDEX IF NOT EXISTS observer_binding_requests_owner ON observer_binding_requests(owner_id,created_at)`,
  `CREATE INDEX IF NOT EXISTS observer_binding_requests_reviewer ON observer_binding_requests(reviewer_id,created_at)`,
  `CREATE TABLE IF NOT EXISTS observer_binding_review_events (
    id TEXT PRIMARY KEY, request_id TEXT NOT NULL REFERENCES observer_binding_requests(id),
    actor_id TEXT NOT NULL, action TEXT NOT NULL,
    scope_digest TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT observer_binding_review_events_valid_action CHECK(action IN ('REQUESTED','OWNER_ATTESTED','APPROVE','REJECT','WITHDRAW'))
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS observer_binding_review_events_request_action ON observer_binding_review_events(request_id,action)`,
];
const initialized = new WeakMap<ObserverPool, Promise<void>>();
type Scope = ObserverBindingRequestInput & {
  id: string; ownerSubject: string; policyVersion: typeof HUMAN_REVIEW_POLICY | typeof LOCAL_POSSESSION_POLICY;
  purpose: "human-review-only" | "local-key-possession-only"; createdAt: string; expiresAt: string;
  localKeyUseTerms?: string;
  ownerAttestationText: string; reviewerAttestationText: string;
};
type Row = {
  id: string; owner_id: string; reviewer_id: string; canonical_scope: string;
  scope_digest: string; created_at: Date; expires_at: Date;
  review_decision: "APPROVE" | "REJECT" | null; reviewed_at: Date | null;
  withdrawn_at: Date | null; owner_attested_at: Date | null; clock: Date;
};
const columns = `id,owner_id,reviewer_id,canonical_scope,scope_digest,created_at,
 expires_at,review_decision,reviewed_at,withdrawn_at,owner_attested_at,clock_timestamp() AS clock`;

/** Authenticated human attestations only. Never reads or changes the source registry. */
export class GovernanceBindingRequests {
  constructor(private pool: ObserverPool) {}
  async ensure() {
    let ready = initialized.get(this.pool);
    if (!ready) {
      ready = (async () => {
        await this.pool.query(`SELECT ${columns} FROM observer_binding_requests LIMIT 0`);
        await this.pool.query("SELECT id,request_id,actor_id,action,scope_digest,created_at FROM observer_binding_review_events LIMIT 0");
      })();
      initialized.set(this.pool, ready);
      ready.catch(() => initialized.delete(this.pool));
    }
    try { await ready; }
    catch { throw new ObserverError(503, "observer_binding_schema_unavailable"); }
  }
  private actor(subject: string) {
    if (!SUBJECT.test(subject)) throw new ObserverError(403, "cloud_observer_owner_required");
  }
  private view(row: Row): ObserverBindingRequest {
    const scope = JSON.parse(row.canonical_scope) as Scope;
    // Checksums detect inconsistent rows, not malicious database administration.
    if (observerHash(row.canonical_scope) !== row.scope_digest ||
      observerCanonical(scope) !== row.canonical_scope ||
      scope.id !== row.id || scope.ownerSubject !== row.owner_id ||
      scope.reviewerSubject !== row.reviewer_id ||
      scope.createdAt !== row.created_at.toISOString() ||
      scope.expiresAt !== row.expires_at.toISOString() ||
      !((scope.policyVersion === HUMAN_REVIEW_POLICY && scope.purpose === "human-review-only" &&
          scope.localPossessionConsent === undefined && scope.localKeyUseTerms === undefined) ||
        (scope.policyVersion === LOCAL_POSSESSION_POLICY && scope.purpose === "local-key-possession-only" &&
          scope.localPossessionConsent === true && scope.localKeyUseTerms === LOCAL_POSSESSION_TERMS))) {
      throw new ObserverError(503, "observer_binding_scope_integrity_unavailable");
    }
    const status = row.withdrawn_at ? "WITHDRAWN"
      : row.review_decision === "REJECT" ? "REJECTED"
      : row.expires_at <= row.clock ? "EXPIRED"
      : row.review_decision === "APPROVE" ? "APPROVED_PENDING_QUALIFICATION"
      : row.owner_attested_at ? "PENDING_REVIEW" : "PENDING_OWNER_ATTESTATION";
    return {
      id: row.id, ownerSubject: row.owner_id, reviewerSubject: row.reviewer_id,
      sourceNodeId: scope.sourceNodeId, expectedSpkiSha256: scope.expectedSpkiSha256,
      localHostRef: scope.localHostRef, custodyPolicySha256: scope.custodyPolicySha256,
      policyVersion: scope.policyVersion, canonicalScope: row.canonical_scope,
      scopeDigest: row.scope_digest, status, createdAt: scope.createdAt,
      expiresAt: scope.expiresAt, reviewedAt: row.reviewed_at?.toISOString() ?? null,
      ownerAttestedAt: row.owner_attested_at?.toISOString() ?? null,
      withdrawnAt: row.withdrawn_at?.toISOString() ?? null, admission: "BLOCKED",
      underlyingReceiptVerification: "NOT_PERFORMED", qualificationGates: [...QUALIFICATION_GATES],
    };
  }
  async list(actor: string): Promise<ObserverBindingRequestList> {
    this.actor(actor);
    await this.ensure();
    const result = await this.pool.query<Row>(
      `SELECT ${columns} FROM observer_binding_requests
       WHERE owner_id=$1 OR reviewer_id=$1 ORDER BY created_at DESC,id DESC LIMIT 101`, [actor]);
    return { viewerSubject: actor, requests: result.rows.slice(0, 100).map(r => this.view(r)), hasMore: result.rows.length > 100 };
  }
  /** Parent-first locking keeps withdrawal, expiry and witness operations ordered. */
  async authorizedLocked(client: ObserverClient, actor: string, id: string, ownerOnly = false): Promise<ObserverBindingRequest> {
    this.actor(actor);
    const where = ownerOnly ? "owner_id=$2" : "(owner_id=$2 OR reviewer_id=$2)";
    const rows = await client.query<Row>(
      `SELECT ${columns} FROM observer_binding_requests WHERE id=$1 AND ${where} FOR UPDATE`, [id, actor]);
    if (!rows.rows[0]) throw new ObserverError(404, "observer_binding_request_unavailable");
    rows.rows[0].clock = (await client.query<{ clock: Date }>("SELECT clock_timestamp() AS clock")).rows[0].clock;
    return this.view(rows.rows[0]);
  }
  async create(owner: string, input: ObserverBindingRequestInput): Promise<ObserverBindingRequest> {
    this.actor(owner);
    if (owner === input.reviewerSubject) throw new ObserverError(400, "independent_reviewer_required");
    await this.ensure();
    return observerTransaction(this.pool, async client => {
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`observer-binding-review:${owner}`]);
      const quota = await client.query<{ total: string; pending: string }>(
        `SELECT count(*)::text AS total,
         count(*) FILTER(WHERE expires_at>NOW() AND withdrawn_at IS NULL AND review_decision IS NULL)::text AS pending
         FROM observer_binding_requests WHERE owner_id=$1`, [owner]);
      if (Number(quota.rows[0].total) >= 1000 || Number(quota.rows[0].pending) >= 20) {
        throw new ObserverError(429, "observer_binding_review_quota");
      }
      const time = await client.query<{ created_at: Date; expires_at: Date }>(
        "SELECT date_trunc('milliseconds',NOW()) AS created_at, date_trunc('milliseconds',NOW())+($1::int*INTERVAL '1 second') AS expires_at",
        [input.expiresInSeconds]);
      const id = randomUUID(), t = time.rows[0];
      const consent = input.localPossessionConsent === true;
      const scope: Scope = {
        ...input, id, ownerSubject: owner, policyVersion: consent ? LOCAL_POSSESSION_POLICY : HUMAN_REVIEW_POLICY,
        purpose: consent ? "local-key-possession-only" : "human-review-only",
        ...(consent ? { localKeyUseTerms: LOCAL_POSSESSION_TERMS } : {}),
        createdAt: t.created_at.toISOString(), expiresAt: t.expires_at.toISOString(),
        ownerAttestationText: "I assert authority to request prospective review of this exact scope. Historical ownership, device possession and activation are not established.",
        reviewerAttestationText: "I am the designated independent human reviewer, not acting as the owner. My decision covers this exact digest only and grants no device or capture authority.",
      };
      const canonical = observerCanonical(scope), digest = observerHash(canonical);
      const saved = await client.query<Row>(
        `INSERT INTO observer_binding_requests(id,owner_id,reviewer_id,canonical_scope,scope_digest,created_at,expires_at)
         VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING ${columns}`,
        [id, owner, input.reviewerSubject, canonical, digest, t.created_at, t.expires_at]);
      await client.query(
        `INSERT INTO observer_binding_review_events(id,request_id,actor_id,action,scope_digest)
         VALUES($1,$2,$3,'REQUESTED',$4)`, [randomUUID(), id, owner, digest]);
      return this.view(saved.rows[0]);
    });
  }
  async review(actor: string, id: string, input: ObserverBindingReviewInput) {
    return this.change(actor, id, input.expectedDigest, input.decision);
  }
  async withdraw(actor: string, id: string, digest: string) {
    return this.change(actor, id, digest, "WITHDRAW");
  }
  async attest(actor: string, id: string, digest: string) {
    return this.change(actor, id, digest, "OWNER_ATTESTED");
  }
  private async change(actor: string, id: string, digest: string, action: "APPROVE" | "REJECT" | "WITHDRAW" | "OWNER_ATTESTED") {
    this.actor(actor);
    await this.ensure();
    return observerTransaction(this.pool, async client => {
      const ownerAction = action === "WITHDRAW" || action === "OWNER_ATTESTED";
      const role = ownerAction ? "owner_id" : "reviewer_id";
      const result = await client.query<Row>(
        `SELECT ${columns} FROM observer_binding_requests WHERE id=$1 AND ${role}=$2 FOR UPDATE`, [id, actor]);
      const row = result.rows[0];
      if (!row) throw new ObserverError(404, "observer_binding_request_unavailable");
      // NOW() is transaction-start time; recompute after any row-lock wait.
      row.clock = (await client.query<{ clock: Date }>("SELECT clock_timestamp() AS clock")).rows[0].clock;
      this.view(row);
      if (row.scope_digest !== digest) throw new ObserverError(409, "observer_binding_digest_mismatch");
      if (!ownerAction && !row.owner_attested_at) throw new ObserverError(409, "observer_binding_owner_attestation_required");
      // An exact retry after a lost response is harmless; it cannot refresh validity.
      if ((action === "WITHDRAW" && row.withdrawn_at) ||
        (action === "OWNER_ATTESTED" && !row.withdrawn_at && row.owner_attested_at) ||
        (!ownerAction && !row.withdrawn_at && row.review_decision === action)) return this.view(row);
      if (row.withdrawn_at || row.review_decision !== null || row.expires_at <= row.clock) {
        // Owners may withdraw a reviewed approval, retaining its earlier event.
        if (!(action === "WITHDRAW" && !row.withdrawn_at && row.review_decision === "APPROVE" && row.expires_at > row.clock)) {
          throw new ObserverError(409, "observer_binding_request_not_pending");
        }
      }
      const update = action === "WITHDRAW" ? "withdrawn_at=clock_timestamp()"
        : action === "OWNER_ATTESTED" ? "owner_attested_at=clock_timestamp()"
        : "review_decision=$2,reviewed_at=clock_timestamp()";
      const updated = await client.query<Row>(
        `UPDATE observer_binding_requests SET ${update} WHERE id=$1 RETURNING ${columns}`,
        ownerAction ? [id] : [id, action]);
      await client.query(
        `INSERT INTO observer_binding_review_events(id,request_id,actor_id,action,scope_digest)
         VALUES($1,$2,$3,$4,$5)`, [randomUUID(), id, actor, action, digest]);
      return this.view(updated.rows[0]);
    });
  }
}
