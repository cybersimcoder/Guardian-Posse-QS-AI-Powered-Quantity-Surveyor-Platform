import { createHash, randomBytes } from "node:crypto";
import { pool } from "@workspace/db";

export type RemoteObserverScope = { owner: string; hubId: string; api: string };
export const remoteObserverHash = (value: string) => createHash("sha256").update(value).digest("hex");
const token = () => randomBytes(32).toString("base64url");

/**
 * Separate from the local singleton pairing. Retain consumed/revoked rows as
 * tombstones; do not rewrite the original Hub observations or create receipts.
 * Only an explicit authenticated pairing action initializes this table.
 */
async function initialize() {
  await pool.query(`CREATE TABLE IF NOT EXISTS spiderclaw_remote_observer (
    challenge_hash TEXT PRIMARY KEY, proof_hash TEXT NOT NULL,
    owner_subject TEXT NOT NULL, hub_id TEXT NOT NULL, api TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), challenge_expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ, credential_hash TEXT UNIQUE, reader_expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ
  )`);
}

export async function createRemoteObserverChallenge(scope: RemoteObserverScope, proofHash: string, now = Date.now()) {
  await initialize();
  const challenge = token();
  const expiresAt = new Date(now + 120_000).toISOString();
  await pool.query(`INSERT INTO spiderclaw_remote_observer
    (challenge_hash, proof_hash, owner_subject, hub_id, api, challenge_expires_at)
    VALUES ($1,$2,$3,$4,$5,$6)`,
  [remoteObserverHash(challenge), proofHash, scope.owner, scope.hubId, scope.api, expiresAt]);
  return { challenge, expiresAt, api: scope.api, hubId: scope.hubId };
}

export async function redeemRemoteObserverChallenge(scope: RemoteObserverScope, challenge: string, proof: string, now = Date.now()) {
  const credential = token();
  const expiresAt = new Date(now + 3_600_000).toISOString();
  // One atomic conditional write: parallel redeemers (including other server
  // processes) cannot both win. Failed proofs do not consume another owner's row.
  const result = await pool.query(`UPDATE spiderclaw_remote_observer
    SET consumed_at=$6, credential_hash=$7, reader_expires_at=$8
    WHERE challenge_hash=$1 AND proof_hash=$2 AND owner_subject=$3 AND hub_id=$4 AND api=$5
      AND consumed_at IS NULL AND revoked_at IS NULL AND challenge_expires_at>$6
    RETURNING challenge_hash`,
  [remoteObserverHash(challenge), remoteObserverHash(proof), scope.owner, scope.hubId, scope.api,
    new Date(now).toISOString(), remoteObserverHash(credential), expiresAt]);
  return result.rows.length === 1
    ? { credential, credentialType: "remote-observation-reader-v1" as const, expiresAt, api: scope.api, hubId: scope.hubId }
    : null;
}

export async function authorizeRemoteObserver(scope: RemoteObserverScope, credential: string, revoke = false, now = Date.now()) {
  const params = [remoteObserverHash(credential), scope.owner, scope.hubId, scope.api, new Date(now).toISOString()];
  const predicate = `credential_hash=$1 AND owner_subject=$2 AND hub_id=$3 AND api=$4
    AND consumed_at IS NOT NULL AND revoked_at IS NULL AND reader_expires_at>$5`;
  const result = await pool.query(revoke
    ? `UPDATE spiderclaw_remote_observer SET revoked_at=$5 WHERE ${predicate} RETURNING challenge_hash`
    : `SELECT challenge_hash FROM spiderclaw_remote_observer WHERE ${predicate}`, params);
  return result.rows.length === 1;
}

export async function revokeRemoteObserverOwner(scope: RemoteObserverScope, now = Date.now()) {
  await pool.query(`UPDATE spiderclaw_remote_observer SET revoked_at=$4
    WHERE owner_subject=$1 AND hub_id=$2 AND api=$3 AND revoked_at IS NULL`,
  [scope.owner, scope.hubId, scope.api, new Date(now).toISOString()]);
}
