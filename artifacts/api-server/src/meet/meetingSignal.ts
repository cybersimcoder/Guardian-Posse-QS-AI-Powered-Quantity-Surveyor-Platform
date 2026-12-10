/**
 * Two-person non-CUI guest or separately admitted private signaling. A link is NOT
 * authenticated identity, tenant membership, trusted governance or CUI authority.
 * No SDP, ICE addresses, room links or display names are retained in logs.
 */
import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { registerWebSocketUpgrade, webSocketUpgradePath } from "../lib/websocketUpgradeRouter.js";
import { isPrivateMeeting, privateMeetings, type PrivateMeetings } from "./privateMeeting.js";
import { meetingIcePolicy } from "./meetingIcePolicy.js";

type Peer = { id: string; ws: WebSocket; alive: boolean; actor?: string };
export function attachMeetingSignalServer(server: Server, admission: PrivateMeetings = privateMeetings): WebSocketServer {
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
  const endPrivate = (roomId: string) => {
    for (const p of rooms.get(roomId)?.values() ?? []) {
      send(p.ws, { type: "access-ended", code: "PRIVATE_ACCESS_ENDED" });
      p.ws.close(1008, "Private access ended");
    }
  };
  const unsubscribe = admission.onEnd(endPrivate);
  const enter = (ws: WebSocket, roomId: string, actor?: string) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    let room = rooms.get(roomId);
    if (actor && [...(room?.values() ?? [])].some(p => p.actor === actor)) {
      ws.close(1008, "Identity already connected"); return;
    }
    if ((!room && rooms.size >= 128) || (room && room.size >= 2)) {
      send(ws, { type: "error", code: room ? "ROOM_FULL" : "ROOM_LIMIT" });
      ws.close(1008, "Room unavailable"); return;
    }
    const participant: Peer = { id: randomUUID(), ws, alive: true, actor };
    let icePolicy;
    try { icePolicy = meetingIcePolicy(participant.id); }
    catch {
      send(ws, { type: "error", code: "ICE_POLICY_UNAVAILABLE" });
      ws.close(1008, "Meeting configuration unavailable"); return;
    }
    if (!room) { room = new Map(); rooms.set(roomId, room); }
    const peers = [...room.keys()];
    room.set(participant.id, participant);
    send(ws, { type: "joined", participantId: participant.id, roomId, isInitiator: peers.length === 0, peers, icePolicy,
      ...(actor ? { admission: "workspace-approved" } : {}) });
    for (const p of room.values()) if (p !== participant) send(p.ws, { type: "peer-joined", participantId: participant.id });
    ws.on("pong", () => { participant.alive = true; });
    let windowStarted = Date.now(), messages = 0;
    let queued = Promise.resolve();
    ws.on("message", (raw, binary) => {
      if (binary) { ws.close(1003, "Text frames only"); return; }
      if (Date.now() - windowStarted > 10_000) { windowStarted = Date.now(); messages = 0; }
      if (++messages > 120) { ws.close(1008, "Signaling rate limit"); return; }
      // Serialize membership reads with frames. A failed read terminates access;
      // never forward private data based on the browser's claimed identity.
      queued = queued.then(async () => {
      if (actor && !await admission.valid(roomId)) { endPrivate(roomId); return; }
      if (ws.readyState !== WebSocket.OPEN) return;
      let msg: Record<string, any>;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (!msg || typeof msg !== "object" || Array.isArray(msg) || typeof msg.targetId !== "string") return;
      if (actor && Object.keys(msg).some(key => !["type", "targetId",
        msg.type === "ice-candidate" ? "candidate" : "sdp"].includes(key))) {
        ws.close(1008, "Client identity fields are forbidden"); return;
      }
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
      }).catch(() => { endPrivate(roomId); ws.close(1008, "Admission unavailable"); });
    });
    ws.on("close", () => {
      room!.delete(participant.id);
      for (const p of room!.values()) send(p.ws, { type: "peer-left", participantId: participant.id });
      if (!room!.size && rooms.get(roomId) === room) rooms.delete(roomId);
    });
  };
  wss.on("connection", (ws: WebSocket, roomId: string) => {
    ws.on("error", () => { ws.terminate(); });
    if (wss.clients.size > 512) { ws.close(1013, "Signaling capacity"); return; }
    if (!isPrivateMeeting(roomId)) { enter(ws, roomId); return; }
    // No ticket in URLs, localStorage, subprotocols or SDP. The one-use lease
    // arrives as the first bounded frame; no room is allocated before admission.
    const timeout = setTimeout(() => ws.terminate(), 15_000);
    ws.once("close", () => clearTimeout(timeout));
    ws.once("message", async (raw, binary) => {
      try {
        const text = raw.toString();
        if (binary || Buffer.byteLength(text) > 256) throw new Error("Invalid admission");
        const m = JSON.parse(text);
        if (!m || m.type !== "admit" || typeof m.ticket !== "string" ||
          Object.keys(m).some(k => !["type", "ticket"].includes(k))) throw new Error("Invalid admission");
        const actor = await admission.consume(roomId, m.ticket);
        if (!actor) throw new Error("Invalid admission");
        clearTimeout(timeout);
        enter(ws, roomId, actor);
      } catch { clearTimeout(timeout); ws.close(1008, "Private admission denied"); }
    });
  });
  // Check idle rooms too: membership removal, expiry and backend failure end
  // access even when neither participant sends signaling.
  let checking = false;
  const revalidate = setInterval(async () => {
    if (checking) return;
    checking = true;
    try { await Promise.all([...rooms.keys()].filter(isPrivateMeeting).map(async id => {
      if (!await admission.valid(id)) endPrivate(id);
    })); } finally { checking = false; }
  }, 1_000);
  revalidate.unref();
  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) for (const p of room.values()) {
      if (!p.alive) { p.ws.terminate(); continue; }
      p.alive = false; p.ws.ping();
    }
  }, 30_000);
  heartbeat.unref();
  wss.on("close", () => { clearInterval(heartbeat); clearInterval(revalidate); unsubscribe(); unregister(); rooms.clear(); });
  return wss;
}
