import { createHash, randomUUID } from "node:crypto";
import { ObserverError, observerTransaction, type ObserverPool } from "./governanceObserver.js";

export const ZO_SCOPE = "zo:synthetic-connection-check:read";
export const ZO_CONNECTION_DDL = `CREATE TABLE IF NOT EXISTS zo_connections (
 id TEXT PRIMARY KEY, owner_id TEXT, secret_hash TEXT NOT NULL UNIQUE,
 scope TEXT NOT NULL CHECK (scope='zo:synthetic-connection-check:read'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), expires_at TIMESTAMPTZ NOT NULL,
 approved_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ, last_checked_at TIMESTAMPTZ,
 check_count INTEGER NOT NULL DEFAULT 0,
 CHECK ((owner_id IS NULL AND approved_at IS NULL) OR (owner_id IS NOT NULL AND approved_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS zo_connections_owner_idx ON zo_connections(owner_id,created_at);`;
type Row = {
  id: string; owner_id: string | null; scope: string; created_at: Date; expires_at: Date;
  approved_at: Date | null; revoked_at: Date | null; last_checked_at: Date | null;
  check_count: number; expired: boolean;
};
const columns = "id,owner_id,scope,created_at,expires_at,approved_at,revoked_at,last_checked_at,check_count,(expires_at<=NOW()) AS expired";
export const publicZoConnection = (r: Row) => ({
  id: r.id, scope: ZO_SCOPE,
  status: r.revoked_at ? "REVOKED" : r.expired ? "EXPIRED" : !r.approved_at ? "PENDING_APPROVAL" :
    r.last_checked_at ? "AUTHENTICATED_SYNTHETIC_READ" : "APPROVED_AWAITING_CHECK",
  // Generated Zod response schemas validate Date objects; Express serializes ISO strings on the wire.
  createdAt: r.created_at, expiresAt: r.expires_at,
  approvedAt: r.approved_at, revokedAt: r.revoked_at,
  lastCheckedAt: r.last_checked_at, checkCount: r.check_count,
  liveEvidenceAccess: false, providerIdentityVerified: false, productionReady: false,
});
function ownerSubject(value: string) {
  if (!/^clerk:[A-Za-z0-9_-]{1,128}$/.test(value)) throw new ObserverError(403, "cloud_owner_required");
}
export class ZoConnections {
  constructor(private pool: ObserverPool) {}
  async start(secretHash: string) {
    if (!/^[a-f0-9]{64}$/.test(secretHash)) throw new ObserverError(400, "invalid_zo_start");
    return observerTransaction(this.pool, async c => {
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended('zo-pairing-start',0))");
      const count = await c.query<{ n: string }>("SELECT count(*)::text AS n FROM zo_connections WHERE owner_id IS NULL AND expires_at>NOW()");
      if (Number(count.rows[0].n) >= 1000) throw new ObserverError(429, "zo_pairing_capacity");
      const id = randomUUID();
      const r = await c.query<Row>(`INSERT INTO zo_connections(id,secret_hash,scope,expires_at)
        VALUES($1,$2,$3,NOW()+INTERVAL '10 minutes') RETURNING ${columns}`, [id, secretHash, ZO_SCOPE]);
      return { id, expiresAt: r.rows[0].expires_at,
        verificationPath: `/guardianposse-grid/pi-fleet?zoConnection=${id}` };
    });
  }
  async list(owner: string) {
    ownerSubject(owner);
    const r = await this.pool.query<Row>(`SELECT ${columns} FROM zo_connections WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 101`, [owner]);
    return { viewerSubject: owner, connections: r.rows.slice(0,100).map(publicZoConnection), hasMore: r.rows.length > 100 };
  }
  async get(owner: string, id: string) {
    ownerSubject(owner);
    const r = await this.pool.query<Row>(`SELECT ${columns} FROM zo_connections WHERE id=$1 AND (owner_id=$2 OR owner_id IS NULL)`, [id, owner]);
    if (!r.rows[0]) throw new ObserverError(404, "zo_connection_not_found");
    return publicZoConnection(r.rows[0]);
  }
  async approve(owner: string, id: string) {
    ownerSubject(owner);
    return observerTransaction(this.pool, async c => {
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`zo-owner:${owner}`]);
      const r = await c.query<Row>(`SELECT ${columns} FROM zo_connections WHERE id=$1 FOR UPDATE`, [id]);
      const row = r.rows[0];
      if (!row || (row.owner_id && row.owner_id !== owner)) throw new ObserverError(404, "zo_connection_not_found");
      if (row.revoked_at || row.expired) throw new ObserverError(409, "zo_connection_not_pending");
      if (row.approved_at) return publicZoConnection(row); // Exact retry never extends validity.
      const active = await c.query<{n:string}>("SELECT count(*)::text AS n FROM zo_connections WHERE owner_id=$1 AND revoked_at IS NULL AND expires_at>NOW()", [owner]);
      if (Number(active.rows[0].n) >= 20) throw new ObserverError(429, "zo_owner_connection_limit");
      const updated = await c.query<Row>(`UPDATE zo_connections SET owner_id=$2,approved_at=NOW(),
        expires_at=NOW()+INTERVAL '15 minutes' WHERE id=$1 RETURNING ${columns}`, [id, owner]);
      return publicZoConnection(updated.rows[0]);
    });
  }
  async revoke(owner: string, id: string) {
    ownerSubject(owner);
    const r = await this.pool.query("UPDATE zo_connections SET revoked_at=COALESCE(revoked_at,NOW()) WHERE id=$1 AND owner_id=$2 RETURNING id", [id,owner]);
    if (!r.rowCount) throw new ObserverError(404, "zo_connection_not_found");
  }
  async check(token: string) {
    const match = /^gpzc_([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.([A-Za-z0-9_-]{43})$/.exec(token);
    if (!match) throw new ObserverError(401, "zo_connection_credential_required");
    const hash = createHash("sha256").update(match[2]).digest("hex");
    return observerTransaction(this.pool, async c => {
      const r = await c.query<Row>(`SELECT ${columns} FROM zo_connections
        WHERE id=$1 AND secret_hash=$2 AND scope=$3 AND revoked_at IS NULL AND expires_at>NOW() FOR UPDATE`,
      [match[1],hash,ZO_SCOPE]);
      if (!r.rows[0]) throw new ObserverError(401, "zo_connection_credential_required");
      const row = r.rows[0];
      let checkedAt: Date | null = null;
      if (row.approved_at) {
        const observed = await c.query<{ last_checked_at: Date }>("UPDATE zo_connections SET last_checked_at=NOW(),check_count=check_count+1 WHERE id=$1 RETURNING last_checked_at", [row.id]);
        checkedAt = observed.rows[0].last_checked_at;
      }
      return {
        schema: "gp.zo.synthetic-connection-check.v1", connectionId: row.id,
        status: row.approved_at ? "AUTHENTICATED_SYNTHETIC_READ" : "PENDING_APPROVAL",
        scope: ZO_SCOPE, checkedAt, sample: "SYNTHETIC ONLY — no evidence or device access.",
        liveEvidenceAccess: false, providerIdentityVerified: false, airGapConnected: false, productionReady: false,
      };
    });
  }
}
