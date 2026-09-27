import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Square } from "lucide-react";
import type { ExecutionRun } from "@/hooks/use-sovereign-package";

const STALE_AFTER_MS = 30_000;

export function sanitizeRunLog(value: string): string {
  return value
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")
    .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]")
    .replace(/\b(sk-[a-zA-Z0-9_-]{8,}|gh[pousr]_[a-zA-Z0-9_-]{8,})\b/g, "[REDACTED]")
    .replace(/((?:api[_-]?key|access[_-]?token|secret|password|authorization)\s*[:=]\s*["']?)([^\s"',;]+)/gi, "$1[REDACTED]")
    .slice(-24_000);
}

function formatTime(value?: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value))) return "Unknown";
  return new Date(value).toLocaleString();
}

type Props = {
  run: ExecutionRun | null;
  runs: ExecutionRun[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  listError: boolean;
  detailError: boolean;
  detailLoading: boolean;
  onRetry: () => void;
  onRetryList: () => void;
  onCancel: () => void;
  cancelling: boolean;
};

export default function PackageRunReport({
  run, runs, selectedId, onSelect, listError, detailError, detailLoading,
  onRetry, onRetryList, onCancel, cancelling,
}: Props) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, []);
  const stalled = run?.state === "running" &&
    (!Number.isFinite(Date.parse(run.updatedAt)) || now - Date.parse(run.updatedAt) > STALE_AFTER_MS);
  const state = detailError || (selectedId && !run && !detailLoading)
    ? "UNKNOWN" : detailLoading && !run ? "Loading…" : run?.state.toUpperCase() ?? "NOT STARTED";

  return (
    <section data-testid="package-run-report" className="mb-8 rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-primary font-mono">Execution ledger / persisted run</div>
          <h2 className="text-lg font-semibold mt-1">Run report</h2>
          <p className="text-xs text-muted-foreground mt-1">Recorded state on the authenticated local execution host. A selected platform is a package target, not a verified remote host.</p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="execution-run-select" className="text-xs text-muted-foreground">View run</label>
          <select id="execution-run-select" data-testid="execution-run-select" value={selectedId ?? ""} onChange={event => onSelect(event.target.value)}
            className="max-w-[240px] rounded-md border border-border bg-background px-3 py-2 text-xs font-mono text-foreground">
            {!selectedId && <option value="">No run selected</option>}
            {selectedId && !runs.some(item => item.runId === selectedId) && <option value={selectedId}>{selectedId}</option>}
            {runs.map(item => <option key={item.runId} value={item.runId}>{item.runId} · {item.state}</option>)}
          </select>
        </div>
      </div>
      {listError && <div role="alert" className="flex items-center gap-3 px-5 py-3 text-xs text-amber-500 border-b border-border">
        Run history unavailable. <button className="underline" onClick={onRetryList}>Retry history</button>
      </div>}
      {selectedId && detailError && <div role="alert" className="flex items-center gap-3 px-5 py-4 text-sm text-amber-500">
        <AlertTriangle className="h-4 w-4" /> Run detail unavailable; current progress is unknown.
        <button onClick={onRetry} className="ml-auto inline-flex items-center gap-1 rounded border border-amber-500/40 px-3 py-1.5"><RefreshCw className="h-3 w-3" /> Retry detail</button>
      </div>}
      <div className="px-5 py-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div><div className="text-muted-foreground mb-1">Current run state</div><strong data-testid="run-state" className="font-mono text-base text-foreground">{state}</strong></div>
          <div><div className="text-muted-foreground mb-1">Run ID</div><span className="font-mono break-all">{selectedId ?? "No execution yet"}</span></div>
          <div><div className="text-muted-foreground mb-1">Requested package platform</div><span className="font-mono">{run ? `${run.target.platform} / ${run.target.architecture}` : "Unknown"}</span></div>
          <div><div className="text-muted-foreground mb-1">Last persisted update</div><time dateTime={run?.updatedAt ?? undefined}>{formatTime(run?.updatedAt)}</time></div>
        </div>
        {stalled && <p role="status" className="mt-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">Progress unknown / stalled — the running record has not advanced for over 30 seconds. This is not evidence of completion. Retry detail to check again.</p>}
        {run?.cancelRequested && <p className="mt-3 text-xs text-amber-500">Cancellation requested; awaiting persisted terminal state.</p>}
        {run && (run.state === "running" || run.state === "queued") && <button onClick={onCancel} disabled={cancelling || run.cancelRequested} className="mt-4 inline-flex items-center gap-2 rounded-md border border-destructive/50 px-3 py-2 text-xs text-destructive disabled:opacity-50"><Square className="h-3 w-3" />{run.cancelRequested ? "Cancellation pending" : cancelling ? "Requesting cancellation…" : "Cancel this run"}</button>}
        {run?.error && <p className="mt-4 text-xs text-destructive">Reported error: {sanitizeRunLog(run.error)}</p>}
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider">Component progress <span className="font-normal normal-case tracking-normal text-muted-foreground">— run state, not post-install probe proof</span></h3>
          {run?.components?.length ? <div className="mt-3 space-y-2">{run.components.map(component =>
            <div key={component.id} className="grid gap-1 rounded-md border border-border bg-background/60 px-3 py-2 text-xs sm:grid-cols-[minmax(0,1fr)_100px_minmax(0,2fr)] sm:gap-4">
              <span className="font-medium">{component.name} <span className="font-mono text-muted-foreground">/ {component.id}</span></span>
              <span className="font-mono uppercase text-primary">{component.status}</span>
              <span className="text-muted-foreground">{run.currentComponentId === component.id ? "Current step · " : ""}{component.detail || "No step detail persisted"}</span>
            </div>
          )}</div> : <p className="mt-3 text-xs text-muted-foreground">No component progress available for this run.</p>}
        </div>
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider">Sanitized run log</h3>
          <p className="mt-1 text-[11px] text-muted-foreground">Best-effort masking of common credentials; do not paste secrets into logs.</p>
          <pre data-testid="run-log" className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md border border-border bg-background p-3 font-mono text-[11px] text-muted-foreground">{run?.logs ? sanitizeRunLog(run.logs) : "No persisted log available."}</pre>
        </div>
      </div>
    </section>
  );
}