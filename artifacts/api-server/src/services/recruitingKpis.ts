import { sql } from "drizzle-orm";
import { db } from "@workspace/db";

type Row = Record<string, unknown>;
const count = (v: unknown) => {
  const n = typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN;
  if (!Number.isSafeInteger(n) || n < 0) throw new Error("invalid_kpi_count");
  return n;
};

// Aggregate the complete owner scope, not the UI's 500-record contact sample.
// Optional source failures remain null; a failed query is never a zero.
export async function readRecruitingKpis(owner: string, days: number) {
  const capturedAt = new Date();
  const since = new Date(capturedAt.getTime() - days * 86_400_000);
  async function read(query: ReturnType<typeof sql>) {
    try {
      const result = await db.execute(query);
      return ((result as { rows?: Row[] }).rows ?? result) as Row[];
    } catch { return null; }
  }
  const [people, identified, postings, outcomes, sources] = await Promise.all([
    read(sql`SELECT COUNT(*)::text AS total,
      COUNT(*) FILTER (WHERE created_at >= ${since} AND created_at <= ${capturedAt})::text AS additions
      FROM recruiting_contacts WHERE owner_email = ${owner}`),
    read(sql`SELECT COUNT(*)::text AS total FROM recruiting_saved_jobs
      WHERE owner_key = ${owner} AND saved_at >= ${since} AND saved_at <= ${capturedAt}`),
    read(sql`SELECT COUNT(*)::text AS total FROM recruiting_jobs WHERE posted_by = ${owner}
      AND moderation_status = 'approved' AND status IN ('open','published')`),
    read(sql`SELECT COUNT(*) FILTER (WHERE p.stage = 'hired')::text AS wins,
      COUNT(*) FILTER (WHERE p.stage = 'rejected')::text AS losses
      FROM recruiting_pipeline p JOIN recruiting_contacts c ON c.id = p.contact_id
      WHERE p.owner_email = ${owner} AND c.owner_email = ${owner}`),
    read(sql`WITH people AS (
      SELECT id, COALESCE(NULLIF(TRIM(source), ''), 'Unknown') AS source
      FROM recruiting_contacts WHERE owner_email = ${owner}
    ), person_counts AS (
      SELECT source, COUNT(*)::text AS people FROM people GROUP BY source
    ), outcome_counts AS (
      SELECT c.source, COUNT(*) FILTER (WHERE p.stage = 'hired')::text AS wins,
        COUNT(*) FILTER (WHERE p.stage IN ('hired','rejected'))::text AS closed
      FROM people c JOIN recruiting_pipeline p ON p.contact_id = c.id
      WHERE p.owner_email = ${owner} GROUP BY c.source
    ) SELECT c.source, c.people, COALESCE(o.wins, '0') AS wins, COALESCE(o.closed, '0') AS closed,
      COUNT(*) OVER ()::text AS "sourceCount"
      FROM person_counts c LEFT JOIN outcome_counts o ON o.source = c.source
      ORDER BY c.people::bigint DESC, c.source LIMIT 50`),
  ]);
  const wins = outcomes ? count(outcomes[0].wins) : null;
  const losses = outcomes ? count(outcomes[0].losses) : null;
  return {
    capturedAt: capturedAt.toISOString(), days, since: since.toISOString(),
    personnelTotal: people ? count(people[0].total) : null,
    personnelAdditions: people ? count(people[0].additions) : null,
    positionsIdentified: identified ? count(identified[0].total) : null,
    positionsPosted: postings ? count(postings[0].total) : null,
    wins, losses,
    winPercent: wins !== null && losses !== null && wins + losses > 0 ? 100 * wins / (wins + losses) : null,
    sourceState: sources === null ? "unavailable" : "available",
    sourcesTruncated: !!sources?.length && count(sources[0].sourceCount) > sources.length,
    sources: (sources ?? []).map(row => {
      const won = count(row.wins), closed = count(row.closed);
      return {
        source: String(row.source), people: count(row.people), wins: won, closed,
        score: closed > 0 ? 100 * won / closed : null,
      };
    }),
  };
}
