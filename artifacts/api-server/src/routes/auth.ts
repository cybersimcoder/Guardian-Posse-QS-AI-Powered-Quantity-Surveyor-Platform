import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
import { Router } from 'express';
import { db, leadsTable, userSessionsTable, otpCodesTable } from '@workspace/db';
import { eq, desc, sql } from 'drizzle-orm';
import { stripeStorage } from '../stripeStorage';
import { sendWelcomeEmail, sendOtpEmail } from '../emailService';
import { generateClerkExchangeToken, generateToken } from '../middleware/security.js';
import { clerkClient } from '@clerk/express';
import { getCloudSession as getAuth } from '../lib/cloudSession.js';
import { resolveClerkEmailIdentity } from '../services/clerkEmailIdentity.js';
import { adminDashboardAccess } from '../middleware/adminDashboardAccess.js';
import { logger } from '../lib/logger.js';

import { isAdminEmail } from '@workspace/admin-emails';
import { createHash, timingSafeEqual } from 'node:crypto';

const router = Router();
const TRIAL_DAYS = 14;
const ADMIN_KEY = process.env.ADMIN_KEY ?? null;
if (!ADMIN_KEY) {
  logger.error({ event: 'auth_admin_key_missing' }, '[auth] CRITICAL: ADMIN_KEY env var is not set — admin routes will return 403 until it is configured.');
}

function computeTrialStatus(trialStartedAt: Date | null): { trialActive: boolean; trialDaysLeft: number } {
  if (!trialStartedAt) return { trialActive: false, trialDaysLeft: 0 };
  const daysElapsed = (Date.now() - trialStartedAt.getTime()) / (1000 * 60 * 60 * 24);
  const trialDaysLeft = Math.max(0, Math.ceil(TRIAL_DAYS - daysElapsed));
  return { trialActive: daysElapsed < TRIAL_DAYS, trialDaysLeft };
}

// ── OTP store (DB-backed) ──────────────────────────────────────────────────
// Codes live in the `auth_otp` table (not in-memory) so a code minted on one
// autoscale instance is verifiable on any other. Codes are stored hashed
// (sha256) — the plaintext never persists. TTL, resend cooldown and the
// attempt lock are all enforced against the row.
const OTP_TTL_MS = 15 * 60 * 1000;
const OTP_RATE_LIMIT_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

// Purge expired codes every 5 minutes so the table can't grow unbounded.
// Lazy expiry on read already prevents stale codes from being accepted; this
// is just housekeeping.
import { backgroundInterval } from "../lib/applicationLifecycle.js";
if (!CLOUD_PILOT_BUILD) backgroundInterval(() => {
  return db.delete(otpCodesTable).where(sql`${otpCodesTable.expiresAt} < NOW()`)
    .catch(err => logger.error({ err, event: 'otp_purge_failed' }, 'OTP purge failed (non-fatal)'));
}, 5 * 60 * 1000).unref();

function generateOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function hashOtp(code: string): string {
  return createHash('sha256').update(code.trim()).digest('hex');
}

