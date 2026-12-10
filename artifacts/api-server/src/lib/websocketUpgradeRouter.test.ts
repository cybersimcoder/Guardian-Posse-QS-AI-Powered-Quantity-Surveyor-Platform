import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { WebSocket, type WebSocketServer } from "ws";
import { attachMeetingSignalServer } from "../meet/meetingSignal.js";
import { attachMediaStreamServer } from "../voice/mediaStream.js";
const mocks = vi.hoisted(() => ({ select: vi.fn(), twilio: vi.fn(async () => ({ authToken: "synthetic-stream-test-key" })), ai: vi.fn() }));
vi.mock("@workspace/db", () => ({ db: { select: mocks.select }, recruiterCallsTable: {} }));
vi.mock("./voiceClient.js", () => ({ getTwilioCreds: mocks.twilio, getElevenLabsCreds: vi.fn() }));
vi.mock("../voice/elevenLabsConvAI.js", () => ({ openConvAISession: mocks.ai }));
describe("real voice + meeting upgrade coexistence", () => {
  let server: Server, voice: WebSocketServer, meeting: WebSocketServer, base: string;
  const sockets: WebSocket[] = [];
  beforeEach(async () => {
    vi.clearAllMocks();
    server = createServer();
    // Same attachment order as application startup: formerly voice rejected every meeting.
    voice = attachMediaStreamServer(server); meeting = attachMeetingSignalServer(server);
    server.listen(0, "127.0.0.1"); await once(server, "listening");
    base = `ws://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterEach(async () => {
    for (const socket of sockets.splice(0)) socket.terminate();
    await Promise.all([voice, meeting].map(w => new Promise<void>(resolve => w.close(() => resolve()))));
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  function connect(path: string) {
    const ws = new WebSocket(`${base}${path}`); sockets.push(ws);
    ws.on("error", () => {}); return ws;
  }
  it.each(["/api/meet/signal/test-room", "/api-server/api/meet/signal/test-room"])("routes %s to meetings without voice rejecting it", async path => {
    const ws = connect(path);
    const [data] = await once(ws, "message");
    expect(JSON.parse(String(data)).type).toBe("joined");
    expect(mocks.twilio).not.toHaveBeenCalled(); expect(mocks.select).not.toHaveBeenCalled();
  });
  it("still rejects bad voice tokens before database lookup or external AI", async () => {
    const ws = connect("/api/voice/stream/123?t=invalid-token");
    const error = await new Promise<Error>(resolve => ws.once("error", resolve));
    expect(error.message).toContain("401");
    expect(mocks.select).not.toHaveBeenCalled(); expect(mocks.ai).not.toHaveBeenCalled();
  });
  it("closes unknown upgrade paths instead of leaving sockets open", async () => {
    const ws = connect("/unregistered-websocket");
    const error = await new Promise<Error>(resolve => ws.once("error", resolve));
    expect(error.message).toContain("404");
    expect(mocks.twilio).not.toHaveBeenCalled();
  });
});
