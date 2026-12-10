import { remoteObserverApi, REMOTE_OBSERVER_SUFFIX } from "./remote-observer";
// Canonical PR 154 dependency, reconciled from merge 627cb47e43d8.
const statuses = ["observed", "blocked", "failed", "unknown"] as const;
const signalNames = ["dns", "connection", "tls", "health"] as const;
const signalStates = ["passed", "failed", "unknown", "not-applicable", "not-checked"] as const;
type Status = typeof statuses[number];
type Signal = typeof signalStates[number];

export async function readSpiderClawObservation(base: string, token: string | undefined, request = fetch) {
  let url: URL;
  try { url = new URL(base); }
  catch { return { kind: "not-configured" } as const; }
  if (url.protocol !== "http:" || !["127.0.0.1", "[::1]"].includes(url.hostname)
    || url.pathname !== "/api" || url.username || url.password || url.hash || url.search
    || !token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return { kind: "not-configured" } as const;
  }
  url.pathname = "/api/spiderclaw/overwatch/latest-hub-check";
  return readObservation(url, token, request);
}

/** Separate remote opt-in; the original loopback reader remains unchanged. */
export async function readRemoteSpiderClawObservation(base: string, token: string | undefined, hubId: string | undefined, request = fetch) {
  try {
    const api = remoteObserverApi(base);
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token) || !hubId ||
        !/^[A-Za-z0-9._:-]{2,128}$/.test(hubId)) return { kind: "not-configured" } as const;
    return await readObservation(new URL(`${api}${REMOTE_OBSERVER_SUFFIX}/reader`), token, request, { api, hubId });
  } catch { return { kind: "not-configured" } as const; }
}

async function readObservation(url: URL, token: string, request: typeof fetch, remote?: { api: string; hubId: string }) {
  try {
    const response = await request(url, {
      method: "GET", redirect: "error", credentials: "omit", signal: AbortSignal.timeout(4000),
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    });
    if (response.status === 401 || response.status === 403) return { kind: "access-denied" } as const;
    if (!response.ok || !response.body || !/^application\/json\b/i.test(response.headers.get("content-type") ?? "")) {
      return { kind: "unavailable" } as const;
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 4096) {
        await reader.cancel();
        return { kind: "unavailable" } as const;
      }
      chunks.push(value);
    }
    const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (payload?.source !== "spiderclaw" || payload.signedReceipt !== false) return { kind: "unavailable" } as const;
    if (remote && (payload.deviceScope !== "approved-remote-hub-only" || payload.api !== remote.api ||
        payload.hubId !== remote.hubId || payload.maxAgeMs !== 60000)) return { kind: "unavailable" } as const;
    const observation = payload.observation;
    if (observation === null) return { kind: "no-recent-check" } as const;
    const { checkedAt, status, signals } = observation ?? {};
    const time = typeof checkedAt === "string" ? Date.parse(checkedAt) : NaN;
    if (!Number.isFinite(time) || time > Date.now() + 5000
      || !statuses.includes(status) || !signals || !signalNames.every(name => signalStates.includes(signals[name]))
      || ((status === "observed") !== (signals.health === "passed"))) return { kind: "unavailable" } as const;
    if (Date.now() - time >= 60_000) return { kind: "no-recent-check" } as const;
    return {
      kind: "observation", checkedAt: new Date(time).toISOString(), status: status as Status,
      signals: Object.fromEntries(signalNames.map(name => [name, signals[name]])) as Record<typeof signalNames[number], Signal>,
      ...(remote ? { sourceScope: "approved-remote-hub-only" as const, api: remote.api, hubId: remote.hubId } : {}),
    } as const;
  } catch {
    return { kind: "unavailable" } as const;
  }
}
