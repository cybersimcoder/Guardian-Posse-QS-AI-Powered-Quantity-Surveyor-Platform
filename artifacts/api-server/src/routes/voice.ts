// Outbound voice calls for Kojie Talent Scout — Twilio + ElevenLabs.
//
// Phase-1 scope: dial a number, play a pre-generated opener (ElevenLabs MP3
// or Twilio <Say> fallback), record the candidate's reply, surface the
// recording + duration in the Calls page. No bidirectional WebSocket Media
// Streams or LLM dialog loop yet — that's phase-2.
//
// Security: mounted under `optionalAuth` like the rest of recruiting, but the
// mutating route `POST /api/voice/calls` additionally requires an admin
// email (same allowlist as stripe.ts). TwiML callback endpoints accept
// unauthenticated POSTs from Twilio — they only mutate the row whose `:id`
// is in the URL and they don't return any sensitive data.

import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { recruiterCallsTable, recruitingContactsTable } from "@workspace/db";
import { eq, desc, sql, and, isNull } from "drizzle-orm";

// Sentinel persisted to recruiter_calls.transcript when Twilio reports
// TranscriptionStatus=failed. Centralized so the write site and the
// "can-be-replaced-by-late-success" compare site never drift apart.
const TRANSCRIPT_FAILED_MARKER = "[transcription failed]";
import {
  getTwilioClient,
  getTwilioFromNumber,
  getTwilioCreds,
  synthesizeOpener,
  listElevenLabsVoices,
  getPublicApiBase,
  verifyTwilioSignature,
} from "../lib/voiceClient.js";
import { ADMIN_EMAILS, getUserEmail } from "../middleware/security.js";
import { chat } from "../lib/aiClient.js";
import {
  CALL_COMPLIANCE_SYSTEM_PROMPT,
  CALL_COMPLIANCE_GUIDE_MD,
  normalizeCompliance,
  isComplianceFail,
  type CallCompliance,
} from "../services/callComplianceGuide.js";
import { fireTranscriptToZapier } from "../lib/zapierWebhook.js";
import { fireTranscriptToAtlas } from "../lib/atlasWebhook.js";

const router: IRouter = Router();

function isAdminReq(req: any): boolean {
  const email = getUserEmail(req);
  return !!email && ADMIN_EMAILS.includes(email);
}

// ── Voices for the picker ────────────────────────────────────────────────────
router.get("/voice/voices", async (_req, res) => {
  try {
    const voices = await listElevenLabsVoices();
    res.json({ voices, connected: voices.length > 0 });
  } catch (err: any) {
    res.json({ voices: [], connected: false, error: err?.message });
  }
});

// ── List calls (admin only) ──────────────────────────────────────────────────
router.get("/voice/calls", async (req, res) => {
  if (!isAdminReq(req)) return res.status(403).json({ error: "Admin only" });
  try {
    const contactId = req.query.contactId ? Number(req.query.contactId) : null;
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    // Explicit column projection — never SELECT the opener_audio BYTEA
    // blob, which can be hundreds of KB per row. Listing 100 rows with the
    // blob included would pull tens of MB from Postgres on every poll.
    const cols = {
      id: recruiterCallsTable.id,
      contactId: recruiterCallsTable.contactId,
      sequenceId: recruiterCallsTable.sequenceId,
      twilioCallSid: recruiterCallsTable.twilioCallSid,
      direction: recruiterCallsTable.direction,
      status: recruiterCallsTable.status,
      fromNumber: recruiterCallsTable.fromNumber,
      toNumber: recruiterCallsTable.toNumber,
      startedAt: recruiterCallsTable.startedAt,
      answeredAt: recruiterCallsTable.answeredAt,
      endedAt: recruiterCallsTable.endedAt,
      durationSec: recruiterCallsTable.durationSec,
      recordingUrl: recruiterCallsTable.recordingUrl,
      recordingSid: recruiterCallsTable.recordingSid,
      transcript: recruiterCallsTable.transcript,
      aiSummary: recruiterCallsTable.aiSummary,
      openerScript: recruiterCallsTable.openerScript,
      voiceId: recruiterCallsTable.voiceId,
      voiceProvider: recruiterCallsTable.voiceProvider,
      createdBy: recruiterCallsTable.createdBy,
      createdAt: recruiterCallsTable.createdAt,
    };
    const rows = contactId
      ? await db.select(cols).from(recruiterCallsTable)
          .where(eq(recruiterCallsTable.contactId, contactId))
          .orderBy(desc(recruiterCallsTable.createdAt)).limit(limit)
      : await db.select(cols).from(recruiterCallsTable)
          .orderBy(desc(recruiterCallsTable.createdAt)).limit(limit);
    res.json({ calls: rows });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to list calls" });
  }
});

