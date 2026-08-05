/**
 * DemoLiveCmmcPage — CMMC Level 1 Compliance Evidence Booth Dashboard
 *
 * Shows all 17 CMMC L1 practices with live evidence collection as Pi codec
 * packets flow.  Provides a downloadable admin evidence bundle (JSON) that
 * is verifiable via its manifest sha-256 hash.
 *
 * Route: /demo-live/cmmc
 */
import { useEffect, useRef, useState, useCallback } from "react";
import {
  Shield, Download, CheckCircle, AlertCircle, Clock,
  Wifi, RefreshCw, FileText, Activity,
} from "lucide-react";
import { getApiBase } from "@/lib/api";

const BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

interface CmmcPracticeStatus {
  id:            string;
  domain:        string;
  title:         string;
  description:   string;
  piMapping:     string;
  currentStatus: "met" | "partial" | "pending";
  evidenceCount: number;
  latestTs:      string | null;
}

interface PracticesResponse {
  generatedAt:     string;
  totalPractices:  number;
  met:             number;
  partial:         number;
  pending:         number;
  sprsApproximate: number;
  nodeId:          string;
  sessionRunning:  boolean;
  practices:       CmmcPracticeStatus[];
}

interface CmmcEvRecord {
  recId:         string;
  practiceId:    string;
  domain:        string;
  practiceTitle: string;
  status:        "met" | "partial" | "not_applicable";
  evidenceText:  string;
  ts:            string;
  linkedHash:    string | null;
  nodeId:        string;
  source:        "enrollment" | "packet" | "periodic";
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const DOMAIN_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  AC: { bg: "bg-blue-900/40",    text: "text-blue-300",    border: "border-blue-600/40" },
  IA: { bg: "bg-violet-900/40",  text: "text-violet-300",  border: "border-violet-600/40" },
  MP: { bg: "bg-amber-900/40",   text: "text-amber-300",   border: "border-amber-600/40" },
  PE: { bg: "bg-orange-900/40",  text: "text-orange-300",  border: "border-orange-600/40" },
  SC: { bg: "bg-cyan-900/40",    text: "text-cyan-300",    border: "border-cyan-600/40" },
  SI: { bg: "bg-emerald-900/40", text: "text-emerald-300", border: "border-emerald-600/40" },
};

const DOMAIN_LABELS: Record<string, string> = {
  AC: "Access Control",
  IA: "Identification & Authentication",
  MP: "Media Protection",
  PE: "Physical & Environmental",
  SC: "System & Communications",
  SI: "System & Information Integrity",
};

