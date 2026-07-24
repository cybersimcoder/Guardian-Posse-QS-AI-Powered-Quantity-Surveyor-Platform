/**
 * SSRF Guard — URL allowlist/denylist for server-side fetch targets.
 *
 * Prevents Server-Side Request Forgery by blocking:
 *   • RFC 1918 private address space (10.x, 172.16-31.x, 192.168.x)
 *   • Cloud metadata endpoints (169.254.169.254, 100.100.100.200)
 *   • Loopback (127.x, ::1, 0.0.0.0)
 *   • IPv6 ULA / link-local (fc00::/7, fe80::/10)
 *   • Known data-exfiltration SaaS services (ngrok, webhook.site, etc.)
 *
 * Used by: webhook/register, any outbound fetch driven by user-controlled URLs.
 *
 * FAM-PT GP-#1033 (PTPT-CR — Pen Test Posture gate)
 */

// RFC 1918 / loopback / link-local / APIPA / CGN / wildcard
const PRIVATE_IP_RE = /^(10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|192\.168\.\d+\.\d+|127\.\d+\.\d+\.\d+|169\.254\.\d+\.\d+|100\.64\.\d+\.\d+|0\.0\.0\.0)$/;

// IPv6 loopback / link-local / ULA / IPv4-mapped loopback
const BLOCKED_IPV6_RE = /^(::1$|fe80:|fc[0-9a-f]{2}:|fd[0-9a-f]{2}:|::ffff:)/i;

// Known exfil / SSRF-abuse SaaS domains (partial match, startsWith/endsWith/includes)
const BLOCKED_DOMAIN_SEGMENTS = [
  "ngrok.io", "ngrok.app", "ngrok-free.app",
  "webhook.site", "webhookapp.com",
  "requestbin.com", "requestbin.net",
  "pipedream.net",
  "burpcollaborator.net",
  "interact.sh",
  "canarytokens.com",
  "hookbin.com",
  "beeceptor.com",
  "pipedream.com",
  "oast.pro", "oast.live", "oast.site", "oast.online", "oast.fun",
  "xip.io", "nip.io",                         // wildcard DNS that resolves to IPs
  "localtest.me",
  "127.0.0.1.nip.io",
];

// Specific dangerous hostnames (exact match)
const BLOCKED_HOSTS = new Set([
  "metadata.google.internal",
  "169.254.169.254",                           // AWS/GCP/Azure/Alibaba metadata
  "100.100.100.200",                           // Alibaba Cloud metadata
  "metadata.platformone.io",
  "169.254.170.2",                             // ECS container metadata
  "api.ec2.internal",
  "pastebin.com",
  "paste.ee",
  "hastebin.com",
  "termbin.com",
]);

export interface SsrfValidationResult {
  ok:      boolean;
  reason?: string;
}

/**
 * Validate a URL before using it as an outbound callback target.
 *
 * HONESTY: This is an APPLICATION-layer control. It does not substitute for
 * network-layer controls (firewall, VPC private endpoint rules). It provides
 * defense-in-depth against prompt-injection-driven SSRF attempts.
 */
export function validateCallbackUrl(raw: string): SsrfValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, reason: "URL is not parseable" };
  }

  // Protocol gate — only HTTPS allowed for outbound callbacks
  if (parsed.protocol !== "https:") {
    return {
      ok:     false,
      reason: `Only HTTPS callbacks are permitted (got: ${parsed.protocol})`,
    };
  }

  const hostname = parsed.hostname.toLowerCase();

  // Exact hostname block
  if (BLOCKED_HOSTS.has(hostname)) {
    return { ok: false, reason: `Blocked host: ${hostname}` };
  }

  // Private / loopback IP block
  if (PRIVATE_IP_RE.test(hostname)) {
    return { ok: false, reason: `Private/reserved IP range blocked: ${hostname}` };
  }

  // IPv6 private/loopback
  if (BLOCKED_IPV6_RE.test(hostname)) {
    return { ok: false, reason: `Private IPv6 range blocked: ${hostname}` };
  }

  // Known exfil SaaS segments
  for (const seg of BLOCKED_DOMAIN_SEGMENTS) {
    if (hostname === seg || hostname.endsWith(`.${seg}`)) {
      return { ok: false, reason: `Blocked exfil domain: ${hostname} (matches ${seg})` };
    }
  }

  // Catch IP-as-hostname patterns that regex might miss (decimal/octal/hex)
  // e.g. http://2130706433 = 127.0.0.1
  if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname)) {
    return { ok: false, reason: `Numeric/hex IP addresses are not permitted: ${hostname}` };
  }

  return { ok: true };
}

/**
 * Assert a URL is safe; throw on failure with a descriptive message.
 * Use in route handlers where you want an exception rather than a result object.
 */
export function assertCallbackUrlSafe(raw: string): void {
  const r = validateCallbackUrl(raw);
  if (!r.ok) throw new Error(`SSRF guard: ${r.reason}`);
}

/**
 * Allowlist-mode validation.
 *
 * When `PENTEST_WEBHOOK_ALLOWLIST` is configured (comma-separated domains),
 * a callback URL is only accepted if its hostname exactly matches or is a
 * subdomain of one of those domains — AND passes the denylist checks.
 *
 * Example:
 *   PENTEST_WEBHOOK_ALLOWLIST=gpcybersecurity.com,partners.guardianposse.com
 *
 * If the env var is not set, this falls back to denylist-only mode (less secure).
 * HONESTY: denylist-only cannot enumerate all attacker domains. In production,
 * always set PENTEST_WEBHOOK_ALLOWLIST to known partner endpoints.
 */
export function validateCallbackUrlAllowlist(raw: string): SsrfValidationResult {
  // Always apply denylist first
  const base = validateCallbackUrl(raw);
  if (!base.ok) return base;

  const allowlist = (process.env.PENTEST_WEBHOOK_ALLOWLIST ?? "")
    .split(",")
    .map(d => d.trim().toLowerCase())
    .filter(Boolean);

  if (allowlist.length === 0) {
    // No allowlist configured → denylist-only (warn via result shape)
    return {
      ok:     true,
      reason: "WARN: No PENTEST_WEBHOOK_ALLOWLIST configured. Denylist-only mode is less secure.",
    };
  }

  let parsed: URL;
  try { parsed = new URL(raw); } catch { return { ok: false, reason: "Unparseable URL" }; }
  const hostname = parsed.hostname.toLowerCase();

  const allowed = allowlist.some(
    domain => hostname === domain || hostname.endsWith(`.${domain}`)
  );

  if (!allowed) {
    return {
      ok:     false,
      reason: `Domain '${hostname}' is not on the approved webhook allowlist (${allowlist.join(", ")})`,
    };
  }
  return { ok: true };
}

export function assertCallbackUrlAllowlistSafe(raw: string): void {
  const r = validateCallbackUrlAllowlist(raw);
  if (!r.ok) throw new Error(`SSRF allowlist guard: ${r.reason}`);
}
