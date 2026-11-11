import { useCallback, useEffect, useRef, useState } from "react";
import { getApiBase } from "@/lib/api";
import { hubAuth } from "@/lib/hub-auth-mode";

export type BridgePhase = "queued" | "accepted" | "completed" | "failed" | "interrupted" | "expired" | "denied";
export interface NativeBridgeJob {
  jobId: string; action: "nc2.roundtrip"; phase: BridgePhase; timestamp: string;
  inputSha256: string | null; inputBytes: number | null; encodedBytes: number | null; encodedSha256: string | null;
  ticketHash: string; receiptHash: string | null; signatureVerified: boolean;
  processTerminationVerified: boolean | null; reason: string | null;
}
export interface NativeBridge {
  projectId: number; nodeId: string; state: "available" | "unavailable" | "integrity_error" | "quarantined";
  reason: string | null; jobs: NativeBridgeJob[]; capturedAt: string;
  totalJobs?: number; truncated?: boolean;
}
export interface NativeResults {
  schema: "gp.rtos.hub.live-results.v1"; identityDomain: "platform"; capturedAt: string;
  status: "available" | "unconfigured"; productionReady: false; bridges: NativeBridge[]; reason: string | null;
}
export type NativeResultsState = {
  source: "hosted" | "signed-out" | "local";
  data: NativeResults | null; loading: boolean; error: string | null; stale: boolean;
  lastFetchedAt: number | null; refresh: () => void;
};

export const NATIVE_RESULTS_POLL_MS = 5000;
const PATH = "/api/platform/hub-governor/native-results";

function valid(v: unknown): v is NativeResults {
  const r = v as NativeResults | null;
  return !!r && r.schema === "gp.rtos.hub.live-results.v1" && r.identityDomain === "platform" &&
    Array.isArray(r.bridges) && (r.status === "available" || r.status === "unconfigured") &&
    r.productionReady === false && typeof r.capturedAt === "string" &&
    r.bridges.every(b => b && Array.isArray(b.jobs) &&
      b.jobs.every(j => j && ["queued", "accepted", "completed", "failed", "interrupted", "expired", "denied"].includes(j.phase)));
}
const readToken = () => { try { return localStorage.getItem("platform_token"); } catch { return null; } };

export function useNativeBridgeResults(): NativeResultsState {
  const local = hubAuth.local && !hubAuth.error;
  const [token, setToken] = useState<string | null>(local ? readToken() : null);
  const [data, setData] = useState<NativeResults | null>(null);
  const [loading, setLoading] = useState(local);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [lastFetchedAt, setLast] = useState<number | null>(null);
  const gen = useRef(0);
  const ctl = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    gen.current++; ctl.current?.abort();
    setData(null); setError(null); setStale(false); setLast(null);
  }, []);

  // Owner/token changes: clear everything immediately.
  useEffect(() => {
    if (!local) return;
    const sync = () => setToken(prev => { const next = readToken(); if (next !== prev) reset(); return next; });
    window.addEventListener("storage", sync); window.addEventListener("focus", sync);
    window.addEventListener("gp:local-session-change", sync);
    return () => {
      window.removeEventListener("storage", sync); window.removeEventListener("focus", sync);
      window.removeEventListener("gp:local-session-change", sync);
    };
  }, [local, reset]);

  const load = useCallback(async () => {
    if (!local || !token) return;
    const current = readToken();
    if (current !== token) { reset(); setToken(current); return; }
    const mine = ++gen.current;
    ctl.current?.abort();
    const c = new AbortController(); ctl.current = c;
    const timeout = window.setTimeout(() => c.abort(), 4000);
    setLoading(true);
    try {
      const res = await fetch(`${getApiBase()}${PATH}`, {
        method: "GET", headers: { Authorization: `Bearer ${token}` }, credentials: "omit", cache: "no-store", signal: c.signal,
      });
      if (mine !== gen.current) return;
      if (res.status === 401 || res.status === 403) {
        setData(null); setStale(false); setLast(null);
        setError(`Local session not authorized for native results (HTTP ${res.status}). Sign in again.`);
        return;
      }
      if (!res.ok) throw new Error(`Native results request failed (HTTP ${res.status}).`);
      const body = await res.json();
      if (mine !== gen.current) return;
      if (readToken() !== token) { reset(); setToken(readToken()); return; }
      if (!valid(body)) throw new Error("Native results response was not recognised.");
      setData(body); setError(null); setStale(false); setLast(Date.now());
    } catch (e) {
      if (mine !== gen.current) return;
      setError((e as Error).name === "AbortError" ? "Native results request timed out." :
        e instanceof Error ? e.message : "Native results request failed.");
      setStale(true); // previous data (if any) is shown as stale only
    } finally {
      window.clearTimeout(timeout);
      if (mine === gen.current) setLoading(false);
    }
  }, [local, token, reset]);

  useEffect(() => {
    if (!local || !token) { setLoading(false); return; }
    void load();
    const tick = () => { if (document.visibilityState === "visible") void load(); };
    const timer = window.setInterval(tick, NATIVE_RESULTS_POLL_MS);
    const vis = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", vis);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", vis); gen.current++; ctl.current?.abort(); };
  }, [local, token, load]);

  const source = !local ? "hosted" : token ? "local" : "signed-out";
  return { source, data: source === "local" ? data : null, loading: source === "local" && loading,
    error: source === "local" ? error : null, stale, lastFetchedAt, refresh: () => { void load(); } };
}
