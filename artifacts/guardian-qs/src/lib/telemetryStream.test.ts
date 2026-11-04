import { afterEach, describe, expect, it, vi } from "vitest";
import { consumeTelemetryStream } from "./telemetryStream";
afterEach(() => vi.useRealTimers());

describe("bounded telemetry SSE", () => {
  it("parses fragmented CRLF frames and multiline JSON without treating comments as device evidence", async () => {
    const messages: Record<string, unknown>[] = [];
    const connected = vi.fn();
    const bytes = new TextEncoder().encode(': heartbeat\r\n\r\ndata: {"type":"connected"}\r\n\r\ndata: not-json\r\n\r\ndata: {"type":"packet",\r\ndata: "nodeId":"pi1-é"}\r\n\r\n');
    const body = new ReadableStream<Uint8Array>({ start(c) {
      for (let i = 0; i < bytes.length; i += 3) c.enqueue(bytes.slice(i, i + 3));
      c.close();
    } });
    await expect(consumeTelemetryStream({
      signal: new AbortController().signal,
      request: async () => new Response(body, { headers: { "content-type": "text/event-stream" } }),
      onConnected: connected, onMessage: m => messages.push(m),
    })).rejects.toThrow("ended unexpectedly");
    expect(connected).toHaveBeenCalledTimes(1);
    expect(messages).toEqual([{ type: "connected" }, { type: "packet", nodeId: "pi1-é" }]);
  });

  it("bounds startup even when an underlying request ignores abort", async () => {
    vi.useFakeTimers();
    const connected = vi.fn();
    const run = consumeTelemetryStream({
      signal: new AbortController().signal, request: () => new Promise(() => {}),
      onConnected: connected, onMessage: vi.fn(), startupMs: 100,
    });
    const result = expect(run).rejects.toThrow("timed out");
    await vi.advanceTimersByTimeAsync(100);
    await result;
    expect(connected).not.toHaveBeenCalled();
  });

  it("cancels a silent body and exits for reconnect rather than remaining connected forever", async () => {
    vi.useFakeTimers();
    const cancelled = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      start(c) { c.enqueue(new TextEncoder().encode(": heartbeat\n\n")); },
      cancel: cancelled,
    });
    const run = consumeTelemetryStream({
      signal: new AbortController().signal,
      request: async () => new Response(body, { headers: { "content-type": "text/event-stream" } }),
      onConnected: vi.fn(), onMessage: vi.fn(), idleMs: 100,
    });
    const result = expect(run).rejects.toThrow("timed out");
    await vi.advanceTimersByTimeAsync(101);
    await result;
    expect(cancelled).toHaveBeenCalledTimes(1);
  });

  it.each([401, 403, 503])("reports HTTP %i without connecting", async status => {
    const connected = vi.fn();
    await expect(consumeTelemetryStream({
      signal: new AbortController().signal, request: async () => new Response(null, { status }),
      onConnected: connected, onMessage: vi.fn(),
    })).rejects.toThrow(`HTTP ${status}`);
    expect(connected).not.toHaveBeenCalled();
  });

  it("rejects HTML responses and oversized unterminated frames", async () => {
    const opts = { signal: new AbortController().signal, onConnected: vi.fn(), onMessage: vi.fn() };
    await expect(consumeTelemetryStream({ ...opts, request: async () => new Response("<html/>") })).rejects.toThrow("SSE event body");
    await expect(consumeTelemetryStream({ ...opts, request: async () => new Response("data:" + "x".repeat(1_048_576),
      { headers: { "content-type": "text/event-stream" } }) })).rejects.toThrow("buffer limit");
  });

  it("cancels on page/account cleanup without creating a reconnect-worthy EOF", async () => {
    const abort = new AbortController();
    const cancelled = vi.fn();
    const run = consumeTelemetryStream({
      signal: abort.signal,
      request: async () => new Response(new ReadableStream({
        start(c) { c.enqueue(new TextEncoder().encode(": heartbeat\n\n")); }, cancel: cancelled,
      }), { headers: { "content-type": "text/event-stream" } }),
      onConnected: () => queueMicrotask(() => abort.abort()), onMessage: vi.fn(),
    });
    await run;
    expect(cancelled).toHaveBeenCalledTimes(1);
  });
});
