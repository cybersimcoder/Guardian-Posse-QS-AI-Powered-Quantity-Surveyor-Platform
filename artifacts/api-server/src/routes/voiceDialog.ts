// Bidirectional AI voice dialog — dispatch + TwiML.
//
// Phase-2 sibling of routes/voice.ts. Where voice.ts dials a candidate,
// plays a recorded opener, and records a 60s reply, this module instead
// connects the candidate's live audio to an ElevenLabs Conversational
// AI agent over a Twilio Media Stream (see ../voice/mediaStream.ts).
//
// Flow:
//
//   1. POST /api/voice/dialog/start { contactId, sequenceId }
//      Admin-only. Resolves sequence + contact, asserts the sequence
//      has use_voice_dialog=true, picks the EL agent ID (sequence
//      override → env), snapshots it to recruiter_calls.voice_agent_id,
//      then places a Twilio outbound call pointing its TwiML URL at:
//
//   2. GET/POST /api/voice/twiml/dialog/:id
//      Returns TwiML containing <Connect><Stream> with a one-shot
//      HMAC-signed `t` query token (3-minute TTL — see streamToken.ts)
//      and a <Parameter name="agent_id"/> so the WS handler can route
//      this stream to the correct EL agent without re-querying the DB.
//
//   3. Twilio dials the candidate. Once they pick up, Twilio opens the
//      WSS connection to /api/voice/stream/:callId?t=<token>, the
//      mediaStream handler verifies the token, opens the EL ConvAI
//      session, and audio flows in both directions until either side
//      hangs up. Transcript is persisted from the WS handler on close.
//
// NOTE: the TwiML route is unauthenticated (Twilio fetches it with no
// credentials), but it leaks no sensitive data — only a single-use
// stream URL+token that's already bound to a specific recruiter_calls
// row. Anyone who guesses a call id can fetch the TwiML, but they
// can't connect the wss session (HMAC blocks them) and they can't
// learn anything about the candidate from the TwiML body itself.

import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  recruiterCallsTable,
  recruiterSequencesTable,
  recruitingContactsTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";

import {
  getTwilioClient,
  getTwilioFromNumber,
  getTwilioCreds,
  getPublicApiBase,
  verifyTwilioSignature,
} from "../lib/voiceClient.js";
import { getUserEmail } from "../middleware/security.js";
import { isAdminEmail } from "@workspace/admin-emails";
import { signStreamToken } from "../voice/streamToken.js";
import { STREAM_PATH } from "../voice/mediaStream.js";

const router: IRouter = Router();

function isAdminReq(req: any): boolean {
  return isAdminEmail(getUserEmail(req));
}

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) =>
    c === "<" ? "&lt;" :
    c === ">" ? "&gt;" :
    c === "&" ? "&amp;" :
    c === "'" ? "&apos;" : "&quot;"
  );
}

function sendTwiml(res: any, xml: string): void {
  res.setHeader("Content-Type", "text/xml");
  // Twilio fetches these on every call; never cache.
  res.setHeader("Cache-Control", "no-store");
  res.send(xml);
}

/** Build the wss:// URL for the Media Streams handler.
 *  REPLIT_DOMAINS is the public-facing hostname; the api-server is
 *  proxied under `/api-server`, so the WS path includes that prefix. */
