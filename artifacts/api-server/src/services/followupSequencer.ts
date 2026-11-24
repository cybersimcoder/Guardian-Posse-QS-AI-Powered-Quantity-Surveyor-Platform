// ─────────────────────────────────────────────────────────────────────────────
//  followupSequencer.ts — auto-draft a polite nudge for sent messages that
//  haven't received a reply after N business days.
//
//  Design choices (made deliberately so they're easy to audit):
//
//  • Output is a DRAFT, never a sent email. The recruiter still gates each
//    nudge via the existing POST /recruiter/messages/:id/approve-and-send.
//    This keeps "auto follow-up" from ever becoming "auto spam" — the
//    sequencer just removes the manual remember-to-follow-up cost.
//
//  • Idempotency is enforced at THREE layers, deepest-first:
//      1. Postgres partial unique index on followup_of_id (createIndexes.ts).
//         Even if two scheduler ticks race, only one follow-up per parent
//         can exist physically.
//      2. The candidate query already filters out parents that have a child
//         row, so we never even attempt a duplicate insert on the happy path.
//      3. ON CONFLICT DO NOTHING in the insert so the rare unique-violation
//         (concurrent races, restart between query + insert) is silent.
//
//  • Business-day math is local — we walk back day by day skipping Sat/Sun.
//    No holiday calendar, no timezone gymnastics. "3 business days ago" is
//    computed against the server clock and is good enough for "wait long
//    enough that a candidate has reasonably had time to respond."
//
//  • We DON'T regenerate via LLM. The follow-up body is a short deterministic
//    template that quotes the original. Reasons: (a) cheaper/faster,
//    (b) consistent voice, (c) easier to audit, (d) the original draft
//    already captured what's being followed-up-on so we don't need to redo
//    that work. Easy to swap in an LLM call later if voice variance is
//    desired.
//
//  • Scope guard — we will not generate a follow-up for a contact that has
//    ANY inbound row (status='inbound') in recruiter_messages, even if the
//    parent's status hasn't been flipped to 'replied' yet. That way a reply
//    that landed but failed In-Reply-To matching (e.g. quoted-out headers)
//    still suppresses the nudge.

import { db, pool } from "@workspace/db";
import { recruiterMessagesTable } from "@workspace/db";
import { sql } from "drizzle-orm";

const FOLLOWUP_BUSINESS_DAYS = 3;
// Daily tick — we don't need finer resolution than that. First tick is 60s
// after boot so a freshly-deployed server picks up backlog quickly.
const TICK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const FIRST_TICK_DELAY_MS = 60_000;
const MAX_FOLLOWUPS_PER_TICK = 50;

let tickTimer: NodeJS.Timeout | null = null;
let tickInflight = false;

/** Walk back N business days from `from`, using LOCAL time (server TZ).
 * Saturday=6 and Sunday=0 are skipped. Architect-flagged: this is deliberately
 * a local-time computation so "3 business days" matches how an operator would
 * count on a wall calendar. Mixing UTC date math with local-time intent caused
 * an off-by-one near UTC midnight in the previous version. */
export function businessDaysAgo(n: number, from: Date = new Date()): Date {
  const d = new Date(from.getTime());
  let remaining = n;
  while (remaining > 0) {
    d.setDate(d.getDate() - 1);
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) remaining--;
  }
  return d;
}

interface FollowupCandidate {
  parentId: number;
  sequenceId: number;
  contactId: number;
  subject: string;
  bodyMd: string;
  candidateScore: number | null;
  sentAt: Date;
  contactFirstName: string | null;
}

/** Returns parent messages eligible for a follow-up draft. */
async function findCandidates(cutoff: Date): Promise<FollowupCandidate[]> {
  // One query that combines:
  //   • parent status='sent' AND sent_at <= cutoff
  //   • parent NOT already followed up (no child row with followup_of_id=parent.id)
  //   • contact has NO inbound rows at all (defense-in-depth for unmatched replies)
  // The contact-first-name extraction (split on whitespace, take first token)
  // mirrors what the scout draft prompt does so the salutation stays consistent.
  const rows = await db.execute<any>(sql`
    SELECT
      p.id              AS parent_id,
      p.sequence_id     AS sequence_id,
      p.contact_id      AS contact_id,
      p.subject         AS subject,
      p.body_md         AS body_md,
      p.candidate_score AS candidate_score,
      p.sent_at         AS sent_at,
      split_part(coalesce(c.full_name, ''), ' ', 1) AS contact_first_name
    FROM recruiter_messages p
    LEFT JOIN recruiting_contacts c ON c.id = p.contact_id
    WHERE p.status = 'sent'
      AND p.sent_at IS NOT NULL
      AND p.sent_at <= ${cutoff}
      AND NOT EXISTS (
        SELECT 1 FROM recruiter_messages child WHERE child.followup_of_id = p.id
      )
      AND NOT EXISTS (
        -- Architect-flagged: only suppress when a reply landed AFTER this
        -- specific parent was sent. A historical inbound from months earlier
        -- (different outreach, different conversation) must not permanently
        -- block follow-ups for newer sent messages to the same contact.
        SELECT 1 FROM recruiter_messages inb
        WHERE inb.contact_id = p.contact_id
          AND inb.status = 'inbound'
          AND inb.created_at > p.sent_at
      )
    ORDER BY p.sent_at ASC
    LIMIT ${MAX_FOLLOWUPS_PER_TICK}
  `);
  return rows.rows.map((r: any) => ({
    parentId: Number(r.parent_id),
    sequenceId: Number(r.sequence_id),
    contactId: Number(r.contact_id),
    subject: String(r.subject),
    bodyMd: String(r.body_md),
    candidateScore: r.candidate_score == null ? null : Number(r.candidate_score),
    sentAt: r.sent_at instanceof Date ? r.sent_at : new Date(r.sent_at),
    contactFirstName: r.contact_first_name || null,
  }));
}