function fmt(ts: string) {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

// ── PracticeCard ──────────────────────────────────────────────────────────────

function PracticeCard({
  p, onClick, selected,
}: {
  p: CmmcPracticeStatus;
  onClick: () => void;
  selected: boolean;
}) {
  const dc = DOMAIN_COLORS[p.domain] ?? DOMAIN_COLORS.SC;
  const StatusIcon =
    p.currentStatus === "met" ? CheckCircle :
    p.currentStatus === "partial" ? AlertCircle : Clock;
  const statusCls =
    p.currentStatus === "met"     ? "text-emerald-400" :
    p.currentStatus === "partial" ? "text-amber-400"   : "text-slate-500";
  const statusLabel =
    p.currentStatus === "met" ? "MET" : p.currentStatus === "partial" ? "PARTIAL" : "PENDING";
  const statusBadge =
    p.currentStatus === "met"
      ? "text-emerald-400 bg-emerald-900/30 border-emerald-600/40"
      : p.currentStatus === "partial"
      ? "text-amber-400 bg-amber-900/30 border-amber-600/40"
      : "text-slate-500 bg-slate-800/50 border-slate-600/30";

  return (
    <button
      onClick={onClick}
      className={`text-left w-full rounded-lg border p-3 transition-all duration-200 cursor-pointer
        ${dc.bg} ${dc.border}
        ${selected ? "ring-2 ring-white/30 shadow-lg scale-[1.02]" : "hover:scale-[1.01]"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <span className={`text-xs font-mono font-bold ${dc.text}`}>{p.id}</span>
          <div className="text-xs text-slate-300 font-medium leading-tight mt-0.5 truncate">{p.title}</div>
        </div>
        <StatusIcon size={14} className={`flex-shrink-0 mt-0.5 ${statusCls}`} />
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className={`text-[10px] font-bold tracking-wider px-1.5 py-0.5 rounded border ${statusBadge}`}>
          {statusLabel}
        </span>
        {p.evidenceCount > 0 && (
          <span className="text-[10px] text-slate-500">{p.evidenceCount} rec{p.evidenceCount !== 1 ? "s" : ""}</span>
        )}
      </div>
    </button>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function DemoLiveCmmcPage() {
  const [practicesData, setPracticesData] = useState<PracticesResponse | null>(null);
  const [evidenceLog,   setEvidenceLog]   = useState<CmmcEvRecord[]>([]);
  const [selectedId,    setSelectedId]    = useState<string | null>(null);
  const [connected,     setConnected]     = useState(false);
  const [downloading,   setDownloading]   = useState(false);
  const [error,         setError]         = useState<string | null>(null);
  const sseRef = useRef<EventSource | null>(null);

  // ── Load initial practices snapshot ──────────────────────────────────────
  const loadPractices = useCallback(async () => {
    try {
      const r = await fetch(`${BASE}/api/demo-live/cmmc-l1/practices`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setPracticesData(await r.json() as PracticesResponse);
    } catch (e: unknown) {
      setError(String(e));
    }
  }, []);

  useEffect(() => { void loadPractices(); }, [loadPractices]);

  // ── SSE — live evidence stream ────────────────────────────────────────────
  useEffect(() => {
    const es = new EventSource(`${BASE}/api/demo-live/cmmc-l1/stream`);
    sseRef.current = es;

    es.onopen  = () => setConnected(true);
    es.onerror = () => setConnected(false);

    es.onmessage = (e: MessageEvent) => {
      try {
        const msg = JSON.parse(e.data as string) as {
          type: string;
          recentRecords?: CmmcEvRecord[];
          practices?: Array<{ id: string; currentStatus: string; evidenceCount: number }>;
          record?: CmmcEvRecord;
        };

        if (msg.type === "init") {
          setEvidenceLog(msg.recentRecords ?? []);
          setPracticesData(prev => {
            if (!prev) return prev;
            const map: Record<string, { count: number; status: string }> = {};
            for (const p of (msg.practices ?? [])) map[p.id] = { count: p.evidenceCount, status: p.currentStatus };
            return {
              ...prev,
              practices: prev.practices.map(p => ({
                ...p,
                currentStatus: (map[p.id]?.status ?? p.currentStatus) as CmmcPracticeStatus["currentStatus"],
                evidenceCount: map[p.id]?.count  ?? p.evidenceCount,
              })),
            };
          });
        }

        if (msg.type === "evidence" && msg.record) {
          const rec = msg.record;
          setEvidenceLog(prev => [rec, ...prev].slice(0, 200));
          setPracticesData(prev => {
            if (!prev) return prev;
            return {
              ...prev,
              met: prev.practices.filter(p =>
                p.id === rec.practiceId ? rec.status === "met" : p.currentStatus === "met"
              ).length,
              partial: prev.practices.filter(p =>
                p.id === rec.practiceId
                  ? rec.status === "partial"
                  : p.currentStatus === "partial"
              ).length,
              practices: prev.practices.map(p => {
                if (p.id !== rec.practiceId) return p;
                const newStatus: CmmcPracticeStatus["currentStatus"] =
                  rec.status === "met" ? "met"
                  : p.currentStatus === "met" ? "met" : "partial";
                return { ...p, currentStatus: newStatus, evidenceCount: p.evidenceCount + 1, latestTs: rec.ts };
              }),
            };
          });
        }

        if (msg.type === "reset") {
          setEvidenceLog([]);
          void loadPractices();
        }
      } catch { /* ignore parse errors */ }
    };

    return () => { es.close(); setConnected(false); };
  }, [loadPractices]);

  // ── Download evidence bundle ──────────────────────────────────────────────
  const handleDownload = useCallback(async () => {
    setDownloading(true);
    try {
      const r = await fetch(`${BASE}/api/demo-live/cmmc-l1/download`);
      if (!r.ok) throw new Error(`Download failed: HTTP ${r.status}`);
      const blob = await r.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href     = url;
      a.download = `cmmc-l1-evidence-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: unknown) {
      setError(String(e));
    } finally {
      setDownloading(false);
    }
  }, []);

  const selectedPractice = practicesData?.practices.find(p => p.id === selectedId);
  const selectedRecords  = evidenceLog.filter(r => r.practiceId === selectedId);

  const total      = practicesData?.totalPractices ?? 17;
  const metCount   = practicesData?.met     ?? 0;
  const partCount  = practicesData?.partial ?? 0;
  const metPct     = Math.round((metCount  / total) * 100);
  const partPct    = Math.round((partCount / total) * 100);

  return (
    <div className="min-h-screen bg-[#0a0f1e] text-white font-sans p-4 flex flex-col gap-4">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Shield className="text-emerald-400" size={28} />
          <div>
            <h1 className="text-lg font-bold text-white leading-tight">
              CMMC Level 1 — Live Evidence Collection
            </h1>
            <p className="text-xs text-slate-400">
              {practicesData?.nodeId ?? "—"} · 17 practices · FAR 52.204-21 baseline
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${
            connected
              ? "bg-emerald-900/30 border-emerald-600/40 text-emerald-400"
              : "bg-slate-800/50 border-slate-600/30 text-slate-400"}`}>
            <Wifi size={11} />
            {connected ? "LIVE" : "CONNECTING…"}
          </div>

          <button
            onClick={() => void handleDownload()}
            disabled={downloading}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50
                       text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors"
          >
            {downloading
              ? <RefreshCw size={13} className="animate-spin" />
              : <Download size={13} />}
            Download Evidence Bundle
          </button>

          <button
            onClick={() => void loadPractices()}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 transition-colors"
            title="Refresh"
          >
            <RefreshCw size={13} />
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="bg-red-900/30 border border-red-600/40 rounded-lg p-3 text-red-300 text-sm flex items-center gap-2">
          <AlertCircle size={14} />
          {error}
          <button onClick={() => setError(null)} className="ml-auto text-red-400 hover:text-red-200">✕</button>
        </div>
      )}

      {/* ── Compliance Score Bar ────────────────────────────────────────────── */}
      {practicesData && (
        <div className="bg-slate-900/60 border border-slate-700/50 rounded-xl p-4">
          <div className="flex items-end justify-between mb-3 flex-wrap gap-4">
            <div className="flex items-end gap-6">
              <div className="text-center">
                <div className="text-4xl font-bold text-emerald-400 tabular-nums">{metCount}</div>
                <div className="text-[10px] text-slate-400 uppercase tracking-widest mt-0.5">Met</div>
              </div>
              <div className="text-center">
                <div className="text-4xl font-bold text-amber-400 tabular-nums">{partCount}</div>
                <div className="text-[10px] text-slate-400 uppercase tracking-widest mt-0.5">Partial</div>
              </div>
              <div className="text-center">
                <div className="text-4xl font-bold text-slate-400 tabular-nums">{practicesData.pending}</div>
                <div className="text-[10px] text-slate-400 uppercase tracking-widest mt-0.5">Pending</div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-white tabular-nums">{practicesData.sprsApproximate}</div>
              <div className="text-[10px] text-slate-400 uppercase tracking-widest">SPRS Score (approx)</div>
            </div>
          </div>

          <div className="h-3 rounded-full bg-slate-800 overflow-hidden flex">
            <div className="h-full bg-emerald-500 transition-all duration-700" style={{ width: `${metPct}%` }} />
            <div className="h-full bg-amber-500 transition-all duration-700"   style={{ width: `${partPct}%` }} />
          </div>
          <div className="flex gap-4 mt-1.5 text-[10px] text-slate-500">
            <span className="flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />Met
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-full bg-amber-500" />Partial
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-full bg-slate-600" />
              Pending — auto-populates as Pi sends packets
            </span>
          </div>
        </div>
      )}

      {/* ── Main two-column grid ────────────────────────────────────────────── */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4">

        {/* Left: Practice scorecard ─────────────────────────────────────── */}
        <div className="flex flex-col gap-5">
          {["AC", "IA", "MP", "PE", "SC", "SI"].map(domain => {
            const dc    = DOMAIN_COLORS[domain] ?? DOMAIN_COLORS.SC;
            const pracs = (practicesData?.practices ?? []).filter(p => p.domain === domain);
            if (!pracs.length) return null;
            return (
              <div key={domain}>
                <div className={`text-[11px] font-bold tracking-widest uppercase ${dc.text} mb-2 px-0.5`}>
                  {domain} — {DOMAIN_LABELS[domain]} ({pracs.length} practice{pracs.length !== 1 ? "s" : ""})
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
                  {pracs.map(p => (
                    <PracticeCard
                      key={p.id}
                      p={p}
                      selected={selectedId === p.id}
                      onClick={() => setSelectedId(prev => prev === p.id ? null : p.id)}
                    />
                  ))}
                </div>
              </div>
            );
          })}

          {!practicesData && (
            <div className="flex items-center justify-center h-48 text-slate-500 text-sm">
              <RefreshCw size={16} className="animate-spin mr-2" /> Loading practices…
            </div>
          )}

          {/* Practice detail panel ── shows when a card is selected */}
          {selectedPractice && (
            <div className="bg-slate-900/80 border border-slate-700/60 rounded-xl p-5 mt-1">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className={`text-xs font-mono font-bold mb-1 ${DOMAIN_COLORS[selectedPractice.domain]?.text}`}>
                    {selectedPractice.id}
                  </div>
                  <h3 className="font-semibold text-white">{selectedPractice.title}</h3>
                </div>
                <button
                  onClick={() => setSelectedId(null)}
                  className="text-slate-500 hover:text-slate-300 ml-4 text-lg leading-none"
                >✕</button>
              </div>

              <p className="text-xs text-slate-400 mb-4 leading-relaxed">{selectedPractice.description}</p>

              <div className="bg-slate-800/60 rounded-lg p-3 mb-4">
                <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1.5">
                  How the Pi Codec Mesh proves this practice
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">{selectedPractice.piMapping}</p>
              </div>

              {selectedRecords.length > 0 ? (
                <div>
                  <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-2">
                    Evidence Records ({selectedRecords.length})
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {selectedRecords.map(r => (
                      <div key={r.recId} className="bg-slate-800/50 rounded-lg p-3 text-xs">
                        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                          <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded border font-bold
                            ${r.status === "met"
                              ? "text-emerald-400 bg-emerald-900/30 border-emerald-600/40"
                              : "text-amber-400 bg-amber-900/30 border-amber-600/40"}`}>
                            {r.status.toUpperCase()}
                          </span>
                          <span className="text-slate-500 font-mono">{fmt(r.ts)}</span>
                          <span className="text-slate-600">{r.recId}</span>
                          <span className="text-slate-600 capitalize">{r.source}</span>
                        </div>
                        <p className="text-slate-300 leading-relaxed">{r.evidenceText}</p>
                        {r.linkedHash && (
                          <div className="mt-1.5 text-[10px] font-mono text-slate-600 truncate">
                            CRTA: {r.linkedHash}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">
                  Evidence for this practice auto-populates as Pi codec packets flow.
                  Start the Live Demo Dashboard and send packets to generate records.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Right: Live Evidence Log ─────────────────────────────────────── */}
        <div className="bg-slate-900/60 border border-slate-700/50 rounded-xl flex flex-col"
             style={{ maxHeight: "calc(100vh - 200px)" }}>

          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700/50 flex-shrink-0">
            <div className="flex items-center gap-2">
              <Activity size={13} className="text-emerald-400" />
              <span className="text-xs font-semibold text-slate-200">Live Evidence Log</span>
            </div>
            <span className="text-[10px] text-slate-500">{evidenceLog.length} records</span>
          </div>

          <div className="flex-1 overflow-y-auto">
            {evidenceLog.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 p-6 text-center">
                <FileText size={32} className="text-slate-600" />
                <p className="text-sm text-slate-500">No evidence records yet.</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Start the Live Demo Dashboard and click Start.<br />
                  Evidence generates automatically as Pi packets flow.
                </p>
              </div>
            ) : (
              evidenceLog.map(r => {
                const dc = DOMAIN_COLORS[r.domain] ?? DOMAIN_COLORS.SC;
                return (
                  <button
                    key={r.recId}
                    className={`w-full text-left px-4 py-3 border-b border-slate-800/60
                      hover:bg-slate-800/30 transition-colors
                      ${selectedId === r.practiceId ? "bg-slate-800/40" : ""}`}
                    onClick={() => setSelectedId(prev => prev === r.practiceId ? null : r.practiceId)}
                  >
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className={`text-[10px] font-mono font-bold ${dc.text}`}>{r.practiceId}</span>
                      <span className={`text-[10px] font-bold
                        ${r.status === "met" ? "text-emerald-400" : "text-amber-400"}`}>
                        {r.status.toUpperCase()}
                      </span>
                      <span className="text-[10px] text-slate-600 capitalize">{r.source}</span>
                      <span className="text-[10px] text-slate-600 ml-auto font-mono">{fmt(r.ts)}</span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug line-clamp-2">{r.evidenceText}</p>
                    {r.linkedHash && (
                      <div className="mt-1 text-[9px] font-mono text-slate-600 truncate">
                        {r.linkedHash.slice(0, 32)}…
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Download footer */}
          <div className="px-4 py-3 border-t border-slate-700/50 flex-shrink-0">
            <button
              onClick={() => void handleDownload()}
              disabled={downloading}
              className="w-full flex items-center justify-center gap-2
                         bg-emerald-700/40 hover:bg-emerald-600/50
                         border border-emerald-600/40 text-emerald-300
                         text-xs font-semibold px-3 py-2.5 rounded-lg
                         transition-colors disabled:opacity-50"
            >
              {downloading
                ? <><RefreshCw size={13} className="animate-spin" /> Generating bundle…</>
                : <><Download size={13} /> Download Evidence Bundle (JSON + sha-256 manifest)</>}
            </button>
            <p className="text-[10px] text-slate-600 text-center mt-1.5">
              Includes all records, CRTA chain, and a manifest hash for independent verification.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
