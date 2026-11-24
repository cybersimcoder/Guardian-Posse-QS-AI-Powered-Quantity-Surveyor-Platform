/**
 * GP Secure Meet — WebRTC Signaling Server
 * Attaches to the existing HTTP server via the `upgrade` event.
 * Handles room creation, SDP offer/answer relay, and ICE candidate relay.
 * Path pattern: /meet/signal/:roomId
 */
import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { backgroundInterval } from "../lib/applicationLifecycle.js";

interface Participant {
  ws: WebSocket;
  id: string;
  joinedAt: number;
}

interface Room {
  roomId: string;
  participants: Map<string, Participant>;
  createdAt: number;
}

const rooms = new Map<string, Room>();

// Clean up empty rooms after 10 minutes
backgroundInterval(() => {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, room] of rooms) {
    if (room.participants.size === 0 && room.createdAt < cutoff) {
      rooms.delete(id);
    }
  }
}, 60_000);

function broadcast(room: Room, excludeId: string, msg: object) {
  const data = JSON.stringify(msg);
  for (const [id, p] of room.participants) {
    if (id !== excludeId && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(data);
    }
  }
}

function send(ws: WebSocket, msg: object) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

export function attachMeetingSignalServer(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });

  server.on("upgrade", (req, socket, head) => {
    if ((socket as typeof socket & { __sovereignRelayed?: boolean }).__sovereignRelayed) return;
    const url = req.url ?? "";
    // Match /meet/signal/:roomId anywhere in the path (handles proxy prefixes)
    const match = url.match(/\/meet\/signal\/([^?#/]+)/);
    if (!match) return; // Not our route — leave socket open for other handlers

    const roomId = match[1];
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, roomId);
    });
  });

  wss.on("connection", (ws: WebSocket, roomId: string) => {
    const participantId = randomUUID();

    // Get or create room
    if (!rooms.has(roomId)) {
      rooms.set(roomId, {
        roomId,
        participants: new Map(),
        createdAt: Date.now(),
      });
    }
    const room = rooms.get(roomId)!;

    // Cap at 10 participants
    if (room.participants.size >= 10) {
      send(ws, { type: "error", code: "ROOM_FULL" });
      ws.close();
      return;
    }

    const participant: Participant = { ws, id: participantId, joinedAt: Date.now() };
    room.participants.set(participantId, participant);

    const isInitiator = room.participants.size === 1;

    // Tell the joining participant their ID and current peers
    const peers = [...room.participants.entries()]
      .filter(([id]) => id !== participantId)
      .map(([id]) => id);

    send(ws, {
      type: "joined",
      participantId,
      roomId,
      isInitiator,
      peers,
    });

    // Tell existing peers someone joined
    broadcast(room, participantId, {
      type: "peer-joined",
      participantId,
    });

    ws.on("message", (raw: Buffer) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const { type, targetId, ...payload } = msg as {
        type: string;
        targetId?: string;
        [k: string]: unknown;
      };

      if (!["offer", "answer", "ice-candidate", "ready"].includes(type)) return;

      const envelope = { type, fromId: participantId, ...payload };

      if (targetId) {
        const target = room.participants.get(targetId as string);
        if (target) send(target.ws, envelope);
      } else {
        broadcast(room, participantId, envelope);
      }
    });

    ws.on("close", () => {
      room.participants.delete(participantId);
      broadcast(room, participantId, { type: "peer-left", participantId });
      console.log(`[meet] ${participantId} left room ${roomId} (${room.participants.size} remain)`);
    });

    ws.on("error", (err) => {
      console.error(`[meet] ws error for ${participantId}:`, err.message);
    });

    console.log(`[meet] ${participantId} joined room ${roomId} (${room.participants.size} total, initiator=${isInitiator})`);
  });
  return wss;
}
