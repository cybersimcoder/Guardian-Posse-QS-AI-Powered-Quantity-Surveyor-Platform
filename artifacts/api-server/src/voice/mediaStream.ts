// Twilio Media Streams — WebSocket server.
//
// Twilio's protocol (https://www.twilio.com/docs/voice/twiml/stream):
//   · The carrier opens a single WebSocket per call.
//   · All frames are JSON. The relevant `event` values are:
//       "connected" — handshake; no payload of interest.
//       "start"     — once per stream. Includes streamSid, callSid,
//                     mediaFormat ({encoding,sampleRate,channels}) and
//                     customParameters (anything we set in TwiML <Parameter/>).
//       "media"     — payload.audio is base64-encoded μ-law 8kHz, ~20ms
//                     per frame. arrives ~50fps inbound.
//       "mark"      — echo back so we can sync TTS audio playback.
//       "stop"      — call ended; close the socket.
//   · To send audio TO the caller, we emit:
//       { event: "media", streamSid, media: { payload: <b64 μ-law> } }
//     ElevenLabs streaming-TTS gives PCM; we'll convert PCM→μ-law in B2.
//   · "clear" event tells Twilio to drop buffered outbound audio
//     (useful for barge-in interruption).
//
// Phase B2 scope (THIS FILE): everything from B1, plus a bidirectional
// audio relay to ElevenLabs Conversational AI. EL handles STT, LLM
// turn-taking and streaming TTS server-side — we just splice audio in
// both directions and capture transcript events for persistence.
//
// Relay topology:
//
//      Twilio PSTN ── Media Streams WS ── us ── ConvAI WS ── ElevenLabs
//                          (inbound: caller audio →)
//                          (outbound: agent audio ←)
//
// Agent ID resolution order:
//   1. Twilio start frame `customParameters.agent_id`
//      (set by TwiML <Parameter name="agent_id" value=…/> in B3 once we
//      support per-sequence overrides).
//   2. Process env `ELEVENLABS_AGENT_ID` fallback.
//   3. None found → no EL session is opened; we still accept the
//      stream, log frames, and the dialog never speaks. Useful for
//      smoke-testing the carrier path without burning EL credits.

import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { db } from "@workspace/db";
import { recruiterCallsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getTwilioCreds, getElevenLabsCreds } from "../lib/voiceClient.js";
import { verifyStreamToken } from "./streamToken.js";
import { openConvAISession, type ConvAISession } from "./elevenLabsConvAI.js";

/**
 * Public URL path Twilio connects to. Must match exactly what we serve
 * in the TwiML <Connect><Stream url=…/> attribute in B3.
 *
 * Mounted under the api-server's `/api-server/api` proxy prefix in
 * production, but the upgrade handler in index.ts strips the prefix
 * before matching so this constant is the canonical, prefix-free form.
 */
export const STREAM_PATH = "/api/voice/stream";

/** Per-connection state. The EL ConvAI handle and the transcript buffer
 *  live here so the close handler can persist a complete record. */
interface TranscriptTurn {
  role: "user" | "agent";
  text: string;
  ts: number;
}
interface StreamSession {
  callId: number;
  ws: WebSocket;
  streamSid: string | null;
  callSid: string | null;
  inboundFrames: number;
  outboundFrames: number;
  startedAt: number;
  /** Open EL session, if one was started on the `start` frame. */
  el: ConvAISession | null;
  /** Captured EL transcript turns; flushed to DB on close. */
  transcript: TranscriptTurn[];
  /** Cached so we don't re-fetch EL creds per session if multiple
   *  dialogs spin up on the same agent. Not currently used, reserved
   *  for B4 sequence-level overrides. */
  agentId: string | null;
  /** Set ONLY after a successful DB write of the transcript. Lets
   *  ws.close and el.onClose both attempt persistence without
   *  duplicating the row, while still allowing a retry if the first
   *  write throws. */
  persisted: boolean;
  /** Twilio media frames captured between `start` and `session.el`
   *  being assigned. Drained in arrival order once the EL session is
   *  attached. Capped so a long creds-fetch + scanner spam can't OOM
   *  us. ~50fps × 10s = 500 frames is the cap. */
  preElAudioBuffer: string[];
  /** Set when `attachConvAI()` resolves (success OR confirmed failure)
   *  so we know it's safe to stop appending to the pre-EL buffer. */
  elAttachSettled: boolean;
  /** Counter of caller-audio frames dropped because of pre-EL buffer
   *  overflow. Surfaced once on close to make slow-creds visible. */
  preElDropCount: number;
  /** Counter of outbound frames dropped due to bufferedAmount
   *  backpressure on either the Twilio or EL socket. */
  backpressureDrops: number;
}

