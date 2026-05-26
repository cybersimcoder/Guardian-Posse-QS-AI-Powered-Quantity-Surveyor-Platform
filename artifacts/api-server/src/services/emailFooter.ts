// ─────────────────────────────────────────────────────────────────────────────
//  emailFooter.ts — CAN-SPAM compliance footer + one-click unsubscribe token
//
//  Every outbound recruiter email goes through `appendComplianceFooter`. The
//  footer contains the three CAN-SPAM essentials:
//    1. A physical postal address (15 U.S.C. § 7704(a)(5)(A)(iii)).
//    2. Clear identification that the message is commercial outreach
//       (the "You're receiving this..." line).
//    3. A working, free, no-extra-info unsubscribe mechanism.
//
//  The unsubscribe link is an HMAC-signed token (no DB write at click time
//  required to verify provenance). Token shape:
//
//      base64url(cid + "." + mid + "." + iat) + "." + base64url(hmac)
//
//  where cid = contactId, mid = messageId, iat = issued-at epoch seconds.
//  The signing key is SESSION_SECRET (already used elsewhere for cookies);
//  a future rotation just invalidates outstanding tokens (the verify-side
//  returns false and the user falls back to clicking again).
//
//  Why HMAC and not a random DB token: we want the unsubscribe link to
//  work even if the recipient forwards the email to a colleague, archives
//  it, or clicks it weeks later. A stateless signed token avoids a DB
//  lookup at click time and has no expiry by design — CAN-SPAM requires
//  the mechanism to keep working for at least 30 days after the send.
// ─────────────────────────────────────────────────────────────────────────────

import crypto from "node:crypto";

const PLACEHOLDER_ADDRESS = "Kojie AI · PO Box (set COMPLIANCE_POSTAL_ADDRESS) · United States";

export function getPostalAddress(): string {
  return process.env.COMPLIANCE_POSTAL_ADDRESS?.trim() || PLACEHOLDER_ADDRESS;
}

function signingKey(): string {
  const k = process.env.SESSION_SECRET || process.env.UNSUBSCRIBE_SECRET || "";
  if (!k) {
    // Hard fail at first send rather than silently issuing tokens that
    // anyone can forge. The api-server already requires SESSION_SECRET
    // for cookies, so in practice this branch only fires in dev when an
    // operator hasn't configured the env.
    throw new Error("SESSION_SECRET (or UNSUBSCRIBE_SECRET) must be set to sign unsubscribe tokens");
  }
  return k;
}

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(s: string): Buffer {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}

export interface UnsubscribeTokenPayload {
  contactId: number;
  messageId: number | null;
  /** issued-at epoch seconds */
  iat: number;
}

export function signUnsubscribeToken(p: { contactId: number; messageId: number | null }): string {
  const payload: UnsubscribeTokenPayload = {
    contactId: p.contactId,
    messageId: p.messageId,
    iat: Math.floor(Date.now() / 1000),
  };
  const body = b64url(JSON.stringify(payload));
  const sig = b64url(crypto.createHmac("sha256", signingKey()).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyUnsubscribeToken(token: string | null | undefined): UnsubscribeTokenPayload | null {
  if (!token || typeof token !== "string") return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  let expected: string;
  try {
    expected = b64url(crypto.createHmac("sha256", signingKey()).update(body).digest());
  } catch {
    return null;
  }
  // Constant-time compare to defeat timing oracles. Length mismatch ⇒ false.
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(b64urlDecode(body).toString("utf8")) as UnsubscribeTokenPayload;
    if (!payload || typeof payload.contactId !== "number") return null;
    return payload;
  } catch {
    return null;
  }
}

function publicBaseUrl(): string {
  // REPLIT_DEV_DOMAIN is set in dev; PUBLIC_BASE_URL overrides for prod.
  const override = process.env.PUBLIC_BASE_URL?.trim();
  if (override) return override.replace(/\/$/, "");
  const dev = process.env.REPLIT_DEV_DOMAIN?.trim();
  if (dev) return `https://${dev}`;
  return "https://kojie.works";
}

export interface FooterInput {
  /** Markdown/plain body the LLM produced. */
  bodyMd: string;
  contactId: number;
  /** Null on first-touch sends, set once the message row is persisted. */
  messageId: number | null;
  /** Optional override (testing). Defaults to public base + /api/unsubscribe. */
  unsubscribeBaseUrl?: string;
}

export interface FooterOutput {
  bodyMd: string;
  bodyText: string;
  bodyHtml: string;
  /** Full https://...?t=... URL — also used as the List-Unsubscribe header. */
  unsubscribeUrl: string;
  /** RFC 8058 one-click POST endpoint. Same URL, served by POST handler. */
  unsubscribeOneClickUrl: string;
}

/**
 * Wrap the LLM body with the legally-required footer + signed unsubscribe
 * link. Returns parallel md/text/html so callers can pick the right one
 * for their transport (Gmail SMTP needs both text + html).
 */
export function appendComplianceFooter(input: FooterInput): FooterOutput {
  const token = signUnsubscribeToken({ contactId: input.contactId, messageId: input.messageId });
  const base = input.unsubscribeBaseUrl ?? `${publicBaseUrl()}/api/unsubscribe`;
  const unsubscribeUrl = `${base}?t=${encodeURIComponent(token)}`;
  const postal = getPostalAddress();
  const why = "You're receiving this because Kojie AI's talent scout identified your public profile as a potential match for an open role.";
  const footerMd =
    `\n\n---\n` +
    `${why}\n\n` +
    `Unsubscribe: ${unsubscribeUrl}\n` +
    `${postal}`;
  const footerText = footerMd;
  // HTML footer escapes the body bits and renders the link as <a>.
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const footerHtml =
    `<hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0 12px"/>` +
    `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:12px;line-height:1.5;color:#6b7280">` +
      `<div>${esc(why)}</div>` +
      `<div style="margin-top:6px"><a href="${esc(unsubscribeUrl)}" style="color:#6b7280;text-decoration:underline">Unsubscribe</a></div>` +
      `<div style="margin-top:6px">${esc(postal)}</div>` +
    `</div>`;
  return {
    bodyMd: input.bodyMd + footerMd,
    bodyText: input.bodyMd + footerText,
    bodyHtml: footerHtml, // appended by caller after rendering body
    unsubscribeUrl,
    unsubscribeOneClickUrl: unsubscribeUrl,
  };
}
