import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { NativeHubLogs } from "@workspace/api-client-react";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { resolveHubUrl } from "@/lib/hubUrl";
import { NativeReadableLogs } from "@/components/NativeReadableLogs";

export function NativeHubLogsPanel() {
  const { userEmail, userId, authSource, apiSessionStatus } = useAuth();
  const [file, setFile] = useState("api-server.log");
  const [refresh, setRefresh] = useState(false);
  const [mode, setMode] = useState<"readable" | "original">("readable");
  const identity = `${authSource}:${userId}:${userEmail}:${apiSessionStatus}`;
  useEffect(() => { setFile("api-server.log"); setRefresh(false); setMode("readable"); }, [identity]);
  const logs = useQuery({
    queryKey: ["native-hub-logs", identity, file],
    queryFn: async ({ signal }): Promise<NativeHubLogs> => {
      if (authSource !== "platform" || apiSessionStatus !== "ready")
        throw new Error("Native logs require a ready installed-Hub session.");
      const response = await fetch(`${getApiBase()}/api/local/hub-logs?${new URLSearchParams({ file })}`, {
        headers: apiHeaders(), signal, cache: "no-store",
      });
      if (!response.ok) {
        if (response.status === 401) throw new Error("Waiting for a verified local Hub session. Open this page on the Hub computer.");
        if (response.status === 403) throw new Error("Native logs are available only on the installed Hub computer, not this hosted preview or another LAN computer.");
        throw new Error("The log directory could not be safely read. No log files or services were changed.");
      }
      const result: NativeHubLogs = await response.json();
      if (result.selectedFile !== file || !Array.isArray(result.files) || typeof result.content !== "string")
        throw new Error("The local log response was invalid.");
      return result;
    },
    enabled: authSource === "platform" && apiSessionStatus === "ready",
    staleTime: 0, refetchOnMount: "always", refetchInterval: refresh ? 5000 : false,
    gcTime: 0, retry: false,
  });
  return <main className="mx-auto min-h-screen max-w-6xl space-y-5 px-5 py-10 text-slate-200">
    {authSource !== "platform" && <p role="status" className="rounded border border-amber-500/50 p-3 text-amber-200">Native logs are available on the installed Hub computer only. This hosted session does not request local log files.</p>}
    <a href={resolveHubUrl("/")} className="text-sm text-sky-300 underline">Back to landing page</a>
    <header><h1 className="text-3xl font-bold">Hub Logs</h1>
      <p className="mt-2 text-sm text-slate-400">Read the installed Hub’s native log files without internet or a cloud database. Hub computer only.</p>
    </header>
    <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 text-sm">
      <h2 className="font-semibold">Logging and location</h2>
      <p className="mt-2">The offline launcher already enables private, rotating service logs automatically. No logging switch is needed when starting the Hub with its normal launcher.</p>
      <p className="mt-2 text-slate-400">Default location: <code>&lt;Hub source&gt;/.nucleus/logs</code>. If <code>GP_LOG_DIR</code> is configured, the viewer uses that directory instead.</p>
      <p className="mt-2 text-slate-400">This is a read-only viewer, not a service-start or repair button. File timestamps do not prove a service is currently running.</p>
      {logs.data && <p className="mt-3 break-all">Actual directory: <code>{logs.data.directory}</code></p>}
    </section>
    <section className="rounded-xl border border-slate-700 bg-slate-900 p-5">
      <div className="flex flex-wrap items-center gap-4">
        <label className="text-sm">Log file
          <select aria-label="Log file" value={file} onChange={event => setFile(event.target.value)}
            className="ml-2 rounded border border-slate-600 bg-slate-950 p-2">
            {!logs.data?.files.some(entry => entry.name === file) && <option value={file}>{file}</option>}
            {logs.data?.files.map(entry => <option key={entry.name} value={entry.name}>{entry.name}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => void logs.refetch()} disabled={authSource !== "platform" || apiSessionStatus !== "ready" || logs.isFetching}
          className="rounded border border-sky-700 px-3 py-2 text-sm text-sky-200 disabled:opacity-50">Refresh logs</button>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={refresh} onChange={event => setRefresh(event.target.checked)} />Refresh every 5 seconds</label>
      </div>
      {(logs.isFetching || apiSessionStatus === "loading") && <p role="status" className="mt-3 text-sm text-slate-400">Reading local log files…</p>}
      {apiSessionStatus === "error" && <p role="alert" className="mt-3 text-amber-300">The local session is unavailable. Reopen the Hub on its own computer.</p>}
      {logs.isError && <p role="alert" className="mt-3 text-amber-300">{logs.error.message}</p>}
      {!logs.isError && logs.data && <>
        <p className="mt-3 text-xs text-slate-400">Checked: {logs.data.checkedAt}. {logs.data.files.length} private log file(s) found.</p>
        {logs.data.fileAvailable ? <>
          {logs.data.truncated && <p className="mt-2 text-xs text-amber-300">Showing a bounded tail: up to 200 lines / 64 KiB, not the full log.</p>}
          <div role="group" aria-label="Display mode" className="mt-3 inline-flex rounded border border-slate-600 text-xs">
            {(["readable", "original"] as const).map(m => <button key={m} type="button" aria-pressed={mode === m} data-testid={`button-mode-${m}`} onClick={() => setMode(m)}
              className={`px-3 py-1.5 ${mode === m ? "bg-sky-900/60 text-sky-100" : "text-slate-300"}`}>{m === "readable" ? "Readable" : "Original"}</button>)}
          </div>
          <p className="mt-2 text-xs text-slate-500">Readable mode is produced in this browser only. Log content is never sent to AI, another endpoint or cloud storage.</p>
          {mode === "readable" ? <NativeReadableLogs content={logs.data.content} /> :
          <pre aria-label="Native log content" className="mt-3 max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded bg-slate-950 p-4 font-mono text-xs">{logs.data.content || "The selected file exists but has no retained entries yet."}</pre>}
        </> : <p className="mt-3 text-amber-300">No readable file was found for this selection. Choose another retained log. If none are present, start the Hub using its normal offline launcher; logging begins automatically. This page has not started or restarted anything.</p>}
        <p className="mt-3 text-xs text-slate-500">{logs.data.limitation}</p>
      </>}
    </section>
    {logs.data?.auditCollection && <section className="rounded-xl border border-slate-700 bg-slate-900 p-5 text-sm" aria-label="CMMC audit collection">
      <h2 className="font-semibold">CMMC audit collection — API process only</h2>
      <p className="mt-2">Approved audit retention: <strong>minimum one year</strong>. New API audit events and their linked receipts have database early-deletion safeguards. No automatic purge is enabled; rotating service-log files remain diagnostic logs, not the assessment retention store.</p>
      <p className="mt-2">Observed state: <strong>{logs.data.auditCollection.state}</strong></p>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div><dt>Committed events</dt><dd>{logs.data.auditCollection.committed}</dd></div>
        <div><dt>Failed / unconfirmed deliveries</dt><dd>{logs.data.auditCollection.failed}</dd></div>
        <div><dt>Pending deliveries</dt><dd>{logs.data.auditCollection.pending}</dd></div>
        <div><dt>Unsigned audit events</dt><dd>{logs.data.auditCollection.unsigned}</dd></div>
        <div><dt>Unsigned AUR receipts</dt><dd>{logs.data.auditCollection.unsignedReceipts}</dd></div>
      </dl>
      {logs.data.auditCollection.capture && <p className="mt-3">
        HTTP capture starts: {logs.data.auditCollection.capture.started ?? 0}; completed responses: {logs.data.auditCollection.capture.completed ?? 0}; interrupted responses: {logs.data.auditCollection.capture.interrupted ?? 0}.
        {" "}Stage warnings — capacity: {logs.data.auditCollection.capture.capacity ?? 0}; admission: {logs.data.auditCollection.capture.admission ?? 0}; terminal storage: {logs.data.auditCollection.capture.terminal ?? 0}; journal delivery: {logs.data.auditCollection.capture["delivery-pending"] ?? 0}; direct delivery: {logs.data.auditCollection.capture["non-durable-delivery"] ?? 0}.
      </p>}
      {(logs.data.auditCollection.state === "attention-required" || logs.data.auditCollection.failed > 0 || logs.data.auditCollection.unsigned > 0 || logs.data.auditCollection.unsignedReceipts > 0) &&
        <p role="alert" className="mt-3 text-amber-300">Audit evidence needs attention. Successful later writes do not clear earlier failures. Retained unsigned records are not authenticated receipts.</p>}
      <p className="mt-3 text-xs text-slate-400">Process started: {logs.data.auditCollection.startedAt}. Last commit: {logs.data.auditCollection.lastCommittedAt ?? "not observed"}. Last failure: {logs.data.auditCollection.lastFailureAt ?? "not observed"}.</p>
      <p className="mt-3 text-xs text-slate-400">{logs.data.auditCollection.limitation}</p>
      <p className="mt-3 text-xs text-slate-400">Supports investigation of AU.L2-3.3.1, 3.3.2, 3.3.4, 3.3.5 and 3.3.8; this is not a MET determination or evidence of OS/Pi-wide event coverage. Rotating service logs are not the assessment retention store.</p>
      <a href={resolveHubUrl("/ai-governance-evidence/")} className="mt-3 inline-block text-sky-300 underline">Open the governed CMMC evidence workspace</a>
    </section>}
    <a href={resolveHubUrl("/log-agg?view=advanced")} className="inline-block text-sm text-sky-300 underline">Open aggregated Hub/Pi log intelligence (separate administrator access)</a>
    <a href={resolveHubUrl("/log-agg?view=aur")} className="ml-4 inline-block text-sm text-sky-300 underline">Verify AUR receipts (administrator only)</a>
  </main>;
}
