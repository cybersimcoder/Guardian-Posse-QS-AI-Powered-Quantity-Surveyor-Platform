import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { WebSocket, type WebSocketServer } from "ws";
import { PrivateMeetings, type MeetingMember } from "./privateMeeting.js";
import { attachMeetingSignalServer } from "./meetingSignal.js";

const alice: MeetingMember = { memberId: 1, clerkUserId: "synthetic-alice", email: "alice@example.test", role: "superuser" };
const bob: MeetingMember = { memberId: 2, clerkUserId: "synthetic-bob", email: "bob@example.test", role: "viewer" };
const eve: MeetingMember = { memberId: 3, clerkUserId: "synthetic-eve", email: "eve@example.test", role: "superuser" };
describe("private meeting leases and real WebSocket admission, synthetic identities only", () => {
  let store: PrivateMeetings, directory: ReturnType<typeof vi.fn>, now: number;
  let server: Server, wss: WebSocketServer, base: string;
  const sockets: WebSocket[] = [];
  beforeEach(async () => {
    now = Date.now();
    directory = vi.fn(async (workspace: string) => workspace === "alpha" ? [alice, bob] : [eve]);
    store = new PrivateMeetings(directory, () => now);
    server = createServer(); wss = attachMeetingSignalServer(server, store);
    server.listen(0, "127.0.0.1"); await once(server, "listening");
    base = `ws://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterEach(async () => {
    sockets.splice(0).forEach(ws => ws.terminate());
    await new Promise<void>(r => wss.close(() => r()));
    await new Promise<void>(r => server.close(() => r()));
  });
  async function connect(id: string, ticket?: string) {
    const ws = new WebSocket(`${base}/api/meet/signal/${id}`);
    sockets.push(ws);
    const inbox: any[] = [];
    ws.on("message", raw => inbox.push(JSON.parse(String(raw))));
    ws.on("error", () => {});
    await once(ws, "open");
    if (ticket) ws.send(JSON.stringify({ type: "admit", ticket }));
    return { ws, inbox };
  }
  async function admitted(room: string, actor: MeetingMember) {
    const lease = await store.issue("alpha", room, actor);
    const c = await connect(room, lease.ticket);
    await vi.waitFor(() => expect(c.inbox[0]?.type).toBe("joined"));
    return c;
  }
  it("requires authoritative exact membership, explicit peer approval and the correct workspace", async () => {
    await expect(store.create("alpha", eve, bob.memberId)).rejects.toThrow("denied");
    await expect(store.create("alpha", alice, eve.memberId)).rejects.toThrow("denied");
    await expect(store.create("alpha", bob, alice.memberId)).rejects.toThrow("denied");
    await expect(store.create("alpha", { ...eve, email: alice.email }, bob.memberId)).rejects.toThrow("denied");
    const r = await store.create("alpha", alice, bob.memberId);
    await expect(store.issue("beta", r.roomId, alice)).rejects.toThrow("denied");
    await expect(store.issue("alpha", r.roomId, eve)).rejects.toThrow("denied");
    expect((await store.inspect("alpha", r.roomId, bob)).canRevoke).toBe(false);
    expect(r.cuiAllowed).toBe(false);
  });
  it("admits distinct approved identities and rejects browser-supplied signaling identities", async () => {
    const r = await store.create("alpha", alice, bob.memberId);
    const a = await admitted(r.roomId, alice), b = await admitted(r.roomId, bob);
    expect(a.inbox[0].admission).toBe("workspace-approved");
    a.ws.send(JSON.stringify({ type: "offer", targetId: b.inbox[0].participantId,
      sdp: { type: "offer", sdp: "synthetic-sdp", extra: "discarded" } }));
    await vi.waitFor(() => expect(b.inbox.some(m => m.type === "offer")).toBe(true));
    expect(b.inbox.find(m => m.type === "offer")).toEqual({ type: "offer", fromId: a.inbox[0].participantId,
      sdp: { type: "offer", sdp: "synthetic-sdp" } });
    const duplicate = await connect(r.roomId, (await store.issue("alpha", r.roomId, alice)).ticket);
    await vi.waitFor(() => expect(duplicate.ws.readyState).toBe(WebSocket.CLOSED));
    expect(duplicate.inbox.some(m => m.type === "joined")).toBe(false);
    a.ws.send(JSON.stringify({ type: "offer", targetId: b.inbox[0].participantId,
      fromId: "forged", email: eve.email, sdp: { type: "offer", sdp: "not-forwarded" } }));
    await vi.waitFor(() => expect(a.ws.readyState).toBe(WebSocket.CLOSED));
    expect(b.inbox.filter(m => m.type === "offer")).toHaveLength(1);
  });
  it("consumes leases once even under concurrent replay and rejects cross-room use", async () => {
    const r = await store.create("alpha", alice, bob.memberId), other = await store.create("alpha", alice, bob.memberId);
    const t = await store.issue("alpha", r.roomId, alice);
    expect((await Promise.all([store.consume(r.roomId, t.ticket), store.consume(r.roomId, t.ticket)])).sort())
      .toEqual([null, alice.clerkUserId].sort());
    const cross = await store.issue("alpha", r.roomId, bob);
    expect(await store.consume(other.roomId, cross.ticket)).toBeNull();
    expect(await store.consume(r.roomId, cross.ticket)).toBeNull();
  });
  it("rejects expired tickets and rooms and never falls back to link access", async () => {
    const r = await store.create("alpha", alice, bob.memberId);
    const t = await store.issue("alpha", r.roomId, alice);
    now += 30_000;
    expect(await store.consume(r.roomId, t.ticket)).toBeNull();
    const c = await connect(r.roomId);
    c.ws.send(JSON.stringify({ type: "offer", userId: alice.clerkUserId, sdp: { type: "offer", sdp: "fake" } }));
    await vi.waitFor(() => expect(c.ws.readyState).toBe(WebSocket.CLOSED));
    expect(c.inbox).toEqual([]);
    now = r.expiresAt;
    await expect(store.issue("alpha", r.roomId, bob)).rejects.toThrow("denied");
    expect(await new PrivateMeetings(directory).consume(r.roomId, t.ticket)).toBeNull();
  });
  it("owner revocation closes BOTH active sockets and invalidates outstanding leases", async () => {
    const r = await store.create("alpha", alice, bob.memberId);
    const a = await admitted(r.roomId, alice), b = await admitted(r.roomId, bob);
    const pending = await store.issue("alpha", r.roomId, bob);
    await expect(store.revoke("alpha", r.roomId, bob)).rejects.toThrow("denied");
    await store.revoke("alpha", r.roomId, alice);
    await vi.waitFor(() => expect([a.ws.readyState, b.ws.readyState]).toEqual([WebSocket.CLOSED, WebSocket.CLOSED]));
    expect(a.inbox.some(m => m.type === "access-ended")).toBe(true);
    expect(await store.consume(r.roomId, pending.ticket)).toBeNull();
    const replay = await connect(r.roomId, pending.ticket);
    await vi.waitFor(() => expect(replay.ws.readyState).toBe(WebSocket.CLOSED));
    expect(replay.inbox).toEqual([]);
  });
  it.each(["membership", "expiry", "outage"])("ends idle private access after %s changes", async reason => {
    const r = await store.create("alpha", alice, bob.memberId);
    const a = await admitted(r.roomId, alice), b = await admitted(r.roomId, bob);
    if (reason === "membership") directory.mockResolvedValue([alice]);
    if (reason === "expiry") now = r.expiresAt;
    if (reason === "outage") directory.mockRejectedValue(new Error("Synthetic directory outage"));
    await vi.waitFor(() => expect([a.ws.readyState, b.ws.readyState]).toEqual([WebSocket.CLOSED, WebSocket.CLOSED]), { timeout: 4_000 });
    await expect(store.issue("alpha", r.roomId, alice)).rejects.toThrow("denied");
  });
  it("fails closed on a hanging directory without awaiting it forever", async () => {
    const r = await store.create("alpha", alice, bob.memberId);
    directory.mockImplementation(() => new Promise(() => {}));
    expect(await store.valid(r.roomId)).toBe(false);
  });
});
