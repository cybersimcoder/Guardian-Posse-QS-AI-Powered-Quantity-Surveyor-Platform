import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getNativeHubLogs, approveNativeHubLog, collectNativeHubLogs, auditKeys, type NativeHubLogApproval } from "@/lib/audit-evidence-api";

const button = "rounded border border-[#1f4a6a] px-3 py-1 text-xs disabled:opacity-40";
export function NativeHubLogs({ identity }: { identity: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["audit-evidence", identity, "native-logs"], queryFn: ({ signal }) => getNativeHubLogs(signal),
    staleTime: 30_000, refetchOnMount: "always", refetchInterval: 60_000 });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState<NativeHubLogApproval["source"] | null>(null);
  const run = async (operation: () => Promise<unknown>) => {
    setBusy(true); setMessage("");
    try {
      await operation();
      setMessage("Operation confirmed. Reloaded retained coverage below.");
      setConfirm(null);
    } catch (e) { setMessage(`Not confirmed: ${e instanceof Error ? e.message : "Request failed"}. Reload coverage before retrying.`); }
    finally { setBusy(false); void qc.invalidateQueries({ queryKey: auditKeys.all }); }
  };
  const state = q.data;
  return <section className="min-w-0 space-y-3 rounded-lg border border-[#16324a] bg-[#071827]/80 p-4" data-testid="panel-native-hub-logs">
    <h2 className="text-sm font-semibold uppercase tracking-wider">Approved native Hub logs</h2>
    <p className="text-xs text-slate-400">Manual, installation-owner approved collection only. Raw messages, credentials, requests and model content are omitted. Fixed-source byte positions and severity metadata are retained, not a complete log transcript.</p>
    <button className={button} onClick={() => void q.refetch()} disabled={q.isFetching}>Reload native coverage</button>
    {q.isLoading && <p role="status">Loading native coverage…</p>}
    {q.isError && <p role="alert" className="text-xs text-red-300">Native coverage unavailable. {q.error instanceof Error ? q.error.message : "Reload to retry."}</p>}
    {state && <>
      <p className="break-all text-xs">Installation: {state.installationId ?? "not bound on this host"} · log directory: {state.directory ?? "not available"} · retained batches {state.quotaUsed}/{state.quotaLimit}</p>
      {!state.collectionAvailable && <p className="text-xs text-amber-300">Collection disabled here. Open this page on the configured native Hub with its device-bound installation-owner session. Cloud identity does not grant native approval.</p>}
      <ul className="space-y-2 text-xs">{state.sources.map(s => <li key={s.source} className="flex flex-wrap items-center gap-3">
        <span className="font-mono">{s.source}.log</span><span>{s.approved ? "approved for this installation" : "not approved"}</span>
        <button className={button} disabled={busy || !state.collectionAvailable} onClick={() => s.approved
          ? void run(() => approveNativeHubLog({ source: s.source, approved: false }))
          : setConfirm(s.source)}>{s.approved ? "Revoke" : "Review approval"}</button>
      </li>)}</ul>
      {confirm && <div className="space-y-2 rounded border border-amber-500/50 p-3 text-xs" data-testid="native-log-approval-confirm">
        <p>Approve only {confirm}.log under {state.directory} for installation {state.installationId}? This starts from byte zero on first approval, retains redacted metadata in your local account scope, and does not upload to cloud or include rotated backups. Revoking stops future reads but does not erase evidence.</p>
        <button className={button} disabled={busy} onClick={() => void run(() => approveNativeHubLog({ source: confirm, approved: true }))}>Approve this source</button>{" "}
        <button className={button} disabled={busy} onClick={() => setConfirm(null)}>Cancel</button>
      </div>}
      <button className={button} disabled={busy || !state.collectionAvailable || !state.sources.some(s => s.approved)}
        onClick={() => void run(collectNativeHubLogs)}>Collect approved logs once</button>
      <p className="text-xs text-slate-400">Per source: 64 KiB / 100 records per collection. No background retry queue; failed retention leaves the durable cursor unchanged. At most 100 batches and 100 attempts per account; quota stops require a retention review.</p>
      {state.latestCollection && <div className="text-xs">
        <h3>Latest retained coverage and gaps</h3>
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all text-[11px]">{JSON.stringify(state.latestCollection, null, 2)}</pre>
      </div>}
      {!state.batches.length && <p className="text-xs text-amber-300">No native log batches received for this account.</p>}
      <ul className="space-y-2 text-xs">{state.batches.map(b => <li key={b.id} className="rounded border border-[#16324a] p-2">
        <p>{b.source} · {b.installation_id} · received · checksum readback {b.checksumVerified ? "matches" : "FAILED"} · signature not verified</p>
        <details><summary>Source identity, offsets and retained metadata</summary><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all text-[11px]">{JSON.stringify(b.evidence, null, 2)}</pre></details>
      </li>)}</ul>
      {state.truncated && <p className="text-xs text-amber-300">Only the latest 20 batches are shown and included in a new archive.</p>}
      <ul className="list-disc pl-5 text-xs text-amber-300">{state.gaps.map(g => <li key={g}>{g}</li>)}</ul>
    </>}
    {busy && <p role="status" className="text-xs">Waiting for durable storage…</p>}
    {message && <p role="status" className="text-xs">{message}</p>}
  </section>;
}