function buildStreamWssUrl(callId: number, token: string): string {
  // getPublicApiBase() already returns `https://<host>/api-server/api`
  // — strip the trailing `/api` then prepend wss:// after swapping the
  // scheme so we can append the canonical STREAM_PATH cleanly.
  const httpsBase = getPublicApiBase().replace(/\/api$/, "");
  const wssBase = httpsBase.replace(/^https?:\/\//, "wss://");
  return `${wssBase}${STREAM_PATH}/${callId}?t=${encodeURIComponent(token)}`;
}

// ── POST /voice/dialog/start ────────────────────────────────────────────────
router.post("/voice/dialog/start", async (req, res) => {
  if (!isAdminReq(req)) return res.status(403).json({ error: "Admin only" });
  try {
    const contactId = Number(req.body?.contactId);
    const sequenceId = Number(req.body?.sequenceId);
    if (!Number.isFinite(contactId) || !Number.isFinite(sequenceId)) {
      return res.status(400).json({ error: "contactId and sequenceId required" });
    }

    // 1. Load + validate sequence. Must opt-in.
    const [seq] = await db
      .select({
        id: recruiterSequencesTable.id,
        name: recruiterSequencesTable.name,
        useVoiceDialog: recruiterSequencesTable.useVoiceDialog,
        voiceAgentId: recruiterSequencesTable.voiceAgentId,
      })
      .from(recruiterSequencesTable)
      .where(eq(recruiterSequencesTable.id, sequenceId))
      .limit(1);
    if (!seq) return res.status(404).json({ error: "Sequence not found" });
    if (!seq.useVoiceDialog) {
      return res.status(400).json({
        error: "Sequence does not have use_voice_dialog enabled",
        hint: "Set recruiter_sequences.use_voice_dialog=true for this sequence first.",
      });
    }

    // 2. Resolve agent_id — sequence override → env fallback. Fail-
    //    closed at dispatch (not at TwiML render): if neither source
    //    supplies an agent, refuse to place the call. Without an
    //    agent the WS handler would still answer the carrier leg but
    //    no dialog would engage, leaving a confused human on the line
    //    and burning Twilio minutes. Architect FAIL on B5: was warn-
    //    and-continue, now 422.
    const agentId = seq.voiceAgentId?.trim() ||
      process.env.ELEVENLABS_AGENT_ID?.trim() ||
      null;
    if (!agentId) {
      return res.status(422).json({
        error: "No ElevenLabs agent configured",
        hint: "Set sequence.voiceAgentId or process.env.ELEVENLABS_AGENT_ID before dispatching a dialog call.",
      });
    }

    // 3. Load + validate contact phone.
    const [contact] = await db
      .select({
        id: recruitingContactsTable.id,
        fullName: recruitingContactsTable.fullName,
        phoneE164: recruitingContactsTable.phoneE164,
      })
      .from(recruitingContactsTable)
      .where(eq(recruitingContactsTable.id, contactId))
      .limit(1);
    if (!contact) return res.status(404).json({ error: "Contact not found" });
    const to = (contact.phoneE164 || "").trim();
    if (!/^\+[0-9]{8,15}$/.test(to.replace(/[ \-()]/g, ""))) {
      return res.status(400).json({
        error: "Contact has no valid E.164 phone number",
      });
    }
    const normalizedTo = to.replace(/[ \-()]/g, "");

    const fromNumber = await getTwilioFromNumber();
    if (!fromNumber) {
      return res.status(503).json({ error: "Twilio phone number not configured" });
    }

    // 4. Insert the call row first — we need its id for the TwiML URL
    //    and for the WS token. openerScript is required by the schema
    //    but unused by the dialog flow; persist a sentinel so the
    //    column constraint is satisfied and operators can grep for it.
    const createdBy = getUserEmail(req);
    const [inserted] = await db
      .insert(recruiterCallsTable)
      .values({
        contactId,
        sequenceId,
        toNumber: normalizedTo,
        fromNumber,
        status: "queued",
        openerScript: "[ai-dialog]",
        voiceProvider: "elevenlabs-convai",
        voiceAgentId: agentId,
        createdBy,
      })
      .returning({ id: recruiterCallsTable.id });
    const callId = inserted.id;

    // 5. Place the Twilio call. TwiML URL is signed-by-route (it
    //    embeds the call id only — the wss token is minted at TwiML-
    //    render time, NOT here, so its 3-minute clock starts when
    //    Twilio actually answers, not when we hit Twilio's REST API).
    const base = getPublicApiBase();
    const twimlUrl = `${base}/voice/twiml/dialog/${callId}`;
    const statusCb = `${base}/voice/twiml/status/${callId}`;

    const client = await getTwilioClient();
    const call = await client.calls.create({
      to: normalizedTo,
      from: fromNumber,
      url: twimlUrl,
      // POST so Twilio sends form-encoded params (including CallSid +
      // X-Twilio-Signature over the body) — required for the TwiML
      // route's signature verification. GET would only sign the URL
      // and we'd have no CallSid to bind against the row.
      method: "POST",
      statusCallback: statusCb,
      statusCallbackMethod: "POST",
      statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
    });

    await db
      .update(recruiterCallsTable)
      .set({ twilioCallSid: call.sid, status: call.status || "queued" })
      .where(eq(recruiterCallsTable.id, callId));

    console.log(
      `[voice/dialog] dispatched callId=${callId} contactId=${contactId} ` +
      `sequenceId=${sequenceId} agent=${agentId ?? "(none)"} sid=${call.sid}`,
    );
    res.json({
      id: callId,
      callSid: call.sid,
      status: call.status,
      agentId,
      contact: { id: contact.id, name: contact.fullName },
    });
  } catch (err: any) {
    console.error("[voice/dialog] start failed:", err);
    res.status(500).json({ error: err?.message || "Failed to place dialog call" });
  }
});

// ── TwiML: POST /voice/twiml/dialog/:id ────────────────────────────────────
// Twilio fetches this when the call is answered. POST-only because the
// route is gated by X-Twilio-Signature verification, which signs the
// form body — a GET path would only sign the URL and give us no
// CallSid to bind against the row.
//
// Architect FAIL on B5 fixed here:
//   • Verify X-Twilio-Signature against the exact callback URL (fail-
//     closed, mirroring authenticateTwilioCallback in voice.ts).
//   • Bind the incoming CallSid to recruiter_calls.twilio_call_sid so
//     even a properly-signed Twilio request from another customer's
//     account can't mint a stream token for an unrelated call row.
//   • Use ONLY the snapshotted voice_agent_id (no env fallback at
//     render time) — otherwise the audited agent_id can diverge from
//     the runtime agent if the env changes between dispatch and pick-
//     up. Dispatch already guarantees the snapshot is non-null.
router.post("/voice/twiml/dialog/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(404).end();
      return;
    }

    // 1. Verify Twilio signature against the exact URL we registered.
    const sig = req.headers["x-twilio-signature"] as string | undefined;
    const fullUrl = `${getPublicApiBase()}${req.path}`;
    const ok = await verifyTwilioSignature({ signature: sig, url: fullUrl, params: req.body ?? {} });
    if (!ok) {
      console.warn("[voice/dialog] twiml: rejected unsigned/invalid Twilio request for id=", id);
      res.status(403).end();
      return;
    }

    // 2. Load the row and bind the incoming CallSid.
    const [row] = await db
      .select({
        id: recruiterCallsTable.id,
        twilioCallSid: recruiterCallsTable.twilioCallSid,
        voiceAgentId: recruiterCallsTable.voiceAgentId,
      })
      .from(recruiterCallsTable)
      .where(eq(recruiterCallsTable.id, id))
      .limit(1);
    if (!row) {
      res.status(404).end();
      return;
    }
    const incomingSid = String(req.body?.CallSid || "");
    if (row.twilioCallSid && incomingSid && row.twilioCallSid !== incomingSid) {
      console.warn(
        "[voice/dialog] twiml: CallSid mismatch row=",
        row.twilioCallSid,
        "incoming=",
        incomingSid,
      );
      res.status(403).end();
      return;
    }

    // 3. Agent must already be snapshotted on the row (dispatch
    //    enforces this). No env fallback — preserves audit fidelity.
    const agentId = row.voiceAgentId?.trim() || "";
    if (!agentId) {
      console.error("[voice/dialog] twiml: call row missing voice_agent_id snapshot — refusing dialog", { id });
      return sendTwiml(
        res,
        `<Response><Say>Voice dialog is misconfigured. Goodbye.</Say><Hangup/></Response>`,
      );
    }

    // 4. Mint a fresh 3-min stream token (clock starts now, at answer
    //    time — not at REST dispatch time). Reuse Twilio auth_token as
    //    the HMAC secret (same convention as Phase-1).
    let secret: string | undefined;
    try { secret = (await getTwilioCreds()).authToken; }
    catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn("[voice/dialog] twiml: cannot load Twilio auth_token:", msg);
    }
    if (!secret) {
      return sendTwiml(
        res,
        `<Response><Say>Voice dialog is temporarily unavailable. Please try again later.</Say><Hangup/></Response>`,
      );
    }
    const token = signStreamToken({ callId: id, secret });
    const wssUrl = buildStreamWssUrl(id, token);

    // <Connect><Stream> hands the call's audio to our WS. No <Say>
    // opener — the EL agent's "first_message" prompt speaks first as
    // soon as the stream opens.
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="${escapeXml(wssUrl)}">
      <Parameter name="agent_id" value="${escapeXml(agentId)}"/>
    </Stream>
  </Connect>
</Response>`;
    return sendTwiml(res, xml);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[voice/dialog] twiml failed:", msg);
    return sendTwiml(res, `<Response><Say>Sorry, an error occurred.</Say><Hangup/></Response>`);
  }
});

export default router;
