// ─────────────────────────────────────────────────────────────────────────────
//  emailValidation.ts — the qualification gate's cheapest layer
//
//  Three-stage validator, ordered cheapest-first so we burn the least
//  budget on obviously-bad addresses:
//
//    1. Syntactic (RFC-5322-ish regex). O(1), no I/O.
//    2. DNS MX lookup via node `dns/promises`. O(1 round-trip), cached
//       by the kernel resolver. Catches dead/typo domains.
//    3. Confidence threshold. If the source enrichment (Apollo / Hunter)
//       supplied a confidence score, refuse anything below a configurable
//       cutoff. Apollo "verified" → 95, "guessed" → 50; Hunter ranges 0–100.
//
//  The 4th stage — actually probing the SMTP server (SMTP HELO/RCPT TO) —
//  is intentionally NOT done here. It's slow (multi-second per address),
//  rate-limited by every major receiver, and increasingly returns false
//  negatives because of greylisting. We rely on bounce-webhook feedback
//  instead: an address that lands in `recruiting_suppressions` with
//  reason='bounce' is filtered from future sends regardless of status.
//
//  This module has no DB dependency by design — it's a pure function over
//  (email, optional confidence) so the same code path works at ingestion
//  time, list-time, and inside tests.
// ─────────────────────────────────────────────────────────────────────────────

import { promises as dns } from "node:dns";

// ── Tunables ────────────────────────────────────────────────────────────────
// MIN_CONFIDENCE: Apollo "verified" returns 95, "guessed" returns 50.
// 70 is the conventional cutoff used by every B2B sales-tech vendor — high
// enough to drop "guessed" addresses, low enough to keep ones that any
// SMTP probe would also accept. Overridable via env so a recruiter can
// loosen during a discovery run without touching code.
const MIN_CONFIDENCE = Number(process.env.EMAIL_MIN_CONFIDENCE ?? "70");
// DNS_TIMEOUT_MS: an unresponsive resolver shouldn't block ingestion.
// Treat MX lookups that exceed this as `unknown` rather than `invalid` so
// we don't drop real candidates because the resolver was momentarily slow.
const DNS_TIMEOUT_MS = Number(process.env.EMAIL_DNS_TIMEOUT_MS ?? "1500");

// Cache MX lookups for the lifetime of the process so a 500-contact Apollo
// page that's largely one or two domains doesn't issue 500 DNS round-trips.
// Domains rarely lose MX records mid-run; if they do, the worst case is a
// stale `valid` until next restart, which is acceptable for ingestion.
const mxCache = new Map<string, boolean>();

// RFC-5322 is too permissive for any real-world UI, so we use the same
// "good-enough" production regex html5 spec uses for <input type=email>.
// It rejects display names, comments, IP-literals, etc. — none of which
// Apollo/Hunter produce anyway.
const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export type EmailStatus =
  | "valid"            // passed all three stages
  | "invalid_syntax"   // RFC-5322 regex rejected it
  | "invalid_domain"   // no MX records found for the domain
  | "low_confidence"   // confidence below MIN_CONFIDENCE
  | "unknown";         // transient (DNS timeout, etc.) — retryable

export interface ValidateEmailResult {
  status: EmailStatus;
  reason?: string;
  domain?: string;
}

async function withTimeout<T>(p: Promise<T>, ms: number, fallback: () => T): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback()), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Three-valued result: true=mx_or_a present, false=NXDOMAIN/NODATA (invalid),
// "timeout"=resolver didn't answer (retryable → unknown, not invalid).
type MxProbeResult = true | false | "timeout";

const TIMEOUT_SENTINEL = Symbol("dns-timeout");

async function withTimeoutOrSentinel<T>(p: Promise<T>, ms: number): Promise<T | typeof TIMEOUT_SENTINEL> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<typeof TIMEOUT_SENTINEL>((resolve) => {
    timer = setTimeout(() => resolve(TIMEOUT_SENTINEL), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function hasMxRecord(domain: string): Promise<MxProbeResult> {
  const cached = mxCache.get(domain);
  if (cached !== undefined) return cached;
  // Resolver lookup. We must distinguish:
  //   - definitive NXDOMAIN/NODATA → return false (invalid_domain)
  //   - timeout / SERVFAIL → return "timeout" (unknown, do NOT cache)
  // because treating a slow resolver as "invalid" would permanently
  // drop real candidates whenever DNS hiccups.
  let sawTimeout = false;
  try {
    const mxOrSentinel = await withTimeoutOrSentinel(dns.resolveMx(domain), DNS_TIMEOUT_MS);
    if (mxOrSentinel === TIMEOUT_SENTINEL) {
      sawTimeout = true;
    } else if (mxOrSentinel.length > 0) {
      mxCache.set(domain, true);
      return true;
    }
  } catch (err: any) {
    // ENOTFOUND/ENODATA → definitive, continue to A-record probe.
    // ESERVFAIL/ETIMEOUT/ECONNREFUSED → transient, treat as timeout.
    const code = err?.code as string | undefined;
    if (code === "ESERVFAIL" || code === "ETIMEOUT" || code === "ECONNREFUSED") sawTimeout = true;
  }
  // A-record fallback (RFC 5321 §5.1: domains without MX can still receive
  // mail via A record).
  try {
    const aOrSentinel = await withTimeoutOrSentinel(dns.resolve4(domain), DNS_TIMEOUT_MS);
    if (aOrSentinel === TIMEOUT_SENTINEL) {
      sawTimeout = true;
    } else {
      const ok = aOrSentinel.length > 0;
      if (ok) {
        mxCache.set(domain, true);
        return true;
      }
    }
  } catch (err: any) {
    const code = err?.code as string | undefined;
    if (code === "ESERVFAIL" || code === "ETIMEOUT" || code === "ECONNREFUSED") sawTimeout = true;
  }
  if (sawTimeout) return "timeout"; // unknown — do NOT cache
  mxCache.set(domain, false);
  return false;
}

/**
 * Validate an email address through the three-stage pipeline.
 *
 * @param email  Raw address (will be trimmed + lowercased internally).
 * @param confidence Optional 0–100 confidence from the enrichment source
 *                   (Apollo `email_status` → 95/50; Hunter `score` 0–100).
 *                   Undefined skips the confidence stage.
 */
export async function validateEmail(
  email: string | null | undefined,
  confidence?: number | null,
): Promise<ValidateEmailResult> {
  if (!email) return { status: "invalid_syntax", reason: "missing" };
  const addr = String(email).trim().toLowerCase();
  if (!EMAIL_RE.test(addr)) return { status: "invalid_syntax", reason: "regex" };
  const at = addr.lastIndexOf("@");
  const domain = addr.slice(at + 1);
  const probe = await hasMxRecord(domain);
  if (probe === false) return { status: "invalid_domain", reason: "no_mx", domain };
  if (probe === "timeout") return { status: "unknown", reason: "dns_timeout", domain };
  if (typeof confidence === "number" && confidence < MIN_CONFIDENCE) {
    return { status: "low_confidence", reason: `confidence_${confidence}_lt_${MIN_CONFIDENCE}`, domain };
  }
  return { status: "valid", domain };
}

/** Convenience: true iff the address is currently safe to email. */
export function isQualifiedEmailStatus(s: string | null | undefined): boolean {
  return s === "valid";
}
