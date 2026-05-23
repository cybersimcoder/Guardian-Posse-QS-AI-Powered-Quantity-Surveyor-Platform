// Zapier outbound webhook for finalized call transcripts.
//
// Fires once per recruiter call as soon as Twilio's transcription callback
// persists the text. The destination is a single Zapier "Catch Hook" URL
// configured via the ZAPIER_TRANSCRIPT_WEBHOOK_URL environment variable —
// no value means the feature is disabled and the helper is a no-op (so
// non-prod environments don't accidentally spam a real Zap).
//
// Design notes
// ------------
// • Fire-and-forget. Twilio doesn't care, and we never want a Zapier outage
//   to back-pressure the transcription callback. All errors are logged and
//   swallowed.
// • Single tenant. One Zap URL = one Drive destination. If we later need
//   per-recruiter routing we'll move this into platform_settings keyed by
//   owner_email — but that's premature today.
// • Payload is intentionally flat and stable: Zapier's UI lets users map
//   top-level fields by name, so renames downstream are breaking changes
//   for end users. Add new fields at the end; never repurpose old ones.
// • `suggestedFileTitle` is pre-computed here so the Zap can drop it
//   straight into a Google Drive "Create File" step without an extra
//   formatter — caller name + phone + ISO date + call id, sanitised for
//   filesystem use.

