import { createHash } from "node:crypto";
import { normalizeHubApiUrl } from "./hub-connection";

export function observerBinding(api: string, token: string): string {
  const scope = JSON.stringify({ api: normalizeHubApiUrl(api), tokenHash: createHash("sha256").update(token).digest("hex") });
  // An env-safe fingerprint, not JSON interpreted by a shell or a second key.
  return createHash("sha256").update(scope).digest("hex");
}

/** A missing legacy binding is not permission to adopt or forward a key. */
export function observerBoundToHub(api: string, token?: string, binding?: string): boolean {
  if (!token || !binding) return false;
  try { return binding === observerBinding(api, token); } catch { return false; }
}
