import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { pool } from "@workspace/db";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const validToken = (value: string | undefined): value is string => /^[A-Za-z0-9_-]{43}$/.test(value ?? "");
const validHub = (value: string) => /^[A-Za-z0-9._:-]{2,128}$/.test(value);
export type PairedReaderResult = "allowed" | "denied" | "not-configured";

// Canonical pairing is retained, but credentials must meet this workspace's
// existing finite-expiry and exact-Hub binding. Legacy unbound rows are never
// adopted. Initialization occurs only on an explicit native pairing action.
async function initialize() {
  await pool.query(`CREATE TABLE IF NOT EXISTS spiderclaw_observer_pairing (
    id SMALLINT PRIMARY KEY CHECK (id = 1), credential_hash TEXT NOT NULL,
    paired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), hub_id TEXT, expires_at TIMESTAMPTZ
  )`);
  await pool.query("ALTER TABLE spiderclaw_observer_pairing ADD COLUMN IF NOT EXISTS hub_id TEXT, ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ");
  await initializeObserverIssuance();
}

export async function initializeObserverIssuance() {
  await pool.query(`CREATE TABLE IF NOT EXISTS spiderclaw_observer_issuance (
    issuance_id TEXT PRIMARY KEY, hub_id TEXT NOT NULL, credential_hash TEXT NOT NULL,
    original_pairing JSONB NOT NULL, recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
}

export async function pairObserver(hubId: string, now = Date.now()) {
  if (!validHub(hubId)) return { kind: "not-configured" } as const;
  await initialize();
  const credential = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now + 60 * 60 * 1000).toISOString();
  // One statement commits the hash-only issuance preimage with the reader.
  // If evidence cannot be retained, no credential is issued. Never backfill
  // historical rows: their original issuance provenance is unknown.
  const inserted = await pool.query(`WITH paired AS (
    INSERT INTO spiderclaw_observer_pairing (id, credential_hash, hub_id, expires_at)
    VALUES (1, $1, $2, $3) ON CONFLICT (id) DO NOTHING RETURNING *
  ) INSERT INTO spiderclaw_observer_issuance
    (issuance_id, hub_id, credential_hash, original_pairing)
    SELECT $4, $2, $1, to_jsonb(paired) FROM paired RETURNING issuance_id`,
  [sha256(credential), hubId, expiresAt, randomBytes(16).toString("hex")]);
  if (!inserted.rows[0]) return { kind: "already-paired" } as const;
  return { kind: "paired", credential, credentialType: "observation-reader", expiresAt } as const;
}

export async function unpairObserver(hubId: string, token: string | undefined) {
  if (!validHub(hubId) || !validToken(token)) return false;
  const result = await pool.query(
    "DELETE FROM spiderclaw_observer_pairing WHERE id = 1 AND credential_hash = $1 AND hub_id = $2 AND expires_at > NOW() RETURNING id",
    [sha256(token), hubId],
  );
  return Boolean(result.rows[0]);
}

/** SELECT only: reading observations never creates or migrates a table. */
export async function readPairedObserver(hubId: string, token: string | undefined, now: number): Promise<PairedReaderResult> {
  if (!validHub(hubId)) return "not-configured";
  if (!validToken(token)) return "denied";
  try {
    const result = await pool.query("SELECT credential_hash, hub_id, expires_at FROM spiderclaw_observer_pairing WHERE id = 1");
    const row = result.rows[0];
    if (!row || row.hub_id !== hubId || typeof row.credential_hash !== "string" ||
        !/^[a-f0-9]{64}$/.test(row.credential_hash)) return "not-configured";
    const expiry = row.expires_at instanceof Date ? row.expires_at.getTime() : Date.parse(String(row.expires_at));
    if (!Number.isFinite(expiry) || expiry <= now) return "denied";
    return timingSafeEqual(Buffer.from(row.credential_hash), Buffer.from(sha256(token))) ? "allowed" : "denied";
  } catch { return "not-configured"; }
}
