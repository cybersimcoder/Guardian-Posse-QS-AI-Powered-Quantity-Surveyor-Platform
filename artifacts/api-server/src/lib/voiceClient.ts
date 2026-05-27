// Voice integrations: Twilio (dial-out + recording) + ElevenLabs (TTS).
// Both credentials come from Replit-managed connectors — no manual secrets.
//
// Fetched lazily and cached for 1 hour. Credentials are rotated by Replit so
// we re-fetch on cache expiry; a 401/403 from either provider also forces a
// refresh on the next call.

import twilio from "twilio";
import { validateRequest } from "twilio/lib/webhooks/webhooks.js";

type TwilioCreds = {
  accountSid: string;
  apiKey: string;
  apiKeySecret: string;
  authToken?: string;
  phoneNumber: string;
};

type ElevenLabsCreds = {
  apiKey: string;
};

let twilioCache: { creds: TwilioCreds; expiresAt: number } | null = null;
let elevenLabsCache: { creds: ElevenLabsCreds; expiresAt: number } | null = null;
const TTL_MS = 60 * 60 * 1000;

function getReplitToken(): string {
  const id = process.env.REPL_IDENTITY;
  const renew = process.env.WEB_REPL_RENEWAL;
  if (id) return "repl " + id;
  if (renew) return "depl " + renew;
  throw new Error("X-Replit-Token not found for repl/depl");
}

async function fetchConnectorSettings(connectorName: string): Promise<any> {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  if (!hostname) throw new Error("REPLIT_CONNECTORS_HOSTNAME not set");
  const url = `https://${hostname}/api/v2/connection?include_secrets=true&connector_names=${connectorName}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "X-Replit-Token": getReplitToken() },
  });
  if (!res.ok) {
    throw new Error(`Connector fetch failed (${connectorName}): HTTP ${res.status}`);
  }
  const body = (await res.json()) as { items?: Array<{ settings?: any }> };
  const item = body?.items?.[0];
  if (!item?.settings) throw new Error(`${connectorName} not connected`);
  return item.settings;
}

export async function getTwilioCreds(force = false): Promise<TwilioCreds> {
  if (!force && twilioCache && Date.now() < twilioCache.expiresAt) {
    return twilioCache.creds;
  }
  const s = await fetchConnectorSettings("twilio");
  if (!s.account_sid || !s.api_key || !s.api_key_secret) {
    throw new Error("Twilio not connected — missing account_sid/api_key/api_key_secret");
  }
  // The Replit-managed Twilio connector exposes account_sid + API
  // key/secret + phone_number, but NOT the account auth_token (because
  // Twilio's own dashboard doesn't surface it after first display). The
  // auth_token is required to validate X-Twilio-Signature on incoming
  // webhooks (API key secret cannot be substituted — Twilio always
  // signs with the account auth_token). Fall back to a workspace
  // secret so operators can paste it in once. Order: connector field
  // (future-proof) → TWILIO_AUTH_TOKEN env var.
  const creds: TwilioCreds = {
    accountSid: s.account_sid,
    apiKey: s.api_key,
    apiKeySecret: s.api_key_secret,
    authToken: s.auth_token || process.env.TWILIO_AUTH_TOKEN || undefined,
    phoneNumber: s.phone_number,
  };
  twilioCache = { creds, expiresAt: Date.now() + TTL_MS };
  return creds;
}

export async function getTwilioClient() {
  const { accountSid, apiKey, apiKeySecret } = await getTwilioCreds();
  return twilio(apiKey, apiKeySecret, { accountSid });
}

export async function getTwilioFromNumber(): Promise<string> {
  return (await getTwilioCreds()).phoneNumber;
}

export async function getElevenLabsCreds(force = false): Promise<ElevenLabsCreds | null> {
  if (!force && elevenLabsCache && Date.now() < elevenLabsCache.expiresAt) {
    return elevenLabsCache.creds;
  }
  try {
    const s = await fetchConnectorSettings("elevenlabs");
    const key = s.api_key || s.apiKey || s.access_token;
    if (!key) return null;
    const creds = { apiKey: key };
    elevenLabsCache = { creds, expiresAt: Date.now() + TTL_MS };
    return creds;
  } catch {
    // ElevenLabs not connected yet — caller should fall back to <Say>.
    return null;
  }
}

// Synthesize speech via ElevenLabs. Returns MP3 bytes, or null if ElevenLabs
// is not connected (caller falls back to Twilio's <Say> verb).
export async function synthesizeOpener(
  text: string,
  voiceId: string,
): Promise<{ audio: Buffer; provider: "elevenlabs" } | null> {
  const creds = await getElevenLabsCreds();
  if (!creds) return null;
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": creds.apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: "eleven_turbo_v2_5",
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`ElevenLabs TTS failed: HTTP ${res.status} ${detail.slice(0, 200)}`);
  }
  const ab = await res.arrayBuffer();
  return { audio: Buffer.from(ab), provider: "elevenlabs" };
}

export async function listElevenLabsVoices(): Promise<Array<{ id: string; name: string; category?: string }>> {
  const creds = await getElevenLabsCreds();
  if (!creds) return [];
  const res = await fetch("https://api.elevenlabs.io/v1/voices", {
    headers: { "xi-api-key": creds.apiKey, Accept: "application/json" },
  });
  if (!res.ok) return [];
  const body = (await res.json().catch(() => ({}))) as { voices?: any[] };
  const voices = Array.isArray(body?.voices) ? body.voices : [];
  return voices.map((v: any) => ({
    id: String(v.voice_id),
    name: String(v.name || v.voice_id),
    category: v.category,
  }));
}

// Validate that an incoming request was actually signed by Twilio.
// Uses the connector's `auth_token` (Twilio's account-level secret).
// Returns false (rejecting) if auth_token is not present on the connector —
// fail-closed: better to drop the callback than accept a forged one.
export async function verifyTwilioSignature(opts: {
  signature: string | undefined;
  url: string;        // exact URL Twilio called (must match what we registered)
  params: Record<string, any>; // parsed form body for POST, or {} for GET
}): Promise<boolean> {
  if (!opts.signature) return false;
  const { authToken } = await getTwilioCreds();
  if (!authToken) {
    console.warn("[voice] No Twilio auth_token on connector — cannot verify webhook signature");
    return false;
  }
  try {
    const ok = validateRequest(authToken, opts.signature, opts.url, opts.params || {});
    if (!ok) {
      console.warn(
        "[voice] Twilio sig MISMATCH",
        JSON.stringify({
          url: opts.url,
          sigPrefix: opts.signature.slice(0, 12),
          tokenLen: authToken.length,
          paramKeys: Object.keys(opts.params || {}),
        }),
      );
    }
    return ok;
  } catch (err: any) {
    console.warn("[voice] Twilio signature validation threw:", err?.message);
    return false;
  }
}

// The public host that Twilio will call back into for TwiML + status events.
// In dev: workspace proxy domain. In prod: deployed .replit.app domain. Both
// reach the api-server through `/api-server/api/...` (matches the prefix used
// by the stripe webhook).
export function getPublicApiBase(): string {
  const domain = process.env.REPLIT_DOMAINS?.split(",")[0]?.trim();
  if (!domain) throw new Error("REPLIT_DOMAINS not set — cannot build Twilio callback URLs");
  return `https://${domain}/api-server/api`;
}