router.get("/voice/calls/:id", async (req, res) => {
  if (!isAdminReq(req)) return res.status(403).json({ error: "Admin only" });
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: "Bad id" });
    // Same projection as list — never expose the audio BYTEA over JSON.
    const [row] = await db.select({
      id: recruiterCallsTable.id,
      contactId: recruiterCallsTable.contactId,
      sequenceId: recruiterCallsTable.sequenceId,
      twilioCallSid: recruiterCallsTable.twilioCallSid,
      direction: recruiterCallsTable.direction,
      status: recruiterCallsTable.status,
      fromNumber: recruiterCallsTable.fromNumber,
      toNumber: recruiterCallsTable.toNumber,
      startedAt: recruiterCallsTable.startedAt,
      answeredAt: recruiterCallsTable.answeredAt,
      endedAt: recruiterCallsTable.endedAt,
      durationSec: recruiterCallsTable.durationSec,
      recordingUrl: recruiterCallsTable.recordingUrl,
      recordingSid: recruiterCallsTable.recordingSid,
      transcript: recruiterCallsTable.transcript,
      aiSummary: recruiterCallsTable.aiSummary,
      openerScript: recruiterCallsTable.openerScript,
      voiceId: recruiterCallsTable.voiceId,
      voiceProvider: recruiterCallsTable.voiceProvider,
      createdBy: recruiterCallsTable.createdBy,
      createdAt: recruiterCallsTable.createdAt,
    }).from(recruiterCallsTable)
      .where(eq(recruiterCallsTable.id, id)).limit(1);
    if (!row) return res.status(404).json({ error: "Not found" });
    res.json({ call: row });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to fetch call" });
  }
});

// ── Place outbound call ──────────────────────────────────────────────────────
router.post("/voice/calls", async (req, res) => {
  if (!isAdminReq(req)) return res.status(403).json({ error: "Admin only" });
  try {
    const { to, openerScript, voiceId: requestedVoiceId, contactId, sequenceId } = req.body ?? {};
    // Default to ElevenLabs "Adam" — a premade professional American-English
    // male voice included with every ElevenLabs account. Client can override
    // (pick another voice) or pass "twilio-say" to force the Polly fallback.
    const DEFAULT_VOICE_ID = "pNInz6obpgDQGcFmaJgB";
    const voiceId = (typeof requestedVoiceId === "string" && requestedVoiceId.length > 0)
      ? requestedVoiceId
      : DEFAULT_VOICE_ID;
    if (!to || typeof to !== "string") {
      return res.status(400).json({ error: "Missing 'to' phone number" });
    }
    if (!openerScript || typeof openerScript !== "string" || openerScript.length < 3) {
      return res.status(400).json({ error: "Missing 'openerScript'" });
    }
    // Twilio requires E.164. Best-effort guard: must start with '+' and >=8 digits.
    const cleanTo = to.trim();
    if (!/^\+[0-9]{8,15}$/.test(cleanTo.replace(/[ \-()]/g, ""))) {
      return res.status(400).json({ error: "Phone must be E.164 (e.g. +14155551234)" });
    }
    const normalizedTo = cleanTo.replace(/[ \-()]/g, "");

    const fromNumber = await getTwilioFromNumber();
    if (!fromNumber) return res.status(503).json({ error: "Twilio phone number not configured on the connector" });

    // Try ElevenLabs TTS; fall back to Twilio's <Say> verb so the system is
    // usable even before ElevenLabs OAuth is completed.
    let openerAudio: Buffer | null = null;
    let voiceProvider: "elevenlabs" | "twilio-say" = "twilio-say";
    let resolvedVoiceId: string | null = null;
    if (voiceId && typeof voiceId === "string" && voiceId !== "twilio-say") {
      try {
        const synth = await synthesizeOpener(openerScript, voiceId);
        if (synth) {
          openerAudio = synth.audio;
          voiceProvider = "elevenlabs";
          resolvedVoiceId = voiceId;
        }
      } catch (err: any) {
        // Log and fall through to <Say>.
        console.warn("[voice] ElevenLabs TTS failed, falling back to <Say>:", err?.message);
      }
    }

    const createdBy = getUserEmail(req);
    const [inserted] = await db.insert(recruiterCallsTable).values({
      contactId: contactId ? Number(contactId) : null,
      sequenceId: sequenceId ? Number(sequenceId) : null,
      toNumber: normalizedTo,
      fromNumber,
      status: "queued",
      openerScript,
      openerAudio,
      voiceId: resolvedVoiceId,
      voiceProvider,
      createdBy,
    }).returning({ id: recruiterCallsTable.id });

    const callId = inserted.id;
    const base = getPublicApiBase();
    const twimlUrl = `${base}/voice/twiml/connect/${callId}`;
    const statusCb = `${base}/voice/twiml/status/${callId}`;
    const recordingCb = `${base}/voice/twiml/recording/${callId}`;

    const client = await getTwilioClient();
    // NOTE: we deliberately do NOT set `record: true` on the call itself.
    // Full-call recording would race with the TwiML <Record> verb (which
    // captures only the candidate's reply segment) and overwrite
    // `recordingUrl` non-deterministically. Keeping only the in-TwiML
    // <Record> ensures the saved recording is exactly what we said it is:
    // the candidate's 60s reply to the opener.
    void recordingCb; // recordingCb is wired into the TwiML <Record> verb instead.
    const call = await client.calls.create({
      to: normalizedTo,
      from: fromNumber,
      url: twimlUrl,
      method: "GET",
      statusCallback: statusCb,
      statusCallbackMethod: "POST",
      statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
    });

    await db.update(recruiterCallsTable)
      .set({ twilioCallSid: call.sid, status: call.status || "queued" })
      .where(eq(recruiterCallsTable.id, callId));

    res.json({ id: callId, callSid: call.sid, status: call.status });
  } catch (err: any) {
    console.error("[voice] POST /calls failed:", err);
    res.status(500).json({ error: err?.message || "Failed to place call" });
  }
});

