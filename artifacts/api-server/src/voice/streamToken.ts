// HMAC-signed short-lived URL token for Twilio Media Streams upgrades.
//
// Twilio dials the wss:// URL we hand to <Connect><Stream/>; once the
// WebSocket upgrade happens the handshake is bare (no X-Twilio-Signature
// header). So the trust boundary moves into the URL itself: we embed a
// time-bounded HMAC token tied to (callId, expiry) signed with the same
// Twilio auth_token we already use to verify TwiML POSTs.
//
// Why reuse the auth_token instead of a fresh secret? Two reasons:
//   1. It's already a shared secret with Twilio and is already required
//      to be present on the connector — no new env var for ops to babysit.
//   2. Compromise scope is unchanged. If auth_token leaks, the attacker
//      can already forge TwiML callbacks. Forging stream URLs adds
//      nothing new.
//
// Token shape:  `<expiryMillis>.<base64url-hmacsha256>`
// HMAC input :  `${callId}|${expiryMillis}`

import { createHmac, timingSafeEqual } from "node:crypto";

/** Default validity window: 3 minutes from creation.
 *
 *  Twilio dials the outbound call within seconds of POST /Calls, then
 *  fetches our TwiML, then opens the Media Stream — all of which
 *  typically completes within 5–15s. 3 minutes is a comfortable upper
 *  bound that still cuts the replay window down to almost nothing if
 *  the wss URL ever leaks (e.g. via a debug log). */
const DEFAULT_TTL_MS = 3 * 60 * 1000;

function b64urlEncode(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(s: string): Buffer {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}

export function signStreamToken(opts: {
  callId: number;
  secret: string;
  ttlMs?: number;
}): string {
  const expiry = Date.now() + (opts.ttlMs ?? DEFAULT_TTL_MS);
  const input = `${opts.callId}|${expiry}`;
  const hmac = createHmac("sha256", opts.secret).update(input).digest();
  return `${expiry}.${b64urlEncode(hmac)}`;
}

export type StreamTokenVerifyResult =
  | { ok: true; expiry: number }
  | { ok: false; reason: "malformed" | "expired" | "bad_signature" };

export function verifyStreamToken(opts: {
  token: string;
  callId: number;
  secret: string;
}): StreamTokenVerifyResult {
  const dot = opts.token.indexOf(".");
  if (dot <= 0 || dot === opts.token.length - 1) return { ok: false, reason: "malformed" };
  const expiryStr = opts.token.slice(0, dot);
  const sigB64 = opts.token.slice(dot + 1);
  const expiry = Number(expiryStr);
  if (!Number.isFinite(expiry) || expiry <= 0) return { ok: false, reason: "malformed" };
  if (Date.now() > expiry) return { ok: false, reason: "expired" };

  const expected = createHmac("sha256", opts.secret)
    .update(`${opts.callId}|${expiry}`)
    .digest();
  let provided: Buffer;
  try {
    provided = b64urlDecode(sigB64);
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (provided.length !== expected.length) return { ok: false, reason: "bad_signature" };
  if (!timingSafeEqual(provided, expected)) return { ok: false, reason: "bad_signature" };
  return { ok: true, expiry };
}
