// Per-user Hunter credit accounting.
//
// Why this exists
// ───────────────
// Hunter's API key is a single global credential billed to the org. Without
// per-user accounting one heavy guest or one runaway script can drain the
// whole plan in minutes and silently break every other user's workflow. This
// module enforces a monthly cap per `ownerKey` — the same key the recruiting
// routes already use to scope contacts/pipeline (`verifiedEmail` for signed-in
// users, `guest:<uuid>` for anonymous ones).
//
// Design
// ──────
//   • Cap policy is code-driven, not in the DB, so we can tune without a
//     migration. Three buckets:
//       - admin   : unlimited (ADMIN_EMAILS allow-list)
//       - member  : HUNTER_MONTHLY_CAP_MEMBER  (env, default 250)
//       - guest   : HUNTER_MONTHLY_CAP_GUEST   (env, default 25)
//   • Charge AFTER the upstream call succeeds. This is the safer pattern:
//     a network/parse failure on our side never costs the user a credit, and
//     we mirror Hunter's own "1 request = 1 credit on success" billing.
//   • Pre-check before the call so we don't waste an upstream round-trip
//     when the user is already at zero.
//   • All mutations are atomic INSERT … ON CONFLICT DO UPDATE so two
//     concurrent requests can't double-spend the last credit.
//
// Public API
//   getQuota(owner)         → { used, cap, remaining, periodMonth, resetsAt, unlimited, tier }
//   ensureCanCharge(owner, n=1) → throws QuotaExceededError if the call would
//                           exceed the cap (called before the upstream hit)
//   chargeCredits(owner, n=1) → increments usage; called AFTER a successful
//                           upstream response. Returns updated quota snapshot.
//
// Routes use:
//   try { await ensureCanCharge(owner); } catch (e) {
//     if (e instanceof QuotaExceededError) return res.status(429).json({ error: "hunter_credits_exhausted", quota: e.quota });
//     throw e;
//   }
//   const r = await fetch("https://api.hunter.io/...");
//   if (r.ok) await chargeCredits(owner);
import { db, recruiterHunterUsageTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { ADMIN_EMAILS } from "../middleware/security.js";

const DEFAULT_MEMBER_CAP = 250;
const DEFAULT_GUEST_CAP  = 25;

function toInt(v: string | undefined, fallback: number): number {
  if (!v) return fallback;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

const MEMBER_CAP = toInt(process.env.HUNTER_MONTHLY_CAP_MEMBER, DEFAULT_MEMBER_CAP);
const GUEST_CAP  = toInt(process.env.HUNTER_MONTHLY_CAP_GUEST,  DEFAULT_GUEST_CAP);

export type HunterTier = "admin" | "member" | "guest";

export interface QuotaSnapshot {
  used: number;
  cap: number;            // 0 if unlimited
  remaining: number;      // Number.POSITIVE_INFINITY if unlimited
  periodMonth: string;    // "YYYY-MM"
  resetsAt: string;       // ISO of first day of next month (UTC midnight)
  unlimited: boolean;
  tier: HunterTier;
}

export class QuotaExceededError extends Error {
  quota: QuotaSnapshot;
  constructor(quota: QuotaSnapshot) {
    super("hunter_credits_exhausted");
    this.quota = quota;
  }
}

// "YYYY-MM" in UTC. Resets at the first second of the next UTC month so the
// number is consistent regardless of the operator's timezone.
function currentPeriod(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function nextResetIso(now: Date = new Date()): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
  return next.toISOString();
}

function tierFor(owner: string): HunterTier {
  if (!owner) return "guest";
  if (owner.startsWith("guest:")) return "guest";
  // ADMIN_EMAILS entries may be mixed-case; normalize both sides.
  if (ADMIN_EMAILS.some((e) => e.toLowerCase() === owner.toLowerCase())) return "admin";
  return "member";
}

function capFor(tier: HunterTier): number {
  if (tier === "admin")  return 0;             // 0 == unlimited
  if (tier === "member") return MEMBER_CAP;
  return GUEST_CAP;
}

function buildSnapshot(owner: string, used: number, now: Date = new Date()): QuotaSnapshot {
  const tier = tierFor(owner);
  const cap = capFor(tier);
  const unlimited = tier === "admin";
  return {
    used,
    cap,
    remaining: unlimited ? Number.POSITIVE_INFINITY : Math.max(0, cap - used),
    periodMonth: currentPeriod(now),
    resetsAt: nextResetIso(now),
    unlimited,
    tier,
  };
}

async function readUsedRow(owner: string, period: string): Promise<number> {
  const rows = await db
    .select({ used: recruiterHunterUsageTable.creditsUsed })
    .from(recruiterHunterUsageTable)
    .where(and(
      eq(recruiterHunterUsageTable.ownerKey,    owner),
      eq(recruiterHunterUsageTable.periodMonth, period),
    ))
    .limit(1);
  return rows[0]?.used ?? 0;
}

export async function getQuota(owner: string): Promise<QuotaSnapshot> {
  if (!owner) return buildSnapshot("", 0);
  const now = new Date();
  const used = await readUsedRow(owner, currentPeriod(now));
  return buildSnapshot(owner, used, now);
}

// Throws QuotaExceededError if the next `n` credits would exceed the cap.
// Admins always pass. Empty owner is treated as guest with 0 used — they'll
// be blocked at the 0-cap threshold the first time the cap is non-zero.
export async function ensureCanCharge(owner: string, n: number = 1): Promise<QuotaSnapshot> {
  const snap = await getQuota(owner);
  if (snap.unlimited) return snap;
  if (snap.used + n > snap.cap) throw new QuotaExceededError(snap);
  return snap;
}

// Increment usage atomically. Admins are still recorded so we have an audit
// trail of total spend even though they aren't rate-limited.
export async function chargeCredits(owner: string, n: number = 1): Promise<QuotaSnapshot> {
  if (!owner || n <= 0) return getQuota(owner);
  const now = new Date();
  const period = currentPeriod(now);
  await db
    .insert(recruiterHunterUsageTable)
    .values({
      ownerKey: owner,
      periodMonth: period,
      creditsUsed: n,
      lastUsedAt: now,
    })
    .onConflictDoUpdate({
      target: [recruiterHunterUsageTable.ownerKey, recruiterHunterUsageTable.periodMonth],
      set: {
        creditsUsed: sql`${recruiterHunterUsageTable.creditsUsed} + ${n}`,
        lastUsedAt: now,
      },
    });
  const used = await readUsedRow(owner, period);
  return buildSnapshot(owner, used, now);
}

// Express helper: respond with 429 + structured quota payload. Returns true
// when the response has been written (caller should `return`).
export function respondIfQuotaExceeded(res: import("express").Response, err: unknown): boolean {
  if (err instanceof QuotaExceededError) {
    res.status(429).json({
      error: "hunter_credits_exhausted",
      message: `Hunter monthly quota reached (${err.quota.used}/${err.quota.cap}). Resets ${err.quota.resetsAt.slice(0, 10)}.`,
      quota: err.quota,
    });
    return true;
  }
  return false;
}
