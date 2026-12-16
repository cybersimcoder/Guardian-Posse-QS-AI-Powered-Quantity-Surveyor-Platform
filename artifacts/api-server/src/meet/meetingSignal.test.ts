import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { WebSocket, type WebSocketServer } from "ws";
import { attachMeetingSignalServer } from "./meetingSignal.js";

describe("two-person, link-access signaling (not participant authentication)", () => {
  let server: Server, wss: WebSocketServer, base: string;
  const sockets: WebSocket[] = [];
  beforeEach(async () => {
    vi.stubEnv("MEETING_ICE_PROFILE", "local-only");
    server = createServer(); wss = attachMeetingSignalServer(server);
    server.listen(0, "127.0.0.1"); await once(server, "listening");
    base = `ws://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterEach(async () => {
    for (const ws of sockets.splice(0)) ws.terminate();
    await new Promise<void>(resolve => wss.close(() => resolve()));
    await new Promise<void>(resolve => server.close(() => resolve()));
    vi.unstubAllEnvs();
  });
  async function connect(room = "test-room") {
    const ws = new WebSocket(`${base}/api/meet/signal/${room}`); sockets.push(ws);
    const inbox: any[] = [];
    ws.on("message", data => inbox.push(JSON.parse(data.toString())));
    ws.on("error", () => {});
    await once(ws, "open");
    const next = async (type: string) => {
      await vi.waitFor(() => expect(inbox.some(m => m.type === type)).toBe(true));
      return inbox.splice(inbox.findIndex(m => m.type === type), 1)[0];
    };
    return { ws, inbox, next };
  }
  it("admits exactly two peers, reports full rooms, and reports departure", async () => {
    const a = await connect(), joinedA = await a.next("joined");
    expect(joinedA.icePolicy).toEqual({ profile: "local-only", iceServers: [], iceTransportPolicy: "all" });
    const b = await connect(), joinedB = await b.next("joined");
    expect(joinedB.peers).toEqual([joinedA.participantId]);
    expect((await a.next("peer-joined")).participantId).toBe(joinedB.participantId);
    const c = await connect();
    expect(await c.next("error")).toEqual({ type: "error", code: "ROOM_FULL" });
    b.ws.close();
    expect((await a.next("peer-left")).participantId).toBe(joinedB.participantId);
    const replacement = await connect();
    expect((await replacement.next("joined")).peers).toEqual([joinedA.participantId]);
  });
  it("binds sender identity to its socket, whitelists fields, and forwards SDP/ICE", async () => {
    const a = await connect(), ja = await a.next("joined");
    const b = await connect(), jb = await b.next("joined");
    await a.next("peer-joined");
    a.ws.send(JSON.stringify({ type: "offer", targetId: jb.participantId, fromId: "forged", sdp: { type: "offer", sdp: "v=0", extra: "discard" }, extra: "discard" }));
    expect(await b.next("offer")).toEqual({ type: "offer", fromId: ja.participantId, sdp: { type: "offer", sdp: "v=0" } });
    b.ws.send(JSON.stringify({ type: "answer", targetId: ja.participantId, sdp: { type: "answer", sdp: "v=0" } }));
    expect((await a.next("answer")).fromId).toBe(jb.participantId);
    a.ws.send(JSON.stringify({ type: "ice-candidate", targetId: jb.participantId, candidate: { candidate: "candidate:test", sdpMid: "0", sdpMLineIndex: 0, extra: "discard" } }));
    expect((await b.next("ice-candidate")).candidate).toEqual({ candidate: "candidate:test", sdpMid: "0", sdpMLineIndex: 0 });
  });
  it("does not cross rooms or forward forged lifecycle events or invalid SDP", async () => {
    const a = await connect(), ja = await a.next("joined");
    const b = await connect("other-room"), jb = await b.next("joined");
    a.ws.send(JSON.stringify({ type: "offer", targetId: jb.participantId, sdp: { type: "offer", sdp: "v=0" } }));
    const c = await connect(), jc = await c.next("joined"); await a.next("peer-joined");
    c.ws.send(JSON.stringify({ type: "peer-left", targetId: ja.participantId, participantId: jc.participantId }));
    c.ws.send(JSON.stringify({ type: "offer", targetId: ja.participantId, sdp: { type: "answer", sdp: "v=0" } }));
    c.ws.send("not json");
    await new Promise(resolve => setTimeout(resolve, 70));
    expect(b.inbox).toEqual([]); expect(a.inbox).toEqual([]);
  });
  it("rejects malformed room paths instead of allocating a room", async () => {
    const ws = new WebSocket(`${base}/api/meet/signal/bad?room=foo`); sockets.push(ws);
    const error = await new Promise<Error>(resolve => ws.on("error", resolve));
    expect(error.message).toContain("400");
  });
  it("fails a bad operator policy closed without admitting a participant or exposing settings", async () => {
    vi.stubEnv("MEETING_ICE_PROFILE", "invalid-private-setting");
    const a = await connect();
    expect(await a.next("error")).toEqual({ type: "error", code: "ICE_POLICY_UNAVAILABLE" });
    expect(a.inbox.some(m => m.type === "joined")).toBe(false);
    vi.stubEnv("MEETING_ICE_PROFILE", "local-only");
    const b = await connect();
    expect((await b.next("joined")).peers).toEqual([]);
  });
});