// Constant-time compare of a stored sha256 hex against a candidate code.
function otpMatches(storedHash: string, code: string): boolean {
  const a = Buffer.from(storedHash, 'hex');
  const b = Buffer.from(hashOtp(code), 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

// Atomically claim the right to send a fresh code, enforcing the resend
// cooldown in a single statement so two concurrent send requests (possibly on
// different autoscale instances) can't both pass the cooldown and mint/send two
// codes. Returns true if this caller won the claim (a code was written and
// should be emailed); false if a recent code is still within the cooldown.
//
// On a brand-new email the INSERT always wins. On an existing row the DO UPDATE
// only fires when last_sent_at is older than the cooldown window, so RETURNING
// yields zero rows when we're still inside it.
async function tryClaimOtpSend(email: string, code: string): Promise<boolean> {
  const codeHash = hashOtp(code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  const lastSentAt = new Date();
  const claimed = await db.insert(otpCodesTable)
    .values({ email, codeHash, expiresAt, attempts: 0, lastSentAt })
    .onConflictDoUpdate({
      target: otpCodesTable.email,
      set: { codeHash, expiresAt, attempts: 0, lastSentAt },
      setWhere: sql`${otpCodesTable.lastSentAt} <= NOW() - make_interval(secs => ${OTP_RATE_LIMIT_MS / 1000})`,
    })
    .returning({ email: otpCodesTable.email });
  return claimed.length > 0;
}

// ── Helpers ───────────────────────────────────────────────────────────────
function computeLeadScore(data: {
  email: string; name?: string; company?: string; role?: string;
  howFound?: string; utmSource?: string; message?: string;
}): number {
  let score = 0;
  if (data.name?.trim())    score += 5;
  if (data.company?.trim()) score += 10;
  if (data.role?.trim())    score += 10;
  if (data.howFound)        score += 5;
  if (data.utmSource)       score += 5;
  if (data.message?.trim()) score += 5;
  // Bonus for corporate email (not gmail/yahoo/hotmail/outlook)
  const domain = data.email.split('@')[1] ?? '';
  const free = ['gmail.com','yahoo.com','hotmail.com','outlook.com','icloud.com','aol.com'];
  if (!free.includes(domain)) score += 20;
  return score;
}

function logSession(payload: {
  email: string; name?: string; eventType: string; success: boolean;
  isAdmin: boolean; hasSubscription: boolean; req: any;
  utmSource?: string; utmMedium?: string; utmCampaign?: string; referrer?: string;
}) {
  if (typeof (db as any)?.insert !== 'function') return Promise.resolve();
  const ip = (payload.req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim()
             ?? payload.req.socket?.remoteAddress ?? null;
  const ua = payload.req.headers['user-agent'] ?? null;
  return db.insert(userSessionsTable).values({
    email:           payload.email,
    name:            payload.name ?? null,
    eventType:       payload.eventType,
    success:         payload.success,
    isAdmin:         payload.isAdmin,
    hasSubscription: payload.hasSubscription,
    ipAddress:       ip,
    userAgent:       ua,
    referrer:        payload.referrer ?? null,
    utmSource:       payload.utmSource ?? null,
    utmMedium:       payload.utmMedium ?? null,
    utmCampaign:     payload.utmCampaign ?? null,
  }).catch(err => logger.error({ err, event: 'session_log_failed' }, 'Session log failed (non-fatal)'));
}

const recordedClerkSessions = new Map<string, number>();
const CLERK_SESSION_LOG_TTL_MS = 12 * 60 * 60 * 1000;

function shouldLogClerkSession(sessionId: string): boolean {
  const now = Date.now();
  const prev = recordedClerkSessions.get(sessionId);
  if (prev && now - prev < CLERK_SESSION_LOG_TTL_MS) return false;
  if (recordedClerkSessions.size >= 2000) {
    for (const [k, ts] of recordedClerkSessions) {
      if (now - ts >= CLERK_SESSION_LOG_TTL_MS) recordedClerkSessions.delete(k);
    }
    if (recordedClerkSessions.size >= 2000) {
      const oldest = recordedClerkSessions.keys().next().value;
      if (oldest) recordedClerkSessions.delete(oldest);
    }
  }
  recordedClerkSessions.set(sessionId, now);
  return true;
}

// ── POST /auth/signup ─────────────────────────────────────────────────────
router.post('/auth/signup', async (req, res) => {
  const {
    name, email, company, role, howFound,
    utmSource, utmMedium, utmCampaign, referrer, message,
  } = req.body as Record<string, string | undefined>;

  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'A valid email address is required' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const trimmedName = name?.trim() ?? '';

  // Admin emails must verify identity via OTP — no token issued here.
  // Return a flag so the client can redirect them to the OTP sign-in flow.
  if (isAdminEmail(normalizedEmail)) {
    return res.json({ requiresOtp: true, isAdmin: true, firstTime: false });
  }

  const existing = await db.select().from(leadsTable).where(eq(leadsTable.email, normalizedEmail)).limit(1);
  const isFirstTime = existing.length === 0;

  if (isFirstTime) {
    const score = computeLeadScore({ email: normalizedEmail, name: trimmedName, company, role, howFound, utmSource, message });
    await db.insert(leadsTable).values({
      email:         normalizedEmail,
      name:          trimmedName || null,
      company:       company?.trim() || null,
      role:          role?.trim() || null,
      howFound:      howFound || null,
      utmSource:     utmSource || null,
      utmMedium:     utmMedium || null,
      utmCampaign:   utmCampaign || null,
      referrer:      referrer || null,
      message:       message?.trim() || null,
      source:        'platform-signup',
      leadScore:     score,
      isQualified:   score >= 30,
      followupStage: 'new',
      trialStartedAt: new Date(),
    });

    sendWelcomeEmail(normalizedEmail, trimmedName || 'there').catch(err =>
      logger.error({ err, event: 'welcome_email_failed' }, 'Welcome email failed (non-fatal)')
    );
  }

  const [lead] = await db.select({ trialStartedAt: leadsTable.trialStartedAt })
    .from(leadsTable).where(eq(leadsTable.email, normalizedEmail)).limit(1);
  const trial = computeTrialStatus(lead?.trialStartedAt ?? null);

  const status = await stripeStorage.getSubscriptionStatus(normalizedEmail);
  logSession({ email: normalizedEmail, name: trimmedName, eventType: isFirstTime ? 'signup' : 'signin_attempt', success: true, isAdmin: false, hasSubscription: status.active ?? false, req, utmSource, utmMedium, utmCampaign, referrer });

  // Mailbox ownership proof is required before issuing a session token.
  // Send an OTP and let the client transition to the verify step. Rate
  // limit + delivery failures are non-fatal here — the client falls back
  // to the sign-in screen where the user can request another code.
  const code = generateOtp();
  let otpRequested = false;
  // Atomically claim the send (enforces the resend cooldown). If we can't claim
  // it, a code was sent very recently — treat as already requested so the UI
  // skips straight to the verify step.
  const claimed = await tryClaimOtpSend(normalizedEmail, code);
  if (claimed) {
    try {
      await sendOtpEmail(normalizedEmail, code);
      otpRequested = true;
    } catch (err) {
      logger.error({ err, event: 'otp_email_signup_failed' }, 'OTP email failed on signup (non-fatal)');
      await db.delete(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail));
    }
  } else {
    otpRequested = true;
  }

  return res.json({
    ...status, ...trial,
    isAdmin: false,
    firstTime: isFirstTime,
    requiresOtp: true,
    otpSent: otpRequested,
  });
});

// Auto-provision a lead + start the trial clock for first-time OTP sign-ins.
// Returning users keep their existing trialStartedAt (no reset).
// Concurrent-safe: uses ON CONFLICT to never 500 on duplicate verifies.
async function ensureLeadWithTrial(normalizedEmail: string, req: any): Promise<Date> {
  const referrer = (req?.headers?.['referer'] as string | undefined) ?? null;
  const now = new Date();

  // Atomic insert-or-keep on the unique email constraint. If a row already
  // exists with a trialStartedAt, we leave it alone (no trial reset). If the
  // row exists without a trial, we backfill it. Returns the canonical timestamp.
  const upserted = await db.insert(leadsTable).values({
    email:         normalizedEmail,
    source:        'otp-signin',
    leadScore:     computeLeadScore({ email: normalizedEmail }),
    followupStage: 'new',
    trialStartedAt: now,
    referrer,
  }).onConflictDoUpdate({
    target: leadsTable.email,
    // Only set trialStartedAt if it's currently NULL; preserve the original
    // start date on returning users.
    set: { trialStartedAt: sql`COALESCE(${leadsTable.trialStartedAt}, EXCLUDED.trial_started_at)` },
  }).returning({
    trialStartedAt: leadsTable.trialStartedAt,
    createdAt:      leadsTable.createdAt,
  });

  const row = upserted[0];
  const trialStartedAt = row?.trialStartedAt ?? now;

  // Welcome email only on actual new-row insert (createdAt within last minute).
  if (row?.createdAt && (Date.now() - row.createdAt.getTime()) < 60_000) {
    sendWelcomeEmail(normalizedEmail, 'there').catch(err =>
      logger.error({ err, event: 'welcome_email_failed' }, 'Welcome email failed (non-fatal)')
    );
  }
  return trialStartedAt;
}

// ── GET /auth/trial-status?email=xxx ─────────────────────────────────────
router.get('/auth/trial-status', async (req, res) => {
  const { email } = req.query as { email?: string };
  if (!email || !email.includes('@')) return res.status(400).json({ trialActive: false, trialDaysLeft: 0 });
  const normalizedEmail = (email as string).trim().toLowerCase();
  if (isAdminEmail(normalizedEmail)) return res.json({ trialActive: true, trialDaysLeft: TRIAL_DAYS });
  const [lead] = await db.select({ trialStartedAt: leadsTable.trialStartedAt })
    .from(leadsTable).where(eq(leadsTable.email, normalizedEmail)).limit(1);
  return res.json(computeTrialStatus(lead?.trialStartedAt ?? null));
});

// ── POST /auth/send-otp ───────────────────────────────────────────────────
router.post('/auth/send-otp', async (req, res) => {
  const { email } = req.body as { email?: string };
  if (!email || !email.includes('@')) return res.status(400).json({ error: 'A valid email is required' });

  const normalizedEmail = email.trim().toLowerCase();
  const code = generateOtp();

  // Atomically claim the send so concurrent requests can't both pass the
  // cooldown. If we don't win the claim, a code is still within the cooldown
  // window — read last_sent_at only to report an accurate wait time.
  const claimed = await tryClaimOtpSend(normalizedEmail, code);
  if (!claimed) {
    const [existing] = await db.select({ lastSentAt: otpCodesTable.lastSentAt })
      .from(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail)).limit(1);
    const wait = existing
      ? Math.max(1, Math.ceil((OTP_RATE_LIMIT_MS - (Date.now() - existing.lastSentAt.getTime())) / 1000))
      : 1;
    logSession({ email: normalizedEmail, eventType: 'otp_rate_limited', success: false, isAdmin: false, hasSubscription: false, req });
    return res.status(429).json({ error: `Please wait ${wait}s before requesting another code.` });
  }

  try {
    await sendOtpEmail(normalizedEmail, code);
    logSession({ email: normalizedEmail, eventType: 'otp_sent', success: true, isAdmin: false, hasSubscription: false, req });
    return res.json({ sent: true });
  } catch (err) {
    logger.error({ err, event: 'otp_email_failed' }, 'OTP email failed');
    await db.delete(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail));
    logSession({ email: normalizedEmail, eventType: 'otp_send_failed', success: false, isAdmin: false, hasSubscription: false, req });
    return res.status(500).json({ error: 'Failed to send verification code. Please try again.' });
  }
});

// ── POST /auth/verify-otp ─────────────────────────────────────────────────
router.post('/auth/verify-otp', async (req, res) => {
  const { email, code, utmSource, utmMedium, utmCampaign, referrer } =
    req.body as Record<string, string | undefined>;

  if (!email || !code) return res.status(400).json({ error: 'Email and code are required' });

  const normalizedEmail = email.trim().toLowerCase();

  // Consume the code inside a transaction that row-locks the OTP row
  // (SELECT … FOR UPDATE). This serializes concurrent verifies — even across
  // autoscale instances — so the first request with the correct code deletes
  // the row and the second sees no row (single-use). Expiry and the attempt
  // lock are enforced under the same lock; a wrong code increments attempts.
  type VerifyOutcome =
    | { kind: 'no_entry' }
    | { kind: 'expired' }
    | { kind: 'locked' }
    | { kind: 'wrong'; remaining: number }
    | { kind: 'ok' };

  const outcome: VerifyOutcome = await db.transaction(async (tx) => {
    const [entry] = await tx.select().from(otpCodesTable)
      .where(eq(otpCodesTable.email, normalizedEmail))
      .for('update')
      .limit(1);
    if (!entry) return { kind: 'no_entry' };

    if (Date.now() > entry.expiresAt.getTime()) {
      await tx.delete(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail));
      return { kind: 'expired' };
    }

    const attempts = entry.attempts + 1;
    if (attempts > MAX_ATTEMPTS) {
      await tx.delete(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail));
      return { kind: 'locked' };
    }

    if (!otpMatches(entry.codeHash, code)) {
      await tx.update(otpCodesTable)
        .set({ attempts })
        .where(eq(otpCodesTable.email, normalizedEmail));
      return { kind: 'wrong', remaining: MAX_ATTEMPTS - attempts + 1 };
    }

    // Correct code — consume it under the lock so it can never be replayed.
    await tx.delete(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail));
    return { kind: 'ok' };
  });

  if (outcome.kind === 'no_entry') {
    logSession({ email: normalizedEmail, eventType: 'otp_no_entry', success: false, isAdmin: false, hasSubscription: false, req });
    return res.status(400).json({ error: 'No sign-in code found for this email. Please request a new one.' });
  }
  if (outcome.kind === 'expired') {
    logSession({ email: normalizedEmail, eventType: 'otp_expired', success: false, isAdmin: false, hasSubscription: false, req });
    return res.status(400).json({ error: 'Your code has expired. Please request a new one.' });
  }
  if (outcome.kind === 'locked') {
    logSession({ email: normalizedEmail, eventType: 'otp_locked', success: false, isAdmin: false, hasSubscription: false, req });
    return res.status(429).json({ error: 'Too many attempts. Please request a new code.' });
  }
  if (outcome.kind === 'wrong') {
    logSession({ email: normalizedEmail, eventType: 'otp_wrong_code', success: false, isAdmin: false, hasSubscription: false, req });
    return res.status(400).json({ error: `Incorrect code. ${outcome.remaining} attempt(s) remaining.` });
  }

  // Admin emails get full access after OTP is verified — no subscription check needed.
  if (isAdminEmail(normalizedEmail)) {
    logSession({ email: normalizedEmail, eventType: 'signin', success: true, isAdmin: true, hasSubscription: true, req });
    const token = generateToken(normalizedEmail, true);
    return res.json({ active: true, isAdmin: true, token });
  }

  const status = await stripeStorage.getSubscriptionStatus(normalizedEmail);
  // Auto-start a 14-day trial for first-time OTP sign-ins so new users
  // have a path forward instead of being bounced to pricing with no access.
  const trialStartedAt = status.active ? null : await ensureLeadWithTrial(normalizedEmail, req);
  const trial = computeTrialStatus(trialStartedAt ?? null);
  logSession({ email: normalizedEmail, eventType: 'signin', success: true, isAdmin: false, hasSubscription: status.active ?? false, req, utmSource, utmMedium, utmCampaign, referrer });
  const token = generateToken(normalizedEmail, false);
  return res.json({ ...status, ...trial, isAdmin: false, token });
});

