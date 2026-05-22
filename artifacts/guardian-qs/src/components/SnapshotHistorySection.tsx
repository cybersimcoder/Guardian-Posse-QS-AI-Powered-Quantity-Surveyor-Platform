// Phase 5-3 — Snapshot history + drift display.
//
// Owns the "save current SHACL run to local history" workflow and the
// "compare current vs selected baseline" view. Extracted from
// VerificationPanel so that file stays focused on the verification run
// itself; this module deals entirely with persisted comparisons.
//
// State model:
//   • `history` — full list, reloaded on mount and after every mutation
//     (save / delete / clear). Newest-first by savedAt.
//   • `baselineKey` — which past snapshot to compare against. null = no
//     comparison shown. When user selects a key, we look it up in
//     `history` and render the drift table.
//   • `saving` / `error` — transient UI state for the save button.
//
// All persistence goes through history.ts (IndexedDB). The snapshot key
// passed in by VerificationPanel is `canonicalHash(store, {
//   excludeSubjects: [snapshotIRI],
//   normalizeIris:   [{ search: '/snapshot/<encoded-id>/', replaceWith: '/snapshot/__/' }],
// })`. The dual normalization is essential — excludeSubjects strips the
// snapshot node's metadata triples (uploadedAt, filename, dataDate),
// and normalizeIris collapses the snapshot-scoped IRI segment that
// scheduleToRdf embeds into every activity/relationship IRI. Together
// they produce a content-addressable key that's stable across re-uploads.
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  History, Save, Trash2, Loader2, MinusCircle, PlusCircle, Equal, AlertCircle,
} from "lucide-react";
import {
  saveSnapshot, listSnapshots, deleteSnapshot, diffSnapshots,
  type SnapshotRecord, type SnapshotDrift, type EngineDelta, type RdfSnapshotMeta,
  type ShaclReport,
} from "../lib/verification";

interface Props {
  meta:        RdfSnapshotMeta;
  /** Content-addressable key for the CURRENT snapshot (from canonicalHash
   *  with the snapshot IRI excluded). Same content → same key, regardless
   *  of meta.id / uploadedAt / filename volatility. */
  snapshotKey: string;
  delta:       EngineDelta;
  report:      ShaclReport;
}

