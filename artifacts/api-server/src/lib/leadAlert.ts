// Lead alert — SMS notification via Twilio when a new connection lands.
// Dormant-until-configured: requires ALERT_PHONE_NUMBER env var.
// Uses the Replit-managed Twilio connector (same as voice.ts) — no extra secrets needed.

import { getTwilioClient, getTwilioFromNumber } from "./voiceClient.js";

const ALERT_TO = process.env.ALERT_PHONE_NUMBER ?? null;

if (!ALERT_TO) {
  console.warn("[leadAlert] ALERT_PHONE_NUMBER not set — lead SMS alerts dormant. Set this env var to activate.");
}

const INTENT_LABEL: Record<string, string> = {
  "cta-book-demo":  "📅 Demo request",
  "cta-spec-sheet": "📄 Spec sheet grab",
  "cta-pilot-30":   "🚀 30-day pilot start",
  "verigate-spec":  "📄 VeriGate spec download",
};

export interface LeadAlertPayload {
  name?: string | null;
  email: string;
  source?: string | null;
  magnetDownloaded?: string | null;
}

export async function sendLeadAlert(lead: LeadAlertPayload): Promise<void> {
  if (!ALERT_TO) return;

  const intent = lead.source ? (INTENT_LABEL[lead.source] ?? lead.source) : "unknown";
  const who    = lead.name?.trim() ? `${lead.name.trim()} <${lead.email}>` : lead.email;
  const magnet = lead.magnetDownloaded ? `\nAsset: ${lead.magnetDownloaded}` : "";

  const body =
    `🛡️ Guardian Posse — new connection\n` +
    `${intent}\n` +
    `${who}${magnet}\n` +
    `Time: ${new Date().toLocaleString("en-US", { timeZone: "America/Chicago", hour12: true })} CT`;

  try {
    const [client, from] = await Promise.all([getTwilioClient(), getTwilioFromNumber()]);
    await client.messages.create({ body, from, to: ALERT_TO });
    console.log(`[leadAlert] SMS sent → ${ALERT_TO} (${lead.email})`);
  } catch (err) {
    console.error("[leadAlert] SMS failed (non-fatal):", (err as Error).message);
  }
}