// ── TwiML: opener audio bytes (served back to Twilio) ────────────────────────
router.get("/voice/twiml/audio/:id.mp3", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).end();
    const [row] = await db.select({ audio: recruiterCallsTable.openerAudio })
      .from(recruiterCallsTable).where(eq(recruiterCallsTable.id, id)).limit(1);
    if (!row?.audio) return res.status(404).end();
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    res.send(row.audio);
  } catch (err: any) {
    console.error("[voice] audio fetch failed:", err);
    res.status(500).end();
  }
});

// ── TwiML: connect (Twilio fetches this when the call is answered) ──────────
router.get("/voice/twiml/connect/:id", twimlConnectHandler);
router.post("/voice/twiml/connect/:id", twimlConnectHandler);

async function twimlConnectHandler(req: any, res: any) {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return sendTwiml(res, `<Response><Say>Sorry, this call could not be connected.</Say></Response>`);
    }
    const [row] = await db.select().from(recruiterCallsTable)
      .where(eq(recruiterCallsTable.id, id)).limit(1);
    if (!row) {
      return sendTwiml(res, `<Response><Say>Sorry, this call could not be connected.</Say></Response>`);
    }
    const base = getPublicApiBase();
    const recordingCb = `${base}/voice/twiml/recording/${id}`;
    const transcriptionCb = `${base}/voice/twiml/transcription/${id}`;

    const speakBlock = row.openerAudio
      ? `<Play>${base}/voice/twiml/audio/${id}.mp3</Play>`
      : `<Say voice="Polly.Matthew">${escapeXml(row.openerScript)}</Say>`;

    // transcribe="true" + transcribeCallback enables Twilio's built-in
    // English speech-to-text (free, async — Twilio POSTs the result minutes
    // after the recording is ready). Once the transcript lands we kick off
    // an AI analysis pass to populate aiSummary with structured training
    // intelligence (sentiment, interest, objections, next action).
    // Recording-consent gate (callComplianceGuide.ts §4). Two-party-consent
    // states (CA/FL/IL/MD/MA/MI/MT/NV/NH/PA/WA) require all-party consent,
    // and the guide promises that a verbal objection withdraws consent and
    // STOPS recording. We enforce that at runtime, not just post-hoc:
    //
    //   1. <Gather input="speech"> plays the disclosure and listens ~3s.
    //   2. If the candidate says anything (typical: "ok", "sure", "don't
    //      record me"), Twilio POSTs SpeechResult to /voice/twiml/consent/:id
    //      which inspects for objection phrases and either hangs up
    //      (consent refused) or proceeds with <Record>.
    //   3. If they stay silent past the timeout, <Gather> falls through to
    //      the sibling <Record> — silence after a clear disclosure is
    //      treated as implicit consent (industry standard).
    const consentCb = `${base}/voice/twiml/consent/${id}`;
    const recordVerb = `<Record maxLength="60" playBeep="true" trim="trim-silence"
    recordingStatusCallback="${recordingCb}" recordingStatusCallbackEvent="completed"
    transcribe="true" transcribeCallback="${transcriptionCb}"/>`;
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  ${speakBlock}
  <Pause length="1"/>
  <Gather input="speech" timeout="3" speechTimeout="auto" action="${consentCb}" method="POST">
    <Say voice="Polly.Matthew">For quality and training, this call may be recorded. If you do not consent, please say "do not record" now, or hang up. Otherwise, share a brief reply after the tone.</Say>
  </Gather>
  ${recordVerb}
  <Say voice="Polly.Matthew">Thank you. Goodbye.</Say>