export function SnapshotHistorySection({ meta, snapshotKey, delta, report }: Props) {
  const [history, setHistory]         = useState<SnapshotRecord[]>([]);
  const [baselineKey, setBaselineKey] = useState<string | null>(null);
  const [saving, setSaving]           = useState(false);
  const [error,  setError]            = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setHistory(await listSnapshots());
    } catch (e: any) {
      setError(e?.message ?? "Failed to load history");
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // When the current snapshot key changes (new upload / re-run), clear
  // any stale baseline selection that no longer exists in history.
  useEffect(() => {
    if (baselineKey && !history.some(h => h.key === baselineKey)) {
      setBaselineKey(null);
    }
  }, [history, baselineKey]);

  const current = useMemo(() => history.find(h => h.key === snapshotKey) ?? null, [history, snapshotKey]);
  const baseline = useMemo(
    () => (baselineKey ? history.find(h => h.key === baselineKey) ?? null : null),
    [history, baselineKey],
  );

  // Drift is computed from the persisted baseline's stored delta vs the
  // current in-memory delta — no need to wait for the current run to be
  // saved before showing the comparison. If the user later saves, the
  // record is just an upsert and the drift remains correct.
  //
  // Error capture stays inside the memo so render is pure (no setState
  // during render). Surfacing happens via driftError below.
  const driftResult: { drift: SnapshotDrift | null; error: string | null } = useMemo(() => {
    if (!baseline) return { drift: null, error: null };
    try {
      const d = diffSnapshots(
        { key: baseline.key, savedAt: baseline.savedAt, delta: baseline.delta },
        { key: snapshotKey, savedAt: Date.now(),       delta },
      );
      return { drift: d, error: null };
    } catch (e: any) {
      // Legacy records produced before mode/shaclOffenders existed will
      // land here; the contract-throw in snapshot-diff is intentional.
      return { drift: null, error: e?.message ?? "Drift computation failed" };
    }
  }, [baseline, snapshotKey, delta]);
  const drift      = driftResult.drift;
  const driftError = driftResult.error;

  async function onSave() {
    setSaving(true); setError(null);
    try {
      await saveSnapshot({
        key: snapshotKey,
        meta,
        delta,
        shaclTotalFindings: report.totalFindings,
        shaclConforms: report.conforms,
      });
      await reload();
    } catch (e: any) {
      setError(e?.message ?? "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(key: string) {
    try {
      await deleteSnapshot(key);
      await reload();
    } catch (e: any) {
      setError(e?.message ?? "Delete failed");
    }
  }

  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="bg-muted/30 px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
            Snapshot history · drift vs prior runs
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {current && (
            <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border bg-green-500/15 text-green-300 border-green-500/30">
              In history
            </span>
          )}
          <button
            onClick={onSave}
            disabled={saving}
            className="text-[10px] font-mono px-2 py-1 rounded-md border border-border text-foreground hover:bg-muted/30 transition-colors flex items-center gap-1 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
            {current ? "Update saved" : "Save snapshot"}
          </button>
        </div>
      </div>

      {(error || driftError) && (
        <div className="px-3 py-2 text-[10px] font-mono text-red-300 bg-red-500/10 border-b border-red-500/30 flex items-start gap-1.5">
          <AlertCircle className="w-3 h-3 mt-px shrink-0" />
          <div className="flex-1">
            {error && <div>{error}</div>}
            {driftError && (
              <div>
                Can't compare against this baseline — {driftError}.{" "}
                Delete the old record or save a fresh snapshot to replace it.
              </div>
            )}
          </div>
        </div>
      )}

      <div className="p-3 space-y-3">
        <HistoryList
          history={history}
          currentKey={snapshotKey}
          baselineKey={baselineKey}
          onSelectBaseline={setBaselineKey}
          onDelete={onDelete}
        />
        {drift && baseline && (
          <DriftTable drift={drift} baseline={baseline} />
        )}
        {!drift && history.length > 0 && (
          <p className="text-[10px] font-mono text-muted-foreground/80 leading-snug">
            Select a saved snapshot above to compare against the current run. Saved snapshots persist in this
            browser only (IndexedDB) — clear browser data and they are gone.
          </p>
        )}
        {history.length === 0 && (
          <p className="text-[10px] font-mono text-muted-foreground/80 leading-snug">
            No snapshots saved yet. Click <span className="text-foreground/80">Save snapshot</span> to capture this
            verification result. Identical re-uploads collapse to one row (content-addressable).
          </p>
        )}
      </div>
    </div>
  );
}

function HistoryList({
  history, currentKey, baselineKey, onSelectBaseline, onDelete,
}: {
  history:          SnapshotRecord[];
  currentKey:       string;
  baselineKey:      string | null;
  onSelectBaseline: (k: string | null) => void;
  onDelete:         (k: string) => void;
}) {
  if (history.length === 0) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs min-w-[640px]">
        <thead className="bg-muted/10">
          <tr>
            <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">Saved</th>
            <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">Snapshot</th>
            <th className="text-right p-2 font-mono text-[10px] text-muted-foreground uppercase">Findings</th>
            <th className="text-center p-2 font-mono text-[10px] text-muted-foreground uppercase">Conforms</th>
            <th className="text-center p-2 font-mono text-[10px] text-muted-foreground uppercase">Compare</th>
            <th className="text-center p-2 font-mono text-[10px] text-muted-foreground uppercase w-10"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {history.map(rec => {
            const isCurrent  = rec.key === currentKey;
            const isBaseline = rec.key === baselineKey;
            return (
              <tr key={rec.key} className={`align-top hover:bg-muted/5 ${isCurrent ? "bg-green-500/5" : ""}`}>
                <td className="p-2 font-mono text-[10px] text-muted-foreground">
                  {fmtTimestamp(rec.savedAt)}
                </td>
                <td className="p-2">
                  <div className="text-foreground text-[11px]">
                    {rec.meta.projectName ?? rec.meta.filename ?? rec.meta.id}
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground/70 truncate max-w-[260px]" title={rec.key}>
                    sha256:{rec.key.slice(0, 12)}…
                  </div>
                </td>
                <td className="p-2 text-right font-mono">{rec.shaclTotalFindings}</td>
                <td className="p-2 text-center">
                  {rec.shaclConforms
                    ? <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border bg-green-500/15 text-green-300 border-green-500/30">yes</span>
                    : <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border bg-amber-500/15 text-amber-300 border-amber-500/30">no</span>}
                </td>
                <td className="p-2 text-center">
                  {isCurrent ? (
                    <span className="text-[9px] font-mono text-muted-foreground/70 uppercase">current</span>
                  ) : (
                    <button
                      onClick={() => onSelectBaseline(isBaseline ? null : rec.key)}
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border transition-colors ${
                        isBaseline
                          ? "border-primary/50 bg-primary/15 text-primary"
                          : "border-border text-muted-foreground hover:text-foreground hover:bg-muted/30"
                      }`}
                    >
                      {isBaseline ? "baseline" : "use as baseline"}
                    </button>
                  )}
                </td>
                <td className="p-2 text-center">
                  <button
                    onClick={() => onDelete(rec.key)}
                    title="Delete snapshot"
                    className="text-muted-foreground/60 hover:text-red-300 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DriftTable({ drift, baseline }: { drift: SnapshotDrift; baseline: SnapshotRecord }) {
  const { summary, checks } = drift;
  const baselineLabel = baseline.meta.projectName ?? baseline.meta.filename ?? baseline.meta.id;
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="bg-muted/20 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
          Drift · current vs <span className="text-foreground/80 normal-case">{baselineLabel}</span>
          {" "}({fmtTimestamp(baseline.savedAt)})
        </div>
        <div className="flex items-center gap-2 text-[10px] font-mono">
          <span className="text-red-300 flex items-center gap-1"><PlusCircle className="w-3 h-3" />{summary.added} added</span>
          <span className="text-green-300 flex items-center gap-1"><MinusCircle className="w-3 h-3" />{summary.removed} removed</span>
          <span className={`flex items-center gap-1 ${summary.net > 0 ? "text-red-300" : summary.net < 0 ? "text-green-300" : "text-muted-foreground"}`}>
            <Equal className="w-3 h-3" />net {summary.net > 0 ? "+" : ""}{summary.net}
          </span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs min-w-[640px]">
          <thead className="bg-muted/10">
            <tr>
              <th className="text-left   p-2 font-mono text-[10px] text-muted-foreground uppercase w-10">#</th>
              <th className="text-left   p-2 font-mono text-[10px] text-muted-foreground uppercase">Check</th>
              <th className="text-right  p-2 font-mono text-[10px] text-muted-foreground uppercase">Prev</th>
              <th className="text-right  p-2 font-mono text-[10px] text-muted-foreground uppercase">Curr</th>
              <th className="text-center p-2 font-mono text-[10px] text-muted-foreground uppercase">Δ</th>
              <th className="text-left   p-2 font-mono text-[10px] text-muted-foreground uppercase">Changes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {checks.map(c => {
              const netTone =
                c.netDelta > 0 ? "text-red-300"   :
                c.netDelta < 0 ? "text-green-300" : "text-muted-foreground";
              const sign = c.netDelta > 0 ? "+" : "";
              return (
                <tr key={c.id} className="align-top hover:bg-muted/5">
                  <td className="p-2 font-mono text-muted-foreground">#{c.dcmaNumber}</td>
                  <td className="p-2">
                    <div className="text-foreground">{c.label}</div>
                    {c.note && (
                      <div className="text-[10px] text-muted-foreground/80 mt-0.5 leading-tight">{c.note}</div>
                    )}
                  </td>
                  <td className="p-2 text-right font-mono">{c.prev}</td>
                  <td className="p-2 text-right font-mono">{c.curr}</td>
                  <td className={`p-2 text-center font-mono ${netTone}`}>{sign}{c.netDelta}</td>
                  <td className="p-2">
                    {c.mode === "count" ? (
                      <span className="text-[10px] font-mono text-muted-foreground/70">count-mode (no offender enumeration)</span>
                    ) : (
                      <div className="space-y-0.5">
                        {c.added && c.added.length > 0 && (
                          <div className="text-[10px] font-mono">
                            <span className="text-red-300">+ added:</span>{" "}
                            <span className="text-foreground/80">{truncList(c.added)}</span>
                          </div>
                        )}
                        {c.removed && c.removed.length > 0 && (
                          <div className="text-[10px] font-mono">
                            <span className="text-green-300">− removed:</span>{" "}
                            <span className="text-foreground/80">{truncList(c.removed)}</span>
                          </div>
                        )}
                        {(!c.added || c.added.length === 0) && (!c.removed || c.removed.length === 0) && (
                          <span className="text-[10px] font-mono text-muted-foreground/70">no change</span>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── helpers ─────────────────────────────────────────────────────────────────
function fmtTimestamp(ts: number): string {
  const d = new Date(ts);
  return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" })} ` +
         `${d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`;
}
function truncList(codes: string[], max = 12): string {
  if (codes.length <= max) return codes.join(", ");
  return `${codes.slice(0, max).join(", ")}, …(+${codes.length - max})`;
}
