import { randomUUID } from "node:crypto";
import type { ObserverRevisionSource } from "@workspace/api-zod";
import {
  ObserverError, observerCanonical, observerCursor, observerGrant, observerHash,
  observerTransaction, type ObserverClient, type ObserverPool,
} from "./governanceObserver.js";
import { installRevisionCapture } from "./governanceRevisionCapture.js";

type Source = {
  id: string; owner_id: string; node_id: string; public_node_id: string; stream_id: string;
  created_at: Date; expires_at: Date; closed_at: Date | null; close_reason: string | null;
  sequence: string; hash: string;
  expired: boolean;
};
type Event = { sequence: string; canonical_entry: string; hash: string };
const columns = "id,owner_id,node_id,public_node_id,stream_id,created_at,expires_at,closed_at,close_reason,sequence::text,hash,(expires_at<=clock_timestamp()) AS expired";
const ZERO = "0".repeat(64);
const publicSource = (s: Source): ObserverRevisionSource => ({
  id: s.id, sourceNodeId: s.public_node_id, streamId: s.stream_id,
  createdAt: s.created_at.toISOString(), expiresAt: s.expires_at.toISOString(),
  closedAt: s.closed_at?.toISOString() ?? null, closeReason: s.close_reason,
  sequence: s.sequence,
  captureStatus: s.close_reason === "EVENT_LIMIT" ? "CAPACITY_LIMIT" :
    s.closed_at ? (s.close_reason === "EXPIRED" ? "EXPIRED" : "CLOSED") :
      s.expired ? "EXPIRED" : "ACTIVE",
});
function checkedEvent(row: Event | undefined, s: Source, sequence: string, previous?: string) {
  try {
    if (!row) throw Error();
    const e = JSON.parse(row.canonical_entry);
    if (!e || e.schema !== "gp-observer-pi-revision-entry-v1" ||
        e.serialization !== "POSTGRES_JSONB_TEXT_UTF8_V1" || e.captureId !== s.id ||
        e.streamId !== s.stream_id || e.sourceNodeId !== s.public_node_id ||
        e.sequence !== sequence || row.sequence !== sequence ||
        (previous !== undefined && e.previousHash !== previous) ||
        !/^[a-f0-9]{64}$/.test(e.previousHash) || observerHash(row.canonical_entry) !== row.hash) throw Error();
    return { canonicalEntry: row.canonical_entry, hash: row.hash };
  } catch { throw new ObserverError(409, "observer_revision_integrity_mismatch"); }
}
async function assertHead(client: ObserverClient, s: Source) {
  if (s.sequence === "0") {
    if (s.hash !== ZERO) throw new ObserverError(409, "observer_revision_integrity_mismatch");
    return;
  }
  const tail = await client.query<Event>(
    "SELECT sequence::text,canonical_entry,hash FROM observer_revision_events WHERE capture_id=$1 AND sequence=$2",
    [s.id, s.sequence]);
  const entry = checkedEvent(tail.rows[0], s, s.sequence);
  if (entry.hash !== s.hash) throw new ObserverError(409, "observer_revision_integrity_mismatch");
}
async function appendClose(client: ObserverClient, s: Source, reason: string): Promise<Source> {
  if (s.closed_at) return s;
  await assertHead(client, s);
  await client.query("SELECT public.observer_pi_revision_append($1,'CAPTURE_CLOSED',NULL,NULL,NULL,$2)", [s.id, reason]);
  const closed = await client.query<Source>(
    `UPDATE observer_revision_sources SET closed_at=clock_timestamp(),close_reason=$2 WHERE id=$1 RETURNING ${columns}`, [s.id, reason]);
  return closed.rows[0];
}

export class GovernanceRevisionService {
  constructor(private pool: ObserverPool) {}