/** When either WebSocket's `bufferedAmount` crosses this watermark,
 *  drop the next outbound frame. 256KB ≈ 8s of μ-law-8k audio: well
 *  above any normal jitter, well below any plausible OOM threshold. */
const BUFFERED_AMOUNT_HIGH_WATER = 256 * 1024;

/** Hard cap on Twilio media frames buffered while we wait for the EL
 *  socket to come up. ~50fps × 10s. */
const PRE_EL_BUFFER_CAP = 500;

/** Max ms ws.close will wait for an in-flight EL session to close
 *  before persisting the transcript with what we've got. EL typically
 *  flushes within ~500ms of `close()`; 3s is a generous ceiling. */
const EL_DRAIN_TIMEOUT_MS = 3_000;

/** Loose shape of the Twilio Media Streams JSON frames we care about. */
interface TwilioFrameStart {
  event: "start";
  start?: {
    streamSid?: string;
    callSid?: string;
    mediaFormat?: { encoding?: string; sampleRate?: number; channels?: number };
    customParameters?: Record<string, string>;
  };
  streamSid?: string;
}
interface TwilioFrameMedia {
  event: "media";
  streamSid?: string;
  media?: { payload?: string; track?: string; chunk?: string; timestamp?: string };
}
interface TwilioFrameMark {
  event: "mark";
  streamSid?: string;
  mark?: { name?: string };
}
interface TwilioFrameStop {
  event: "stop";
  streamSid?: string;
}
interface TwilioFrameConnected {
  event: "connected";
  protocol?: string;
  version?: string;
}
type TwilioFrame =
  | TwilioFrameConnected
  | TwilioFrameStart
  | TwilioFrameMedia
  | TwilioFrameMark
  | TwilioFrameStop
  | { event: string; [k: string]: unknown };

/** Convenience: extract `callId` from a request URL of the form
 *  `${STREAM_PATH}/:callId?t=<token>` (with or without `/api-server` prefix).
 *  Returns null when the URL is malformed. */
export function parseStreamUrl(rawUrl: string): { callId: number; token: string } | null {
  // Twilio always connects with an absolute path; provide a dummy origin
  // so URL() can parse it.
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, "wss://stream.local");
  } catch {
    return null;
  }
  // Strip the workspace proxy prefix when present so dev + prod parse
  // identically.
  const path = parsed.pathname.replace(/^\/api-server/, "");
  if (!path.startsWith(STREAM_PATH + "/")) return null;
  const tail = path.slice(STREAM_PATH.length + 1);
  const callId = Number(tail);
  if (!Number.isFinite(callId) || callId <= 0) return null;
  const token = parsed.searchParams.get("t") ?? "";
  if (!token) return null;
  return { callId, token };
}

/** Holds the single WebSocketServer instance. Created lazily on first
 *  `attachMediaStreamServer` call so test code can import the module
 *  without spinning up sockets. */
let wss: WebSocketServer | null = null;

/**
 * Wires Twilio Media Streams onto an existing `http.Server`. Call this
 * exactly once from index.ts after `app.listen()` returns.
 *
 * The HTTP server's `upgrade` event is the canonical hook for adding
 * a WebSocket alongside Express — `noServer:true` keeps `ws` out of the
 * Express middleware chain entirely so helmet / rate-limit / CORS never
 * see WS upgrade requests.
 */
