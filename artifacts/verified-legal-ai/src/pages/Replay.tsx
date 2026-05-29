import { useEffect, useState } from "react";
import {
  History,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  Database,
  ArrowLeft,
} from "lucide-react";
import { Link } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import {
  listRuns,
  getRunDetail,
  replayRun,
  replayStaleRuns,
  type RunSummary,
  type RunStability,
  type RunDetail,
  type ReplayResult,
  type ReplayStaleResult,
  type Verdict,
} from "@/lib/api";

function verdictMeta(v: Verdict) {
  switch (v) {
    case "verified":
      return { color: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-200", label: "Verified" };
    case "abstained":
      return { color: "text-red-700", bg: "bg-red-50", border: "border-red-200", label: "Abstained" };
    default:
      return { color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200", label: "Caveated" };
  }
}

function StabilityBadge({ stability }: { stability: RunStability }) {
  if (stability.state === "stable") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700"
        data-testid="stability-stable"
      >
        <ShieldCheck className="w-3 h-3" /> Stable
      </span>
    );
  }
  if (stability.state === "unstable") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700"
        data-testid="stability-unstable"
        title={stability.primaryReason ? `Unstable — ${stability.primaryReason}` : "Unstable"}
      >
        <ShieldAlert className="w-3 h-3" />
        {stability.primaryReason ? `Unstable — ${stability.primaryReason}` : "Unstable"}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
      data-testid="stability-not-replayed"
    >
      not replayed
    </span>
  );
}

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function CheckRow({ ok, label, detail }: { ok: boolean; label: string; detail?: string }) {
  return (
    <div className="flex items-start gap-2 py-1.5">
      {ok ? (
        <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
      ) : (
        <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
      )}
      <div className="min-w-0">
        <p className="text-sm text-foreground">{label}</p>
        {detail && <p className="text-xs text-muted-foreground mt-0.5">{detail}</p>}
      </div>
    </div>
  );
}

type SortMode = "recent" | "stability";

const STABILITY_ORDER: Record<RunStability["state"], number> = {
  unstable: 0,
  stable: 1,
  not_replayed: 2,
};

function stabilityCounts(runs: RunSummary[]) {
  let unstable = 0;
  let stable = 0;
  let notReplayed = 0;
  for (const r of runs) {
    if (r.stability.state === "unstable") unstable++;
    else if (r.stability.state === "stable") stable++;
    else notReplayed++;
  }
  return { unstable, stable, notReplayed };
}