// ── GET /admin/sessions ───────────────────────────────────────────────────
router.get('/admin/sessions', adminDashboardAccess(ADMIN_KEY), async (req, res) => {
  const dbSessions = await db.select().from(userSessionsTable).orderBy(desc(userSessionsTable.createdAt)).limit(500);

  let clerkSignIns: Array<Record<string, unknown>> = [];
  if (typeof clerkClient?.users?.getUserList === 'function') {
    try {
      const list = await clerkClient.users.getUserList({ orderBy: '-last_sign_in_at', limit: 100 });
      const users = Array.isArray((list as any)?.data) ? (list as any).data : Array.isArray(list) ? list : [];
      clerkSignIns = users
        .filter((u: any) => typeof u?.lastSignInAt === 'number' && u.lastSignInAt > 0)
        .map((u: any) => {
          const { email, isAdmin } = resolveClerkEmailIdentity(u);
          const fallbackEmail = u.emailAddresses?.[0]?.emailAddress?.trim().toLowerCase() ?? null;
          const resolvedEmail = email ?? fallbackEmail;
          if (!resolvedEmail) return null;
          const createdAt = new Date(u.lastSignInAt);
          const alreadyLogged = dbSessions.some(
            s => s.email.toLowerCase() === resolvedEmail &&
              Math.abs(new Date(s.createdAt).getTime() - createdAt.getTime()) < 60_000,
          );
          if (alreadyLogged) return null;
          const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || null;
          return {
            id: `clerk-${u.id}`,
            email: resolvedEmail,
            name: fullName,
            eventType: 'clerk_signin',
            success: true,
            isAdmin: isAdmin || isAdminEmail(resolvedEmail),
            hasSubscription: isAdmin || isAdminEmail(resolvedEmail),
            ipAddress: null,
            userAgent: null,
            referrer: null,
            utmSource: 'clerk',
            utmMedium: null,
            utmCampaign: null,
            createdAt: createdAt.toISOString(),
          };
        })
        .filter(Boolean) as Array<Record<string, unknown>>;
    } catch (err) {
      console.warn('Clerk recent sign-ins lookup skipped (non-fatal):', (err as Error)?.message ?? err);
    }
  }

  const merged = [...dbSessions, ...clerkSignIns]
    .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 500);
  return res.json(merged);
});