</Response>`;
    return sendTwiml(res, xml);
  } catch (err: any) {
    console.error("[voice] TwiML connect failed:", err);
    return sendTwiml(res, `<Response><Say>Sorry, an error occurred.</Say></Response>`);
  }
}

function sendTwiml(res: any, xml: string) {
  res.setHeader("Content-Type", "text/xml");
  res.send(xml);
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) =>
    c === "<" ? "&lt;" :
    c === ">" ? "&gt;" :
    c === "&" ? "&amp;" :
    c === "'" ? "&apos;" : "&quot;"
  );
}

// Twilio webhook authenticity gate: validates X-Twilio-Signature against the
// exact callback URL + body. Also binds the request to the stored CallSid so
// even a properly-signed Twilio request (e.g. from another customer's call)
// can't mutate a row that doesn't belong to it. Fail-closed.
async function authenticateTwilioCallback(
  req: any,
  res: any,
  id: number,
): Promise<{ row: typeof recruiterCallsTable.$inferSelect } | null> {
  const sig = req.headers["x-twilio-signature"] as string | undefined;
  // Reconstruct the exact URL Twilio used. Inside this mounted router
  // req.path is e.g. "/voice/twiml/status/:id", and getPublicApiBase() ends
  // in "/api-server/api", so fullUrl matches the URL we registered with
  // Twilio when placing the call. If you ever start passing query params on
  // the callback URL, update this — validateRequest needs the full URL.
  const fullUrl = `${getPublicApiBase()}${req.path}`;
  const ok = await verifyTwilioSignature({ signature: sig, url: fullUrl, params: req.body ?? {} });
  if (!ok) {
    console.warn("[voice] Rejected unsigned/invalid Twilio callback for id=", id);
    res.status(403).end();
    return null;
  }
  const [row] = await db.select().from(recruiterCallsTable)
    .where(eq(recruiterCallsTable.id, id)).limit(1);
  if (!row) { res.status(404).end(); return null; }
  const incomingSid = String(req.body?.CallSid || "");
  if (row.twilioCallSid && incomingSid && row.twilioCallSid !== incomingSid) {
    console.warn("[voice] CallSid mismatch: row=", row.twilioCallSid, "incoming=", incomingSid);
    res.status(403).end();
    return null;
  }
  return { row };
}

// ── TwiML: pre-record consent gate ───────────────────────────────────────────
// Twilio POSTs the candidate's spoken reply to the disclosure here. If they
// objected, we hang up WITHOUT recording (callComplianceGuide.ts §4). If the
// reply is benign ("ok", "sure", "no problem") we redirect to <Record>. If
// no SpeechResult arrives at all (silence past timeout), Gather will have
// already fallen through to <Record> on the original TwiML — Twilio never
// hits this route in that case.
// Intent-level objection detection. Real refusals rarely say the literal
// token "record" — common forms include "I'd rather not", "I object to
// being recorded", "no permission", or just "nope". And real consent is
// rarely an exact phrase either ("no problem, you can record", "that's
// fine"). We resolve in two passes:
//
//   1. Affirmation check FIRST. If the candidate says something that
//      clearly grants consent, short-circuit to "no objection" — this
//      prevents false positives on phrases like "no problem, record away".
//   2. Otherwise run a family of objection patterns covering bare refusals,
//      record/consent/permission negations, discomfort about recording,
//      and DNC opt-out phrases.
//
// Tuned conservatively: a false-positive only costs us a recording; a
// false-negative violates §4 of the guide.

// Three-layer resolution to handle real spoken responses:
//
//   Layer 1 — HARD OBJECTIONS: explicit refusal phrases that win even if a
//     polite affirmation appears in the same utterance ("yes, but do not
//     record me", "sure, no recording please"). Includes record/tape/modal
//     ("may not record") forms.
//   Layer 2 — AFFIRMATIONS: clear consent grants that short-circuit the
//     broader objection check ("no problem, you can record", "I agree").
//   Layer 3 — SOFT OBJECTIONS: broader objection patterns for utterances
//     with no affirmation signal.
const CONSENT_HARD_OBJECTION_PATTERNS: RegExp[] = [
  // Bare or short refusals as the entire reply
  /^\s*(no|nope|nah|negative|absolutely not|hell no|yeah no|yes no)\s*[,.!?]?\s*(thank ?you|thanks)?\s*$/i,
  /^\s*no (recording|record|tape|taping)\b/i,
  // "no recording" / "no tape" anywhere in the utterance — a polite
  // affirmative lead-in ("sure, no recording please") must not override it.
  /\bno (recording|recordings|record|tape|tapes|taping)\b/i,
  // Negation directly adjacent to record/tape verbs (covers "do not record me",
  // "yes do not record me", "may not record", "you may not record", "cannot record")
  /\b(do ?n'?t|do not|don'?t|won'?t|wont|please don'?t|stop|never|may not|cannot|can ?not)\s+(\w+\s+){0,4}\b(record|recorded|recording|tape|tapes|taped|taping)\b/i,
  // Bare "I decline/refuse/object" as the entire reply to a recording prompt
  // is a refusal. Longer utterances ("I decline this role") fall through.
  /^\s*i\s+(object|refuse|decline)\s*[,.!?]?\s*$/i,
  // "I object/refuse/decline" — otherwise SCOPED to recording/consent context
  // so "I decline this role" or "I refuse the salary" don't trigger refusal.
  /\bi\s+(object|refuse|decline)\b[^.?!]{0,40}\b(record|recorded|recording|tape|tapes|taped|taping|consent|permission|be\s+recorded)\b/i,
  // Consent / permission denials — "agree" removed because "I cannot agree
  // to that salary" is benign chatter; consent/permit/allow are unambiguous.
  /\b(do ?n'?t|do not|won'?t|wont|may not|cannot|can ?not)\s+(\w+\s+){0,3}\b(consent|permit|allow|give (you )?(permission|consent))\b/i,
  /\b(no|without|refuse|decline|withdraw|withhold)\s+(\w+\s+){0,2}\b(consent|permission)\b/i,
  /\bi (have )?(not |never )(given|granted|provided) (you )?(consent|permission)\b/i,
  // "I'd prefer not to be recorded" / "I'd rather you didn't record" /
  // "would rather not be taped". Scoped to recording so the soft "rather
  // not" rule remains for very terse refusals only.
  /\b(prefer|rather)\s+(not|you\s+(didn'?t|did not|do not|don'?t|won'?t|wouldn'?t))\b[^.?!]{0,40}\b(record|recorded|recording|tape|tapes|taped|taping|be\s+recorded)\b/i,
];

const CONSENT_AFFIRMATION_PATTERNS: RegExp[] = [
  /\b(you can|feel free to|go ahead and|please) ?(record|tape)\b/i,
  /\brecord(ing)? (is )?(fine|ok|okay|all ?right|good|alright with me)\b/i,
  /\b(that'?s|that is|sounds) (fine|ok|okay|good|all ?right|alright)\b/i,
  /^\s*(yes|yeah|yep|yup|sure|of course|no problem|fine by me|go for it|go ahead|absolutely(?! not))\b/i,
  /\bi (consent|agree|allow|permit|approve)\b/i,
];

const CONSENT_SOFT_OBJECTION_PATTERNS: RegExp[] = [
  // "I'd rather not" / "rather not be recorded"
  /\b(would |i'?d |i would )?rather not\b/i,
  // Bare "no recording" / "no record" / "no tape" anywhere in utterance
  /\bno (recording|recordings|record|tape|tapes|taping)\b/i,
  // Discomfort specifically about recording
  /\b(not? (comfortable|ok|okay)|uncomfortable)\s+(\w+\s+){0,3}\b(record|recorded|recording|being recorded|tape|on (the )?record)\b/i,
  // DNC / opt-out
  /\b(remove me|take me off|opt[- ]?out|opt\s+\w+\s+out|do ?n'?t call (me )?(again|back)?|don'?t contact me)\b/i,
];

export function detectConsentObjection(speech: string): boolean {
  const s = speech.trim();
  if (!s) return false;
  // Layer 1: hard objections beat any affirmation in the same utterance.
  // "yes, but do not record me" must refuse.
  if (CONSENT_HARD_OBJECTION_PATTERNS.some((re) => re.test(s))) return true;
  // Layer 2: clear affirmation short-circuits the soft objection check.
  // "no problem, you can record" is consent.
  if (CONSENT_AFFIRMATION_PATTERNS.some((re) => re.test(s))) return false;
  // Layer 3: broader objection coverage.
  return CONSENT_SOFT_OBJECTION_PATTERNS.some((re) => re.test(s));
}

router.post("/voice/twiml/consent/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).end();
    const auth = await authenticateTwilioCallback(req, res, id);
    if (!auth) return;

    const speech = String(req.body?.SpeechResult ?? "").trim();
    const objected = detectConsentObjection(speech);

    if (objected) {
      // Persist the refusal so the row reflects what happened (status
      // becomes "consent-refused"; aiSummary gets a stub so the UI can
      // render the compliance scorecard without waiting on the analyzer).
      await db.update(recruiterCallsTable).set({
        status: "consent-refused",
        transcript: `[consent refused] ${speech}`.slice(0, 1000),
        aiSummary: JSON.stringify({
          sentiment: "negative",
          interest_level: 0,
          key_topics: ["recording consent refused"],
          objections: ["Candidate declined recording consent"],
          next_action: "Do not re-dial without explicit written consent.",
          summary: "Candidate declined to be recorded; call ended per policy without recording.",
          compliance: {
            identified: true,
            consent_given: false,
            time_window_ok: true,
            dnc_respected: true,
            protected_class_clean: true,
            honesty_clean: true,
            callback_promise_clear: true,
            notes: `Consent refused on disclosure: "${speech.slice(0, 160)}"`,
          },
          compliance_fail: true,
        }),
      }).where(eq(recruiterCallsTable.id, id));
      return sendTwiml(res, `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Matthew">Understood. I will not record this call. Thank you for your time. Goodbye.</Say>
  <Hangup/>
