import { randomBytes, randomUUID } from "node:crypto";
import type { ObserverBindingRequest, ObserverPossessionChallenge, ObserverPossessionProofInput, ObserverPossessionState } from "@workspace/api-zod";
import { GovernanceBindingRequests, LOCAL_POSSESSION_POLICY } from "./governanceBindingRequests.js";
import { ObserverError, observerCanonical, observerHash, observerTransaction, type ObserverClient, type ObserverPool } from "./governanceObserver.js";
import { possessionChallengeHash, validatePossessionChallenge, verifyPossessionProof } from "../../../../scripts/governance-observer/possession-protocol.mjs";

type ChallengeRow = {
  id: string; request_id: string; attempt: number; canonical_challenge: string; challenge_sha256: string;
  created_at: Date; expires_at: Date; proof_digest: string | null;
  public_key_der_base64: string | null; signature_base64url: string | null; verified_at: Date | null;
};
const columns = "id,request_id,attempt,canonical_challenge,challenge_sha256,created_at,expires_at,proof_digest,public_key_der_base64,signature_base64url,verified_at";
const ready = new WeakMap<ObserverPool, Promise<void>>();
const eligible = (p: ObserverBindingRequest) => p.policyVersion === LOCAL_POSSESSION_POLICY &&
  p.status === "APPROVED_PENDING_QUALIFICATION" && !!p.ownerAttestedAt && !!p.reviewedAt;

