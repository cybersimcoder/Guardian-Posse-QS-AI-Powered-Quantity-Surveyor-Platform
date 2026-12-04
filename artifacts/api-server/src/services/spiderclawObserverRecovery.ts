import { pool } from "@workspace/db";

/** Public fingerprints only. No reader, node, relay or server secrets. */
export type RecoveryRequest = {
  requestId: string; hubId: string; api: string; oldHash: string; newHash: string;
};
export function parseRecoveryRequest(value: unknown): RecoveryRequest {
  const v = value as RecoveryRequest;
  if (!v || Object.keys(v).sort().join() !== "api,hubId,newHash,oldHash,requestId" ||
      !/^[a-f0-9]{64}$/.test(v.oldHash) || !/^[a-f0-9]{64}$/.test(v.newHash) ||
      v.oldHash === v.newHash || !/^[a-f0-9]{32}$/.test(v.requestId) ||
      !/^[A-Za-z0-9._:-]{2,128}$/.test(v.hubId)) throw Error("Invalid recovery request");
  const u = new URL(v.api);
  if (u.protocol !== "http:" || !["127.0.0.1", "[::1]"].includes(u.hostname) ||
      u.pathname !== "/api" || u.username || u.password || u.search || u.hash ||
      u.href !== v.api) throw Error("Exact numeric-loopback original Hub API required");
  return v;
}

async function initializeRecovery() {
  // Only explicit approval initializes recovery storage. Never on observation reads.
  await pool.query(`CREATE TABLE IF NOT EXISTS spiderclaw_observer_recovery (
    request_id TEXT PRIMARY KEY, hub_id TEXT NOT NULL, api TEXT NOT NULL,
    old_hash TEXT NOT NULL, new_hash TEXT NOT NULL, operator_id TEXT NOT NULL,
    previous_pairing JSONB NOT NULL, approvals JSONB NOT NULL DEFAULT '[]'::jsonb,
    approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approval_expires_at TIMESTAMPTZ NOT NULL, completed_at TIMESTAMPTZ,
    reader_expires_at TIMESTAMPTZ
  )`);
}

/** Called ONLY by the original Hub's interactive, database-authorized operator CLI.
 * Network callers and possession of a reader never grant approval.
 */
export async function approveObserverRecovery(input: RecoveryRequest, operator: string, now = Date.now()) {
  const v = parseRecoveryRequest(input);
  if (!operator) throw Error("Independent operator required");
  await initializeRecovery();
  const result = await pool.query(`INSERT INTO spiderclaw_observer_recovery
    (request_id, hub_id, api, old_hash, new_hash, operator_id, previous_pairing, approval_expires_at, approvals)
    SELECT $1, $2, $3, $4, $5, $6, to_jsonb(p), $7, jsonb_build_array(jsonb_build_object('operator', $6::text, 'at', $8::text))
    FROM spiderclaw_observer_pairing p
    WHERE p.id = 1 AND p.credential_hash = $4 AND (p.hub_id IS NULL OR p.hub_id = $2)
    ON CONFLICT (request_id) DO UPDATE SET approval_expires_at = EXCLUDED.approval_expires_at,
      approvals = spiderclaw_observer_recovery.approvals || EXCLUDED.approvals
    WHERE spiderclaw_observer_recovery.completed_at IS NULL
      AND spiderclaw_observer_recovery.hub_id = EXCLUDED.hub_id
      AND spiderclaw_observer_recovery.api = EXCLUDED.api
      AND spiderclaw_observer_recovery.old_hash = EXCLUDED.old_hash
      AND spiderclaw_observer_recovery.new_hash = EXCLUDED.new_hash
    RETURNING request_id`,
  [v.requestId, v.hubId, v.api, v.oldHash, v.newHash, operator, new Date(now + 600_000).toISOString(), new Date(now).toISOString()]);
  if (!result.rows[0]) throw Error("Reader mismatch or request already reviewed; no approval issued");
}

/** Atomic compare-and-replace, with retained preimage and restart-safe acknowledgement.
 * The replacement is generated and retained by the desktop BEFORE this exchange.
 */
export async function recoverObserver(input: RecoveryRequest, now = Date.now()) {
  const v = parseRecoveryRequest(input);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const approval = await client.query(`SELECT * FROM spiderclaw_observer_recovery
      WHERE request_id = $1 FOR UPDATE`, [v.requestId]);
    const a = approval.rows[0];
    if (!a || a.hub_id !== v.hubId || a.api !== v.api || a.old_hash !== v.oldHash || a.new_hash !== v.newHash) {
      await client.query("ROLLBACK"); return { kind: "denied" } as const;
    }
    const approvalExpiry = Date.parse(String(a?.approval_expires_at));
    if (!a.completed_at && (!Number.isFinite(approvalExpiry) || approvalExpiry <= now)) {
      await client.query("ROLLBACK"); return { kind: "denied" } as const;
    }
    let expiresAt: string;
    if (a.completed_at) {
      expiresAt = new Date(a.reader_expires_at).toISOString();
      const current = await client.query(`SELECT id FROM spiderclaw_observer_pairing
        WHERE id = 1 AND credential_hash = $1 AND hub_id = $2 FOR UPDATE`, [v.newHash, v.hubId]);
      if (!current.rows[0]) {
        await client.query("ROLLBACK"); return { kind: "denied" } as const;
      }
    } else {
      expiresAt = new Date(now + 3_600_000).toISOString();
      const changed = await client.query(`UPDATE spiderclaw_observer_pairing SET
        credential_hash = $1, hub_id = $2, paired_at = $3, expires_at = $4
        WHERE id = 1 AND credential_hash = $5 AND (hub_id IS NULL OR hub_id = $2) RETURNING id`,
      [v.newHash, v.hubId, new Date(now).toISOString(), expiresAt, v.oldHash]);
      if (!changed.rows[0]) { await client.query("ROLLBACK"); return { kind: "denied" } as const; }
      await client.query(`UPDATE spiderclaw_observer_recovery SET completed_at = $2,
        reader_expires_at = $3 WHERE request_id = $1`, [v.requestId, new Date(now).toISOString(), expiresAt]);
    }
    await client.query("COMMIT");
    return { kind: "recovered", hubId: v.hubId, expiresAt, credentialType: "observation-reader" } as const;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