</Response>`);
    }

    // Consent acknowledged → proceed to record. Rebuild the same callback
    // URLs the connect handler used so the recording/transcription pipeline
    // continues unchanged.
    const base = getPublicApiBase();
    const recordingCb = `${base}/voice/twiml/recording/${id}`;
    const transcriptionCb = `${base}/voice/twiml/transcription/${id}`;
    return sendTwiml(res, `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Record maxLength="60" playBeep="true" trim="trim-silence"
    recordingStatusCallback="${recordingCb}" recordingStatusCallbackEvent="completed"
    transcribe="true" transcribeCallback="${transcriptionCb}"/>
  <Say voice="Polly.Matthew">Thank you. Goodbye.</Say>
</Response>`);
  } catch (err: any) {
    console.error("[voice] consent gate failed:", err);
    // Fail closed: on internal error, do NOT record — better to lose a
    // recording than to record without verified consent.
    return sendTwiml(res, `<?xml version="1.0" encoding="UTF-8"?>
<Response><Say voice="Polly.Matthew">Sorry, an error occurred. Goodbye.</Say><Hangup/></Response>`);
  }
});

// ── TwiML: status callback ───────────────────────────────────────────────────
router.post("/voice/twiml/status/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).end();
    const auth = await authenticateTwilioCallback(req, res, id);
    if (!auth) return;
    const body = req.body ?? {};
    const status = String(body.CallStatus || "").toLowerCase();
    const callDuration = body.CallDuration ? Number(body.CallDuration) : null;
    const set: any = {};
    // Preserve "consent-refused" — if the candidate declined recording in
    // the pre-record consent gate, Twilio will still POST CallStatus
    // ("completed", "no-answer", etc.) here moments later. Without this
    // guard the refusal state would be silently overwritten and the call
    // would look like a normal completed call, breaking audit trails.
    if (status && auth.row.status !== "consent-refused") set.status = status;
    if (status === "in-progress") set.answeredAt = new Date();
    if (status === "ringing" && !set.startedAt) set.startedAt = new Date();
    if (status === "completed" || status === "failed" || status === "busy" || status === "no-answer" || status === "canceled") {
      set.endedAt = new Date();
      if (callDuration != null) set.durationSec = callDuration;
    }
    if (Object.keys(set).length) {
      await db.update(recruiterCallsTable).set(set).where(eq(recruiterCallsTable.id, id));
    }
    res.status(204).end();
  } catch (err: any) {
    console.error("[voice] status callback failed:", err);
    res.status(204).end(); // Always 2xx so Twilio doesn't retry forever.
  }
});

// Only accept recording URLs that Twilio itself would issue. Without this an
// attacker who somehow forged a signed callback (or a future signature
// regression) could plant an attacker-controlled URL that we'd later fetch
// with Twilio Basic auth — leaking the account credentials. Twilio recording
// URLs are always under api.twilio.com.
function isTrustedRecordingUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "api.twilio.com";
  } catch { return false; }
}

// ── TwiML: recording-ready callback ──────────────────────────────────────────
router.post("/voice/twiml/recording/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).end();
    const auth = await authenticateTwilioCallback(req, res, id);
    if (!auth) return;
    const body = req.body ?? {};
    const rawUrl = body.RecordingUrl ? String(body.RecordingUrl) : "";
    const recordingSid = body.RecordingSid ? String(body.RecordingSid) : null;
    if (!rawUrl || !isTrustedRecordingUrl(rawUrl)) {
      console.warn("[voice] Rejected untrusted RecordingUrl:", rawUrl.slice(0, 100));
      return res.status(400).end();
    }
    await db.update(recruiterCallsTable)
      .set({ recordingUrl: `${rawUrl}.mp3`, recordingSid })
      .where(eq(recruiterCallsTable.id, id));
    res.status(204).end();
  } catch (err: any) {
    console.error("[voice] recording callback failed:", err);
    res.status(204).end();
  }
});

// ── Recording proxy (Twilio recordings require Basic auth) ──────────────────
// The browser <audio> tag can't supply Basic auth, so we proxy through here.
router.get("/voice/recordings/:id.mp3", async (req, res) => {
  if (!isAdminReq(req)) return res.status(403).end();
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).end();
    const [row] = await db.select({ url: recruiterCallsTable.recordingUrl })
      .from(recruiterCallsTable).where(eq(recruiterCallsTable.id, id)).limit(1);
    if (!row?.url) return res.status(404).end();
    const { accountSid, authToken, apiKey, apiKeySecret } = await getTwilioCreds();
    // Prefer authToken (account-level); fall back to API key pair.
    const basic = Buffer.from(
      `${accountSid}:${authToken || apiKeySecret}`,
      "utf8",
    ).toString("base64");
    const upstream = await fetch(row.url, {
      headers: { Authorization: `Basic ${basic}` },
    });
    if (!upstream.ok || !upstream.body) {
      return res.status(upstream.status || 502).end();
    }
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    const ab = await upstream.arrayBuffer();
    res.send(Buffer.from(ab));
  } catch (err: any) {
    console.error("[voice] recording proxy failed:", err);
    res.status(500).end();
  }
});

// ── TwiML: transcription-ready callback ─────────────────────────────────────
// Twilio's free built-in transcription is async — they POST here minutes
// after the recording is ready. We store the transcript, then fire-and-forget
// an AI analysis pass that populates `aiSummary` with structured insights.
router.post("/voice/twiml/transcription/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).end();
    const auth = await authenticateTwilioCallback(req, res, id);
    if (!auth) return;
    const body = req.body ?? {};
    const status = String(body.TranscriptionStatus || "").toLowerCase();
    const text = String(body.TranscriptionText || "").trim();
    if (status === "completed" && text) {
      // Conditional update — only set transcript if it's still NULL or
      // still showing the failure marker. Twilio retries transcription
      // callbacks (network flake, 5xx, queue replay) so an unconditional
      // UPDATE would cause analyzeCall and the Zapier webhook to fire
      // multiple times for the same call. The `OR transcript =
      // '[transcription failed]'` clause lets a late `completed` callback
      // recover after an earlier `failed` poisoned the row with the
      // marker. `.returning()` makes the first WINNING delivery the only
      // one that fires side-effects; subsequent duplicates skip straight
      // to the 204 ack.
      const updated = await db.update(recruiterCallsTable)
        .set({ transcript: text })
        .where(and(
          eq(recruiterCallsTable.id, id),
          sql`(${recruiterCallsTable.transcript} IS NULL OR ${recruiterCallsTable.transcript} = ${TRANSCRIPT_FAILED_MARKER})`,
        ))
        .returning({ id: recruiterCallsTable.id });
      if (updated.length > 0) {
        // Fire-and-forget — Twilio doesn't care if analysis takes 10s.
        void analyzeCall(id).catch((err) =>
          console.error("[voice] analyzeCall failed for id=", id, err?.message),
        );
        // Independent fire-and-forget: ship the transcript + caller metadata
        // to the configured Zapier Catch Hook so a downstream Zap can drop
        // it into Google Drive. No-op when ZAPIER_TRANSCRIPT_WEBHOOK_URL is
        // unset. Runs in parallel with analyzeCall so a slow LLM never
        // delays the Drive copy.
        void fireTranscriptToZapier(id);
        // Parallel fire-and-forget: push the same transcript + caller data
        // into YourAtlas as a contact in the Guardian Posse campaign (Atlas
        // has no third-party call-ingest endpoint, so the data lives under
        // Contacts with the call fields attached as {{tokens}}). No-op when
        // ATLAS_API_KEY is unset.
        void fireTranscriptToAtlas(id);
      }
    } else if (status === "failed") {
      // Persist a marker so the UI can show "transcription failed" rather
      // than spinning forever on "awaiting transcript". Conditional on
      // `transcript IS NULL` so a late `failed` retry (after an earlier
      // `completed` already won) can NEVER overwrite a valid transcript.
      await db.update(recruiterCallsTable)
        .set({ transcript: TRANSCRIPT_FAILED_MARKER })
        .where(and(
          eq(recruiterCallsTable.id, id),
          isNull(recruiterCallsTable.transcript),
        ));
    }
    res.status(204).end();
  } catch (err: any) {
    console.error("[voice] transcription callback failed:", err);
    res.status(204).end();
  }
});