// ── GET /admin/leads ──────────────────────────────────────────────────────
router.get('/admin/leads', adminDashboardAccess(ADMIN_KEY), async (req, res) => {
  const leads = await db.select().from(leadsTable).orderBy(desc(leadsTable.createdAt)).limit(500);
  return res.json(leads);
});

// ── GET /admin/stats ──────────────────────────────────────────────────────
router.get('/admin/stats', adminDashboardAccess(ADMIN_KEY), async (req, res) => {
  const [sessions, leads] = await Promise.all([
    db.select().from(userSessionsTable).orderBy(desc(userSessionsTable.createdAt)).limit(1000),
    db.select().from(leadsTable).orderBy(desc(leadsTable.createdAt)).limit(1000),
  ]);
  const stats = {
    totalSessions:      sessions.length,
    uniqueEmails:       new Set(sessions.map(s => s.email)).size,
    signups:            sessions.filter(s => s.eventType === 'signup').length,
    signins:            sessions.filter(s => s.eventType === 'signin').length,
    admins:             sessions.filter(s => s.isAdmin).length,
    subscribers:        sessions.filter(s => s.hasSubscription).length,
    totalLeads:         leads.length,
    qualifiedLeads:     leads.filter(l => l.isQualified).length,
    avgLeadScore:       leads.length ? Math.round(leads.reduce((s, l) => s + (l.leadScore ?? 0), 0) / leads.length) : 0,
    sourceBreakdown:    Object.entries(leads.reduce((acc: Record<string, number>, l) => {
                          acc[l.utmSource ?? 'direct'] = (acc[l.utmSource ?? 'direct'] ?? 0) + 1;
                          return acc;
                        }, {})).map(([source, count]) => ({ source, count })),
    eventBreakdown:     Object.entries(sessions.reduce((acc: Record<string, number>, s) => {
                          acc[s.eventType] = (acc[s.eventType] ?? 0) + 1;
                          return acc;
                        }, {})).map(([event, count]) => ({ event, count })),
    dailyActivity:      (() => {
                          const map: Record<string, { date: string; signups: number; signins: number }> = {};
                          sessions.forEach(s => {
                            const d = s.createdAt.toISOString().slice(0, 10);
                            if (!map[d]) map[d] = { date: d, signups: 0, signins: 0 };
                            if (s.eventType === 'signup')  map[d].signups++;
                            if (s.eventType === 'signin')  map[d].signins++;
                          });
                          return Object.values(map).sort((a, b) => a.date.localeCompare(b.date)).slice(-30);
                        })(),
  };
  return res.json(stats);
});