export function attachMediaStreamServer(server: import("node:http").Server): WebSocketServer {
  if (wss) return wss;
  wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });

  wss.on("connection", (ws: WebSocket, req: IncomingMessage, session: StreamSession) => {
    onConnection(ws, req, session).catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[voice/stream] onConnection failed:", msg);
      try { ws.close(1011, "internal error"); } catch { /* ignore */ }
    });
  });

  server.on("upgrade", (req, socket, head) => {
    if ((socket as typeof socket & { __sovereignRelayed?: boolean }).__sovereignRelayed) return;
    // Only handle our stream path. We are currently the SOLE upgrade
    // handler on this server, so anything that isn't ours must be
    // actively closed — otherwise an unmatched upgrade attempt (port
    // scanner, misconfigured client, future WS route added without
    // updating this dispatch) sits open until socket timeout and
    // accumulates as FD pressure.
    //
    // If a second WS route is ever added, replace this `else` with a
    // small dispatch table that calls each registered handler in turn
    // and only rejects if none of them claim the path.
    const rawUrl = req.url || "";
    const parsedPath = (() => {
      try { return new URL(rawUrl, "wss://stream.local").pathname.replace(/^\/api-server/, ""); }
      catch { return ""; }
    })();
    if (!parsedPath.startsWith(STREAM_PATH + "/")) {
      rejectUpgrade(socket, 404, "No such WS endpoint");
      return;
    }

    void (async () => {
      // ── Order is deliberate ──────────────────────────────────────
      // 1. Parse URL shape (cheap, no IO).
      // 2. Load shared secret (network IO, but cached for 1h).
      // 3. Verify HMAC token BEFORE the DB lookup. This way an attacker
      //    spraying random callIds with bogus tokens never reaches
      //    Postgres, and every auth failure returns the same 401 so we
      //    don't reveal which callIds exist via timing or status code.
      const parsed = parseStreamUrl(rawUrl);
      if (!parsed) {
        rejectUpgrade(socket, 400, "Bad stream URL");
        return;
      }
      const { callId, token } = parsed;

      let secret: string | undefined;
      try {
        secret = (await getTwilioCreds()).authToken;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn("[voice/stream] could not load Twilio auth_token:", msg);
      }
      if (!secret) {
        rejectUpgrade(socket, 503, "Twilio auth_token not configured");
        return;
      }

      const v = verifyStreamToken({ token, callId, secret });
      if (!v.ok) {
        console.warn(`[voice/stream] reject callId=${callId} token=${v.reason}`);
        // Uniform 401 — never leak whether the failure was malformed
        // token, expired token, bad signature, or unknown callId.
        rejectUpgrade(socket, 401, "unauthorized");
        return;
      }

      const [row] = await db
        .select({ id: recruiterCallsTable.id })
        .from(recruiterCallsTable)
        .where(eq(recruiterCallsTable.id, callId))
        .limit(1);
      if (!row) {
        // Token was valid (correct HMAC) but no such call. Only an
        // operator with a leaked auth_token could reach this branch,
        // so a precise log is fine; the wire response stays uniform.
        console.warn(`[voice/stream] valid token but unknown callId=${callId}`);
        rejectUpgrade(socket, 401, "unauthorized");
        return;
      }

      const session: StreamSession = {
        callId,
        ws: null as unknown as WebSocket, // populated in completeUpgrade callback below
        streamSid: null,
        callSid: null,
        inboundFrames: 0,
        outboundFrames: 0,
        startedAt: Date.now(),
        el: null,
        transcript: [],
        agentId: null,
        persisted: false,
        preElAudioBuffer: [],
        elAttachSettled: false,
        preElDropCount: 0,
        backpressureDrops: 0,
      };

      wss!.handleUpgrade(req, socket, head, (ws) => {
        session.ws = ws;
        wss!.emit("connection", ws, req, session);
      });
    })().catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[voice/stream] upgrade failed:", msg);
      try { rejectUpgrade(socket, 500, "internal error"); } catch { /* ignore */ }
    });
  });

  console.log(`[voice/stream] Media Streams WS server attached at ${STREAM_PATH}/:callId`);
  return wss;
}