// ── Compliance training material ─────────────────────────────────────────────
// Surfaces the same guide that the analyzer enforces, so recruiters can
// read the rules their calls will be graded against. Public (auth-optional)
// because it is reference material, not sensitive data.
router.get("/voice/compliance/guide", (_req, res) => {
  res.json({
    guideMarkdown: CALL_COMPLIANCE_GUIDE_MD,
    fields: [
      { key: "identified", label: "Identification (name, company, purpose, callback)" },
      { key: "consent_given", label: "Recording consent disclosed and not refused" },
      { key: "time_window_ok", label: "Within 8am–9pm candidate-local" },
      { key: "dnc_respected", label: "Opt-out honored immediately" },
      { key: "protected_class_clean", label: "No EEOC-protected questions" },
      { key: "honesty_clean", label: "No fictitious facts or false urgency" },
      { key: "callback_promise_clear", label: "Any promised callback has a time + number" },
    ],
  });
});

// ── AI analysis ──────────────────────────────────────────────────────────────
// Takes the stored opener + transcript and asks an LLM for structured
// training intelligence. Stored as JSON-encoded string in `aiSummary`.
type CallInsights = {
  sentiment: "positive" | "neutral" | "negative";
  interest_level: number;       // 0–10
  key_topics: string[];
  objections: string[];
  next_action: string;
  summary: string;
};

