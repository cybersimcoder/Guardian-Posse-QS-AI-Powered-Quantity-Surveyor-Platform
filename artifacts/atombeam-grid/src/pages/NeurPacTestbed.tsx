/**
 * NeurPac PCM Integration Testbed
 *
 * Interactive dashboard + automated formal-property test harness for all 38
 * PCM innovations (PCM-I through PCM-XL). Runs browser-safe in Vite with
 * no server dependency.
 */

import { useState, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { runAllPcms, type PcmTestResult, type PcmPropertyResult } from "../lib/pcmTestbed";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function statusColor(status: PcmTestResult["status"]) {
  if (status === "implemented") return "bg-primary/10 text-primary border-primary/30";
  if (status === "composition") return "bg-blue-500/10 text-blue-400 border-blue-500/30";
  return "bg-amber-500/10 text-amber-400 border-amber-500/30";
}

function statusLabel(status: PcmTestResult["status"]) {
  if (status === "implemented") return "Implemented";
  if (status === "composition") return "Composition";
  return "Scaffolded";
}

function propertyIcon(p: PcmPropertyResult, ran: boolean) {
  if (!ran) return <span className="text-muted-foreground/50">⬜</span>;
  return p.passed
    ? <span className="text-emerald-400">✅</span>
    : <span className="text-red-400">❌</span>;
}

/** Accept both `passed` (canonical) and `pass` (legacy inline runners) */
function isPassed(p: PcmPropertyResult) {
  return p.passed === true || (p as Record<string, unknown>).pass === true;
}
function allPass(r: PcmTestResult) {
  return r.properties.every(isPassed);
}

function scoreColor(passing: number, total: number) {
  const ratio = passing / Math.max(total, 1);
  if (ratio >= 0.9) return "text-emerald-400";
  if (ratio >= 0.6) return "text-amber-400";
  return "text-red-400";
}

// ---------------------------------------------------------------------------
// PCM Card
// ---------------------------------------------------------------------------

interface PcmCardProps {
  result: PcmTestResult | null;
  pcmLabel: string;
  running: boolean;
  selected: boolean;
  onSelect: () => void;
}

function PcmCard({ result, pcmLabel, running, selected, onSelect }: PcmCardProps) {
  const ran = !!result;
  const ok = ran && allPass(result);
  const hasError = ran && !!result.error;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      onClick={onSelect}
      className={[
        "relative cursor-pointer rounded-lg border bg-card transition-all duration-150",
        selected ? "border-primary/60 ring-1 ring-primary/30 shadow-[0_0_12px_rgba(0,255,200,0.08)]" : "border-border/40 hover:border-border/70",
        running ? "animate-pulse" : "",
      ].join(" ")}
    >
      <div className="p-3">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-[10px] font-bold text-primary/80 tracking-widest shrink-0">
              {ran ? result.pcmId : pcmLabel}
            </span>
            {ran && (
              <span className={[
                "text-[9px] font-semibold uppercase tracking-wider border rounded px-1 py-0.5 shrink-0",
                statusColor(result.status),
              ].join(" ")}>
                {statusLabel(result.status)}
              </span>
            )}
          </div>
          {ran && (
            <span className={[
              "text-sm shrink-0",
              ok ? "text-emerald-400" : hasError ? "text-red-400" : "text-amber-400",
            ].join(" ")}>
              {hasError ? "💥" : ok ? "✅" : "⚠️"}
            </span>
          )}
        </div>

        {/* Name */}
        <p className="text-[11px] font-semibold text-foreground/90 leading-tight mb-1 line-clamp-1">
          {ran ? result.name : <span className="text-muted-foreground">—</span>}
        </p>
        <p className="font-mono text-[9px] text-muted-foreground/60 mb-2">
          {ran ? result.patent : ""}
        </p>

        {/* Properties */}
        <div className="space-y-0.5">
          {ran ? result.properties.map((p, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <span className="mt-0.5 shrink-0 text-[11px] leading-none">{propertyIcon(p, ran)}</span>
              <span className={[
                "text-[9px] leading-tight line-clamp-1",
                p.passed ? "text-muted-foreground" : "text-red-300",
              ].join(" ")}>
                {p.id}: {p.description}
              </span>
            </div>
          )) : (
            [0, 1, 2].map(i => (
              <div key={i} className="flex items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground/40">⬜</span>
                <span className="text-[9px] text-muted-foreground/30">pending</span>
              </div>
            ))
          )}
        </div>

        {/* Timing */}
        {ran && (
          <p className="mt-2 font-mono text-[9px] text-muted-foreground/40 text-right">
            {result.durationMs.toFixed(1)} ms
          </p>
        )}

        {/* Running indicator */}
        {running && (
          <div className="absolute inset-0 rounded-lg bg-primary/5 flex items-center justify-center">
            <div className="w-4 h-4 border-2 border-primary/50 border-t-primary rounded-full animate-spin" />
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Detail panel
// ---------------------------------------------------------------------------

interface DetailPanelProps {
  result: PcmTestResult;
  onClose: () => void;
}

function DetailPanel({ result, onClose }: DetailPanelProps) {
  const [showRaw, setShowRaw] = useState(false);
  const ok = allPass(result);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 4 }}
      transition={{ duration: 0.2 }}
      className="col-span-full rounded-lg border border-primary/30 bg-card/80 backdrop-blur overflow-hidden"
    >
      {/* Panel header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/40">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-primary font-bold tracking-widest">{result.pcmId}</span>
          <span className="text-sm font-semibold text-foreground">{result.name}</span>
          <span className={[
            "text-[10px] border rounded px-1.5 py-0.5 font-semibold uppercase tracking-wider",
            statusColor(result.status),
          ].join(" ")}>
            {statusLabel(result.status)}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground">{result.patent}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={["text-xs font-mono", ok ? "text-emerald-400" : "text-amber-400"].join(" ")}>
            {result.properties.filter(isPassed).length}/{result.properties.length} passing
          </span>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors text-lg leading-none"
          >
            ×
          </button>
        </div>
      </div>

      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Description */}
        <div>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-1">Description</p>
          <p className="text-sm text-foreground/80 leading-relaxed">{result.description}</p>
        </div>

        {/* Properties detail */}
        <div>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-2">Formal Properties</p>
          <div className="space-y-2">
            {result.properties.map((p, i) => (
              <div key={i} className={[
                "rounded p-2 border text-xs",
                p.passed ? "border-emerald-500/20 bg-emerald-500/5" : "border-red-500/20 bg-red-500/5",
              ].join(" ")}>
                <div className="flex items-center gap-2 mb-1">
                  <span>{p.passed ? "✅" : "❌"}</span>
                  <span className="font-mono text-[10px] text-primary/70">{p.id}</span>
                  <span className={["font-medium", p.passed ? "text-foreground/90" : "text-red-300"].join(" ")}>
                    {p.description}
                  </span>
                </div>
                <p className={["text-[10px] leading-relaxed pl-5", p.passed ? "text-muted-foreground" : "text-red-300/80"].join(" ")}>
                  {p.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Raw output */}
      {result.rawOutput && (
        <div className="px-4 pb-4">
          <button
            onClick={() => setShowRaw(!showRaw)}
            className="text-[10px] text-muted-foreground hover:text-primary transition-colors font-mono uppercase tracking-wider"
          >
            {showRaw ? "▲ Hide raw output" : "▼ Show raw output"}
          </button>
          <AnimatePresence>
            {showRaw && (
              <motion.pre
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2 text-[10px] font-mono bg-background/60 border border-border/30 rounded p-3 text-muted-foreground overflow-x-auto"
              >
                {JSON.stringify(result.rawOutput, null, 2)}
              </motion.pre>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Error display */}
      {result.error && (
        <div className="mx-4 mb-4 rounded border border-red-500/30 bg-red-500/5 p-3">
          <p className="text-[10px] font-mono text-red-400 uppercase tracking-wider font-semibold mb-1">Runtime Error</p>
          <p className="text-xs font-mono text-red-300/80">{result.error}</p>
        </div>
      )}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Score bar
// ---------------------------------------------------------------------------

interface ScoreBarProps {
  results: PcmTestResult[];
  ran: boolean;
}

function ScoreBar({ results, ran }: ScoreBarProps) {
  if (!ran) return null;
  const totalProps = results.reduce((s, r) => s + r.properties.length, 0);
  const passingProps = results.reduce((s, r) => s + r.properties.filter(isPassed).length, 0);
  const passingPcms = results.filter(allPass).length;
  const pct = Math.round((passingProps / Math.max(totalProps, 1)) * 100);

  return (
    <div className="flex flex-wrap items-center gap-4 text-sm">
      <div>
        <span className={["font-mono text-2xl font-bold", scoreColor(passingProps, totalProps)].join(" ")}>
          {passingProps}/{totalProps}
        </span>
        <span className="text-muted-foreground ml-1 text-xs">properties passing</span>
      </div>
      <div>
        <span className={["font-mono text-lg font-bold", scoreColor(passingPcms, results.length)].join(" ")}>
          {passingPcms}/{results.length}
        </span>
        <span className="text-muted-foreground ml-1 text-xs">PCMs all-pass</span>
      </div>
      <div className="flex-1 min-w-32 max-w-64">
        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className={[
              "h-full rounded-full",
              pct >= 90 ? "bg-emerald-500" : pct >= 60 ? "bg-amber-500" : "bg-red-500",
            ].join(" ")}
          />
        </div>
        <p className="text-[10px] text-muted-foreground mt-0.5 text-right">{pct}% pass rate</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

const PCM_LABELS = [
  "PCM-I", "PCM-II", "PCM-III", "PCM-IV", "PCM-V", "PCM-VI", "PCM-VII", "PCM-VIII",
  "PCM-IX", "PCM-X", "PCM-XI", "PCM-XII", "PCM-XIII", "PCM-XIV", "PCM-XV", "PCM-XVI",
  "PCM-XVII", "PCM-XVIII", "PCM-XIX", "PCM-XX", "PCM-XXI", "PCM-XXII", "PCM-XXIII",
  "PCM-XXIV", "PCM-XXV", "PCM-XXVI", "PCM-XXVII", "PCM-XXVIII", "PCM-XXIX", "PCM-XXX",
  "PCM-XXXI", "PCM-XXXII", "PCM-XXXIII", "PCM-XXXIV", "PCM-XXXV", "PCM-XXXVI", "PCM-XXXVII",
  "PCM-XL",
  "PCM-OT-I", "PCM-OT-II", "PCM-OT-III", "PCM-OT-IV",
];

const OT_START_IDX = 38;

export default function NeurPacTestbed() {
  const [results, setResults] = useState<(PcmTestResult | null)[]>(() => Array(42).fill(null));
  const [running, setRunning] = useState(false);
  const [runningIdx, setRunningIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [ran, setRan] = useState(false);
  const abortRef = useRef(false);

  const handleRunAll = useCallback(async () => {
    if (running) {
      abortRef.current = true;
      return;
    }
    abortRef.current = false;
    setRunning(true);
    setRan(false);
    setResults(Array(42).fill(null));
    setSelectedIdx(null);

    // Run each PCM with a small yield between them so the UI updates
    const { PCM_RUNNERS } = await import("../lib/pcmTestbed");
    const newResults: (PcmTestResult | null)[] = Array(42).fill(null);

    for (let i = 0; i < PCM_RUNNERS.length; i++) {
      if (abortRef.current) break;
      setRunningIdx(i);
      // Yield to allow React to paint the running indicator
      await new Promise(r => setTimeout(r, 0));
      try {
        newResults[i] = await PCM_RUNNERS[i]!();
      } catch (e) {
        newResults[i] = {
          pcmId: PCM_LABELS[i]!,
          name: PCM_LABELS[i]!,
          abbrev: PCM_LABELS[i]!,
          patent: "—",
          status: "scaffolded",
          description: "",
          properties: [{ id: `${PCM_LABELS[i]}.E`, description: "Runtime error", passed: false, detail: String(e) }],
          durationMs: 0,
          error: String(e),
        };
      }
      setResults([...newResults]);
    }

    setRunningIdx(null);
    setRunning(false);
    setRan(true);
  }, [running]);

  const completedResults = results.filter(Boolean) as PcmTestResult[];

  // Find insertion point for detail panel (end of the row containing selectedIdx)
  const COLS = 4;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Page header */}
      <div className="border-b border-border/40 bg-card/30">
        <div className="max-w-screen-xl mx-auto px-4 py-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="font-mono text-[10px] text-amber-400/70 uppercase tracking-widest">AtomBeam NeurPac</span>
                <span className="text-muted-foreground/40 text-xs">·</span>
                <span className="font-mono text-[10px] text-lime-400/70 uppercase tracking-widest">Guardian Posse™ PCM<sup className="text-[0.7em] align-super">rtos</sup></span>
                <span className="text-muted-foreground/40 text-xs">›</span>
                <span className="font-mono text-[10px] text-primary/60 uppercase tracking-widest">PCM Integration Testbed</span>
              </div>
              <h1 className="text-xl font-bold text-foreground tracking-tight">
                PCM Integration Testbed
                <span className="ml-2 text-sm font-normal text-amber-400/80 font-mono">PCM-I–LXVIII (NeurPac)</span>
                <span className="ml-1 text-sm font-normal text-lime-400/80 font-mono">· LXIX–LXXX (PCM<sup className="text-[0.7em] align-super">rtos</sup>)</span>
                <span className="ml-1 text-sm font-normal text-primary/70 font-mono">+ OT/ICS</span>
              </h1>
              <p className="text-sm text-muted-foreground mt-1 max-w-lg">
                Browser-safe formal-property harness: <span className="text-amber-400/80">70 AtomBeam NeurPac innovations</span> (PCM-I–LXVIII + Family R OT/ICS, incl. PQC × RTOS cross-family) and <span className="text-lime-400/80">37 Guardian Posse™ PCM<sup className="text-[0.7em] align-super">rtos</sup> innovations</span> (PCM-LXIX–CV, FAM-S/T/U/V/W/X/Y/Z/AA/AB/AC/AD hardware-rooted compliance). 107 total.
              </p>
            </div>

            <div className="flex flex-col gap-2 items-end">
              <button
                onClick={handleRunAll}
                disabled={false}
                className={[
                  "px-5 py-2.5 rounded-lg font-mono text-xs font-bold tracking-widest uppercase transition-all duration-150",
                  running
                    ? "bg-red-500/10 border border-red-500/40 text-red-400 hover:bg-red-500/20"
                    : "bg-primary/10 border border-primary/40 text-primary hover:bg-primary/20 hover:shadow-[0_0_16px_rgba(0,255,200,0.15)]",
                ].join(" ")}
              >
                {running ? "⬛ Abort" : ran ? "▶ Re-run All" : "▶ Run All Tests"}
              </button>
              <ScoreBar results={completedResults} ran={ran} />
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="max-w-screen-xl mx-auto px-4 pt-4">
        <div className="flex flex-wrap items-center gap-4 text-[10px] text-muted-foreground mb-4">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-emerald-400">✅</span><span>Formal property satisfied</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-red-400">❌</span><span>Property violated</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground/40">⬜</span><span>Not yet run</span>
          </div>
          <div className="h-3 w-px bg-border/40" />
          <div className="flex items-center gap-1"><span className="border rounded px-1 py-0.5 bg-primary/10 text-primary border-primary/30">Implemented</span></div>
          <div className="flex items-center gap-1"><span className="border rounded px-1 py-0.5 bg-blue-500/10 text-blue-400 border-blue-500/30">Composition</span></div>
          <div className="flex items-center gap-1"><span className="border rounded px-1 py-0.5 bg-amber-500/10 text-amber-400 border-amber-500/30">Scaffolded</span></div>
          <div className="h-3 w-px bg-border/40" />
          <span className="text-muted-foreground/60">Click any card to inspect formal properties and raw output.</span>
        </div>
      </div>

      {/* Grid */}
      <div className="max-w-screen-xl mx-auto px-4 pb-12">
        {/* Core PCMs: I–XL */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mb-4">
          {PCM_LABELS.slice(0, OT_START_IDX).map((label, i) => {
            const result = results[i] ?? null;
            const isRunning = runningIdx === i;
            const isSelected = selectedIdx === i;
            const card = (
              <PcmCard
                key={label}
                result={result}
                pcmLabel={label}
                running={isRunning}
                selected={isSelected}
                onSelect={() => setSelectedIdx(isSelected ? null : i)}
              />
            );
            const isEndOfRow = (i + 1) % COLS === 0 || i === OT_START_IDX - 1;
            const rowStart = Math.floor(i / COLS) * COLS;
            const rowEnd = Math.min(rowStart + COLS - 1, OT_START_IDX - 1);
            const inSelectedRow = selectedIdx !== null && selectedIdx >= rowStart && selectedIdx <= rowEnd;
            const showPanel = isEndOfRow && inSelectedRow && selectedIdx !== null && selectedIdx < OT_START_IDX && results[selectedIdx];
            return (
              <div key={label} className="contents">
                {card}
                {showPanel && (
                  <AnimatePresence>
                    <DetailPanel key={`detail-${selectedIdx}`} result={results[selectedIdx] as PcmTestResult} onClose={() => setSelectedIdx(null)} />
                  </AnimatePresence>
                )}
              </div>
            );
          })}
        </div>

        {/* Family R — OT/ICS group header */}
        <div className="col-span-full flex items-center gap-3 my-4">
          <div className="h-px flex-1 bg-orange-500/20" />
          <div className="flex items-center gap-2 px-3 py-1 rounded border border-orange-500/30 bg-orange-500/8">
            <span className="text-orange-400 font-mono text-[10px] font-bold uppercase tracking-widest">Family R — OT/ICS</span>
            <span className="text-[9px] text-orange-300/70 font-mono border border-orange-500/20 px-1 rounded">PLC · EWS · Topology · SIS</span>
            <span className="text-[9px] font-bold text-orange-300 border border-orange-500/40 px-1.5 py-0.5 rounded bg-orange-500/10">PROBLEM #1 SOLVED</span>
          </div>
          <div className="h-px flex-1 bg-orange-500/20" />
        </div>

        {/* OT/ICS grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {PCM_LABELS.slice(OT_START_IDX).map((label, relIdx) => {
            const i = OT_START_IDX + relIdx;
            const result = results[i] ?? null;
            const isRunning = runningIdx === i;
            const isSelected = selectedIdx === i;
            const card = (
              <PcmCard
                key={label}
                result={result}
                pcmLabel={label}
                running={isRunning}
                selected={isSelected}
                onSelect={() => setSelectedIdx(isSelected ? null : i)}
              />
            );
            const isEndOfRow = (relIdx + 1) % COLS === 0 || relIdx === PCM_LABELS.slice(OT_START_IDX).length - 1;
            const rowStart = OT_START_IDX + Math.floor(relIdx / COLS) * COLS;
            const rowEnd = Math.min(rowStart + COLS - 1, PCM_LABELS.length - 1);
            const inSelectedRow = selectedIdx !== null && selectedIdx >= rowStart && selectedIdx <= rowEnd;
            const showPanel = isEndOfRow && inSelectedRow && selectedIdx !== null && selectedIdx >= OT_START_IDX && results[selectedIdx];
            return (
              <div key={label} className="contents">
                {card}
                {showPanel && (
                  <AnimatePresence>
                    <DetailPanel key={`detail-${selectedIdx}`} result={results[selectedIdx] as PcmTestResult} onClose={() => setSelectedIdx(null)} />
                  </AnimatePresence>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Summary table */}
      {ran && completedResults.length > 0 && (
        <div className="max-w-screen-xl mx-auto px-4 pb-16">
          <h2 className="font-mono text-xs text-muted-foreground uppercase tracking-widest mb-3">Test Summary</h2>
          <div className="rounded-lg border border-border/40 overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-muted/20 border-b border-border/40">
                <tr>
                  <th className="text-left px-3 py-2 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">PCM</th>
                  <th className="text-left px-3 py-2 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">Name</th>
                  <th className="text-left px-3 py-2 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">Patent</th>
                  <th className="text-left px-3 py-2 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">Status</th>
                  <th className="text-center px-3 py-2 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">Props</th>
                  <th className="text-right px-3 py-2 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">ms</th>
                  <th className="text-center px-3 py-2 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">Result</th>
                </tr>
              </thead>
              <tbody>
                {completedResults.map((r, i) => {
                  const passing = r.properties.filter(isPassed).length;
                  const ok = passing === r.properties.length;
                  return (
                    <tr
                      key={r.pcmId}
                      className={[
                        "border-b border-border/20 cursor-pointer transition-colors",
                        ok ? "hover:bg-emerald-500/5" : "hover:bg-amber-500/5",
                      ].join(" ")}
                      onClick={() => {
                        const idx = PCM_LABELS.indexOf(r.pcmId);
                        if (idx !== -1) setSelectedIdx(idx === selectedIdx ? null : idx);
                      }}
                    >
                      <td className="px-3 py-2 font-mono text-primary/70">{r.pcmId}</td>
                      <td className="px-3 py-2 text-foreground/80">{r.name}</td>
                      <td className="px-3 py-2 font-mono text-muted-foreground">{r.patent}</td>
                      <td className="px-3 py-2">
                        <span className={["text-[9px] border rounded px-1 py-0.5 font-semibold uppercase", statusColor(r.status)].join(" ")}>
                          {statusLabel(r.status)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className={ok ? "text-emerald-400" : "text-amber-400"}>
                          {passing}/{r.properties.length}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                        {r.durationMs.toFixed(1)}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {ok ? <span className="text-emerald-400">✅ PASS</span> : <span className="text-amber-400">⚠️ FAIL</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── PCM-OT Operator Reference (ISO 42001 §8.3) ─────────────── */}
      <div className="max-w-screen-xl mx-auto px-4 pb-16 mt-10">
        <div className="border-2 border-primary/20 bg-primary/5 rounded-xl p-6">
          <div className="flex items-center gap-3 mb-1">
            <span className="font-mono text-[10px] uppercase tracking-widest text-primary border border-primary/20 rounded px-2 py-0.5">ISO 42001 §8.3</span>
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground/70">Operational Planning</span>
          </div>
          <h2 className="text-lg font-bold text-foreground mb-1">PCM-OT Operator Reference</h2>
          <p className="text-xs text-muted-foreground/80 mb-5 max-w-2xl leading-relaxed">
            Deployment procedures, change management, and operator training notes for PCM-OT-I through PCM-OT-IV.
            This section constitutes the ISO 42001 §8.3 operational planning artefact for OT/ICS deployments.
            Self-authored; third-party deployment documentation and on-target certification remain open items.
          </p>

          <div className="overflow-x-auto rounded-lg border border-border/40 mb-5">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border/40 bg-muted/10">
                  <th className="text-left px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">PCM</th>
                  <th className="text-left px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Protocol</th>
                  <th className="text-left px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Runtime Requirement</th>
                  <th className="text-left px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Change Management</th>
                  <th className="text-left px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Operator Training Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/20">
                {[
                  { pcm: "PCM-OT-I · PFA", proto: "PLC Firmware Anchor", runtime: "Web Crypto SHA-256; access to PLC firmware byte stream", change: "Re-anchor required on any firmware update; old anchor invalidated", training: "Operator must understand hash-mismatch = tampering event, not FW error" },
                  { pcm: "PCM-OT-II · EWCR", proto: "EWS Change Receipt", runtime: "Web Crypto HMAC-SHA-256; EWS access for change events", change: "New EWCR issued on each engineering workstation change; chain must be continuous", training: "Gaps in EWCR chain are high-severity IR events; do not delete change records" },
                  { pcm: "PCM-OT-III · CNTA", proto: "Control-Net Topology Anchor", runtime: "Web Crypto SHA-256; network topology snapshot mechanism", change: "CNTA re-anchored on any topology change (new device, subnet, firewall rule)", training: "Topology drift without CNTA update = unanchored change; treat as security event" },
                  { pcm: "PCM-OT-IV · SISR", proto: "SIS Receipt Chain", runtime: "Web Crypto HMAC-SHA-256; Safety Instrumented System event log", change: "SIS event log must be continuous; chain gaps are automatically flagged as IR events", training: "SISR chain covers all SIS actuation events; operator must not clear log without receipt" },
                ].map(row => (
                  <tr key={row.pcm} className="hover:bg-primary/3 transition-colors">
                    <td className="px-4 py-3 font-mono text-primary/80 whitespace-nowrap">{row.pcm}</td>
                    <td className="px-4 py-3 text-foreground/80">{row.proto}</td>
                    <td className="px-4 py-3 text-muted-foreground/80 leading-relaxed">{row.runtime}</td>
                    <td className="px-4 py-3 text-muted-foreground/80 leading-relaxed">{row.change}</td>
                    <td className="px-4 py-3 text-muted-foreground/80 leading-relaxed">{row.training}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 text-xs mb-4">
            <div className="rounded border border-amber-500/20 bg-amber-500/5 p-4">
              <div className="font-mono text-amber-400 uppercase tracking-widest mb-2 text-[10px]">Prerequisites</div>
              <ul className="text-muted-foreground/80 space-y-1 leading-relaxed list-disc pl-4">
                <li>Web Crypto API available in deployment context</li>
                <li>Operator read access to relevant OT system (firmware, EWS, topology, SIS log)</li>
                <li>Receipt chain storage (ledger or append-only log) provisioned before first anchor</li>
              </ul>
            </div>
            <div className="rounded border border-border/40 bg-muted/5 p-4">
              <div className="font-mono text-foreground/70 uppercase tracking-widest mb-2 text-[10px]">Review Cadence</div>
              <ul className="text-muted-foreground/80 space-y-1 leading-relaxed list-disc pl-4">
                <li>Daily: spot-check chain continuity via testbed runner</li>
                <li>Weekly: full PCM-OT test suite pass required</li>
                <li>On any OT change: re-anchor the affected PCM before sign-off</li>
              </ul>
            </div>
            <div className="rounded border border-emerald-500/20 bg-emerald-500/5 p-4">
              <div className="font-mono text-emerald-400 uppercase tracking-widest mb-2 text-[10px]">Honest Scope Limits</div>
              <ul className="text-muted-foreground/80 space-y-1 leading-relaxed list-disc pl-4">
                <li>All PCM-OT implementations run on Web Crypto (build host) — not on-target RTOS or PLC hardware</li>
                <li>No IEC 62443 or ISA-99 certification has been obtained</li>
                <li>EU Art. 6 notified-body classification not yet filed</li>
              </ul>
            </div>
          </div>

          <div className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-widest border-t border-border/30 pt-3">
            OT-OPERATOR-REF-001 · issued 2026-07-11 · owner: Guardian Posse Engineering · ISO 42001 §8.3 operational planning artefact
          </div>
        </div>
      </div>
    </div>
  );
}