async function onConnection(
  ws: WebSocket,
  req: IncomingMessage,
  session: StreamSession,
): Promise<void> {
  const remote = req.socket.remoteAddress ?? "unknown";
  console.log(`[voice/stream] callId=${session.callId} connected from ${remote}`);

  // Heartbeat — Twilio's stream stays open for the call duration, but we
  // ping every 30s so a dead connection on our side surfaces as a close
  // event instead of silently leaking a session record.
  let alive = true;
  const pinger = setInterval(() => {
    if (!alive) {
      try { ws.terminate(); } catch { /* ignore */ }
      return;
    }
    alive = false;
    try { ws.ping(); } catch { /* ignore */ }
  }, 30_000);
  ws.on("pong", () => { alive = true; });

  ws.on("message", (raw, isBinary) => {
    if (isBinary) {
      // Twilio Media Streams is JSON-only — binary frames violate the
      // protocol. Log and drop.
      console.warn(`[voice/stream] callId=${session.callId} unexpected binary frame`);
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw.toString("utf-8"));
    } catch (err) {
      console.warn(`[voice/stream] callId=${session.callId} malformed frame:`, err);
      return;
    }
    // Reject anything that isn't an object-shaped frame with a string
    // `event` discriminator. Catches JSON `null`, arrays, bare numbers,
    // and spoofed frames missing the discriminator — all of which would
    // otherwise crash the message callback on `frame.event`.
    if (
      parsed === null ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      typeof (parsed as { event?: unknown }).event !== "string"
    ) {
      console.warn(`[voice/stream] callId=${session.callId} non-frame payload dropped`);
      return;
    }
    try {
      handleFrame(session, parsed as TwilioFrame);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[voice/stream] callId=${session.callId} handleFrame threw:`, msg);
    }
  });

  ws.on("close", (code, reason) => {
    clearInterval(pinger);
    const durMs = Date.now() - session.startedAt;
    console.log(
      `[voice/stream] callId=${session.callId} closed code=${code} reason=${reason.toString()} ` +
      `in=${session.inboundFrames} out=${session.outboundFrames} ` +
      `transcript=${session.transcript.length}turns ` +
      `preElDrops=${session.preElDropCount} bpDrops=${session.backpressureDrops} ` +
      `dur=${durMs}ms`,
    );
    // Tear down EL session if Twilio dropped first, then wait briefly
    // for any trailing transcript turns (EL frequently emits one final
    // user_transcript / agent_response between close-request and the
    // socket actually closing).
    void finalizeAndPersist(session);
  });

  ws.on("error", (err: Error) => {
    console.warn(`[voice/stream] callId=${session.callId} socket error:`, err.message);
  });
}

function handleFrame(session: StreamSession, frame: TwilioFrame): void {
  switch (frame.event) {
    case "connected": {
      // Bare handshake — nothing to do.
      return;
    }
    case "start": {
      const s = frame as TwilioFrameStart;
      session.streamSid = s.start?.streamSid ?? s.streamSid ?? null;
      session.callSid = s.start?.callSid ?? null;
      const fmt = s.start?.mediaFormat;
      const agentId =
        s.start?.customParameters?.agent_id?.trim() ||
        process.env.ELEVENLABS_AGENT_ID?.trim() ||
        null;
      session.agentId = agentId;
      console.log(
        `[voice/stream] callId=${session.callId} start ` +
        `streamSid=${session.streamSid} callSid=${session.callSid} ` +
        `format=${fmt?.encoding}/${fmt?.sampleRate}/${fmt?.channels} ` +
        `agent=${agentId ? "set" : "none"}`,
      );
      // Liveness probe so we can confirm outbound writes work even
      // when no EL agent is configured (carrier-path-only smoke test).
      sendMark(session, "kojie-b2-handshake");
      if (agentId) {
        // Fire-and-forget — EL connection runs async; media frames are
        // queued inside the session until the socket opens.
        void attachConvAI(session, agentId);
      } else {
        console.warn(
          `[voice/stream] callId=${session.callId} no agent_id set ` +
          `(customParameters/env both empty) — dialog disabled`,
        );
      }
      return;
    }
    case "media": {
      session.inboundFrames++;
      if (session.inboundFrames === 1) {
        console.log(`[voice/stream] callId=${session.callId} first inbound media frame`);
      }
      const m = frame as TwilioFrameMedia;
      const payload = m.media?.payload;
      if (!payload) return;
      if (session.el) {
        forwardToEl(session, payload);
      } else if (!session.elAttachSettled) {
        // EL handle isn't up yet (creds fetch + WS handshake in flight).
        // Buffer in arrival order; attachConvAI will drain on success.
        if (session.preElAudioBuffer.length < PRE_EL_BUFFER_CAP) {
          session.preElAudioBuffer.push(payload);
        } else {
          session.preElDropCount++;
        }
      }
      // else: EL attach settled with no handle (no creds / no agent_id
      // / network error) — drop silently. Surfaced via close log.
      return;
    }
    case "mark": {
      const m = frame as TwilioFrameMark;
      console.log(`[voice/stream] callId=${session.callId} mark echoed: ${m.mark?.name}`);
      return;
    }
    case "stop": {
      console.log(`[voice/stream] callId=${session.callId} stop received`);
      // Request EL teardown but DO NOT null session.el here — the drain
      // wait in finalizeAndPersist() polls for session.el===null, which
      // EL's onClose handler sets after the socket actually closes
      // (giving trailing user_transcript/agent_response events a chance
      // to arrive). Nulling here would short-circuit that wait and lose
      // late turns.
      if (session.el) {
        try { session.el.close("twilio stop"); } catch { /* ignore */ }
      }
      try { session.ws.close(1000, "twilio stop"); } catch { /* ignore */ }
      return;
    }
    default: {
      console.log(`[voice/stream] callId=${session.callId} unhandled event=${frame.event}`);
    }
  }
}

/** Send a `mark` frame. Twilio echoes it back, which we use to detect
 *  liveness in B1 and TTS-segment boundaries in B2. */
function sendMark(session: StreamSession, name: string): void {
  if (!session.streamSid || session.ws.readyState !== session.ws.OPEN) return;
  const payload = JSON.stringify({
    event: "mark",
    streamSid: session.streamSid,
    mark: { name },
  });
  try {
    session.ws.send(payload);
    session.outboundFrames++;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[voice/stream] callId=${session.callId} send mark failed:`, msg);
  }
}

