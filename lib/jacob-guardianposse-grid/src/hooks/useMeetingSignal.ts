/** Guest signaling or server-issued private admission; never CUI permission. */
import { useCallback, useEffect, useRef, useState } from "react";

export type SignalMessage =
  | { type: "joined"; participantId: string; roomId: string; isInitiator: boolean; peers: string[]; admission?: "workspace-approved"; icePolicy: unknown }
  | { type: "peer-joined" | "peer-left"; participantId: string }
  | { type: "offer" | "answer"; fromId: string; sdp: RTCSessionDescriptionInit }
  | { type: "ice-candidate"; fromId: string; candidate: RTCIceCandidateInit }
  | { type: "error"; code: string };
  // Admission and transport are deliberately distinct from WebRTC media.
export type MeetingTicketProvider = () => Promise<string>;

export function getSignalUrl(roomId: string): string {
  const url = new URL(`/api/meet/signal/${encodeURIComponent(roomId)}`, window.location.origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.href;
}
export function useMeetingSignal(roomId: string | null, onMessage: (m: SignalMessage) => void, getTicket?: MeetingTicketProvider) {
  const socket = useRef<WebSocket | null>(null);
  const handler = useRef(onMessage); handler.current = onMessage;
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [admitted, setAdmitted] = useState(false);
  useEffect(() => {
    setConnected(false); setAdmitted(false); setError("");
    if (!roomId) return;
    const privateRoom = roomId.startsWith("private-");
    if (privateRoom && !getTicket) { setError("Private workspace admission required. Guest fallback is disabled."); return; }
    let active = true;
    const ws = new WebSocket(getSignalUrl(roomId));
    socket.current = ws;
    const timeout = setTimeout(() => { if (active) {
      setError("Signaling admission did not complete. Return to preview and retry."); ws.close();
    } }, 15_000);
    ws.onopen = () => {
      if (!privateRoom) return;
      void getTicket!().then(ticket => {
        if (active && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "admit", ticket }));
      }).catch(() => { if (active) { setError("Private admission denied or unavailable. Guest fallback is disabled."); ws.close(); } });
    };
    ws.onclose = () => { clearTimeout(timeout); if (active) { setConnected(false); setAdmitted(false); setError(
      privateRoom ? "Private access ended or disconnected. Media has been stopped; return to preview for fresh admission." : "Signaling disconnected. Return to preview and rejoin."); } };
    ws.onerror = () => { if (active) setError("Signaling is unavailable. Return to preview and retry."); };
    ws.onmessage = e => {
      if (!active || typeof e.data !== "string" || e.data.length > 65_536) return;
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === "access-ended") {
          setAdmitted(false); setConnected(false); setError("Private access expired or was revoked. Media has been stopped."); ws.close(); return;
        }
        if (msg.type === "joined") {
          if (privateRoom && msg.admission !== "workspace-approved") {
            setError("Private admission was not verified. Guest fallback is disabled."); ws.close(); return;
          }
          clearTimeout(timeout); setConnected(true); setAdmitted(privateRoom);
        }
        handler.current(msg as SignalMessage);
      }
      catch { setError("An invalid signaling message was rejected."); }
    };
    return () => { active = false; clearTimeout(timeout); ws.onclose = null; ws.onmessage = null; ws.close(); if (socket.current === ws) socket.current = null; };
  }, [roomId, getTicket]);
  const send = useCallback((msg: object) => {
    if (socket.current?.readyState !== WebSocket.OPEN) throw new Error("Signaling is not connected");
    socket.current.send(JSON.stringify(msg));
  }, []);
  return { connected, admitted, error, send };
}
