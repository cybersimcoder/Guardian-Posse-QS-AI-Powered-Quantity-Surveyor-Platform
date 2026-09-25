import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { ensurePentestCampaignTables, getCampaign, type CampaignRow } from "./pentestCampaignGovernance.js";

export type ActiveBindingState = "bound" | "stale" | "blocked";
type BindingRow = {
  campaign_id: string; owner_id: string; node_id: string; key_id: string;
  public_node_id: string | null; public_key_id: string | null;
  public_key_sha256: string; authorization_hash: string; bound_by: string;
  created_at: Date | string; current_pem: string | null; key_status: string | null;
  key_algorithm: string | null; current_public_node_id: string | null; current_public_key_id: string | null;
  current_owner: string | null; latest_role: string | null; last_issued_at: Date | string | null;
};

let tableReady: Promise<void> | undefined;
export async function ensurePi2ActiveCampaignBindings(): Promise<void> {
  if (!tableReady) {
    tableReady = pool.query(`
      CREATE TABLE IF NOT EXISTS pi2_active_campaign_key_bindings (
        campaign_id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        node_id TEXT NOT NULL,
        key_id TEXT NOT NULL UNIQUE,
        public_node_id TEXT,
        public_key_id TEXT,
        public_key_sha256 CHAR(64) NOT NULL,
        authorization_hash CHAR(64) NOT NULL,
        bound_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_pi2_active_binding_owner
        ON pi2_active_campaign_key_bindings (owner_id, created_at DESC);
      ALTER TABLE pi2_active_campaign_key_bindings
        ADD COLUMN IF NOT EXISTS public_node_id TEXT,
        ADD COLUMN IF NOT EXISTS public_key_id TEXT;
    `).then(() => undefined).catch(error => { tableReady = undefined; throw error; });
  }
  await tableReady;
}

function campaignPolicyCurrent(campaign: CampaignRow | null, expectedHash: string, now: number): boolean {
  if (!campaign || campaign.mode !== "active" || campaign.status !== "approved" ||
      !campaign.operator_approved || !campaign.authorization_confirmed || !campaign.authorization_actor?.trim() ||
      campaign.authorization_hash !== expectedHash ||
      campaign.allowed_hostnames.length !== 1 || campaign.allowed_hostnames[0] !== "gpcybersecurity.com" ||
      !campaign.exclusions.length || !campaign.stop_conditions.length || !campaign.approved_techniques.length ||
      !campaign.window_start || !campaign.window_end) return false;
  const start = new Date(campaign.window_start).getTime();
  const end = new Date(campaign.window_end).getTime();
  return Number.isFinite(start) && Number.isFinite(end) && now >= start && now <= end;
}

const digest = (pem: string) => crypto.createHash("sha256").update(pem).digest("hex");
const fresh = (timestamp: Date | string | null, now: number) => {
  const ms = timestamp ? new Date(timestamp).getTime() : NaN;
  return Number.isFinite(ms) && ms <= now && now - ms <= 150_000;
};

