export const CRM_SESSION_EXCHANGE_TIMEOUT_MS = 12_000;
export type ClerkSessionCredentialGetter = () => Promise<string | null>;

export class CrmSessionExchangeTimeout extends Error {
  constructor() {
    super("CRM session verification timed out. Check your connection and retry your session.");
    this.name = "CrmSessionExchangeTimeout";
  }
}

/** Bound credential acquisition, the request, and body parsing together. */
export async function requestCrmSessionExchange(
  url: string,
  controller: AbortController,
  getCredential: ClerkSessionCredentialGetter | null,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: () => void = () => {};
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(new DOMException("Session exchange cancelled", "AbortError"));
    controller.signal.addEventListener("abort", onAbort, { once: true });
  });
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new CrmSessionExchangeTimeout());
      controller.abort();
    }, CRM_SESSION_EXCHANGE_TIMEOUT_MS);
  });
  const work = async () => {
    const credential = getCredential ? await getCredential() : null;
    if (controller.signal.aborted) throw new DOMException("Session exchange cancelled", "AbortError");
    if (getCredential && !credential) throw new Error("Your sign-in session is unavailable. Sign in again and retry.");
    const response = await fetch(url, {
      method: "POST", credentials: "same-origin", signal: controller.signal,
      // Used only for the server-verified exchange, never as a CRM API identity.
      ...(credential ? { headers: { Authorization: `Bearer ${credential}` } } : {}),
    });
    const body = await response.json().catch(() => ({})) as {
      token?: unknown; error?: unknown; retryAfterMs?: unknown;
    };
    return { response, body };
  };
  try {
    return await Promise.race([deadline, aborted, work()]);
  } finally {
    clearTimeout(timer);
    controller.signal.removeEventListener("abort", onAbort);
  }
}