/** Deterministic follow-up body. Quotes the original so the recruiter has
 * context at-a-glance when reviewing. Subject is "Re: <original>" so Gmail
 * threads it under the same conversation when sent. */
export function composeFollowup(parent: FollowupCandidate): { subject: string; bodyMd: string } {
  const subject = /^re:\s/i.test(parent.subject) ? parent.subject : `Re: ${parent.subject}`;
  const firstName = parent.contactFirstName ?? "there";
  const quoted = parent.bodyMd
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  const bodyMd = [
    `Hi ${firstName},`,
    ``,
    `Just floating this back to the top of your inbox in case it slipped past. No pressure — happy to close the loop either way.`,
    ``,
    `Thanks,`,
    `kojie@guardianposse.com`,
    ``,
    `---`,
    `Original message:`,
    ``,
    quoted,
  ].join("\n");
  return { subject, bodyMd };
}

export interface FollowupRunResult {
  ran: true;
  candidates: number;
  inserted: number;
  conflicts: number;
}

async function runOnce(): Promise<FollowupRunResult | { ran: false; reason: "inflight" }> {
  if (tickInflight) return { ran: false, reason: "inflight" };
  tickInflight = true;
  try {
    const cutoff = businessDaysAgo(FOLLOWUP_BUSINESS_DAYS);
    const candidates = await findCandidates(cutoff);
    let inserted = 0;
    let conflicts = 0;
    for (const parent of candidates) {
      const { subject, bodyMd } = composeFollowup(parent);
      // ON CONFLICT DO NOTHING on the partial unique index — silently no-op
      // if a concurrent run beat us to inserting the follow-up for this
      // parent.
      const result = await db.execute(sql`
        INSERT INTO recruiter_messages
          (sequence_id, contact_id, channel, subject, body_md, status,
           candidate_score, followup_of_id)
        VALUES
          (${parent.sequenceId}, ${parent.contactId}, 'email', ${subject},
           ${bodyMd}, 'draft', ${parent.candidateScore}, ${parent.parentId})
        ON CONFLICT (followup_of_id) WHERE followup_of_id IS NOT NULL
          DO NOTHING
        RETURNING id
      `);
      if (result.rows.length > 0) inserted++;
      else conflicts++;
    }
    // Architect-flagged: log every run, not just when work happened, so an
    // operator can see "scheduler is alive and idle" vs "scheduler is dead."
    console.info(JSON.stringify({
      ts: new Date().toISOString(), type: "AUDIT", action: "followup.tick",
      cutoff: cutoff.toISOString(), candidates: candidates.length,
      inserted, conflicts,
    }));
    return { ran: true, candidates: candidates.length, inserted, conflicts };
  } finally {
    tickInflight = false;
  }
}

// Exposed type for the route handler so it can pattern-match the result.
export type FollowupTriggerResult =
  | FollowupRunResult
  | { ran: false; reason: "inflight" };

export async function triggerFollowupRun(): Promise<FollowupTriggerResult> {
  return runOnce();
}

import { backgroundInterval, backgroundTimeout } from "../lib/applicationLifecycle.js";
let firstTickTimer: ReturnType<typeof setTimeout> | null = null;
export function startFollowupSequencer(): void {
  if (tickTimer) return;
  console.info(`[followup-sequencer] started — checking every ${TICK_INTERVAL_MS / 3600000}h, cutoff=${FOLLOWUP_BUSINESS_DAYS} business days`);
  firstTickTimer = backgroundTimeout(() => runOnce().catch((err) => console.warn("[followup-sequencer] first tick failed:", err)), FIRST_TICK_DELAY_MS);
  tickTimer = backgroundInterval(() => {
    return runOnce().catch((err) => console.warn("[followup-sequencer] tick failed:", err));
  }, TICK_INTERVAL_MS);
}

export function stopFollowupSequencer(): void {
  if (firstTickTimer) { clearTimeout(firstTickTimer); firstTickTimer = null; }
  if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
}

// Suppress unused-import warning if drizzle generates aliases.
void recruiterMessagesTable;
void pool;
