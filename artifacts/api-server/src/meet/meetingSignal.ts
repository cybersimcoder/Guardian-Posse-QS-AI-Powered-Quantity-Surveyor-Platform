/**
 * Two-person non-CUI link-access signaling. Possession of a room link is NOT
 * authenticated identity, tenant membership, trusted governance or CUI authority.
 * No SDP, ICE addresses, room links or display names are retained in logs.
 */
import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { registerWebSocketUpgrade, webSocketUpgradePath } from "../lib/websocketUpgradeRouter.js";

type Peer = { id: string; ws: WebSocket; alive: boolean };
export function attachMeetingSignalServer(server: Server): WebSocketServer {
  const rooms = new Map<string, Map<string, Peer>>();
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 65_536 });
  const send = (ws: WebSocket, msg: object) => {
    if (ws.bufferedAmount > 1_048_576) { ws.close(1013, "Slow signaling consumer"); return; }
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  };
  const onUpgrade: Parameters<Server["on"]>[1] = (req, socket, head) => {
    if ((socket as typeof socket & { __sovereignRelayed?: boolean }).__sovereignRelayed) return;
    const path = req.url ?? "";
    if (!/\/meet\/signal(?:\/|$)/.test(path)) return;
    const match = path.match(/^(?:\/api-server)?(?:\/api)?\/meet\/signal\/([a-zA-Z0-9][a-zA-Z0-9-]{6,126}[a-zA-Z0-9])\/?$/);
    if (!match) { socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n"); return; }
    const roomId = match[1].toLowerCase();
    wss.handleUpgrade(req, socket, head, ws => wss.emit("connection", ws, roomId));
  };
  const unregister = registerWebSocketUpgrade(server,
    req => /^\/(?:api\/)?meet\/signal(?:\/|$)/.test(webSocketUpgradePath(req.url)), onUpgrade);
  wss.on("connection", (ws: WebSocket, roomId: string) => {
    // Also cover rejected/full-room sockets while their close handshake runs.
    ws.on("error", () => { ws.terminate(); });
    let room = rooms.get(roomId);
    if ((!room && rooms.size >= 128) || (room && room.size >= 2)) {
      send(ws, { type: "error", code: room ? "ROOM_FULL" : "ROOM_LIMIT" });
      ws.close(1008, "Room unavailable"); return;
    }
    if (!room) { room = new Map(); rooms.set(roomId, room); }
    const participant: Peer = { id: randomUUID(), ws, alive: true };
    const peers = [...room.keys()];
    room.set(participant.id, participant);
    send(ws, { type: "joined", participantId: participant.id, roomId, isInitiator: peers.length === 0, peers });
    for (const p of room.values()) if (p !== participant) send(p.ws, { type: "peer-joined", participantId: participant.id });
    ws.on("pong", () => { participant.alive = true; });
    let windowStarted = Date.now(), messages = 0;
    ws.on("message", (raw, binary) => {
      if (binary) { ws.close(1003, "Text frames only"); return; }
      if (Date.now() - windowStarted > 10_000) { windowStarted = Date.now(); messages = 0; }
      if (++messages > 120) { ws.close(1008, "Signaling rate limit"); return; }
      let msg: Record<string, any>;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (!msg || typeof msg !== "object" || Array.isArray(msg) || typeof msg.targetId !== "string") return;
      const target = room!.get(msg.targetId);
      if (!target || target === participant) return;
      if ((msg.type === "offer" || msg.type === "answer") && msg.sdp?.type === msg.type &&
          typeof msg.sdp.sdp === "string" && msg.sdp.sdp.length <= 60_000) {
        send(target.ws, { type: msg.type, fromId: participant.id, sdp: { type: msg.type, sdp: msg.sdp.sdp } });
      } else if (msg.type === "ice-candidate" && msg.candidate && typeof msg.candidate.candidate === "string" &&
          msg.candidate.candidate.length <= 4096 &&
          (msg.candidate.sdpMid == null || typeof msg.candidate.sdpMid === "string" && msg.candidate.sdpMid.length <= 64) &&
          (msg.candidate.sdpMLineIndex == null || Number.isInteger(msg.candidate.sdpMLineIndex) && msg.candidate.sdpMLineIndex >= 0 && msg.candidate.sdpMLineIndex <= 32) &&
          (msg.candidate.usernameFragment == null || typeof msg.candidate.usernameFragment === "string" && msg.candidate.usernameFragment.length <= 256)) {
        const c = msg.candidate;
        send(target.ws, { type: "ice-candidate", fromId: participant.id, candidate: {
          candidate: c.candidate, sdpMid: c.sdpMid ?? null, sdpMLineIndex: c.sdpMLineIndex ?? null,
          ...(typeof c.usernameFragment === "string" ? { usernameFragment: c.usernameFragment } : {}),
        } });
      }
    });
    ws.on("close", () => {
      room!.delete(participant.id);
      for (const p of room!.values()) send(p.ws, { type: "peer-left", participantId: participant.id });
      if (!room!.size && rooms.get(roomId) === room) rooms.delete(roomId);
    });
  });
  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) for (const p of room.values()) {
      if (!p.alive) { p.ws.terminate(); continue; }
      p.alive = false; p.ws.ping();
    }
  }, 30_000);
  heartbeat.unref();
  wss.on("close", () => { clearInterval(heartbeat); unregister(); rooms.clear(); });
  return wss;
}
