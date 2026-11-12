/** Authenticated fetch-SSE with bounded startup/idle waits and bounded frame memory. */
export async function consumeTelemetryStream(options: {
  signal: AbortSignal;
  request: (signal: AbortSignal) => Promise<Response>;
  onConnected: () => void;
  onMessage: (message: Record<string, unknown>) => void;
  startupMs?: number;
  idleMs?: number;
}) {
  const controller = new AbortController();
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  const abort = () => {
    controller.abort();
    void reader?.cancel().catch(() => {});
  };
  const arm = (ms: number) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => { timedOut = true; abort(); }, ms);
  };
  options.signal.addEventListener("abort", abort, { once: true });
  try {
    if (options.signal.aborted) throw new Error("Telemetry stream cancelled.");
    arm(options.startupMs ?? 20_000);
    const response = await Promise.race([
      options.request(controller.signal),
      new Promise<never>((_, reject) => controller.signal.addEventListener("abort",
        () => reject(new Error("Telemetry stream cancelled or timed out.")), { once: true })),
    ]);
    if (!response.ok) throw new Error(`Telemetry stream HTTP ${response.status}`);
    if (!response.headers.get("content-type")?.includes("text/event-stream") || !response.body)
      throw new Error("Telemetry stream did not return an SSE event body.");
    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "", connected = false;
    while (!controller.signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value?.byteLength) continue;
      if (!connected) { connected = true; options.onConnected(); }
      arm(options.idleMs ?? 45_000);
      buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, "\n");
      if (buffer.length > 1_048_576) throw new Error("Telemetry stream exceeded the frame buffer limit.");
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        const text = frame.split("\n").filter(line => line.startsWith("data:"))
          .map(line => line.slice(5).replace(/^ /, "")).join("\n");
        if (!text) continue; // SSE comments/heartbeats keep transport alive, not devices.
        let data: unknown;
        try { data = JSON.parse(text); } catch { continue; }
        if (data && typeof data === "object" && !Array.isArray(data))
          options.onMessage(data as Record<string, unknown>);
      }
    }
    if (timedOut) throw new Error("Telemetry stream timed out or stopped sending heartbeats.");
    if (!options.signal.aborted) throw new Error("Telemetry stream ended unexpectedly.");
  } catch (error) {
    if (timedOut) throw new Error("Telemetry stream timed out or stopped sending heartbeats.");
    throw error;
  } finally {
    clearTimeout(timeout);
    options.signal.removeEventListener("abort", abort);
    abort();
    try { reader?.releaseLock(); } catch { /* cancellation already released it */ }
  }
}