/** Operator ceremony: immutable exact key+owner+campaign+policy binding; never issues an execution credential. */
export async function bindPi2ActiveCampaign(input: {
  campaignId: string; ownerId: string; nodeId: string; keyId: string; boundBy: string;
}): Promise<{ ok: true; state: "recorded"; campaignId: string; ownerId: string; nodeId: string; keyId: string } | { ok: false; reason: string }> {
  await ensurePentestCampaignTables();
  await ensurePi2ActiveCampaignBindings();
  const campaign = await getCampaign(input.campaignId);
  if (!campaignPolicyCurrent(campaign, campaign?.authorization_hash ?? "", Date.now())) {
    return { ok: false, reason: "active_campaign_policy_not_current" };
  }
  const { rows } = await pool.query<{
    key_id: string; node_id: string; public_key_pem: string; role: string | null; issued_at: Date | string | null;
  }>(
    `SELECT k.key_id,k.node_id,k.public_key_pem,p.payload->>'role' AS role,p.issued_at
     FROM pi_telemetry_node_keys k
     LEFT JOIN LATERAL (
       SELECT payload,issued_at FROM pi_telemetry_packets
       WHERE node_id=k.node_id AND key_id=k.key_id AND owner_id=k.owner_id
         AND accepted=TRUE AND crypto_status='verified'
       ORDER BY received_at DESC,id DESC LIMIT 1
     ) p ON TRUE
     WHERE k.owner_id=$1 AND k.status='active' AND k.algorithm='Ed25519'
       AND COALESCE(k.public_node_id,k.node_id)=$2
       AND COALESCE(k.public_key_id,k.key_id)=$3`,
    [input.ownerId, input.nodeId, input.keyId],
  );
  if (rows.length !== 1 || rows[0].role !== "pentest" || !fresh(rows[0].issued_at, Date.now())) {
    return { ok: false, reason: "fresh_owner_bound_pi2_key_required" };
  }
  const key = rows[0];
  // The preflight above gives a useful failure reason. This single guarded
  // statement then rechecks and locks both mutable rows at insertion time.
  // A concurrent stop/revoke cannot commit between the guarded check and insert.
  const inserted = await pool.query<BindingRow>(
    `INSERT INTO pi2_active_campaign_key_bindings
       (campaign_id,owner_id,node_id,key_id,public_node_id,public_key_id,public_key_sha256,authorization_hash,bound_by)
     SELECT c.campaign_id,$2,k.node_id,k.key_id,$9,$10,$5,c.authorization_hash,$7
     FROM pentest_campaign_authorizations c
     JOIN pi_telemetry_node_keys k ON k.key_id=$4
     LEFT JOIN LATERAL (
       SELECT payload,issued_at FROM pi_telemetry_packets
       WHERE node_id=k.node_id AND key_id=k.key_id AND owner_id=k.owner_id
         AND accepted=TRUE AND crypto_status='verified'
       ORDER BY received_at DESC,id DESC LIMIT 1
     ) p ON TRUE
     WHERE c.campaign_id=$1 AND c.mode='active' AND c.status='approved'
       AND c.authorization_confirmed=TRUE AND c.operator_approved=TRUE
       AND length(trim(c.authorization_actor))>0
       AND c.authorization_hash=$6 AND c.allowed_hostnames='["gpcybersecurity.com"]'::jsonb
       AND jsonb_array_length(c.exclusions)>0 AND jsonb_array_length(c.stop_conditions)>0
       AND jsonb_array_length(c.approved_techniques)>0
       AND c.window_start<=NOW() AND c.window_end>=NOW()
       AND k.owner_id=$2 AND k.node_id=$3 AND k.status='active'
       AND k.algorithm='Ed25519' AND k.public_key_pem=$8
       AND COALESCE(k.public_node_id,k.node_id)=$9
       AND COALESCE(k.public_key_id,k.key_id)=$10
       AND p.payload->>'role'='pentest'
       AND p.issued_at BETWEEN NOW()-INTERVAL '150 seconds' AND NOW()
     FOR UPDATE OF c,k
     ON CONFLICT DO NOTHING RETURNING *`,
    [input.campaignId, input.ownerId, key.node_id, key.key_id, digest(key.public_key_pem),
      campaign!.authorization_hash, input.boundBy, key.public_key_pem, input.nodeId, input.keyId],
  );
  const binding = inserted.rows[0] ?? (await pool.query<BindingRow>(
    "SELECT * FROM pi2_active_campaign_key_bindings WHERE campaign_id=$1 OR key_id=$2",
    [input.campaignId, key.key_id],
  )).rows[0];
  if (!binding || binding.campaign_id !== input.campaignId || binding.owner_id !== input.ownerId ||
      binding.node_id !== key.node_id || binding.key_id !== key.key_id ||
      binding.public_node_id !== input.nodeId || binding.public_key_id !== input.keyId ||
      binding.public_key_sha256 !== digest(key.public_key_pem) ||
      binding.authorization_hash !== campaign!.authorization_hash) {
    return { ok: false, reason: "campaign_or_key_already_bound" };
  }
  // A later stop/revocation can immediately invalidate this recorded link.
  return { ok: true, state: "recorded", campaignId: input.campaignId, ownerId: input.ownerId, nodeId: input.nodeId, keyId: input.keyId };
}

/** Read projection: a binding never substitutes for a signed command or runtime gate. */
export async function listPi2ActiveCampaignBindings(ownerId: string, now = Date.now()) {
  await ensurePentestCampaignTables();
  await ensurePi2ActiveCampaignBindings();
  const { rows } = await pool.query<BindingRow>(
    `SELECT b.*,k.public_key_pem AS current_pem,k.status AS key_status,k.owner_id AS current_owner,
       k.algorithm AS key_algorithm,k.public_node_id AS current_public_node_id,
       k.public_key_id AS current_public_key_id,
       p.payload->>'role' AS latest_role,p.issued_at AS last_issued_at
     FROM pi2_active_campaign_key_bindings b
     LEFT JOIN pi_telemetry_node_keys k ON k.key_id=b.key_id AND k.node_id=b.node_id
     LEFT JOIN LATERAL (
       SELECT payload,issued_at FROM pi_telemetry_packets
       WHERE node_id=b.node_id AND key_id=b.key_id AND owner_id=b.owner_id
         AND accepted=TRUE AND crypto_status='verified'
       ORDER BY received_at DESC,id DESC LIMIT 1
     ) p ON TRUE
     WHERE b.owner_id=$1 ORDER BY b.created_at DESC LIMIT 50`, [ownerId],
  );
  return Promise.all(rows.map(async row => {
    const campaign = await getCampaign(row.campaign_id);
    const identityValid = row.key_status === "active" && row.key_algorithm === "Ed25519" &&
      row.current_owner === ownerId &&
      row.public_node_id !== null && row.public_key_id !== null &&
      (row.current_public_node_id ?? row.node_id) === row.public_node_id &&
      (row.current_public_key_id ?? row.key_id) === row.public_key_id &&
      !!row.current_pem && digest(row.current_pem) === row.public_key_sha256 && row.latest_role === "pentest";
    const policyValid = campaignPolicyCurrent(campaign, row.authorization_hash, now);
    const state: ActiveBindingState = !identityValid || !policyValid ? "blocked"
      : fresh(row.last_issued_at, now) ? "bound" : "stale";
    return {
      campaignId: row.campaign_id,
      nodeId: row.public_node_id ?? row.node_id,
      keyId: row.public_key_id ?? row.key_id,
      state,
      targetHostnames: campaign?.allowed_hostnames ?? [],
      approvedTechniques: campaign?.approved_techniques ?? [],
      windowStart: campaign?.window_start ?? null,
      windowEnd: campaign?.window_end ?? null,
      authorizationHash: row.authorization_hash,
      actionAllowed: false as const,
    };
  }));
}