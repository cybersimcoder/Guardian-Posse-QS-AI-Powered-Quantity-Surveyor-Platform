export class HubOperatorReadError extends Error {
  constructor(message: string, readonly status: number,
    readonly origin: "identity" | "upstream" | "source") {
    super(message);
    this.name = "HubOperatorReadError";
  }
}

/** Inspect only a bounded, structured error envelope; never display upstream text. */
async function gpReceiverFailure(response: Response): Promise<boolean> {
  if (!(response.headers.get("content-type") ?? "").includes("application/json")) return false;
  const reader = response.body?.getReader();
  if (!reader) return false;
  let size = 0, text = "";
  const decoder = new TextDecoder();
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        return false;
      }
      text += decoder.decode(part.value, { stream: true });
    }
    const body = JSON.parse(text + decoder.decode());
    return body?.origin === "upstream" && body?.error === "gp_relay_upstream_rejected"
      && body?.readOnly === true && body?.upstreamStatus === response.status;
  } catch {
    return false;
  } finally {
    reader.releaseLock();
  }
}

/** Bounded, authenticated reads only. No local-to-cloud fallback or mutation. */
export async function readHubOperatorJSON(
  apiBase: string, path: string, getToken: (() => Promise<string | null>) | undefined,
  signal: AbortSignal, allowHealth503 = false, credentials: RequestCredentials = "include",
): Promise<unknown> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) cancel();
  const timer = setTimeout(cancel, 12000);
  try {
    const token = await new Promise<string | null | undefined>((resolve, reject) => {
      const stopped = () => {
        controller.signal.removeEventListener("abort", stopped);
        reject(new DOMException("Operator read cancelled or timed out", "AbortError"));
      };
      if (controller.signal.aborted) { stopped(); return; }
      controller.signal.addEventListener("abort", stopped, { once: true });
      Promise.resolve(getToken?.()).then(
        (value) => { controller.signal.removeEventListener("abort", stopped); resolve(value); },
        (error) => { controller.signal.removeEventListener("abort", stopped); reject(error); },
      );
    }).catch((error) => {
      // Cancelling a read is not evidence that its browser identity was revoked.
      if (controller.signal.aborted) throw error;
      throw new HubOperatorReadError("Verified session could not be obtained", 0, "identity");
    });
    const response = await fetch(`${apiBase}/api${path}`, {
      method: "GET",
      credentials, cache: "no-store", signal: controller.signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok && !(allowHealth503 && response.status === 503)) {
      if ([401, 403].includes(response.status) && await gpReceiverFailure(response)) {
        throw new HubOperatorReadError(`GP receiver rejected server-to-server authentication (HTTP ${response.status}). This is not a browser-session or super-admin permission failure.`, response.status, "upstream");
      }
      throw new HubOperatorReadError(response.status === 401 ? "Verified session required (HTTP 401)" :
        response.status === 403 ? "Source unavailable: this identity is not authorized (HTTP 403)" :
        response.status === 404 ? "Source unavailable for this identity or API host (HTTP 404); check the published version and source configuration" :
          `Operator source failed (HTTP ${response.status})`, response.status,
          [401, 403].includes(response.status) ? "identity" : "source");
    }
    if (!(response.headers.get("content-type") ?? "").includes("application/json")) {
      throw new Error("API returned a page instead of operator data");
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Operator response body is unavailable");
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > 4 * 1024 * 1024) throw new Error("Operator response exceeds 4 MiB");
        chunks.push(part.value);
      }
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}