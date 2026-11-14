import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AurCustodySnapshot, AurMonitorState } from "@workspace/api-client-react";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";

export function AurCustodyMonitorPanel() {
  const { userId, userEmail, authSource, apiSessionStatus } = useAuth();
  const identity = `${authSource}:${userId}:${userEmail}:${apiSessionStatus}`;
  const generation = useRef(identity); generation.current = identity;
  const controllers = useRef(new Set<AbortController>());
  const client = useQueryClient();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [baseline, setBaseline] = useState<Record<string, unknown> | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  useEffect(() => {
    setBusy(false); setError(""); setBaseline(null); setNotes({});
    return () => { controllers.current.forEach(controller => controller.abort()); controllers.current.clear(); };
  }, [identity]);
  async function request(url: string, signal?: AbortSignal, method = "GET", body?: unknown) {
    const response = await fetch(`${getApiBase()}/api/audittrail/${url}`, {
      method, headers: { ...apiHeaders(), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      cache: "no-store", signal, body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw new Error(response.status === 401 || response.status === 403
      ? "A verified administrator session is required."
      : "Custody or monitoring is unavailable. No successful preservation or verification was inferred.");
    return response;
  }
  const snapshots = useQuery({
    queryKey: ["aur-custody", identity], enabled: apiSessionStatus === "ready", retry: false, gcTime: 0, staleTime: 0,
    queryFn: async ({ signal }): Promise<{ snapshots: AurCustodySnapshot[]; truncated: boolean }> => (await request("custody", signal)).json(),
  });
  const monitoring = useQuery({
    queryKey: ["aur-monitor", identity], enabled: apiSessionStatus === "ready", retry: false, gcTime: 0, staleTime: 0,
    refetchInterval: 60000,
    queryFn: async ({ signal }): Promise<AurMonitorState> => (await request("monitor", signal)).json(),
  });
  function save(text: string, name: string) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function command(kind: "retain" | "run" | "download" | "manifest" | "ack", id?: string) {
    const actor = identity, controller = new AbortController(); controllers.current.add(controller);
    setBusy(true); setError("");
    try {
      const url = kind === "retain" ? "custody" : kind === "run" ? "monitor/run" :
        kind === "download" ? `custody/${id}/bundle` : kind === "manifest" ? `custody/${id}/baseline` : `monitor/alerts/${id}/acknowledge`;
      const reading = kind === "download" || kind === "manifest";
      const response = await request(url, controller.signal, reading ? "GET" : "POST",
        reading ? undefined : kind === "ack" ? { note: notes[id!]?.trim() } : {});
      const text = await response.text();
      if (controller.signal.aborted || generation.current !== actor) return;
      const value = JSON.parse(text);
      if (kind === "download") save(text, "gp-aur-retained-bundle.json");
      if (kind === "manifest") save(text, "gp-aur-protected-baseline.json");
      if (kind === "retain") setBaseline(value.baseline);
      if (kind === "ack") setNotes(current => ({ ...current, [id!]: "" }));
      await Promise.all([client.invalidateQueries({ queryKey: ["aur-custody", identity] }),
        client.invalidateQueries({ queryKey: ["aur-monitor", identity] })]);
    } catch (failure) {
      if (!controller.signal.aborted && generation.current === actor)
        setError(failure instanceof Error ? failure.message : "The operation did not complete.");
    } finally {
      controllers.current.delete(controller);
      if (generation.current === actor) setBusy(false);
    }
  }
  const disabled = busy || apiSessionStatus !== "ready";
  return <section className="space-y-4 rounded-xl border border-slate-700 bg-slate-900 p-5" aria-label="Protected custody and monitoring">
    <h2 className="text-xl font-semibold">Retained custody and passive monitoring</h2>
    <p className="text-xs text-amber-200">Explicit retention saves a complete private bundle to the existing approved archive destination and verifies readback. It does not establish independent administration, WORM storage or a signature.</p>
    <div className="flex flex-wrap gap-3">
      <button type="button" disabled={disabled} onClick={() => void command("retain")} className="rounded border border-sky-700 px-3 py-2 text-sm disabled:opacity-50">Retain private snapshot</button>
      <button type="button" disabled={disabled} onClick={() => void command("run")} className="rounded border border-slate-600 px-3 py-2 text-sm disabled:opacity-50">Run passive continuity check</button>
    </div>
    {(error || snapshots.isError || monitoring.isError) && <p role="alert" className="text-sm text-amber-300">
      {error || snapshots.error?.message || monitoring.error?.message}
    </p>}
    {baseline && <div role="status" className="space-y-2 text-xs">
      <p>Snapshot retained and read back. Protect its baseline manifest separately from the database. The monitor never adopts it automatically.</p>
      <button type="button" onClick={() => save(JSON.stringify(baseline, null, 2), "gp-aur-protected-baseline.json")} className="text-sky-300 underline">Download protected-baseline manifest</button>
      <p>Under approved configuration control, set <code>GP_AUR_MONITOR_BASELINE</code> to this JSON in the existing service configuration. Native activation requires its own authority. Optional scheduled checks require <code>GP_AUR_MONITOR_ENABLED=1</code>; neither setting generates signing keys.</p>
    </div>}
    {snapshots.data && <div className="max-h-52 space-y-2 overflow-auto text-xs">
      <h3 className="font-semibold">This administrator account’s retained snapshots</h3>
      {!snapshots.data.snapshots.length && <p>No retained snapshots observed.</p>}
      {snapshots.data.snapshots.map(item => <div key={item.id} className="flex flex-wrap justify-between gap-2 border-t border-slate-700 py-2">
        <span>{item.createdAt} · {item.receiptCount} receipts · {item.storageMode} · readback at retention {item.readbackVerified ? "verified" : "not verified"}</span>
        <button type="button" disabled={disabled} onClick={() => void command("download", item.id)} className="text-sky-300 underline">Download retained bundle</button>
        <button type="button" disabled={disabled} onClick={() => void command("manifest", item.id)} className="text-sky-300 underline">Download baseline manifest</button>
      </div>)}
      {snapshots.data.truncated && <p>Showing the latest 100 metadata entries; this is not a complete custody inventory.</p>}
    </div>}
    {monitoring.data && <div className="space-y-3 text-sm">
      <p>Scheduled checks: <strong>{monitoring.data.enabled ? "enabled" : "disabled"}</strong> · Protected baseline: <strong>{monitoring.data.baselineConfigured ? "configured" : "missing or invalid"}</strong> · Observation: <strong>{monitoring.data.freshness}</strong></p>
      {monitoring.data.lastRun && <p>Last result: <strong>{monitoring.data.lastRun.state}</strong> · {monitoring.data.lastRun.checkedAt} · Added receipts: {monitoring.data.lastRun.addedCount}. {monitoring.data.lastRun.issues.join(", ")}</p>}
      <p className="text-xs text-slate-400">{monitoring.data.limitation}</p>
      <h3 className="font-semibold">Retained administrator alerts</h3>
      {!monitoring.data.alerts.length && <p className="text-xs">No retained alerts observed. This is not proof of monitoring coverage.</p>}
      {monitoring.data.alerts.map(alert => <article key={alert.id} className="space-y-2 rounded border border-slate-700 p-3">
        <p>{alert.severity}: <strong>{alert.code}</strong> · {alert.active ? "active" : "recovered"} · {alert.occurrences} observations</p>
        <p className="text-xs">First: {alert.firstSeen} · Last: {alert.lastSeen}</p>
        {alert.acknowledgedAt ? <p className="text-xs">Acknowledged by account {alert.acknowledgedBy} at {alert.acknowledgedAt}: {alert.acknowledgementNote}. Acknowledgement does not resolve an active fault.</p> : <>
          <label className="block text-xs" htmlFor={`aur-ack-${alert.id}`}>Acknowledgement note</label>
          <textarea id={`aur-ack-${alert.id}`} maxLength={1000} value={notes[alert.id] ?? ""}
            onChange={event => setNotes(current => ({ ...current, [alert.id]: event.target.value }))}
            className="w-full rounded border border-slate-600 bg-slate-950 p-2 text-sm" />
          <button type="button" disabled={disabled || (notes[alert.id]?.trim().length ?? 0) < 10} onClick={() => void command("ack", alert.id)} className="text-xs text-sky-300 underline disabled:opacity-50">Record acknowledgement</button>
        </>}
      </article>)}
      {monitoring.data.alertsTruncated && <p className="text-xs text-amber-200">Alert list is truncated; older retained alerts are not shown.</p>}
    </div>}
  </section>;
}
