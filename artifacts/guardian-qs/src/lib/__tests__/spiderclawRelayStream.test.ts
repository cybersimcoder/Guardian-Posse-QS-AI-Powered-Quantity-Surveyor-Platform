import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("../api", () => ({ apiHeaders: (headers: object = {}) => ({ ...headers, Authorization: "Bearer synthetic-fixture" }) }));
import { readSpiderclawRelayStream } from "../spiderclawRelayStream";
afterEach(() => vi.unstubAllGlobals());
describe("authenticated Relay stream", () => {
  it("keeps credentials in headers and preserves split UTF-8, CRLF and multi-line SSE frames", async () => {
    const bytes = new TextEncoder().encode('event: message\r\ndata: {"content":"café"}\r\n\r\nevent: inference-audit\ndata: {"status":\ndata: "MODEL_NOT_CALLED"}\n\n');
    const request = vi.fn().mockResolvedValue(new Response(new ReadableStream({
      start(controller) { for (const byte of bytes) controller.enqueue(Uint8Array.of(byte)); controller.close(); },
    })));
    vi.stubGlobal("fetch", request);
    const opened = vi.fn(), event = vi.fn();
    await readSpiderclawRelayStream("/api/spiderclaw/relay-chat/stream", new AbortController().signal, opened, event);
    expect(request).toHaveBeenCalledWith("/api/spiderclaw/relay-chat/stream", expect.objectContaining({
      headers: expect.objectContaining({ Authorization: "Bearer synthetic-fixture" }),
    }));
    expect(event).toHaveBeenCalledWith("message", '{"content":"café"}');
    expect(event).toHaveBeenCalledWith("inference-audit", '{"status":\n"MODEL_NOT_CALLED"}');
    expect(opened).toHaveBeenCalledTimes(1);
  });
  it("does not mark a refused API session as a live connection", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("unauthorized", { status: 401 })));
    const open = vi.fn();
    await expect(readSpiderclawRelayStream("/stream", new AbortController().signal, open, vi.fn())).rejects.toThrow("401");
    expect(open).not.toHaveBeenCalled();
  });
});
