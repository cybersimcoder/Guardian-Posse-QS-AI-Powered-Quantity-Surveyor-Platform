import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import type { CatalogRuntimeReadiness } from "@workspace/api-client-react";
export type { CatalogRuntimeReadiness } from "@workspace/api-client-react";

export type EvidenceStatus = "anonymous" | "loading" | "ready" | "stale" | "forbidden" | "unavailable" | "invalid";
export interface EvidenceState { status: EvidenceStatus; data: CatalogRuntimeReadiness | null }

export const POLL_MS = 30_000;
export const MAX_AGE_MS = 60_000;
export const REQUEST_TIMEOUT_MS = 10_000;

const ACCEPT = ["eligible", "missing", "revoked", "unavailable"];
const RUNTIME = ["historical_receipt", "stale", "not_reported", "unavailable"];
const VERI = ["historical_acknowledgements", "missing", "unavailable"];
const KEYS = ["schema","ownerEmail","ownerSource","observedAt","expiresAt","authorityAvailable","codebookMode","acceptanceState","installedRuntimeState","installedObservedAt","transportConnected","lastSuccessfulCheckin","receiptBoundAcknowledgements","verigateEvidenceState","sourceGaps","productionAccepted"];

const ts = (v: unknown): number | null => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)) return null;
  const n = Date.parse(v);
  return Number.isFinite(n) && new Date(n).toISOString() === v ? n : null;
};
const tsOrNull = (v: unknown) => v === null || ts(v) !== null;

export function parseReadiness(raw: unknown, owner: { email: string; source: string }): CatalogRuntimeReadiness | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (!KEYS.every(k => k in o) || Object.keys(o).some(k => !KEYS.includes(k))) return null;
  if (o.schema !== "gp.catalog-runtime-readiness.v1") return null;
  if (typeof o.ownerEmail !== "string" || o.ownerEmail.trim().toLowerCase() !== owner.email.trim().toLowerCase() || !owner.email) return null;
  if ((o.ownerSource !== "clerk" && o.ownerSource !== "platform") || o.ownerSource !== owner.source) return null;
  const obs = ts(o.observedAt), exp = ts(o.expiresAt);
  if (obs === null || exp === null || exp <= obs) return null;
  if (typeof o.authorityAvailable !== "boolean" || typeof o.transportConnected !== "boolean") return null;
  if (typeof o.codebookMode !== "string" || !o.codebookMode || o.codebookMode.length > 80) return null;
  if (!ACCEPT.includes(o.acceptanceState as string) || !RUNTIME.includes(o.installedRuntimeState as string) || !VERI.includes(o.verigateEvidenceState as string)) return null;
  if (!tsOrNull(o.installedObservedAt) || !tsOrNull(o.lastSuccessfulCheckin)) return null;
  if ([o.installedObservedAt, o.lastSuccessfulCheckin].some(v => v !== null && Date.parse(v as string) > Date.now())) return null;
  const n = o.receiptBoundAcknowledgements;
  if (n !== null && !(typeof n === "number" && Number.isSafeInteger(n) && n >= 0)) return null;
  if (!Array.isArray(o.sourceGaps) || o.sourceGaps.length > 20 || !o.sourceGaps.every(g => typeof g === "string" && g.length <= 500)) return null;
  if (o.productionAccepted !== false) return null;
  return o as unknown as CatalogRuntimeReadiness;
}

/** Evidence is current only while inside min(expiresAt, observedAt + 60s) and not from the future. */
export function isFresh(d: CatalogRuntimeReadiness, now = Date.now()): boolean {
  const obs = Date.parse(d.observedAt), exp = Date.parse(d.expiresAt);
  if (obs > now) return false;
  return now < Math.min(exp, obs + MAX_AGE_MS);
}

export function useCatalogRuntimeEvidence(): EvidenceState & { refresh: () => void } {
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
    let live = true;
    let inFlight = false;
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
          fetch(`${getApiBase()}/api/nucleus/catalog-readiness`, {
            method: "GET", credentials: "omit", cache: "no-store", signal: c.signal,
            headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          }), aborted,
        ]);
        if (!live || c.signal.aborted) return;
        if (res.status === 401 || res.status === 403) { put({ status: "forbidden", data: null }); return; }
        if (!res.ok) { put({ status: "unavailable", data: null }); return; }
        const body = await Promise.race([res.json() as Promise<unknown>, aborted]);
        if (!live || c.signal.aborted) return;
        const d = parseReadiness(body, { email: userEmail, source: authSource! });
        if (!d) put({ status: "invalid", data: null });
        else put({ status: isFresh(d) ? "ready" : "stale", data: isFresh(d) ? d : null });
      } catch {
        put({ status: "unavailable", data: null });
      } finally {
        clearTimeout(timeout);
        inFlight = false;
        if (live) { clearTimeout(timer); timer = setTimeout(run, POLL_MS); }
      }
    };
    pollRef.current = run;
    const recompute = () => {
      setTick(t => t + 1);
      if (document.visibilityState !== "hidden") void run();
    };
    document.addEventListener("visibilitychange", recompute);
    window.addEventListener("focus", recompute);
    const tick = setInterval(() => setTick(t => t + 1), 5_000);
    void run();
    return () => {
      live = false;
      ctl?.abort();
      clearTimeout(timer);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", recompute);
      window.removeEventListener("focus", recompute);
    };
  }, [scope, eligible, authSource, userEmail]);

  useEffect(() => {
    const data = state.scope === scope ? state.value.data : null;
    if (!data || state.value.status !== "ready") return;
    const deadline = Math.min(Date.parse(data.expiresAt), Date.parse(data.observedAt) + MAX_AGE_MS);
    const timer = setTimeout(() => setState(previous =>
      previous.scope === scope && previous.value.data === data
        ? { scope, value: { status: "stale", data: null } } : previous,
    ), Math.max(0, deadline - Date.now()));
    return () => clearTimeout(timer);
  }, [state, scope]);

  const refresh = useCallback(() => pollRef.current(), []);
  let value = state.scope === scope ? state.value : { status: (eligible ? "loading" : "anonymous") as EvidenceStatus, data: null };
  if (value.status === "ready" && value.data && !isFresh(value.data)) value = { status: "stale", data: null };
  if (!eligible) value = { status: "anonymous", data: null };
  return { ...value, refresh };
}
