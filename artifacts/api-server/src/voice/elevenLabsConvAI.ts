// ElevenLabs Conversational AI — WebSocket bridge.
//
// This module owns the connection to ElevenLabs' Conversational AI
// product (https://elevenlabs.io/docs/conversational-ai/). EL handles
// the entire dialog pipeline server-side: VAD, STT, LLM turn-taking,
// and streaming TTS. We are just an audio relay between Twilio's Media
// Streams and EL's conversation WebSocket.
//
// EL ConvAI protocol (relevant subset):
//
//   Open:  wss://api.elevenlabs.io/v1/convai/conversation?agent_id=<id>
//          Header  xi-api-key: <key>          (omit for public agents)
//
//   Server → us:
//     { type: "conversation_initiation_metadata",
//       conversation_initiation_metadata_event: {
//         conversation_id, agent_output_audio_format } }
//     { type: "audio",
//       audio_event: { audio_base_64, event_id } }
//     { type: "user_transcript",
//       user_transcription_event: { user_transcript } }
//     { type: "agent_response",
//       agent_response_event: { agent_response } }
//     { type: "interruption",
//       interruption_event: { reason } }
//     { type: "ping",
//       ping_event: { event_id, ping_ms } }
//
//   Us → server:
//     { user_audio_chunk: "<base64-audio>" }     ← every Twilio media frame
//     { type: "pong", event_id: <n> }            ← in response to ping
//
// Audio format: the EL agent MUST be configured in the dashboard with
//   input_format = ulaw_8000  AND  output_format = ulaw_8000
// so we can splice Twilio's bytes through without resampling. See
// SETUP.md in this directory.

import { WebSocket } from "ws";

/** Public shape returned by {@link openConvAISession}. */
export interface ConvAISession {
  /** Forward one base64-μ-law chunk from Twilio to ElevenLabs. */
  sendUserAudio(b64Ulaw: string): void;
  /** Close the EL connection cleanly. Idempotent. */
  close(reason?: string): void;
  /** Whether the underlying socket is OPEN. */
  isOpen(): boolean;
  /** Conversation ID once EL has assigned one (null before init). */
  conversationId(): string | null;
}

export interface OpenConvAIArgs {
  agentId: string;
  apiKey: string;
  /** Called when EL emits an `audio` event. Caller forwards to Twilio. */
  onAudio: (b64Ulaw: string) => void;
  /** Called when EL emits an `interruption` event (user spoke over agent).
   *  Caller should send a Twilio `clear` to drop buffered outbound audio. */
  onInterruption: () => void;
  /** Called on every transcript event from EL (both sides). */
  onTranscript: (turn: { role: "user" | "agent"; text: string; ts: number }) => void;
  /** Called once the EL socket closes for any reason. */
  onClose: (info: { code: number; reason: string }) => void;
  /** Called on socket-level errors (does NOT replace onClose). */
  onError: (err: Error) => void;
}

/** Open a ConvAI WebSocket session. Returns a handle for relay/close.
 *  Throws synchronously only on misuse (missing args); network errors
 *  surface via `onError` / `onClose`. */
export function openConvAISession(args: OpenConvAIArgs): ConvAISession {
  if (!args.agentId) throw new Error("openConvAISession: agentId required");
  if (!args.apiKey) throw new Error("openConvAISession: apiKey required");

  const url = `wss://api.elevenlabs.io/v1/convai/conversation?agent_id=${encodeURIComponent(args.agentId)}`;
  const ws = new WebSocket(url, {
    headers: { "xi-api-key": args.apiKey },
  });

  let conversationId: string | null = null;
  let closed = false;

  // Outbound queue: Twilio may emit audio before EL completes its
  // handshake (sub-100ms race). Buffer until OPEN, then drain.
  const preOpenBuffer: string[] = [];

  ws.on("open", () => {
    // EL initiates with `conversation_initiation_metadata`; no opening
    // frame from us is required. Just drain anything Twilio buffered.
    while (preOpenBuffer.length > 0) {
      const b64 = preOpenBuffer.shift()!;
      sendChunk(b64);
    }
  });

  ws.on("message", (raw, isBinary) => {
    if (isBinary) return; // EL ConvAI is JSON-only.
    let msg: unknown;
    try {
      msg = JSON.parse(raw.toString("utf-8"));
    } catch {
      return; // malformed frame, drop
    }
    if (msg === null || typeof msg !== "object" || Array.isArray(msg)) return;
    const m = msg as Record<string, unknown>;
    const type = typeof m.type === "string" ? m.type : "";
    switch (type) {
      case "conversation_initiation_metadata": {
        const ev = m.conversation_initiation_metadata_event as
          | { conversation_id?: string }
          | undefined;
        if (ev?.conversation_id) conversationId = ev.conversation_id;
        return;
      }
      case "audio": {
        const ev = m.audio_event as { audio_base_64?: string } | undefined;
        if (ev?.audio_base_64) {
          try { args.onAudio(ev.audio_base_64); } catch { /* caller-side, ignore */ }
        }
        return;
      }
      case "user_transcript": {
        const ev = m.user_transcription_event as { user_transcript?: string } | undefined;
        const text = ev?.user_transcript?.trim();
        if (text) {
          try { args.onTranscript({ role: "user", text, ts: Date.now() }); }
          catch { /* ignore */ }
        }
        return;
      }
      case "agent_response": {
        const ev = m.agent_response_event as { agent_response?: string } | undefined;
        const text = ev?.agent_response?.trim();
        if (text) {
          try { args.onTranscript({ role: "agent", text, ts: Date.now() }); }
          catch { /* ignore */ }
        }
        return;
      }
      case "interruption": {
        try { args.onInterruption(); } catch { /* ignore */ }
        return;
      }
      case "ping": {
        const ev = m.ping_event as { event_id?: number } | undefined;
        if (typeof ev?.event_id === "number" && ws.readyState === ws.OPEN) {
          try { ws.send(JSON.stringify({ type: "pong", event_id: ev.event_id })); }
          catch { /* ignore — close handler will fire */ }
        }
        return;
      }
      default:
        // EL emits other event types (vad_score, client_tool_call,
        // internal_tentative_agent_response, etc.); none are needed
        // for this minimal bridge. Silently ignore.
        return;
    }
  });

  ws.on("error", (err: Error) => {
    try { args.onError(err); } catch { /* ignore */ }
  });

  ws.on("close", (code, reason) => {
    closed = true;
    try { args.onClose({ code, reason: reason.toString() }); }
    catch { /* ignore */ }
  });

  function sendChunk(b64: string): void {
    if (ws.readyState !== ws.OPEN) return;
    try {
      ws.send(JSON.stringify({ user_audio_chunk: b64 }));
    } catch {
      // socket likely closing; close handler will run
    }
  }

  return {
    sendUserAudio(b64Ulaw: string): void {
      if (closed) return;
      if (ws.readyState === ws.OPEN) {
        sendChunk(b64Ulaw);
      } else if (ws.readyState === ws.CONNECTING) {
        // Cap the buffer so a never-opens socket can't OOM us.
        if (preOpenBuffer.length < 500) preOpenBuffer.push(b64Ulaw);
      }
      // CLOSING / CLOSED → drop
    },
    close(reason?: string): void {
      if (closed) return;
      try { ws.close(1000, reason ?? "session ended"); }
      catch { try { ws.terminate(); } catch { /* ignore */ } }
    },
    isOpen(): boolean {
      return !closed && ws.readyState === ws.OPEN;
    },
    conversationId(): string | null {
      return conversationId;
    },
  };
}
