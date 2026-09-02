import { useEffect, useRef, useState } from "react";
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
  Download,
} from "lucide-react";
import { Link } from "wouter";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AuditPackVerifyPanel from "@/components/AuditPackVerifyPanel";
import {
  listRuns,
  getRunDetail,
  replayRun,
  replayStaleRuns,
  downloadAuditPack,
  importRunToCmmcEvidence,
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

interface UnstableEntry {
  run: RunSummary;
  confidenceDelta: number | null;
}

interface StabilityOverview {
  liveCount: number;
  replayedCount: number;
  stableCount: number;
  stablePct: number | null;
  avgConfidenceDelta: number | null;
  pairedReplayCount: number;
  unstable: UnstableEntry[];
}

/**
 * Aggregate the last-known replay stability across the loaded ledger into a
 * trend: how many live runs have been replayed, the share that held stable,
 * the average confidence drift between a run and its latest replay (computed
 * only where the replay row is also loaded), and the most-unstable questions
 * ranked by confidence drift (falling back to recency).
 */
function computeStabilityOverview(runs: RunSummary[]): StabilityOverview {
  const byId = new Map(runs.map((r) => [r.runId, r]));
  const liveOriginals = runs.filter((r) => r.replayOf === null && r.source === "ai");
  const replayed = liveOriginals.filter((r) => r.stability.state !== "not_replayed");
  const stableCount = replayed.filter((r) => r.stability.state === "stable").length;

  const deltas: number[] = [];
  const unstable: UnstableEntry[] = [];
  for (const r of replayed) {
    const replayRow = r.stability.replayRunId ? byId.get(r.stability.replayRunId) : undefined;
    const confidenceDelta = replayRow ? Math.abs(replayRow.confidence - r.confidence) : null;
    if (confidenceDelta !== null) deltas.push(confidenceDelta);
    if (r.stability.state === "unstable") unstable.push({ run: r, confidenceDelta });
  }

  unstable.sort((a, b) => {
    const da = a.confidenceDelta ?? -1;
    const db = b.confidenceDelta ?? -1;
    if (db !== da) return db - da;
    return new Date(b.run.createdAt).getTime() - new Date(a.run.createdAt).getTime();
  });

  return {
    liveCount: liveOriginals.length,
    replayedCount: replayed.length,
    stableCount,
    stablePct: replayed.length ? Math.round((stableCount / replayed.length) * 100) : null,
    avgConfidenceDelta: deltas.length
      ? Math.round((deltas.reduce((a, b) => a + b, 0) / deltas.length) * 10) / 10
      : null,
    pairedReplayCount: deltas.length,
    unstable,
  };
}

export default function Replay() {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [cmmcControlId, setCmmcControlId] = useState("");
  const [cmmcImporting, setCmmcImporting] = useState(false);
  const [cmmcImportNotice, setCmmcImportNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [engineVersion, setEngineVersion] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("stability");

  // Filters — applied client-side over the loaded runs.
  const [search, setSearch] = useState("");
  const [verdictFilter, setVerdictFilter] = useState<"all" | Verdict>("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "ai" | "curated">("all");
  const [replayOnly, setReplayOnly] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [replaying, setReplaying] = useState(false);
  const [replayError, setReplayError] = useState<string | null>(null);
  const [replay, setReplay] = useState<ReplayResult | null>(null);

  const [batchReplaying, setBatchReplaying] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const cancelBatchRef = useRef(false);
  const [batchResult, setBatchResult] = useState<ReplayStaleResult | null>(null);
  const [batchProgress, setBatchProgress] = useState<{ replayed: number; total: number } | null>(null);
  const [lastBatchRefreshedAt, setLastBatchRefreshedAt] = useState<string | null>(null);

  const [exportingPack, setExportingPack] = useState(false);
  const [packError, setPackError] = useState<string | null>(null);
  const [packNotice, setPackNotice] = useState<string | null>(null);

  async function handleExportAuditPack() {
    setExportingPack(true);
    setPackError(null);
    setPackNotice(null);
    try {
      const count = await downloadAuditPack(100);
      setPackNotice(
        count > 0
          ? `Audit pack downloaded — ${count} run${count === 1 ? "" : "s"}. The .zip includes verify-bundle.html and verify-bundle.mjs, so you can re-verify it offline with zero repo access.`
          : "No runs carry a persisted bundle yet — run the demo to populate the chain, then export again.",
      );
    } catch (e: any) {
      setPackError(e?.message ?? "Audit pack export failed.");
    } finally {
      setExportingPack(false);
    }
  }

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

  const filtersActive =
    search.trim() !== "" || verdictFilter !== "all" || sourceFilter !== "all" || replayOnly;

  const filteredRuns = runs.filter((r) => {
    if (verdictFilter !== "all" && r.verdict !== verdictFilter) return false;
    if (sourceFilter !== "all" && r.source !== sourceFilter) return false;
    if (replayOnly && !r.replayOf) return false;
    const q = search.trim().toLowerCase();
    if (q) {
      const hay = `${r.question} ${r.jurisdiction ?? ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const counts = stabilityCounts(filteredRuns);
  const overview = computeStabilityOverview(runs);
  const sortedRuns =
    sortMode === "stability"
      ? [...filteredRuns].sort((a, b) => {
          const order = STABILITY_ORDER[a.stability.state] - STABILITY_ORDER[b.stability.state];
          if (order !== 0) return order;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        })
      : filteredRuns;

  function clearFilters() {
    setSearch("");
    setVerdictFilter("all");
    setSourceFilter("all");
    setReplayOnly(false);
  }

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
    cancelBatchRef.current = false;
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

      for (let wave = 0; wave < MAX_WAVES && !cancelBatchRef.current; wave++) {
        const result = await replayStaleRuns();
        last = result;
        // The first wave's staleFound is the full backlog we set out to clear.
        if (wave === 0) totalBacklog = result.staleFound;
        accReplayed += result.replayed;
        accFailed += result.failed;
        accNewlyUnstable += result.newlyUnstable;
        for (const item of result.results) resultsById.set(item.runId, item);

        setBatchProgress({ replayed: accReplayed, total: Math.max(totalBacklog, accReplayed) });

        // Backlog cleared, cancelled, or no forward progress.
        if (result.skippedDueToCap <= 0) break;
        if (cancelBatchRef.current) break;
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
      setLastBatchRefreshedAt(new Date().toLocaleTimeString());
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

  async function handleCmmcImport(runId: string) {
    const controlId = cmmcControlId.trim().toUpperCase();
    if (!controlId) {
      setCmmcImportNotice({ ok: false, text: "Enter an exact CMMC L2 practice ID." });
      return;
    }
    setCmmcImporting(true);
    setCmmcImportNotice(null);
    try {
      const result = await importRunToCmmcEvidence(runId, controlId);
      setCmmcImportNotice({
        ok: true,
        text:
          `Linked ${result.source.runId} to ${result.controlId} as ${result.evidenceLinkState}. ` +
          "Reviewer completion remains unchanged.",
      });
    } catch (error) {
      setCmmcImportNotice({
        ok: false,
        text: error instanceof Error ? error.message : "Evidence projection failed.",
      });
    } finally {
      setCmmcImporting(false);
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
            {/* Task #21 — stop/cancel mid-drain; sets ref checked between waves */}
            {batchReplaying && (
              <button
                onClick={() => { cancelBatchRef.current = true; }}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-400/50 px-2.5 py-1 text-xs font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                data-testid="button-cancel-replay"
                title="Stop after the current wave finishes — the in-flight server request completes but no further waves are started"
              >
                Stop
              </button>
            )}
            {/* Task #22 — progress bar while backlog drains */}
            {batchReplaying && batchProgress && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground" data-testid="drain-progress-bar">
                <div className="w-24 h-1.5 rounded-full bg-border overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-300"
                    style={{ width: `${Math.round((batchProgress.replayed / Math.max(batchProgress.total, 1)) * 100)}%` }}
                  />
                </div>
                <span>{batchProgress.replayed}/{batchProgress.total}</span>
              </div>
            )}
            {/* Task #23 — last refresh timestamp */}
            {!batchReplaying && lastBatchRefreshedAt && (
              <span className="text-[11px] text-muted-foreground" data-testid="last-batch-refreshed">
                Last refreshed {lastBatchRefreshedAt}
              </span>
            )}
            <button
              onClick={handleExportAuditPack}
              disabled={exportingPack}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-50 transition-colors"
              data-testid="button-audit-pack"
              title="Download every run's compliance bundle as one audit pack (.zip) — the offline verifiers verify-bundle.html and verify-bundle.mjs are bundled inside, so you can re-verify all of them offline (each bundle verifies + the run sequence chain-walks for contiguity) with zero repo access"
            >
              {exportingPack ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {exportingPack ? "Building pack…" : "Download audit pack"}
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

        {packError && (
          <div
            className="mb-6 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 flex items-start gap-2"
            data-testid="audit-pack-error"
          >
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{packError}</span>
          </div>
        )}

        {packNotice && (
          <div
            className="mb-6 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700 flex items-start gap-2"
            data-testid="audit-pack-notice"
          >
            <Download className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{packNotice}</span>
          </div>
        )}

        <AuditPackVerifyPanel />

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

        {!loading && !loadError && overview.liveCount > 0 && (
          <div
            className="mb-8 rounded-xl border border-border bg-card p-5"
            data-testid="stability-overview"
          >
            <div className="flex items-baseline justify-between gap-2 mb-4">
              <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground">
                Stability overview
              </p>
              <p className="text-[10px] text-muted-foreground">latest {runs.length} loaded</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-1">
              <OverviewStat
                label="Replayed"
                value={`${overview.replayedCount} / ${overview.liveCount}`}
                detail="live runs"
              />
              <OverviewStat
                label="Stable"
                value={overview.stablePct !== null ? `${overview.stablePct}%` : "—"}
                detail={
                  overview.replayedCount > 0
                    ? `${overview.stableCount} of ${overview.replayedCount} held`
                    : "none replayed yet"
                }
                tone={
                  overview.stablePct === null
                    ? undefined
                    : overview.stablePct >= 90
                      ? "good"
                      : overview.stablePct >= 70
                        ? "warn"
                        : "bad"
                }
              />
              <OverviewStat
                label="Unstable"
                value={String(overview.unstable.length)}
                detail="runs drifted"
                tone={overview.unstable.length === 0 ? "good" : "warn"}
              />
              <OverviewStat
                label="Avg conf. drift"
                value={overview.avgConfidenceDelta !== null ? `±${overview.avgConfidenceDelta}%` : "—"}
                detail={
                  overview.avgConfidenceDelta !== null
                    ? `from ${overview.pairedReplayCount} of ${overview.replayedCount} paired`
                    : "no paired replays loaded"
                }
              />
            </div>

            {overview.unstable.length > 0 && (
              <div className="mt-4">
                <p className="text-[10px] font-mono uppercase tracking-wide text-muted-foreground mb-2">
                  Most unstable questions
                </p>
                <ul className="space-y-1.5" data-testid="overview-unstable-list">
                  {overview.unstable.slice(0, 5).map(({ run, confidenceDelta }) => (
                    <li key={run.runId}>
                      <button
                        onClick={() => openRun(run.runId)}
                        className="w-full text-left flex items-start gap-2 text-xs rounded-md px-2 py-1.5 hover:bg-muted/60 transition-colors"
                        data-testid={`overview-unstable-${run.runId}`}
                      >
                        <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-600" />
                        <span className="min-w-0">
                          <span className="text-foreground">{run.question}</span>
                          {run.stability.primaryReason && (
                            <span className="text-amber-700"> — {run.stability.primaryReason}</span>
                          )}
                          {confidenceDelta !== null && confidenceDelta > 0 && (
                            <span className="text-muted-foreground"> (conf. drift ±{confidenceDelta}%)</span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {overview.replayedCount > 0 && overview.unstable.length === 0 && (
              <p className="text-xs text-muted-foreground mt-4" data-testid="overview-all-stable">
                Every replayed run held its verdict — no drift detected.
              </p>
            )}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
          {/* Run list */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs font-mono uppercase tracking-wide text-muted-foreground">
                {filtersActive ? `Runs (${filteredRuns.length} of ${runs.length})` : `Recent runs (${runs.length})`}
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
              <div className="mb-3 space-y-2" data-testid="run-filters">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search question or jurisdiction…"
                  className="w-full rounded-md border border-border bg-card px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
                  data-testid="input-search"
                />
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <select
                    value={verdictFilter}
                    onChange={(e) => setVerdictFilter(e.target.value as "all" | Verdict)}
                    className="rounded-md border border-border bg-card px-2 py-1 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
                    data-testid="select-verdict"
                  >
                    <option value="all">All verdicts</option>
                    <option value="verified">Verified</option>
                    <option value="caveated">Caveated</option>
                    <option value="abstained">Abstained</option>
                  </select>
                  <select
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value as "all" | "ai" | "curated")}
                    className="rounded-md border border-border bg-card px-2 py-1 text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
                    data-testid="select-source"
                  >
                    <option value="all">All sources</option>
                    <option value="ai">Live</option>
                    <option value="curated">Curated</option>
                  </select>
                  <label
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 font-medium text-muted-foreground cursor-pointer select-none"
                    data-testid="toggle-replay-only"
                  >
                    <input
                      type="checkbox"
                      checked={replayOnly}
                      onChange={(e) => setReplayOnly(e.target.checked)}
                      className="h-3 w-3 accent-primary"
                    />
                    Replays only
                  </label>
                  {filtersActive && (
                    <button
                      onClick={clearFilters}
                      className="rounded-md px-2 py-1 font-medium text-muted-foreground hover:text-foreground"
                      data-testid="button-clear-filters"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}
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
            ) : sortedRuns.length === 0 ? (
              <div
                className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground"
                data-testid="no-runs-match"
              >
                No runs match your filters.{" "}
                <button onClick={clearFilters} className="text-primary hover:underline" data-testid="button-clear-filters-empty">
                  Clear filters
                </button>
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
                  <div className="mt-5 rounded-lg border border-cyan-200 bg-cyan-50/50 p-3">
                    <div className="flex items-start gap-2">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-cyan-900">Project into AI Governance Evidence</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-cyan-800/70">
                          The server re-reads this stored run and its bundle root. Projection adds reviewable evidence;
                          it never marks a CMMC practice MET.
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <input
                            value={cmmcControlId}
                            onChange={(event) => setCmmcControlId(event.target.value)}
                            placeholder="e.g. AU.L2-3.3.1"
                            className="h-8 min-w-[180px] flex-1 rounded border border-cyan-200 bg-white px-2.5 font-mono text-xs text-slate-900 outline-none focus:border-cyan-500"
                            aria-label="CMMC control ID"
                          />
                          <button
                            type="button"
                            onClick={() => handleCmmcImport(detail.runId)}
                            disabled={cmmcImporting || !detail.bundleRoot}
                            className="inline-flex h-8 items-center gap-1.5 rounded bg-cyan-700 px-3 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-50"
                            data-testid="button-project-cmmc-evidence"
                          >
                            {cmmcImporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                            {cmmcImporting ? "Projecting…" : "Project evidence"}
                          </button>
                        </div>
                        {cmmcImportNotice && (
                          <p className={`mt-2 text-[11px] ${cmmcImportNotice.ok ? "text-emerald-700" : "text-red-700"}`}>
                            {cmmcImportNotice.text}
                          </p>
                        )}
                      </div>
                    </div>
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

function OverviewStat({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: "good" | "warn" | "bad";
}) {
  const valueColor =
    tone === "good"
      ? "text-emerald-700"
      : tone === "warn"
        ? "text-amber-700"
        : tone === "bad"
          ? "text-red-700"
          : "text-foreground";
  return (
    <div className="min-w-0">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-0.5 font-serif text-2xl ${valueColor}`}>{value}</p>
      {detail && <p className="text-[11px] text-muted-foreground mt-0.5">{detail}</p>}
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
