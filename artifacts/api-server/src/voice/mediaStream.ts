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
// Phase B1 scope (THIS FILE): handshake, token verification, frame
// parsing/dispatch, log-only inbound, /__pingmark/ outbound for liveness.
// No STT, no LLM, no TTS — that's B2.

import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import { db } from "@workspace/db";
import { recruiterCallsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getTwilioCreds } from "../lib/voiceClient.js";
import { verifyStreamToken } from "./streamToken.js";

/**
 * Public URL path Twilio connects to. Must match exactly what we serve
 * in the TwiML <Connect><Stream url=…/> attribute in B3.
 *
 * Mounted under the api-server's `/api-server/api` proxy prefix in
 * production, but the upgrade handler in index.ts strips the prefix
 * before matching so this constant is the canonical, prefix-free form.
 */
export const STREAM_PATH = "/api/voice/stream";

/** Per-connection state. Kept minimal; the B2 pipeline will hang STT/
 *  LLM/TTS handles off this object. */
interface StreamSession {
  callId: number;
  ws: WebSocket;
  streamSid: string | null;
  callSid: string | null;
  inboundFrames: number;
  outboundFrames: number;
  startedAt: number;
}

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
      `in=${session.inboundFrames} out=${session.outboundFrames} dur=${durMs}ms`,
    );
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
      console.log(
        `[voice/stream] callId=${session.callId} start ` +
        `streamSid=${session.streamSid} callSid=${session.callSid} ` +
        `format=${fmt?.encoding}/${fmt?.sampleRate}/${fmt?.channels}`,
      );
      // B1 sanity probe: send a "mark" so Twilio echoes it back. This
      // proves outbound writes work without injecting any audio.
      sendMark(session, "kojie-b1-handshake");
      return;
    }
    case "media": {
      session.inboundFrames++;
      // B1 is log-only. B2 will pipe `frame.media.payload` into STT.
      if (session.inboundFrames === 1) {
        console.log(`[voice/stream] callId=${session.callId} first inbound media frame`);
      }
      return;
    }
    case "mark": {
      const m = frame as TwilioFrameMark;
      console.log(`[voice/stream] callId=${session.callId} mark echoed: ${m.mark?.name}`);
      return;
    }
    case "stop": {
      console.log(`[voice/stream] callId=${session.callId} stop received`);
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
