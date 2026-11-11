import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { parseEvidence, isFresh, evidenceDeadline, POLL_MS, REQUEST_TIMEOUT_MS, type EvidenceState, type EvidenceStatus } from "@/lib/verigate-operational-evidence";
export * from "@/lib/verigate-operational-evidence";

/** Admin-only global legacy ledger. Read-only GET; no writes. */
export function useVerigateOperationalEvidence(): EvidenceState & { refresh: () => void } {
  const auth = useAuth();
  const { authSource, userId, userEmail, isLoaded, isSignedIn, apiSessionStatus } = auth;
  const tokenRef = useRef(auth.getApiToken);
  tokenRef.current = auth.getApiToken;
  const eligible = isLoaded && isSignedIn && apiSessionStatus === "ready" && !!authSource && !!userId && !!userEmail;
  const scope = `${authSource ?? ""}|${userId ?? ""}|${userEmail}|${eligible}`;
  const [state, setState] = useState<{ scope: string; value: EvidenceState }>({ scope, value: { status: "loading", data: null } });
  const [, setTick] = useState(0);
  const pollRef = useRef<() => void>(() => {});

  useEffect(() => {
    setState({ scope, value: { status: eligible ? "loading" : "anonymous", data: null } });
    if (!eligible) return;
    let live = true, inFlight = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ctl: AbortController | null = null;
    const put = (value: EvidenceState) => { if (live) setState({ scope, value }); };
    const run = async () => {
      if (!live || inFlight) return;
      inFlight = true;
      const c = new AbortController();
      ctl = c;
      const timeout = setTimeout(() => c.abort(), REQUEST_TIMEOUT_MS);
      const aborted = new Promise<never>((_, rej) => c.signal.addEventListener("abort", () => rej(new Error("timeout"))));
      aborted.catch(() => {});
      try {
        const token = await Promise.race([tokenRef.current?.() ?? Promise.resolve(null), aborted]);
        if (!live || c.signal.aborted) return;
        if (!token) { put({ status: "unavailable", data: null }); return; }
        const res = await Promise.race([
          fetch(`${getApiBase()}/api/verigate/operational-evidence`, {
            method: "GET", credentials: "omit", cache: "no-store", signal: c.signal,
            headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          }), aborted,
        ]);
        if (!live || c.signal.aborted) return;
        if (res.status === 401 || res.status === 403) { put({ status: "forbidden", data: null }); return; }
        if (!res.ok) { put({ status: "unavailable", data: null }); return; }
        const body = await Promise.race([res.json() as Promise<unknown>, aborted]);
        if (!live || c.signal.aborted) return;
        const d = parseEvidence(body);
        if (!d) put({ status: "invalid", data: null });
        else put(isFresh(d) ? { status: "ready", data: d } : { status: "stale", data: null });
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
  }, [scope, eligible]);

  useEffect(() => {
    const data = state.scope === scope ? state.value.data : null;
    if (!data || state.value.status !== "ready") return;
    const timer = setTimeout(() => setState(p =>
      p.scope === scope && p.value.data === data ? { scope, value: { status: "stale", data: null } } : p,
    ), Math.max(0, evidenceDeadline(data) - Date.now()));
    return () => clearTimeout(timer);
  }, [state, scope]);

  const refresh = useCallback(() => pollRef.current(), []);
  let value: EvidenceState = state.scope === scope ? state.value : { status: (eligible ? "loading" : "anonymous") as EvidenceStatus, data: null };
  if (value.status === "ready" && value.data && !isFresh(value.data)) value = { status: "stale", data: null };
  if (!eligible) value = { status: "anonymous", data: null };
  return { ...value, refresh };
}