async function analyzeCall(id: number): Promise<void> {
  const [row] = await db.select({
    openerScript: recruiterCallsTable.openerScript,
    transcript: recruiterCallsTable.transcript,
  }).from(recruiterCallsTable).where(eq(recruiterCallsTable.id, id)).limit(1);
  if (!row) return;
  const transcript = String(row.transcript ?? "").trim();
  if (!transcript || transcript.startsWith("[")) return;

  const recruitingSystem = [
    "You are a recruiting call analyst. The recruiter played a short opener,",
    "and the candidate replied. Score the candidate's reply for training intelligence.",
    "Be concise and grounded — do not invent objections or topics that aren't in the transcript.",
    "Respond with ONLY a JSON object using these exact keys:",
    "  sentiment       — one of: positive, neutral, negative",
    "  interest_level  — integer 0..10 (0=hostile/no, 10=actively excited)",
    "  key_topics      — array of 1–5 short topic strings actually discussed",
    "  objections      — array of explicit concerns/objections raised (may be [])",
    "  next_action     — one short recruiter-facing recommendation",
    "  summary         — one or two sentences",
  ].join(" ");

  // Two-pass system prompt: recruiting intelligence + compliance scorecard.
  // The compliance pass is anchored to callComplianceGuide.ts so the rules
  // the analyzer enforces are the same rules surfaced to recruiters in the
  // Calls UI training panel — single source of truth.
  const system = recruitingSystem + "\n\n" + CALL_COMPLIANCE_SYSTEM_PROMPT;

  const user = `Opener: ${row.openerScript}\n\nCandidate reply (transcript): ${transcript}`;

  const result = await chat<unknown>(
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    { provider: "openai", jsonMode: true, temperature: 0.2, maxTokens: 500, timeoutMs: 25_000 },
  );

  // Normalize + clamp the model output before persist so downstream readers
  // (Calls.tsx, /voice/training/insights) can trust the shape. Models do
  // drift — they'll sometimes return interest_level as a string, objections
  // as a single string, sentiment as "very positive", etc. Doing the
  // coercion here means a malformed response never reaches the UI.
  const normalized = normalizeInsights(result.json);
  // Compliance is parsed from the same JSON payload (one LLM call, two
  // scoring passes). Persisted alongside the recruiting insights so the
  // UI and any downstream audit script can read both from one column.
  const rawJson = (result.json ?? {}) as Record<string, unknown>;
  const compliance = normalizeCompliance(rawJson.compliance);
  const payload = normalized
    ? JSON.stringify({ ...normalized, compliance, compliance_fail: compliance ? isComplianceFail(compliance) : null })
    : JSON.stringify({ raw: result.content.slice(0, 2000), compliance });
  await db.update(recruiterCallsTable)
    .set({ aiSummary: payload })
    .where(eq(recruiterCallsTable.id, id));
}