  async start(owner: string, publicNodeId: string, seconds: number) {
    return observerTransaction(this.pool, async client => {
      const nodes = await client.query<{ node_id: string }>(
        "SELECT DISTINCT node_id FROM pi_telemetry_node_keys WHERE owner_id=$1 AND public_node_id=$2 LIMIT 2", [owner, publicNodeId]);
      if (nodes.rows.length !== 1) throw new ObserverError(404, "owned_observer_source_not_found");
      const node = nodes.rows[0].node_id;
      // Owner serialization enforces both the per-source uniqueness and owner cap.
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`observer-revision-control:${owner}`]);
      const active = await client.query<Source>(
        `SELECT ${columns} FROM observer_revision_sources WHERE owner_id=$1 AND node_id=$2 AND closed_at IS NULL FOR UPDATE`, [owner, node]);
      if (active.rows[0] && !active.rows[0].expired) {
        throw new ObserverError(409, "observer_revision_capture_already_active");
      }
      await installRevisionCapture(client);
      if (active.rows[0]) await appendClose(client, active.rows[0], "EXPIRED");
      const count = await client.query<{ count: string }>(
        "SELECT count(*)::text FROM observer_revision_sources WHERE owner_id=$1 AND closed_at IS NULL AND expires_at>NOW()", [owner]);
      if (Number(count.rows[0].count) >= 20) throw new ObserverError(429, "observer_revision_capture_limit");
      const id = randomUUID(), streamId = observerHash(observerCanonical(["pi-revision-v1", owner, node, id]));
      await client.query(
        `INSERT INTO observer_revision_sources(id,owner_id,node_id,public_node_id,stream_id,expires_at,hash)
         VALUES($1,$2,$3,$4,$5,NOW()+($6::int*INTERVAL '1 second'),$7)`,
        [id, owner, node, publicNodeId, streamId, seconds, ZERO]);
      await client.query("SELECT public.observer_pi_revision_append($1,'CAPTURE_STARTED',NULL,NULL,NULL,NULL)", [id]);
      const created = await client.query<Source>(`SELECT ${columns} FROM observer_revision_sources WHERE id=$1`, [id]);
      return publicSource(created.rows[0]);
    });
  }

  async list(owner: string) {
    const rows = await this.pool.query<Source>(
      `SELECT ${columns} FROM observer_revision_sources WHERE owner_id=$1 ORDER BY created_at DESC,id DESC LIMIT 101`, [owner]);
    return { sources: rows.rows.slice(0, 100).map(publicSource), hasMore: rows.rows.length > 100 };
  }

  async close(owner: string, id: string) {
    await observerTransaction(this.pool, async client => {
      const found = await client.query<Source>(
        `SELECT ${columns} FROM observer_revision_sources WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, owner]);
      if (!found.rows[0]) throw new ObserverError(404, "observer_revision_capture_not_found");
      await appendClose(client, found.rows[0], found.rows[0].expired ? "EXPIRED" : "OWNER_DISABLED");
    });
  }

  async feed(token: string, id: string, afterText: string, throughText: string | undefined, limit: number) {
    const after = observerCursor(afterText), requested = throughText === undefined ? undefined : observerCursor(throughText);
    return observerTransaction(this.pool, async client => {
      const grant = await observerGrant(client, token);
      const found = await client.query<Source>(
        `SELECT ${columns} FROM observer_revision_sources WHERE id=$1 AND owner_id=$2 AND node_id=$3 FOR UPDATE`,
        [id, grant.owner_id, grant.node_id]);
      if (!found.rows[0]) throw new ObserverError(404, "observer_revision_capture_not_found");
      let source = found.rows[0];
      // An absent/disabled trigger is UNKNOWN (503), never an empty active feed.
      const ready = await client.query<{ ready: boolean }>(`SELECT EXISTS (
        SELECT 1 FROM pg_trigger WHERE tgrelid='public.pi_telemetry_packets'::regclass
        AND tgname='observer_pi_revision_capture' AND tgenabled IN ('O','A')
        AND tgfoid='public.observer_pi_revision_capture()'::regprocedure AND NOT tgisinternal
      ) AS ready`);
      if (!ready.rows[0]?.ready) throw new ObserverError(503, "observer_revision_capture_unavailable");
      if (!source.closed_at && source.expired) source = await appendClose(client, source, "EXPIRED");
      await assertHead(client, source);
      const head = BigInt(source.sequence), through = requested ?? head;
      if (after > through || through > head) throw new ObserverError(409, "observer_cursor_out_of_range");
      let previous = ZERO;
      if (after > 0n) {
        const predecessor = await client.query<Event>(
          "SELECT sequence::text,canonical_entry,hash FROM observer_revision_events WHERE capture_id=$1 AND sequence=$2", [id, afterText]);
        previous = checkedEvent(predecessor.rows[0], source, afterText).hash;
      }
      const rows = await client.query<Event>(
        `SELECT sequence::text,canonical_entry,hash FROM observer_revision_events
         WHERE capture_id=$1 AND sequence>$2 AND sequence<=$3 ORDER BY observer_revision_events.sequence LIMIT $4`,
        [id, afterText, through.toString(), limit]);
      let next = after;
      const entries = rows.rows.map(row => {
        next += 1n;
        const entry = checkedEvent(row, source, next.toString(), previous);
        previous = entry.hash;
        return entry;
      });
      if (!entries.length && after < through) throw new ObserverError(409, "observer_revision_gap");
      return {
        schema: "gp-observer-pi-revision-feed-v1" as const, streamId: source.stream_id,
        after: afterText, nextCursor: next.toString(), through: through.toString(),
        availableThrough: source.sequence, hasMore: next < through, pendingBeyondCut: head > through,
        source: publicSource(source), entries,
        limitations: [
          "Explicit capture epochs only; no historical backfill or coverage outside the enabled interval.",
          "Metadata source assertions, not signed receipt verification or verified receiver acknowledgements.",
          "Payloads, signature bytes and key material are excluded. Oversized metadata is explicitly unavailable.",
          "Key-table changes, TRUNCATE, privileged trigger bypass and uninstrumented activity are not covered.",
          "Exact PostgreSQL JSONB text preimages have unsigned SHA-256 links, not WORM or external anchoring.",
          "Source writes and journal events commit or roll back together while capture is active.",
        ],
      };
    });
  }
}