export default function Replay() {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [engineVersion, setEngineVersion] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("stability");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [replaying, setReplaying] = useState(false);
  const [replayError, setReplayError] = useState<string | null>(null);
  const [replay, setReplay] = useState<ReplayResult | null>(null);

  const [batchReplaying, setBatchReplaying] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchResult, setBatchResult] = useState<ReplayStaleResult | null>(null);
  const [batchProgress, setBatchProgress] = useState<{ replayed: number; total: number } | null>(null);

  async function refresh() {
    setLoading(true);
    setLoadError(null);
    try {
      const { runs, engineVersion } = await listRuns(100);
      setRuns(runs);
      setEngineVersion(engineVersion);
    } catch (e: any) {
      setLoadError(e?.message ?? "Failed to load runs.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  const counts = stabilityCounts(runs);
  const sortedRuns =
    sortMode === "stability"
      ? [...runs].sort((a, b) => {
          const order = STABILITY_ORDER[a.stability.state] - STABILITY_ORDER[b.stability.state];
          if (order !== 0) return order;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        })
      : runs;

  async function openRun(runId: string) {
    setSelectedId(runId);
    setDetail(null);
    setReplay(null);
    setReplayError(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      setDetail(await getRunDetail(runId));
    } catch (e: any) {
      setDetailError(e?.message ?? "Failed to load run.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleReplayStale() {
    setBatchReplaying(true);
    setBatchError(null);
    setBatchResult(null);
    setBatchProgress(null);
    // Auto-continue across multiple waves until the stale backlog is cleared.
    // Each wave respects the server's live-model batch cap (skippedDueToCap > 0
    // means more remain), so the model is never flooded between waves.
    const MAX_WAVES = 100; // hard safety stop against an unexpected non-draining backlog
    try {
      let totalBacklog = 0;
      let accReplayed = 0;
      let accFailed = 0;
      let accNewlyUnstable = 0;
      // Dedupe by runId: a run that errored in one wave may be retried in a
      // later wave, so keep only its latest outcome.
      const resultsById = new Map<string, ReplayStaleResult["results"][number]>();
      let last: ReplayStaleResult | null = null;

      for (let wave = 0; wave < MAX_WAVES; wave++) {
        const result = await replayStaleRuns();
        last = result;
        // The first wave's staleFound is the full backlog we set out to clear.
        if (wave === 0) totalBacklog = result.staleFound;
        accReplayed += result.replayed;
        accFailed += result.failed;
        accNewlyUnstable += result.newlyUnstable;
        for (const item of result.results) resultsById.set(item.runId, item);

        setBatchProgress({ replayed: accReplayed, total: Math.max(totalBacklog, accReplayed) });

        // Backlog cleared.
        if (result.skippedDueToCap <= 0) break;
        // No forward progress this wave (e.g. every candidate errored, so none
        // were persisted as fresh): stop to avoid retrying the same batch
        // forever. Errors are still surfaced in the accumulated results.
        if (result.replayed === 0) break;
      }

      if (last) {
        setBatchResult({
          thresholdHours: last.thresholdHours,
          scanned: last.scanned,
          staleFound: totalBacklog,
          replayed: accReplayed,
          failed: accFailed,
          skippedDueToCap: last.skippedDueToCap,
          newlyUnstable: accNewlyUnstable,
          results: [...resultsById.values()],
        });
      }
      await refresh();
    } catch (e: any) {
      setBatchError(e?.message ?? "Batch replay failed.");
    } finally {
      setBatchReplaying(false);
      setBatchProgress(null);
    }
  }

  async function handleReplay(runId: string) {
    setReplaying(true);
    setReplayError(null);
    setReplay(null);
    try {
      setReplay(await replayRun(runId));
      await refresh();
    } catch (e: any) {
      setReplayError(e?.message ?? "Replay failed.");
    } finally {
      setReplaying(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-10">
        <div className="flex items-start justify-between gap-4 mb-1.5">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-primary" />
            <h1 className="font-serif text-2xl text-foreground">Run Ledger &amp; Replay</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/corpus"
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
              data-testid="link-corpus"
            >
              <Database className="w-3.5 h-3.5" /> Knowledgebase
            </Link>
            <button
              onClick={handleReplayStale}
              disabled={batchReplaying}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors"
              data-testid="button-replay-stale"
              title="Re-replay every stale live run, auto-continuing in capped waves until the backlog clears, so stability badges stay fresh"
            >
              {batchReplaying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {batchReplaying
                ? batchProgress
                  ? `Replaying ${batchProgress.replayed} of ${batchProgress.total}…`
                  : "Replaying stale…"
                : "Replay all stale runs"}
            </button>
            <button
              onClick={refresh}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
              data-testid="button-refresh"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
        </div>
        <p className="text-sm text-muted-foreground mb-8 max-w-2xl leading-relaxed">
          Every verification run is recorded immutably with its pinned config, retrieved grounding,
          and reconciled verdict. Open a run to inspect its full audit manifest, or replay a live-model
          run to measure stability — the verdict and grounded-citation set should hold, and confidence
          should stay within tolerance.
          {engineVersion && <span className="ml-1 font-mono text-xs">Engine {engineVersion}.</span>}
        </p>

        {batchError && (
          <div
            className="mb-6 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 flex items-start gap-2"
            data-testid="batch-replay-error"
          >
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{batchError}</span>
          </div>
        )}

        {batchResult && (
          <div
            className="mb-6 rounded-xl border border-border bg-card p-5"
            data-testid="batch-replay-result"
          >
            <div className="flex items-start gap-2 mb-3">
              {batchResult.newlyUnstable > 0 ? (
                <ShieldAlert className="w-5 h-5 mt-0.5 shrink-0 text-amber-600" />
              ) : (
                <ShieldCheck className="w-5 h-5 mt-0.5 shrink-0 text-emerald-600" />
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  Replayed {batchResult.replayed} stale run{batchResult.replayed === 1 ? "" : "s"}
                  {batchResult.newlyUnstable > 0 && (
                    <span className="text-amber-700"> · {batchResult.newlyUnstable} flagged unstable</span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Scanned {batchResult.scanned} live run{batchResult.scanned === 1 ? "" : "s"};{" "}
                  {batchResult.staleFound} stale (older than {batchResult.thresholdHours}h or never replayed).
                  {batchResult.skippedDueToCap > 0 &&
                    ` ${batchResult.skippedDueToCap} more left for the next batch.`}
                  {batchResult.failed > 0 && ` ${batchResult.failed} failed.`}
                </p>
              </div>
            </div>
            {batchResult.results.length > 0 && (
              <ul className="space-y-1.5 mt-3">
                {batchResult.results.map((r) => (
                  <li
                    key={r.runId}
                    className="flex items-start gap-2 text-xs"
                    data-testid={`batch-item-${r.runId}`}
                  >
                    {r.error ? (
                      <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-red-600" />
                    ) : r.stable ? (
                      <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-600" />
                    )}
                    <span className="min-w-0 text-foreground">
                      <span className="truncate">{r.question || r.runId}</span>
                      {r.error ? (
                        <span className="text-red-700"> — {r.error}</span>
                      ) : r.stable ? (
                        <span className="text-emerald-700"> — stable</span>
                      ) : (
                        <span className="text-amber-700">
                          {" "}
                          — unstable{r.primaryReason ? ` (${r.primaryReason})` : ""}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {batchResult.staleFound === 0 && (
              <p className="text-xs text-muted-foreground" data-testid="batch-none-stale">
                No stale runs — every live run's stability badge is already fresh.
              </p>
            )}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          {/* Run list */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground">
                Recent runs ({runs.length})
              </p>
              <div className="inline-flex rounded-md border border-border overflow-hidden text-[11px] font-medium">
                <button
                  onClick={() => setSortMode("stability")}
                  className={`px-2 py-1 transition-colors ${
                    sortMode === "stability"
                      ? "bg-primary text-primary-foreground"
                      : "bg-card text-muted-foreground hover:text-foreground"
                  }`}
                  data-testid="sort-stability"
                >
                  Unstable first
                </button>
                <button
                  onClick={() => setSortMode("recent")}
                  className={`px-2 py-1 transition-colors border-l border-border ${
                    sortMode === "recent"
                      ? "bg-primary text-primary-foreground"
                      : "bg-card text-muted-foreground hover:text-foreground"
                  }`}
                  data-testid="sort-recent"
                >
                  Most recent
                </button>
              </div>
            </div>
            {!loading && !loadError && runs.length > 0 && (
              <div
                className="flex flex-wrap items-center gap-2 mb-3 text-[11px] font-medium"
                data-testid="stability-summary"
              >
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">
                  <ShieldAlert className="w-3 h-3" /> {counts.unstable} unstable
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                  <ShieldCheck className="w-3 h-3" /> {counts.stable} stable
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                  {counts.notReplayed} not replayed
                </span>
              </div>
            )}
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading…
              </div>
            ) : loadError ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{loadError}</span>
              </div>
            ) : runs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
                No runs recorded yet. Run a verification from the workspace to populate the ledger.
              </div>
            ) : (
              <ul className="space-y-2">
                {sortedRuns.map((r) => {
                  const vm = verdictMeta(r.verdict);
                  const active = selectedId === r.runId;
                  return (
                    <li key={r.runId}>
                      <button
                        onClick={() => openRun(r.runId)}
                        className={`w-full text-left rounded-lg border px-4 py-3 transition-colors ${
                          active ? "border-primary/50 bg-primary/[0.03]" : "border-border bg-card hover:border-primary/30"
                        }`}
                        data-testid={`run-${r.runId}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-medium text-foreground truncate">{r.question}</p>
                            </div>
                            <div className="mt-1.5 mb-1">
                              <StabilityBadge stability={r.stability} />
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${vm.bg} ${vm.color}`}>
                                {vm.label}
                              </span>
                              <span>· {r.confidence}% conf</span>
                              <span>· {r.groundedCitationCount} grounded</span>
                              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                                {r.source === "ai" ? "live" : "curated"}
                              </span>
                              {r.replayOf && (
                                <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                                  replay
                                </span>
                              )}
                              <span>· {fmtDate(r.createdAt)}</span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground mt-0.5" />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Detail + replay */}
          <div>
            {!selectedId ? (
              <div className="rounded-xl border border-dashed border-border px-4 py-16 text-center text-sm text-muted-foreground">
                Select a run to inspect its audit manifest and replay it.
              </div>
            ) : detailLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading run…
              </div>
            ) : detailError ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{detailError}</span>
              </div>
            ) : detail ? (
              <div className="space-y-5">
                {/* Audit manifest */}
                <div className="rounded-xl border border-border bg-card p-5">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground">Audit manifest</p>
                    <button
                      onClick={() => setSelectedId(null)}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                      data-testid="button-close-detail"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Close
                    </button>
                  </div>
                  <p className="text-sm font-medium text-foreground mb-1">{detail.question}</p>
                  {detail.jurisdiction && (
                    <p className="text-xs text-muted-foreground mb-3">{detail.jurisdiction}</p>
                  )}
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <Field label="Run ID" value={detail.runId} mono />
                    <Field label="Source" value={detail.source === "ai" ? "live model" : "curated"} />
                    <Field label="Verdict" value={verdictMeta(detail.verdict).label} />
                    <Field label="Confidence" value={`${detail.confidence}% (raw ${detail.rawConfidence}%)`} />
                    <Field label="Engine" value={detail.engineVersion} mono />
                    <Field label="Model" value={detail.modelId} mono />
                    <Field label="Draft prompt" value={detail.draftPromptVersion} mono />
                    <Field label="Verify prompt" value={detail.verifyPromptVersion} mono />
                    <Field
                      label="Temperatures"
                      value={`draft ${detail.draftTemperature ?? "—"} / verify ${detail.verifyTemperature ?? "—"}`}
                    />
                    <Field label="Calibration" value={detail.calibrationApplied} />
                    <Field label="Passages" value={String(detail.passageCount)} />
                    <Field
                      label="Citations"
                      value={`${detail.groundedCitationCount} grounded / ${detail.citationCount} total`}
                    />
                    <Field label="Latency" value={`${detail.latencyMs} ms`} />
                    <Field label="Created" value={fmtDate(detail.createdAt)} />
                    <Field label="Input hash" value={detail.inputHash} mono truncate />
                    <Field label="Output hash" value={detail.outputHash} mono truncate />
                    <Field label="Grounding hash" value={detail.groundingHash ?? "—"} mono truncate />
                    {detail.replayOf && <Field label="Replay of" value={detail.replayOf} mono truncate />}
                  </dl>

                  {Array.isArray(detail.groundedCitations) && detail.groundedCitations.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground mb-1.5">
                        Grounded citations
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {detail.groundedCitations.map((c) => (
                          <span key={c} className="rounded-md bg-muted px-2 py-0.5 text-xs text-foreground">
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-5 flex items-center gap-3">
                    <button
                      onClick={() => handleReplay(detail.runId)}
                      disabled={replaying || detail.source !== "ai"}
                      className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                      data-testid="button-replay"
                    >
                      {replaying ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                      {replaying ? "Replaying…" : "Replay run"}
                    </button>
                    {detail.source !== "ai" && (
                      <span className="text-xs text-muted-foreground">
                        Curated runs are deterministic by construction — not replayable.
                      </span>
                    )}
                  </div>
                  {replayError && (
                    <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{replayError}</span>
                    </div>
                  )}
                </div>

                {/* Replay stability diff */}
                {replay && (
                  <div
                    className={`rounded-xl border p-5 ${
                      replay.stable ? "border-emerald-200 bg-emerald-50/40" : "border-amber-200 bg-amber-50/40"
                    }`}
                    data-testid="replay-result"
                  >
                    <div className="flex items-start gap-2 mb-3">
                      {replay.stable ? (
                        <ShieldCheck className="w-5 h-5 mt-0.5 shrink-0 text-emerald-600" />
                      ) : (
                        <ShieldAlert className="w-5 h-5 mt-0.5 shrink-0 text-amber-600" />
                      )}
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold ${replay.stable ? "text-emerald-800" : "text-amber-800"}`}>
                          {replay.explanation?.status ??
                            (replay.stable ? "Stable — reproduced within tolerance" : "Unstable — drift detected")}
                        </p>
                        {!replay.stable && replay.explanation?.primaryReason && (
                          <p className="text-xs text-amber-700 mt-0.5">
                            Primary reason this run is flagged unstable: {replay.explanation.primaryReason}.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Side-by-side summary */}
                    <div className="grid grid-cols-2 gap-3 mb-4">
                      <ReplayCol title="Original" side={replay.original} />
                      <ReplayCol title="Replay" side={replay.replay} />
                    </div>

                    {replay.explanation?.fields ? (
                      <div className="space-y-4">
                        <div className="rounded-lg border border-border bg-card px-4 py-2 divide-y divide-border/60">
                          <p className="py-2 text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
                            Stability signals (these decide stable vs. unstable)
                          </p>
                          {replay.explanation.fields
                            .filter((f) => f.gating)
                            .map((f) => (
                              <CheckRow key={f.key} ok={f.ok} label={f.label} detail={f.explanation} />
                            ))}
                        </div>
                        <div className="rounded-lg border border-border bg-card px-4 py-2 divide-y divide-border/60">
                          <p className="py-2 text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
                            Reported signals (informational — not part of the stability gate)
                          </p>
                          {replay.explanation.fields
                            .filter((f) => !f.gating)
                            .map((f) => (
                              <CheckRow key={f.key} ok={f.ok} label={f.label} detail={f.explanation} />
                            ))}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-border bg-card px-4 py-2 divide-y divide-border/60">
                        <CheckRow ok={replay.diff.verdictMatch} label="Verdict match" />
                        <CheckRow ok={replay.diff.groundedCitationSetMatch} label="Grounded-citation set match" />
                        <CheckRow
                          ok={replay.diff.confidenceWithinTolerance}
                          label="Confidence within tolerance"
                          detail={`Δ ${replay.diff.confidenceDelta} (tolerance ±${replay.diff.tolerance})`}
                        />
                        <CheckRow ok={replay.diff.engineVersionMatch} label="Engine version match" />
                        <CheckRow ok={replay.diff.modelMatch} label="Model match" />
                        <CheckRow ok={replay.diff.temperatureMatch} label="Temperature match" />
                        <CheckRow ok={replay.diff.promptVersionMatch} label="Prompt version match" />
                        <CheckRow ok={replay.diff.inputHashMatch} label="Input hash match" />
                        <CheckRow ok={replay.diff.groundingHashMatch} label="Grounding snapshot match" />
                        <CheckRow ok={replay.diff.outputHashMatch} label="Output hash match (exact, not required)" />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

function Field({
  label,
  value,
  mono,
  truncate,
}: {
  label: string;
  value: string;
  mono?: boolean;
  truncate?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={`text-foreground ${mono ? "font-mono text-[11px]" : "text-xs"} ${truncate ? "truncate" : ""}`} title={truncate ? value : undefined}>
        {value}
      </dd>
    </div>
  );
}

function ReplayCol({ title, side }: { title: string; side: import("@/lib/api").ReplaySide }) {
  const vm = verdictMeta(side.verdict);
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2.5">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">{title}</p>
      <span className={`inline-block rounded-full px-1.5 py-0.5 text-[10px] font-medium ${vm.bg} ${vm.color}`}>
        {vm.label}
      </span>
      <p className="mt-1.5 text-xs text-foreground">{side.confidence}% conf (raw {side.rawConfidence}%)</p>
      <p className="text-xs text-muted-foreground">{side.groundedCitationCount} grounded</p>
      <p className="mt-1 font-mono text-[10px] text-muted-foreground truncate" title={side.runId}>
        {side.runId}
      </p>
    </div>
  );
}
