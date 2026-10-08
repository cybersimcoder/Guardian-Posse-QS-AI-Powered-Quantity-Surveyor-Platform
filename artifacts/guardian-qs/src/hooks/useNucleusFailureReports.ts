import { useEffect, useRef, useState, useCallback } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { localFailure, parseFailureReport, type FailureObservation, type FailureReport } from "@/lib/nucleusFailureReports";

export function useNucleusFailureReports(auth: {
  isSignedIn: boolean; userId?: string | null; authSource?: string;
  getApiToken?: () => Promise<string | null | undefined>;
}) {
  const authority = auth.isSignedIn && auth.userId ? `${auth.authSource}:${auth.userId}` : null;
  const current = useRef(authority); current.current = authority;
  const authRef = useRef(auth); authRef.current = auth;
  const controllers = useRef(new Set<AbortController>());
  const [reports, setReports] = useState<FailureReport[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const update = useCallback((report: FailureReport) => setReports(old =>
    [report, ...old.filter(r => r.document.observation.attemptId !== report.document.observation.attemptId)].slice(0, 25)), []);
  const request = useCallback(async (owner: string, body?: FailureObservation) => {
    const controller = new AbortController();
    controllers.current.add(controller);
    const timer = setTimeout(() => controller.abort(), 8000);
    const cancelled = new Promise<never>((_, reject) => controller.signal.addEventListener("abort",
      () => reject(new Error("Report request stopped or timed out")), { once: true }));
    try {
      const token = await Promise.race([Promise.resolve(authRef.current.getApiToken?.()), cancelled]);
      if (!token || current.current !== owner || controller.signal.aborted) throw new Error("Report session unavailable");
      const response = await Promise.race([fetch(`${getApiBase()}/api/nucleus/failure-reports`, {
        method: body ? "POST" : "GET", credentials: "omit",
        headers: { ...apiHeaders(), Authorization: `Bearer ${token}` },
        ...(body ? { body: JSON.stringify(body) } : {}), signal: controller.signal,
      }), cancelled]);
      if (!response.ok) throw new Error("Report retention unavailable");
      const result = await Promise.race([response.json(), cancelled]);
      if (current.current !== owner || controller.signal.aborted) throw new Error("Report identity changed");
      return result;
    } finally { clearTimeout(timer); controllers.current.delete(controller); }
  }, []);
  useEffect(() => {
    setReports([]); setLoadError(null);
    if (!authority) return;
    let busy = false;
    const refresh = async () => {
      if (busy) return;
      busy = true;
      try {
        const result = await request(authority);
        if (!Array.isArray(result.reports)) throw new Error("Invalid reports");
        const rows = result.reports.map(parseFailureReport);
        if (rows.some((r: FailureReport | null) => !r)) throw new Error("Invalid reports");
        setReports(old => {
          const ids = new Set(rows.map((r: FailureReport) => r.document.observation.attemptId));
          return [...old.filter(r => !ids.has(r.document.observation.attemptId)), ...rows].slice(0, 25);
        });
        setLoadError(null);
      } catch { if (current.current === authority) setLoadError("Retained reports could not be loaded. Local reports remain downloadable."); }
      finally { busy = false; }
    };
    void refresh();
    const poll = setInterval(() => void refresh(), 30_000);
    return () => { clearInterval(poll); controllers.current.forEach(c => c.abort()); controllers.current.clear(); };
  }, [authority, request]);
  const record = useCallback((observation: FailureObservation, serverReport?: unknown) => {
    const owner = current.current;
    const server = parseFailureReport(serverReport);
    const local = server ?? localFailure(observation);
    update(local);
    if (server || !owner) return;
    update({ ...local, retention: "PENDING" });
    void request(owner, observation).then(value => {
      const retained = parseFailureReport(value);
      if (!retained || retained.retention !== "RETAINED") throw new Error("Invalid receipt");
      if (current.current === owner) update(retained);
    }).catch(() => { if (current.current === owner) update({ ...local, retention: "UNCONFIRMED" }); });
  }, [request, update]);
  return { reports, loadError, record };
}
