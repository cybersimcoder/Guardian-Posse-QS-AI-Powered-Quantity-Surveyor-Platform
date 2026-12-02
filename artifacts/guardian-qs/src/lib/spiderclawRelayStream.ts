import { apiHeaders } from "./api";

/** Native EventSource cannot attach the API-session Bearer header. Keep tokens
 * in headers, never in stream URLs, and decode UTF-8/SSE across chunk boundaries.
 */
export async function readSpiderclawRelayStream(
  url: string, signal: AbortSignal, onOpen: () => void,
  onEvent: (event: string, data: string) => void,
) {
  const response = await fetch(url, { credentials: "include",
    headers: apiHeaders({ Accept: "text/event-stream" }), signal });
  if (!response.ok || !response.body) throw new Error(`Chat stream unavailable (${response.status}); restore the API session or retry.`);
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let pending = "";
  onOpen();
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      if (pending.length > 1_048_576) throw new Error("Chat stream frame exceeds its safety bound");
      let boundary: RegExpExecArray | null;
      while ((boundary = /\r?\n\r?\n/.exec(pending))) {
        const packet = pending.slice(0, boundary.index);
        pending = pending.slice(boundary.index + boundary[0].length);
        let event = "message";
        const data: string[] = [];
        for (const line of packet.split(/\r?\n/)) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
        }
        if (data.length) onEvent(event, data.join("\n"));
      }
      if (done) break;
    }
  } finally { await reader.cancel().catch(() => undefined); }
}