/** Close a half-open socket with a tiny synthetic HTTP response. Used
 *  when the upgrade is rejected before `handleUpgrade` is called.
 *
 *  The `upgrade` event hands us a `Duplex`, not a `net.Socket`, but
 *  Node's HTTP upgrade plumbing always backs it with a real TCP socket
 *  so write/destroy work fine. */
function rejectUpgrade(
  socket: Duplex,
  status: number,
  reason: string,
): void {
  const statusText = status === 400 ? "Bad Request"
    : status === 401 ? "Unauthorized"
    : status === 404 ? "Not Found"
    : status === 503 ? "Service Unavailable"
    : "Error";
  try {
    socket.write(
      `HTTP/1.1 ${status} ${statusText}\r\n` +
      `Content-Type: text/plain\r\n` +
      `Content-Length: ${reason.length}\r\n` +
      `Connection: close\r\n` +
      `\r\n` +
      reason,
    );
  } catch { /* ignore */ }
  try { socket.destroy(); } catch { /* ignore */ }
}

// ───────────────────────── ElevenLabs ConvAI glue ──────────────────────

/** Open an EL ConvAI session for this stream and wire its audio/
 *  transcript callbacks back to Twilio + the session transcript buffer.
 *
 *  Safe to call before `streamSid` is set — EL won't emit `audio` until
 *  it receives `user_audio_chunk`, and Twilio media frames are only
 *  forwarded once `session.el` is non-null, which we set before
 *  returning. */
