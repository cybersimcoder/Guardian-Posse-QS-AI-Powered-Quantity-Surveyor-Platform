import { createHash, randomBytes } from "node:crypto";
import { normalizeHubApiUrl } from "./hub-connection";

export const REMOTE_OBSERVER_SUFFIX = "/spiderclaw/overwatch/remote-observer";
const validToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
export function remoteObserverApi(value: string) {
  if (/[?#]/.test(value)) throw Error("A remote reader address cannot contain a query or fragment.");
  const api = normalizeHubApiUrl(value);
  const url = new URL(api);
  if (url.protocol !== "https:" || url.pathname !== "/api" ||
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw Error("An approved remote HTTPS Hub API is required.");
  return api;
}

export async function remoteObserverJson(response: Response): Promise<Record<string, unknown>> {
  if (!response.body || !/^application\/json\b/i.test(response.headers.get("content-type") ?? "")) throw Error("Invalid response.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4096) { await reader.cancel(); throw Error("Response too large."); }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

/** Main-process only: session transport never returns cookies or proofs to IPC. */
export async function pairRemoteObserver(base: string, request: typeof fetch, current: () => Promise<boolean>) {
  const api = remoteObserverApi(base);
  const proof = randomBytes(32).toString("base64url");
  const headers = {
    "Content-Type": "application/json", Origin: new URL(api).origin,
    "X-SpiderClaw-Pairing": "remote-reader-v1",
  };
  const post = (action: string, body: unknown) => request(`${api}${REMOTE_OBSERVER_SUFFIX}/${action}`, {
    method: "POST", headers, body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(6000),
  });
  const challengeResponse = await post("challenge", {
    proofSha256: createHash("sha256").update(proof).digest("hex"),
    consent: "remote-sanitized-observation-only-v1",
  });
  if (challengeResponse.status === 401 || challengeResponse.status === 403) return { kind: "sign-in-needed" } as const;
  if (challengeResponse.status !== 201) return { kind: "hub-not-ready" } as const;
  const challenge = await remoteObserverJson(challengeResponse);
  if (!validToken(challenge.challenge) || challenge.api !== api ||
      typeof challenge.hubId !== "string" || !/^[A-Za-z0-9._:-]{2,128}$/.test(challenge.hubId) ||
      !validExpiry(challenge.expiresAt, 120_000)) return { kind: "unavailable" } as const;
  if (!await current()) return { kind: "settings-changed" } as const;
  const result = await post("redeem", { challenge: challenge.challenge, proof });
  if (result.status !== 201) return { kind: "unavailable" } as const;
  const credential = await remoteObserverJson(result);
  if (credential.api !== api || credential.hubId !== challenge.hubId ||
      credential.credentialType !== "remote-observation-reader-v1" || !validToken(credential.credential) ||
      !validExpiry(credential.expiresAt, 3_600_000)) return { kind: "unavailable" } as const;
  return { kind: "paired", credential: credential.credential, hubId: challenge.hubId } as const;
}
function validExpiry(value: unknown, max: number) {
  const time = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(time) && time > Date.now() && time <= Date.now() + max + 5000;
}

/** Independent transport: never send the signed-in browser's cookies. */
export async function revokeRemoteObserver(base: string, credential: string, request = fetch) {
  const api = remoteObserverApi(base);
  if (!validToken(credential)) return false;
  const result = await request(`${api}${REMOTE_OBSERVER_SUFFIX}/reader`, {
    method: "DELETE", headers: { Authorization: `Bearer ${credential}` },
    redirect: "error", credentials: "omit", signal: AbortSignal.timeout(6000),
  });
  return result.status === 204 || result.status === 401;
}