function normalizeInsights(raw: unknown): CallInsights | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;

  // sentiment → strict enum, coerce common variants
  const sRaw = String(o.sentiment ?? "").toLowerCase().trim();
  const sentiment: CallInsights["sentiment"] =
    sRaw.includes("positive") ? "positive" :
    sRaw.includes("negative") ? "negative" : "neutral";

  // interest_level → integer 0..10
  const iRaw = Number(o.interest_level);
  const interest_level = Number.isFinite(iRaw)
    ? Math.max(0, Math.min(10, Math.round(iRaw)))
    : 0;

  // arrays of short strings, capped at 8, deduped, non-empty
  const toStrArr = (v: unknown): string[] => {
    const arr = Array.isArray(v) ? v : (typeof v === "string" && v.trim() ? [v] : []);
    const out: string[] = [];
    const seen = new Set<string>();
    for (const item of arr) {
      const s = String(item ?? "").trim().slice(0, 160);
      if (!s) continue;
      const k = s.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(s);
      if (out.length >= 8) break;
    }
    return out;
  };

  const next_action = String(o.next_action ?? "").trim().slice(0, 400);
  const summary = String(o.summary ?? "").trim().slice(0, 800);

  return {
    sentiment,
    interest_level,
    key_topics: toStrArr(o.key_topics),
    objections: toStrArr(o.objections),
    next_action,
    summary,
  };
}

// Manual re-analysis trigger — useful when re-tuning the prompt, or to
// backfill an older call whose transcript landed before this endpoint
// existed. Admin only; safely idempotent (overwrites aiSummary).
router.post("/voice/calls/:id/analyze", async (req, res) => {
  if (!isAdminReq(req)) return res.status(403).json({ error: "Admin only" });
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: "Bad id" });
    const [row] = await db.select({
      transcript: recruiterCallsTable.transcript,
    }).from(recruiterCallsTable).where(eq(recruiterCallsTable.id, id)).limit(1);
    if (!row) return res.status(404).json({ error: "Not found" });
    const t = String(row.transcript ?? "");
    if (!t || t.startsWith("[")) {
      return res.status(409).json({ error: "No transcript yet — wait for Twilio to deliver it." });
    }
    await analyzeCall(id);
    const [updated] = await db.select({ aiSummary: recruiterCallsTable.aiSummary })
      .from(recruiterCallsTable).where(eq(recruiterCallsTable.id, id)).limit(1);
    res.json({ ok: true, aiSummary: updated?.aiSummary ?? null });
  } catch (err: any) {
    console.error("[voice] manual analyze failed:", err);
    res.status(500).json({ error: err?.message || "Analysis failed" });
  }
});

// Aggregate training intelligence across all analyzed calls — powers the
// "Training intelligence" panel on the Calls page. Pure read; admin only.
router.get("/voice/training/insights", async (req, res) => {
  if (!isAdminReq(req)) return res.status(403).json({ error: "Admin only" });
  try {
    const rows = await db.select({
      aiSummary: recruiterCallsTable.aiSummary,
    }).from(recruiterCallsTable);
    let analyzed = 0;
    const sentimentCounts = { positive: 0, neutral: 0, negative: 0 };
    const topicCounts: Record<string, number> = {};
    const objectionCounts: Record<string, number> = {};
    let interestSum = 0;
    let interestN = 0;
    for (const r of rows) {
      if (!r.aiSummary) continue;
      let parsed: any;
      try { parsed = JSON.parse(r.aiSummary); } catch { continue; }
      if (!parsed || typeof parsed !== "object" || parsed.raw) continue;
      analyzed += 1;
      const s = String(parsed.sentiment || "").toLowerCase();
      if (s === "positive" || s === "neutral" || s === "negative") sentimentCounts[s] += 1;
      if (typeof parsed.interest_level === "number") {
        interestSum += parsed.interest_level;
        interestN += 1;
      }
      for (const t of Array.isArray(parsed.key_topics) ? parsed.key_topics : []) {
        const k = String(t).trim().toLowerCase();
        if (k) topicCounts[k] = (topicCounts[k] || 0) + 1;
      }
      for (const o of Array.isArray(parsed.objections) ? parsed.objections : []) {
        const k = String(o).trim().toLowerCase();
        if (k) objectionCounts[k] = (objectionCounts[k] || 0) + 1;
      }
    }
    const topN = (m: Record<string, number>, n: number) =>
      Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, n)
        .map(([label, count]) => ({ label, count }));
    res.json({
      analyzed,
      avgInterest: interestN ? Number((interestSum / interestN).toFixed(1)) : 0,
      sentiment: sentimentCounts,
      topTopics: topN(topicCounts, 8),
      topObjections: topN(objectionCounts, 8),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to aggregate insights" });
  }
});

// ── Stats for the Calls page header ──────────────────────────────────────────
router.get("/voice/stats", async (req, res) => {
  if (!isAdminReq(req)) return res.status(403).json({ error: "Admin only" });
  try {
    const r = await db.execute(sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE created_at::date = CURRENT_DATE)::int AS today,
        COALESCE(AVG(duration_sec)::int, 0) AS avg_duration_sec,
        COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
        COUNT(*) FILTER (WHERE recording_url IS NOT NULL)::int AS with_recording
      FROM recruiter_calls
    `);
    const row = (r as any).rows?.[0] || (r as any)[0] || {};
    res.json({
      total: Number(row.total || 0),
      today: Number(row.today || 0),
      avgDurationSec: Number(row.avg_duration_sec || 0),
      completed: Number(row.completed || 0),
      withRecording: Number(row.with_recording || 0),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "Failed to fetch stats" });
  }
});

export default router;