/** Separate, consented key possession. No source-registry or activation writes. */
export class GovernanceObserverPossession {
  private parents: GovernanceBindingRequests;
  constructor(private pool: ObserverPool) { this.parents = new GovernanceBindingRequests(pool); }
  async ensure() {
    await this.parents.ensure();
    let pending = ready.get(this.pool);
    if (!pending) {
      // Dev schema is applied explicitly; managed production receives it through
      // Publish. A missing table is unavailability, never runtime self-migration.
      pending = this.pool.query(`SELECT ${columns} FROM observer_possession_challenges LIMIT 0`).then(() => {});
      ready.set(this.pool, pending); pending.catch(() => ready.delete(this.pool));
    }
    try { await pending; }
    catch { throw new ObserverError(503, "observer_possession_schema_unavailable"); }
  }
  private async rows(c: ObserverClient, id: string) {
    return (await c.query<ChallengeRow>(`SELECT ${columns} FROM observer_possession_challenges WHERE request_id=$1 ORDER BY attempt LIMIT 4`, [id])).rows;
  }
  private view(parent: ObserverBindingRequest, rows: ChallengeRow[], clock: Date): ObserverPossessionState {
    if (rows.length > 3) throw new ObserverError(503, "observer_possession_integrity_unavailable");
    const attempts = rows.map((r, index) => {
      const challenge = validatePossessionChallenge(JSON.parse(r.canonical_challenge));
      if (r.attempt !== index + 1 || r.id !== challenge.id || r.request_id !== parent.id ||
        challenge.bindingRequestId !== parent.id || challenge.bindingScopeDigest !== parent.scopeDigest ||
        challenge.expectedSpkiSha256 !== parent.expectedSpkiSha256 || challenge.sourceNodeId !== parent.sourceNodeId ||
        challenge.localHostRef !== parent.localHostRef || challenge.custodyPolicySha256 !== parent.custodyPolicySha256 ||
        challenge.issuedAt !== r.created_at.toISOString() || challenge.expiresAt !== r.expires_at.toISOString() ||
        (parent.reviewedAt && r.created_at < new Date(parent.reviewedAt)) ||
        new Date(challenge.expiresAt) > new Date(parent.expiresAt) ||
        observerCanonical(challenge) !== r.canonical_challenge || possessionChallengeHash(challenge) !== r.challenge_sha256) {
        throw new ObserverError(503, "observer_possession_integrity_unavailable");
      }
      if (r.verified_at) {
        const proof = { challengeId: r.id, expectedChallengeSha256: r.challenge_sha256,
          publicKeySpkiDerBase64: r.public_key_der_base64, signatureBase64url: r.signature_base64url };
        if (observerHash(observerCanonical(proof)) !== r.proof_digest || !verifyPossessionProof(challenge, proof) ||
          r.verified_at < r.created_at || r.verified_at >= r.expires_at) {
          throw new ObserverError(503, "observer_possession_integrity_unavailable");
        }
      } else if (r.proof_digest || r.public_key_der_base64 || r.signature_base64url) {
        throw new ObserverError(503, "observer_possession_integrity_unavailable");
      }
      return { challenge, challengeSha256: r.challenge_sha256, keyPossessionVerifiedAt: r.verified_at?.toISOString() ?? null, proofDigest: r.proof_digest };
    });
    const last = rows.at(-1);
    return {
      requestId: parent.id,
      state: !eligible(parent) || new Date(parent.expiresAt) <= clock ? "BLOCKED_BY_REVIEW" : !last ? "NO_CHALLENGE"
        : last.expires_at <= clock ? "EXPIRED" : last.verified_at ? "KEY_POSSESSION_VERIFIED" : "AWAITING_PROOF",
      attempts, admission: "BLOCKED", physicalHostWitness: "NOT_PERFORMED",
      underlyingReceiptVerification: "NOT_PERFORMED", clockBasis: "DATABASE_WALL_CLOCK_NOT_QUALIFIED",
    };
  }
  async get(actor: string, id: string) {
    await this.ensure();
    return observerTransaction(this.pool, async c => {
      const parent = await this.parents.authorizedLocked(c, actor, id);
      return this.view(parent, await this.rows(c, id), (await c.query<{ clock: Date }>("SELECT clock_timestamp() AS clock")).rows[0].clock);
    });
  }
  async issue(actor: string, id: string, digest: string) {
    await this.ensure();
    return observerTransaction(this.pool, async c => {
      const parent = await this.parents.authorizedLocked(c, actor, id, true);
      if (!eligible(parent) || parent.scopeDigest !== digest) throw new ObserverError(409, "observer_possession_current_consent_required");
      const rows = await this.rows(c, id);
      const now = (await c.query<{ clock: Date }>("SELECT date_trunc('milliseconds',clock_timestamp()) AS clock")).rows[0].clock;
      this.view(parent, rows, now);
      const last = rows.at(-1);
      if (last && (last.verified_at || last.expires_at > now)) return this.view(parent, rows, now);
      if (rows.length >= 3) throw new ObserverError(429, "observer_possession_attempt_limit");
      const expiry = new Date(Math.min(now.getTime() + 900_000, new Date(parent.expiresAt).getTime()));
      if (expiry.getTime() - now.getTime() < 60_000) throw new ObserverError(409, "observer_possession_scope_near_expiry");
      const challenge: ObserverPossessionChallenge = {
        schema: "gp-observer-possession-challenge-v1", purpose: "local-key-possession-only",
        id: randomUUID(), bindingRequestId: id, bindingScopeDigest: parent.scopeDigest,
        sourceNodeId: parent.sourceNodeId, expectedSpkiSha256: parent.expectedSpkiSha256,
        localHostRef: parent.localHostRef, custodyPolicySha256: parent.custodyPolicySha256,
        nonce: randomBytes(32).toString("base64url"), issuedAt: now.toISOString(), expiresAt: expiry.toISOString(),
      };
      await c.query(`INSERT INTO observer_possession_challenges(id,request_id,attempt,canonical_challenge,challenge_sha256,created_at,expires_at)
        VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [challenge.id, id, rows.length + 1, observerCanonical(challenge), possessionChallengeHash(challenge), now, expiry]);
      return this.view(parent, await this.rows(c, id), now);
    });
  }
  async submit(actor: string, id: string, proof: ObserverPossessionProofInput) {
    await this.ensure();
    return observerTransaction(this.pool, async c => {
      const parent = await this.parents.authorizedLocked(c, actor, id, true);
      if (!eligible(parent)) throw new ObserverError(409, "observer_possession_current_consent_required");
      const rows = await this.rows(c, id);
      const now = (await c.query<{ clock: Date }>("SELECT clock_timestamp() AS clock")).rows[0].clock;
      this.view(parent, rows, now);
      const row = rows.find(r => r.id === proof.challengeId);
      if (!row) throw new ObserverError(404, "observer_possession_challenge_unavailable");
      const proofDigest = observerHash(observerCanonical(proof));
      if (row.verified_at) {
        if (row.proof_digest !== proofDigest) throw new ObserverError(409, "observer_possession_altered_replay");
        return this.view(parent, rows, now);
      }
      if (row !== rows.at(-1) || row.expires_at <= now) throw new ObserverError(409, "observer_possession_challenge_expired");
      if (!verifyPossessionProof(JSON.parse(row.canonical_challenge), proof)) {
        throw new ObserverError(400, "observer_possession_proof_invalid");
      }
      // Recheck wall-clock expiry at the actual update, after crypto work/lock waits.
      const saved = await c.query(`UPDATE observer_possession_challenges
        SET proof_digest=$2,public_key_der_base64=$3,signature_base64url=$4,verified_at=clock_timestamp()
        WHERE id=$1 AND verified_at IS NULL AND expires_at>clock_timestamp() RETURNING id`,
      [row.id, proofDigest, proof.publicKeySpkiDerBase64, proof.signatureBase64url]);
      if (!saved.rowCount) throw new ObserverError(409, "observer_possession_challenge_expired");
      return this.view(parent, await this.rows(c, id), (await c.query<{ clock: Date }>("SELECT clock_timestamp() AS clock")).rows[0].clock);
    });
  }
}