// ── Clerk → custom JWT exchange ───────────────────────────────────────────────
// Opt-in via CLOUD_REQUIRE_ADMIN_MFA=true (matches PLATFORM_ENFORCE_CMMC_MFA=1)
// so cloud admins are never locked out before Clerk 2FA is enrolled on all accounts.
function isCloudAdminMfaRequired(): boolean {
  const raw = (process.env.CLOUD_REQUIRE_ADMIN_MFA ?? "").trim().toLowerCase();
  return raw === "true" || raw === "1";
}

function isClerkMfaVerified(
  user: { twoFactorEnabled?: boolean; totpEnabled?: boolean; backupCodeEnabled?: boolean },
  sessionClaims?: Record<string, unknown> | null,
): boolean {
  const enrolled = user.twoFactorEnabled === true || user.totpEnabled === true;
  if (!enrolled) return false;
  // Clerk v2 JWTs include `fva: [firstFactorAge, secondFactorAge]` where -1 means 2nd factor was not verified.
  const fva = sessionClaims?.fva;
  if (Array.isArray(fva) && fva.length >= 2 && typeof fva[1] === "number" && fva[1] < 0) {
    return false;
  }
  return true;
}

// For non-browser clients that already present a Clerk-verifiable session,
// issue a short-lived API JWT. The authenticated Clerk subject is read from
// the verified request; client-supplied user IDs are never trusted.
router.post('/auth/clerk-exchange', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const decorated = getAuth(req);
  const authorization = req.get('authorization');
  if (!decorated.userId || !authorization || !/^Bearer [A-Za-z0-9._~-]{1,16384}$/.test(authorization))
    return res.status(401).json({ error: 'clerk_session_required' });
  try {
    // Same-origin cookies may be needed by the preview gateway. They are never
    // sufficient exchange authority: verify the supplied bearer independently
    // in a cookie-free request through the configured Clerk SDK client.
    const bearer = (await clerkClient.authenticateRequest(
      new Request(`${req.protocol}://${req.get('host')}${req.originalUrl}`, {
        method: 'POST', headers: { Authorization: authorization },
      }), { acceptsToken: 'session_token' },
    )).toAuth();
    if (!bearer || !bearer.userId || !bearer.sessionId)
      return res.status(401).json({ error: 'clerk_session_required' });
    if (bearer.userId !== decorated.userId ||
        ('sessionId' in decorated && decorated.sessionId && bearer.sessionId !== decorated.sessionId))
      return res.status(403).json({ error: 'clerk_identity_mismatch' });
    const clerkUserId = bearer.userId;
    const user = await clerkClient.users.getUser(clerkUserId);
    if (user.id !== clerkUserId) return res.status(403).json({ error: 'clerk_identity_mismatch' });
    const { email, isAdmin } = resolveClerkEmailIdentity(user);
    if (!email) return res.status(403).json({ error: 'verified_email_required' });
    const sessionClaims = (bearer as { sessionClaims?: Record<string, unknown> | null }).sessionClaims ?? null;
    const mfaVerified = isClerkMfaVerified(user as { twoFactorEnabled?: boolean; totpEnabled?: boolean }, sessionClaims);
    if (isAdmin && isCloudAdminMfaRequired() && !mfaVerified) {
      logSession({
        email,
        name: [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || undefined,
        eventType: 'clerk_signin_mfa_denied',
        success: false,
        isAdmin: true,
        hasSubscription: true,
        req,
        utmSource: 'clerk',
      });
      return res.status(403).json({
        error: 'admin_mfa_required',
        message: 'CMMC IA.L2-3.5.3 requires multifactor authentication for privileged cloud accounts. Enable TOTP or Passkey MFA in Clerk and sign in again.',
      });
    }
    if (shouldLogClerkSession(bearer.sessionId)) {
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || undefined;
      logSession({
        email,
        name: fullName,
        eventType: 'clerk_signin',
        success: true,
        isAdmin,
        hasSubscription: isAdmin,
        req,
        utmSource: 'clerk',
      });
    }
    const token = generateClerkExchangeToken(email, isAdmin, clerkUserId);
    return res.json({ token, email, isAdmin, mfaVerified, clerkUserId, clerkSessionId: bearer.sessionId });
  } catch (err: any) {
    // The request subject was already verified by Clerk middleware. A failed
    // user lookup is not proof that this browser credential is invalid.
    const status = err?.status;
    if (status === 404) return res.status(401).json({ error: 'clerk_verification_failed' });
    if (status === 429) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({ error: 'clerk_identity_rate_limited', retryAfterMs: 60_000 });
    }
    req.log?.warn?.({ providerStatus: typeof status === 'number' ? status : null }, 'Clerk identity lookup unavailable');
    return res.status(503).json({ error: 'clerk_identity_unavailable' });
  }
});

export default router;
