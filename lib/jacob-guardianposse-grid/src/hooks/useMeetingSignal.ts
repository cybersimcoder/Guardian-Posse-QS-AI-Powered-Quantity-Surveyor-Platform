/** Link-access signaling only: not verified participant identity or CUI admission. */
import { useCallback, useEffect, useRef, useState } from "react";

export type SignalMessage =
  | { type: "joined"; participantId: string; roomId: string; isInitiator: boolean; peers: string[] }
  | { type: "peer-joined" | "peer-left"; participantId: string }
  | { type: "offer" | "answer"; fromId: string; sdp: RTCSessionDescriptionInit }
  | { type: "ice-candidate"; fromId: string; candidate: RTCIceCandidateInit }
  | { type: "error"; code: string };

export function getSignalUrl(roomId: string): string {
  const url = new URL(`/api/meet/signal/${encodeURIComponent(roomId)}`, window.location.origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.href;
}
export function useMeetingSignal(roomId: string | null, onMessage: (m: SignalMessage) => void) {
  const socket = useRef<WebSocket | null>(null);
  const handler = useRef(onMessage); handler.current = onMessage;
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setConnected(false); setError("");
    if (!roomId) return;
    let active = true;
    const ws = new WebSocket(getSignalUrl(roomId));
    socket.current = ws;
    const timeout = setTimeout(() => { if (active && ws.readyState !== WebSocket.OPEN) {
      setError("Signaling did not connect. Return to preview and retry."); ws.close();
    } }, 15_000);
    ws.onopen = () => { clearTimeout(timeout); if (active) setConnected(true); };
    ws.onclose = () => { clearTimeout(timeout); if (active) { setConnected(false); setError("Signaling disconnected. Return to preview and rejoin."); } };
    ws.onerror = () => { if (active) setError("Signaling is unavailable. Return to preview and retry."); };
    ws.onmessage = e => {
      if (!active || typeof e.data !== "string" || e.data.length > 65_536) return;
      try { handler.current(JSON.parse(e.data) as SignalMessage); }
      catch { setError("An invalid signaling message was rejected."); }
    };
    return () => { active = false; clearTimeout(timeout); ws.onclose = null; ws.onmessage = null; ws.close(); if (socket.current === ws) socket.current = null; };
  }, [roomId]);
  const send = useCallback((msg: object) => {
    if (socket.current?.readyState !== WebSocket.OPEN) throw new Error("Signaling is not connected");
    socket.current.send(JSON.stringify(msg));
  }, []);
  return { connected, error, send };
}