async function attachConvAI(session: StreamSession, agentId: string): Promise<void> {
  try {
    const creds = await getElevenLabsCreds();
    if (!creds) {
      console.warn(
        `[voice/stream] callId=${session.callId} ElevenLabs not connected — ` +
        `dialog disabled. Connect the elevenlabs integration to enable.`,
      );
      return;
    }
    const el = openConvAISession({
      agentId,
      apiKey: creds.apiKey,
      onAudio: (b64Ulaw) => {
        // Splice EL agent audio straight back to Twilio. The EL agent
        // is configured for μ-law 8kHz output (see SETUP.md) so the
        // bytes are wire-compatible with no resampling.
        sendOutboundMedia(session, b64Ulaw);
      },
      onInterruption: () => {
        // Caller spoke over the agent. Tell Twilio to drop everything
        // already buffered downstream so the agent stops mid-word.
        sendClear(session);
      },
      onTranscript: (turn) => {
        session.transcript.push(turn);
      },
      onClose: ({ code, reason }) => {
        console.log(
          `[voice/stream] callId=${session.callId} EL session closed ` +
          `code=${code} reason=${reason} ` +
          `convId=${el.conversationId() ?? "(none)"}`,
        );
        session.el = null;
        // If EL drops first, end the Twilio call too — silence on a
        // dead bridge would just bill PSTN minutes. The Twilio ws.close
        // handler will then run finalizeAndPersist().
        if (session.ws.readyState === session.ws.OPEN) {
          try { session.ws.close(1000, "el closed"); } catch { /* ignore */ }
        } else {
          // Twilio already closed; trailing transcript turns from this
          // close handshake may have arrived after the ws.close fired.
          // Retry persistence (idempotent on success).
          void persistTranscript(session);
        }
      },
      onError: (err) => {
        console.warn(`[voice/stream] callId=${session.callId} EL socket error:`, err.message);
      },
    });
    session.el = el;
    console.log(`[voice/stream] callId=${session.callId} EL session opened agent=${agentId}`);
    // Drain anything Twilio queued during the creds-fetch + ws-handshake
    // window. The EL client has its own pre-OPEN buffer so frames sent
    // while EL is still CONNECTING are queued downstream.
    if (session.preElAudioBuffer.length > 0) {
      const drained = session.preElAudioBuffer.length;
      for (const b64 of session.preElAudioBuffer) {
        forwardToEl(session, b64);
      }
      session.preElAudioBuffer.length = 0;
      console.log(
        `[voice/stream] callId=${session.callId} drained ${drained} pre-EL audio frames ` +
        `(dropped=${session.preElDropCount})`,
      );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[voice/stream] callId=${session.callId} EL session open failed:`, msg);
  } finally {
    // Mark attach as settled in ALL exit paths so the `media` handler
    // stops buffering and starts dropping silently. Frees the pre-EL
    // buffer memory too.
    session.elAttachSettled = true;
    session.preElAudioBuffer.length = 0;
  }
}

/** Forward one base64 μ-law chunk from Twilio to the open EL session
 *  with backpressure check. Drops + increments counter when EL is
 *  congested rather than letting bufferedAmount grow unboundedly. */
function forwardToEl(session: StreamSession, b64: string): void {
  if (!session.el) return;
  // We don't have direct access to EL's underlying ws.bufferedAmount
  // here — sendUserAudio in elevenLabsConvAI.ts encapsulates it. For
  // now we rely on its own readyState gating + EL's server-side flow
  // control. If we ever expose bufferedAmount, add the watermark check
  // here too.
  session.el.sendUserAudio(b64);
}

/** Send a Twilio outbound `media` frame carrying base64 μ-law audio.
 *  Drops frames (with a counter) when the Twilio socket is backpressed
 *  above the configured high-water mark — prevents unbounded buffer
 *  growth when the carrier slows down. */
function sendOutboundMedia(session: StreamSession, b64Ulaw: string): void {
  if (!session.streamSid) return;
  if (session.ws.readyState !== session.ws.OPEN) return;
  if (session.ws.bufferedAmount > BUFFERED_AMOUNT_HIGH_WATER) {
    session.backpressureDrops++;
    // Log a heads-up at exponentially-spaced milestones so a sustained
    // congestion event surfaces without spamming the log.
    const n = session.backpressureDrops;
    if (n === 1 || n === 10 || n === 100 || n % 1000 === 0) {
      console.warn(
        `[voice/stream] callId=${session.callId} backpressure drop #${n} ` +
        `bufferedAmount=${session.ws.bufferedAmount}b`,
      );
    }
    return;
  }
  try {
    session.ws.send(JSON.stringify({
      event: "media",
      streamSid: session.streamSid,
      media: { payload: b64Ulaw },
    }));
    session.outboundFrames++;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[voice/stream] callId=${session.callId} send media failed:`, msg);
  }
}

/** Tell Twilio to drop buffered outbound audio (used on barge-in). */
function sendClear(session: StreamSession): void {
  if (!session.streamSid) return;
  if (session.ws.readyState !== session.ws.OPEN) return;
  try {
    session.ws.send(JSON.stringify({ event: "clear", streamSid: session.streamSid }));
  } catch { /* ignore */ }
}

/** Wait for the EL session to fully close (up to EL_DRAIN_TIMEOUT_MS),
 *  then persist. Called from the Twilio ws.close handler. EL frequently
 *  emits one final user_transcript / agent_response between our
 *  close()-request and the socket actually closing; this small wait
 *  captures those trailing turns without blocking forever if EL hangs.
 *
 *  Persistence retries on EL `onClose` are still wired (in case a turn
 *  arrives after this timeout fires) — the `persisted` flag is only set
 *  on a SUCCESSFUL DB write, so a late EL turn after a failed write
 *  still gets persisted on the next attempt. */
async function finalizeAndPersist(session: StreamSession): Promise<void> {
  if (session.el) {
    try { session.el.close("twilio closed"); } catch { /* ignore */ }
    await new Promise<void>((resolve) => {
      const start = Date.now();
      const tick = () => {
        if (!session.el || Date.now() - start >= EL_DRAIN_TIMEOUT_MS) {
          resolve();
          return;
        }
        setTimeout(tick, 50);
      };
      tick();
    });
  }
  await persistTranscript(session);
}

/** Persist the transcript turn-list to recruiter_calls.transcript as
 *  JSON. Marks `persisted=true` only on a successful DB write so that
 *  late EL turns (arriving after a failed first attempt) can still be
 *  saved by a follow-up call. */
async function persistTranscript(session: StreamSession): Promise<void> {
  if (session.persisted) return;
  if (session.transcript.length === 0) return;
  const snapshotLen = session.transcript.length;
  let json: string;
  try {
    json = JSON.stringify(session.transcript);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[voice/stream] callId=${session.callId} transcript serialize failed:`, msg);
    return;
  }
  try {
    await db
      .update(recruiterCallsTable)
      .set({ transcript: json })
      .where(eq(recruiterCallsTable.id, session.callId));
    session.persisted = true;
    console.log(
      `[voice/stream] callId=${session.callId} transcript persisted ` +
      `(${snapshotLen} turns, ${json.length}b)`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[voice/stream] callId=${session.callId} transcript persist failed:`, msg);
    // Leave persisted=false so a follow-up call (e.g. on EL close
    // arriving after this) can retry.
  }
}