import { db } from "@workspace/db";
import { recruiterCallsTable, recruitingContactsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const ENV_KEY = "ZAPIER_TRANSCRIPT_WEBHOOK_URL";

export interface TranscriptWebhookPayload {
  /** Schema marker so a Zap built today still parses next year's payload. */
  event: "call.transcript.finalized";
  schemaVersion: 1;
  /** Suggested Drive file title — already sanitised, no extension. */
  suggestedFileTitle: string;
  /** ISO 8601 UTC, time the webhook fired (not the call time). */
  firedAt: string;

  call: {
    id: number;
    twilioCallSid: string | null;
    direction: string | null;
    status: string | null;
    fromNumber: string | null;
    toNumber: string;
    durationSec: number | null;
    recordingUrl: string | null;
    startedAt: string | null;   // ISO
    endedAt: string | null;     // ISO
  };

  contact: {
    id: number | null;
    fullName: string | null;
    email: string | null;
    phone: string | null;
    title: string | null;
    companyName: string | null;
    externalId: string | null;
  };

  transcript: {
    /** Full text. May be Twilio raw or "[transcription failed]"-style marker. */
    text: string;
    /** Character count for quick Zap branching ("skip empty calls"). */
    length: number;
  };
}

// Windows reserved device basenames — these are unusable as filenames even
// with an extension (e.g. "CON.txt" still resolves to the console device).
// Drive happily stores them in the cloud, but the moment a user with Drive
// for Desktop syncs the folder to a Windows machine the file becomes
// unopenable. Suffix with an underscore if we ever hit one.
const WIN_RESERVED = new Set([
  "CON", "PRN", "AUX", "NUL",
  "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
  "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
]);

// Filesystem-safe title. Drops anything that's awkward in Drive search or
// Windows file explorer (Drive users sync to local disks). Keeps spaces.
function sanitiseTitle(raw: string): string {
  let s = raw
    .replace(/[\\/:*?"<>|]/g, " ")      // illegal in Windows filenames
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, "") // C0 + DEL + C1 control chars
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);                     // Drive's title cap is generous; ours is conservative
  // Trailing dots/spaces are silently stripped by Windows Explorer, which
  // breaks Drive sync's round-trip ("Alice ." → "Alice" on download).
  s = s.replace(/[.\s]+$/, "");
  if (!s) return "call";
  // Guard reserved device basenames (CON, PRN, COM1, …). Compare on the
  // bare leading word, case-insensitive.
  const lead = s.split(/[\s.]/, 1)[0]?.toUpperCase() ?? "";
  if (WIN_RESERVED.has(lead)) s = "_" + s;
  return s;
}

function buildTitle(opts: {
  fullName: string | null;
  phone: string | null;
  toNumber: string;
  callId: number;
  when: Date;
}): string {
  const who = opts.fullName?.trim() || opts.phone?.trim() || opts.toNumber || "Unknown";
  const yyyy = opts.when.getUTCFullYear();
  const mm = String(opts.when.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(opts.when.getUTCDate()).padStart(2, "0");
  const hh = String(opts.when.getUTCHours()).padStart(2, "0");
  const mi = String(opts.when.getUTCMinutes()).padStart(2, "0");
  return sanitiseTitle(`${who} — ${yyyy}-${mm}-${dd} ${hh}-${mi}Z — call ${opts.callId}`);
}

/**
 * Post the finalised transcript + caller metadata to the configured Zapier
 * webhook. Safe to await or fire-and-forget — never throws. Returns true
 * if the webhook was actually delivered (2xx), false otherwise (including
 * "not configured", which is the most common false in dev).
 */
export async function fireTranscriptToZapier(callId: number): Promise<boolean> {
  const url = (process.env[ENV_KEY] ?? "").trim();
  if (!url) return false;                          // feature disabled
  // Refuse to POST a transcript anywhere other than Zapier's hook host.
  // Parse the URL properly rather than regex-matching so we can't be
  // fooled by userinfo tricks (https://hooks.zapier.com@evil.example/…)
  // or unusual schemes. Hostname must equal "hooks.zapier.com" exactly.
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    console.warn(`[zapier-hook] ${ENV_KEY} is not a valid URL — refusing to send`);
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== "hooks.zapier.com") {
    console.warn(`[zapier-hook] ${ENV_KEY} is not an https://hooks.zapier.com URL — refusing to send`);
    return false;
  }

  try {
    const [row] = await db
      .select({
        // call
        id: recruiterCallsTable.id,
        twilioCallSid: recruiterCallsTable.twilioCallSid,
        direction: recruiterCallsTable.direction,
        status: recruiterCallsTable.status,
        fromNumber: recruiterCallsTable.fromNumber,
        toNumber: recruiterCallsTable.toNumber,
        durationSec: recruiterCallsTable.durationSec,
        recordingUrl: recruiterCallsTable.recordingUrl,
        startedAt: recruiterCallsTable.startedAt,
        endedAt: recruiterCallsTable.endedAt,
        transcript: recruiterCallsTable.transcript,
        createdAt: recruiterCallsTable.createdAt,
        // contact (left-joined — may be null for ad-hoc dials)
        contactId: recruitingContactsTable.id,
        contactFullName: recruitingContactsTable.fullName,
        contactEmail: recruitingContactsTable.email,
        contactPhone: recruitingContactsTable.phone,
        contactTitle: recruitingContactsTable.title,
        contactCompany: recruitingContactsTable.companyName,
        contactExternalId: recruitingContactsTable.externalId,
      })
      .from(recruiterCallsTable)
      .leftJoin(
        recruitingContactsTable,
        eq(recruitingContactsTable.id, recruiterCallsTable.contactId),
      )
      .where(eq(recruiterCallsTable.id, callId))
      .limit(1);

    if (!row) {
      console.warn(`[zapier-hook] call id=${callId} not found — skipping`);
      return false;
    }

    const transcriptText = String(row.transcript ?? "").trim();
    const when = row.startedAt ?? row.createdAt ?? new Date();

    const payload: TranscriptWebhookPayload = {
      event: "call.transcript.finalized",
      schemaVersion: 1,
      firedAt: new Date().toISOString(),
      suggestedFileTitle: buildTitle({
        fullName: row.contactFullName ?? null,
        phone: row.contactPhone ?? row.toNumber ?? null,
        toNumber: row.toNumber,
        callId: row.id,
        when,
      }),
      call: {
        id: row.id,
        twilioCallSid: row.twilioCallSid ?? null,
        direction: row.direction ?? null,
        status: row.status ?? null,
        fromNumber: row.fromNumber ?? null,
        toNumber: row.toNumber,
        durationSec: row.durationSec ?? null,
        recordingUrl: row.recordingUrl ?? null,
        startedAt: row.startedAt ? row.startedAt.toISOString() : null,
        endedAt: row.endedAt ? row.endedAt.toISOString() : null,
      },
      contact: {
        id: row.contactId ?? null,
        fullName: row.contactFullName ?? null,
        email: row.contactEmail ?? null,
        phone: row.contactPhone ?? null,
        title: row.contactTitle ?? null,
        companyName: row.contactCompany ?? null,
        externalId: row.contactExternalId ?? null,
      },
      transcript: {
        text: transcriptText,
        length: transcriptText.length,
      },
    };

    // 10s timeout — Zapier hooks normally respond in under 1s, but we never
    // want a hung TCP connection to keep the Node event loop alive.
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 10_000);
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: ac.signal,
        redirect: "error", // hooks.zapier.com never 3xx-redirects; treat one as host hijack
      });
      if (!resp.ok) {
        console.warn(`[zapier-hook] call id=${callId} → HTTP ${resp.status}`);
        return false;
      }
      return true;
    } finally {
      clearTimeout(t);
    }
  } catch (err: any) {
    console.error(`[zapier-hook] call id=${callId} failed:`, err?.message ?? err);
    return false;
  }
}
