import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/react";
import { API_BASE } from "../lib/api";
import { parseEvidence, isFresh, evidenceDeadline, POLL_MS, REQUEST_TIMEOUT_MS, type EvidenceState, type EvidenceStatus } from "./verigateOperationalEvidenceModel";

/** Raw Clerk JWT -> server-verified exchange (Authorization: Bearer, no body) -> API JWT -> read-only GET. Token is never persisted or cached. */
export function useVerigateOperationalEvidence(): EvidenceState & { refresh: () => void } {
  return useVerigateEvidence("verigate/operational-evidence", parseEvidence, isFresh, evidenceDeadline);
}

/** Same session isolation, bounded requests and expiry for each independent source. */
export function useVerigateEvidence<T>(
  endpoint: string,
  parseSnapshot: (value: unknown) => T | null,
  fresh: (value: T) => boolean,
  deadline: (value: T) => number,
): { status: EvidenceStatus; data: T | null; refresh: () => void } {
  type State = { status: EvidenceStatus; data: T | null };
  const { getToken, isLoaded, isSignedIn, userId, sessionId } = useAuth();
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;
  const eligible = !!(isLoaded && isSignedIn && userId);
  const scope = `${userId ?? ""}|${sessionId ?? ""}|${eligible}`;
  const [state, setState] = useState<{ scope: string; value: State }>({ scope, value: { status: "loading", data: null } });
  const [, setTick] = useState(0);
  const pollRef = useRef<() => void>(() => {});

  useEffect(() => {
    setState({ scope, value: { status: eligible ? "loading" : "anonymous", data: null } });
    if (!eligible) return;
    let live = true, inFlight = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ctl: AbortController | null = null;
    const put = (value: State) => { if (live) setState({ scope, value }); };
    const run = async () => {
      if (!live || inFlight) return;
      inFlight = true;
      const c = new AbortController();
      ctl = c;
      const timeout = setTimeout(() => c.abort(), REQUEST_TIMEOUT_MS);
      const aborted = new Promise<never>((_, rej) => c.signal.addEventListener("abort", () => rej(new Error("timeout"))));
      aborted.catch(() => {});
      const call = (url: string, bearer: string, method: string) => Promise.race([
        fetch(`${API_BASE}${url}`, { method, credentials: "omit", cache: "no-store", signal: c.signal, headers: { Authorization: `Bearer ${bearer}`, Accept: "application/json" } }), aborted,
      ]);
      try {
        const clerkToken = await Promise.race([tokenRef.current(), aborted]);
        if (!live || c.signal.aborted) return;
        if (!clerkToken) { put({ status: "unavailable", data: null }); return; }
        const ex = await call("auth/clerk-exchange", clerkToken, "POST");
        if (!live || c.signal.aborted) return;
        if (ex.status === 401 || ex.status === 403) { put({ status: "forbidden", data: null }); return; }
        if (!ex.ok) { put({ status: "unavailable", data: null }); return; }
        const exBody = await Promise.race([ex.json() as Promise<{ token?: unknown }>, aborted]);
        if (!live || c.signal.aborted) return;
        const apiToken = typeof exBody?.token === "string" && exBody.token ? exBody.token : null;
        if (!apiToken) { put({ status: "unavailable", data: null }); return; }
        const res = await call(endpoint, apiToken, "GET");
        if (!live || c.signal.aborted) return;
        if (res.status === 401 || res.status === 403) { put({ status: "forbidden", data: null }); return; }
        if (!res.ok) { put({ status: "unavailable", data: null }); return; }
        const body = await Promise.race([res.json() as Promise<unknown>, aborted]);
        if (!live || c.signal.aborted) return;
        const d = parseSnapshot(body);
        if (!d) put({ status: "invalid", data: null });
        else put(fresh(d) ? { status: "ready", data: d } : { status: "stale", data: null });
      } catch {
        put({ status: "unavailable", data: null });
      } finally {
        clearTimeout(timeout);
        inFlight = false;
        if (live) { clearTimeout(timer); timer = setTimeout(run, POLL_MS); }
      }
    };
    pollRef.current = run;
    const recompute = () => { setTick(t => t + 1); if (document.visibilityState !== "hidden") void run(); };
    document.addEventListener("visibilitychange", recompute);
    window.addEventListener("focus", recompute);
    const tick = setInterval(() => setTick(t => t + 1), 5_000);
    void run();
    return () => {
      live = false; ctl?.abort(); clearTimeout(timer); clearInterval(tick);
      document.removeEventListener("visibilitychange", recompute);
      window.removeEventListener("focus", recompute);
    };
  }, [scope, eligible, endpoint, parseSnapshot, fresh]);

  useEffect(() => {
    const data = state.scope === scope ? state.value.data : null;
    if (!data || state.value.status !== "ready") return;
    const timer = setTimeout(() => setState(p =>
      p.scope === scope && p.value.data === data ? { scope, value: { status: "stale", data: null } } : p,
    ), Math.max(0, deadline(data) - Date.now()));
    return () => clearTimeout(timer);
  }, [state, scope, deadline]);

  const refresh = useCallback(() => pollRef.current(), []);
  let value: State = state.scope === scope ? state.value : { status: (eligible ? "loading" : "anonymous") as EvidenceStatus, data: null };
  if (value.status === "ready" && value.data && !fresh(value.data)) value = { status: "stale", data: null };
  if (!eligible) value = { status: "anonymous", data: null };
  return { ...value, refresh };
}
