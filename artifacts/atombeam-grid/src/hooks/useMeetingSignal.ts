/**
 * useMeetingSignal — WebSocket signaling client for GP Secure Meet
 * Connects to /meet/signal/:roomId on the api-server.
 */
import { useEffect, useRef, useState, useCallback } from "react";

export type SignalMessage =
  | { type: "joined"; participantId: string; roomId: string; isInitiator: boolean; peers: string[] }
  | { type: "peer-joined"; participantId: string }
  | { type: "peer-left"; participantId: string }
  | { type: "offer"; fromId: string; sdp: RTCSessionDescriptionInit }
  | { type: "answer"; fromId: string; sdp: RTCSessionDescriptionInit }
  | { type: "ice-candidate"; fromId: string; candidate: RTCIceCandidateInit }
  | { type: "ready"; fromId: string }
  | { type: "error"; code: string };

function getSignalUrl(roomId: string): string {
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  const host = window.location.host;
  return import.meta.env.PROD
    ? `${proto}://${host}/api/meet/signal/${roomId}`
    : `${proto}://${host}/api-server/api/meet/signal/${roomId}`;
}

export function useMeetingSignal(
  roomId: string | null,
  onMessage: (msg: SignalMessage) => void,
) {
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!roomId) return;

    const url = getSignalUrl(roomId);
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onerror = (e) => console.error("[signal] WS error", e);
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data) as SignalMessage;
        onMessageRef.current(msg);
      } catch {}
    };

    return () => {
      ws.close();
      wsRef.current = null;
      setConnected(false);
    };
  }, [roomId]);

  const send = useCallback((msg: object) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  return { connected, send };
}
