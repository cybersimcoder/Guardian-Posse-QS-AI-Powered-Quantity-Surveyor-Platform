import { Router } from 'express';
import { db, leadsTable, userSessionsTable, otpCodesTable } from '@workspace/db';
import { eq, desc, sql } from 'drizzle-orm';
import { stripeStorage } from '../stripeStorage';
import { sendWelcomeEmail, sendOtpEmail } from '../emailService';
import { generateToken } from '../middleware/security.js';

import { isAdminEmail } from '@workspace/admin-emails';
import { createHash, timingSafeEqual } from 'node:crypto';

const router = Router();
const TRIAL_DAYS = 14;
const ADMIN_KEY = process.env.ADMIN_KEY ?? null;
if (!ADMIN_KEY) {
  console.error('[auth] CRITICAL: ADMIN_KEY env var is not set — admin routes will return 403 until it is configured.');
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
setInterval(() => {
  db.delete(otpCodesTable).where(sql`${otpCodesTable.expiresAt} < NOW()`)
    .catch(err => console.error('OTP purge failed (non-fatal):', err));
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

// Insert-or-replace the active code for an email: stores the hash, resets the
// attempt counter and stamps TTL + last-sent.
async function upsertOtp(email: string, code: string): Promise<void> {
  const codeHash = hashOtp(code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  const lastSentAt = new Date();
  await db.insert(otpCodesTable)
    .values({ email, codeHash, expiresAt, attempts: 0, lastSentAt })
    .onConflictDoUpdate({
      target: otpCodesTable.email,
      set: { codeHash, expiresAt, attempts: 0, lastSentAt },
    });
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
  }).catch(err => console.error('Session log failed (non-fatal):', err));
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
      console.error('Welcome email failed (non-fatal):', err)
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
  const now = Date.now();
  const [existingOtp] = await db.select({ lastSentAt: otpCodesTable.lastSentAt })
    .from(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail)).limit(1);
  let otpRequested = false;
  if (!existingOtp || now - existingOtp.lastSentAt.getTime() >= OTP_RATE_LIMIT_MS) {
    const code = generateOtp();
    await upsertOtp(normalizedEmail, code);
    try {
      await sendOtpEmail(normalizedEmail, code);
      otpRequested = true;
    } catch (err) {
      console.error('OTP email failed on signup (non-fatal):', err);
      await db.delete(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail));
    }
  } else {
    // A code was sent recently — treat as already requested so the UI
    // skips straight to the verify step.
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
      console.error('Welcome email failed (non-fatal):', err)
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
  const now = Date.now();
  const [existing] = await db.select({ lastSentAt: otpCodesTable.lastSentAt })
    .from(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail)).limit(1);

  if (existing && now - existing.lastSentAt.getTime() < OTP_RATE_LIMIT_MS) {
    const wait = Math.ceil((OTP_RATE_LIMIT_MS - (now - existing.lastSentAt.getTime())) / 1000);
    logSession({ email: normalizedEmail, eventType: 'otp_rate_limited', success: false, isAdmin: false, hasSubscription: false, req });
    return res.status(429).json({ error: `Please wait ${wait}s before requesting another code.` });
  }

  const code = generateOtp();
  await upsertOtp(normalizedEmail, code);

  try {
    await sendOtpEmail(normalizedEmail, code);
    logSession({ email: normalizedEmail, eventType: 'otp_sent', success: true, isAdmin: false, hasSubscription: false, req });
    return res.json({ sent: true });
  } catch (err) {
    console.error('OTP email failed:', err);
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

  const [entry] = await db.select().from(otpCodesTable)
    .where(eq(otpCodesTable.email, normalizedEmail)).limit(1);
  if (!entry) {
    logSession({ email: normalizedEmail, eventType: 'otp_no_entry', success: false, isAdmin: false, hasSubscription: false, req });
    return res.status(400).json({ error: 'No sign-in code found for this email. Please request a new one.' });
  }

  if (Date.now() > entry.expiresAt.getTime()) {
    await db.delete(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail));
    logSession({ email: normalizedEmail, eventType: 'otp_expired', success: false, isAdmin: false, hasSubscription: false, req });
    return res.status(400).json({ error: 'Your code has expired. Please request a new one.' });
  }

  // Atomic attempt increment so concurrent verifies on different autoscale
  // instances can't slip past the attempt lock.
  const [bumped] = await db.update(otpCodesTable)
    .set({ attempts: sql`${otpCodesTable.attempts} + 1` })
    .where(eq(otpCodesTable.email, normalizedEmail))
    .returning({ attempts: otpCodesTable.attempts });
  const attempts = bumped?.attempts ?? entry.attempts + 1;
  if (attempts > MAX_ATTEMPTS) {
    await db.delete(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail));
    logSession({ email: normalizedEmail, eventType: 'otp_locked', success: false, isAdmin: false, hasSubscription: false, req });
    return res.status(429).json({ error: 'Too many attempts. Please request a new code.' });
  }

  if (!otpMatches(entry.codeHash, code)) {
    logSession({ email: normalizedEmail, eventType: 'otp_wrong_code', success: false, isAdmin: false, hasSubscription: false, req });
    return res.status(400).json({ error: `Incorrect code. ${MAX_ATTEMPTS - attempts + 1} attempt(s) remaining.` });
  }

  await db.delete(otpCodesTable).where(eq(otpCodesTable.email, normalizedEmail));

  // Admin emails get full access after OTP is verified — no subscription check needed.
  if (isAdminEmail(normalizedEmail)) {
    logSession({ email: normalizedEmail, eventType: 'signin', success: true, isAdmin: true, hasSubscription: true, req });
    const token = generateToken(normalizedEmail, true);
    return res.json({ active: true, isAdmin: true, token });
  }

  const status = await stripeStorage.getSubscriptionStatus(normalizedEmail);
  // Auto-start a 14-day trial for first-time OTP sign-ins so brand-new users
  // (Chris Stephens reported "email rejected" on /signin) have a path forward
  // instead of being bounced to pricing with no access.
  const trialStartedAt = status.active ? null : await ensureLeadWithTrial(normalizedEmail, req);
  const trial = computeTrialStatus(trialStartedAt ?? null);
  logSession({ email: normalizedEmail, eventType: 'signin', success: true, isAdmin: false, hasSubscription: status.active ?? false, req, utmSource, utmMedium, utmCampaign, referrer });
  const token = generateToken(normalizedEmail, false);
  return res.json({ ...status, ...trial, isAdmin: false, token });
});

// ── GET /admin/sessions ───────────────────────────────────────────────────
router.get('/admin/sessions', async (req, res) => {
  const adminKey = req.headers['x-admin-key'] as string | undefined;
  if (!ADMIN_KEY || adminKey !== ADMIN_KEY) return res.status(403).json({ error: 'Forbidden' });
  const sessions = await db.select().from(userSessionsTable).orderBy(desc(userSessionsTable.createdAt)).limit(500);
  return res.json(sessions);
});

// ── GET /admin/leads ──────────────────────────────────────────────────────
router.get('/admin/leads', async (req, res) => {
  const adminKey = req.headers['x-admin-key'] as string | undefined;
  if (!ADMIN_KEY || adminKey !== ADMIN_KEY) return res.status(403).json({ error: 'Forbidden' });
  const leads = await db.select().from(leadsTable).orderBy(desc(leadsTable.createdAt)).limit(500);
  return res.json(leads);
});

// ── GET /admin/stats ──────────────────────────────────────────────────────
router.get('/admin/stats', async (req, res) => {
  const adminKey = req.headers['x-admin-key'] as string | undefined;
  if (!ADMIN_KEY || adminKey !== ADMIN_KEY) return res.status(403).json({ error: 'Forbidden' });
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

export default router;
