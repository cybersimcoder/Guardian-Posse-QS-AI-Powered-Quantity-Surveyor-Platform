/** Hosted identity exchange only. Never turns a failed exchange into a guest session. */
export type ApiSessionFailure =
  | "sign_in_required" | "session_expired" | "access_denied"
  | "api_unavailable" | "invalid_response" | "identity_changed";
export class ApiSessionError extends Error {
  constructor(public readonly code: ApiSessionFailure) { super(code); }
}

export async function exchangeApiSession(input: {
  getIdentity: () => string | null;
  identity: string;
  expectedUserId: string;
  expectedSessionId: string;
  getToken: () => Promise<string | null>;
  url: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}): Promise<string> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stillCurrent = () => {
    if (controller.signal.aborted) throw new ApiSessionError("api_unavailable");
    if (input.getIdentity() !== input.identity) throw new ApiSessionError("identity_changed");
  };
  try {
    stillCurrent();
    if (typeof window !== "undefined") {
      const destination = new URL(input.url, window.location.origin);
      if (destination.origin !== window.location.origin || destination.username || destination.password)
        throw new ApiSessionError("access_denied");
    }
    return await Promise.race([
      (async () => {
        const identityToken = await input.getToken();
        stillCurrent();
        if (!identityToken) throw new ApiSessionError("sign_in_required");
        const response = await (input.fetcher ?? fetch)(input.url, {
          method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error",
          headers: { Authorization: `Bearer ${identityToken}` }, signal: controller.signal,
        });
        stillCurrent();
        if (!response.ok) throw new ApiSessionError(response.status === 401 ? "session_expired"
          : response.status === 403 ? "access_denied" : "api_unavailable");
        const data: unknown = await response.json();
        stillCurrent();
        const token = data && typeof data === "object" ? (data as { token?: unknown }).token : null;
        if (typeof token !== "string" || !token.trim() || token.length > 16384)
          throw new ApiSessionError("invalid_response");
        const subject = data as { clerkUserId?: unknown; clerkSessionId?: unknown };
        if (subject.clerkUserId !== input.expectedUserId || subject.clerkSessionId !== input.expectedSessionId)
          throw new ApiSessionError("identity_changed");
        return token;
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new ApiSessionError("api_unavailable"));
        }, input.timeoutMs ?? 12000);
      }),
    ]);
  } catch (error) {
    if (error instanceof ApiSessionError) throw error;
    throw new ApiSessionError("api_unavailable");
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
