import { apiHeaders, getApiBase } from "./api";

/** Same-origin authenticated requests; never hide HTTP failures as empty lists. */
export async function spiderclawRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getApiBase()}/api/spiderclaw${path}`, {
    ...init, credentials: "include",
    headers: apiHeaders(init.headers as Record<string, string> | undefined),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error || `SpiderClaw returned HTTP ${response.status}`);
  if (body === null) throw new Error("SpiderClaw returned an invalid JSON response.");
  return body as T;
}
