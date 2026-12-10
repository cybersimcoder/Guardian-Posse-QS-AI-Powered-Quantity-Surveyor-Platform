export interface WorkspaceSession { token: string; email: string; isAdmin: boolean }

/** Bounds headers AND body decoding. Cancellation must not commit a stale identity. */
export async function exchangeWorkspaceSession(
  apiBase: string, signal: AbortSignal, timeoutMs = 15_000,
): Promise<WorkspaceSession> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: () => void = () => {};
  try {
    const stopped = new Promise<never>((_, reject) => {
      cancel = () => {
        controller.abort();
        reject(new Error("Session verification cancelled."));
      };
      signal.addEventListener("abort", cancel, { once: true });
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("The workspace did not respond within 15 seconds. Retry verification."));
      }, timeoutMs);
      if (signal.aborted) cancel();
    });
    const request = (async () => {
      if (signal.aborted) throw new Error("Session verification cancelled.");
      const response = await fetch(`${apiBase}/auth/clerk-exchange`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: "{}", signal: controller.signal,
      });
      if (!response.ok) throw new Error(
        response.status === 503
          ? "The workspace backend is unavailable. Retry when service is restored."
          : `Session verification failed (${response.status}). Retry or sign in again.`,
      );
      const data = await response.json();
      if (!data || typeof data.token !== "string" || !data.token.trim() ||
          typeof data.email !== "string" || !data.email.trim() ||
          typeof data.isAdmin !== "boolean") throw new Error("The workspace returned an invalid session.");
      return data as WorkspaceSession;
    })();
    return await Promise.race([request, stopped]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
