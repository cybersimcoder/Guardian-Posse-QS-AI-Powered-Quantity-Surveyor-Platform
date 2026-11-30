/**
 * Nucleus PCM Integration Testbed
 *
 * Interactive dashboard + automated formal-property test harness for all
 * PCM innovations. Runs browser-safe in Vite with no server dependency.
 *
 * Fixes vs prior version:
 * - All 110 runners displayed (was locked at 42)
 * - OT/ICS section shown at correct index (106, not 38)
 * - Abort immediately resets UI + stops loop between runners
 * - Per-runner 10s timeout prevents indefinite hangs
 * - Double yield + abort-check per iteration for responsiveness
 */

import { useState, useCallback, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Cpu, Video, ShieldCheck, Zap, Globe, ChevronRight } from "lucide-react";
import { PCM_RUNNERS, type PcmTestResult, type PcmPropertyResult } from "../lib/pcmTestbed";

// ---------------------------------------------------------------------------
// Constants derived from the live PCM_RUNNERS array
// ---------------------------------------------------------------------------

// OT runners are always the last 4 in the array
const TOTAL_RUNNERS   = PCM_RUNNERS.length;     // 110 (grows with each sprint)
const OT_COUNT        = 4;
const OT_START_IDX    = TOTAL_RUNNERS - OT_COUNT; // 106

// Label table — must match PCM_RUNNERS order exactly
// Fallback for indices not covered: derived from runner function name in catch block
const PCM_LABELS: string[] = [
  // Nucleus PCM-I – PCM-XL (0–37)
  "PCM-I",    "PCM-II",   "PCM-III",  "PCM-IV",   "PCM-V",
  "PCM-VI",   "PCM-VII",  "PCM-VIII", "PCM-IX",   "PCM-X",
  "PCM-XI",   "PCM-XII",  "PCM-XIII", "PCM-XIV",  "PCM-XV",
  "PCM-XVI",  "PCM-XVII", "PCM-XVIII","PCM-XIX",  "PCM-XX",
  "PCM-XXI",  "PCM-XXII", "PCM-XXIII","PCM-XXIV", "PCM-XXV",
  "PCM-XXVI", "PCM-XXVII","PCM-XXVIII","PCM-XXIX","PCM-XXX",
  "PCM-XXXI", "PCM-XXXII","PCM-XXXIII","PCM-XXXIV","PCM-XXXV",
  "PCM-XXXVI","PCM-XXXVII","PCM-XL",
  // Compliance lifecycle + AI governance + PQC × RTOS (38–65)
  "PCM-XLI",  "PCM-XLII", "PCM-XLIII","PCM-XLIV",
  "PCM-XLV",  "PCM-XLVI", "PCM-XLVII","PCM-XLVIII",
  "PCM-XLIX", "PCM-L",    "PCM-LI",   "PCM-LII",
  "PCM-LIII", "PCM-LIV",  "PCM-LV",   "PCM-LVI",
  "PCM-LVII", "PCM-LVIII","PCM-LIX",  "PCM-LX",
  "PCM-LXI",  "PCM-LXII", "PCM-LXIII","PCM-LXIV",
  "PCM-LXV",  "PCM-LXVI", "PCM-LXVII","PCM-LXVIII",
  // rtosPCM FAM-S/T/U/V/W/X/Y (66–93)
  "PCM-LXIX", "PCM-LXX",  "PCM-LXXI", "PCM-LXXII",
  "PCM-LXXIII","PCM-LXXIV","PCM-LXXV","PCM-LXXVI",
  "PCM-LXXVII","PCM-LXXVIII","PCM-LXXIX","PCM-LXXX",
  "PCM-LXXXI","PCM-LXXXII","PCM-LXXXIII","PCM-LXXXIV",
  "PCM-LXXXV","PCM-LXXXVI","PCM-LXXXVII","PCM-LXXXVIII",
  "PCM-LXXXIX","PCM-XC",  "PCM-XCI",  "PCM-XCII",
  "PCM-XCIII","PCM-XCIV", "PCM-XCV",  "PCM-XCVI",
  // Sprint 12–17: FAM-Z, AA, AB, AC, AD, PQC Bridge (94–105)
  "PCM-XCVII",
  "PCM-XCVIII",
  "PCM-XCIX","PCM-C",
  "PCM-CI","PCM-CII",
  "PCM-CIII","PCM-CIV","PCM-CV",
  "PCM-CVI","PCM-CVII","PCM-CVIII",
  // Family R — OT/ICS (106–109)
  "PCM-OT-I","PCM-OT-II","PCM-OT-III","PCM-OT-IV",
];

// Safety: pad with generated labels if PCM_RUNNERS grows beyond PCM_LABELS
while (PCM_LABELS.length < TOTAL_RUNNERS) {
  PCM_LABELS.push(`PCM-R${PCM_LABELS.length}`);
}

// Per-runner timeout to prevent indefinite hangs
function withTimeout(p: Promise<PcmTestResult>, ms: number): Promise<PcmTestResult> {
  return Promise.race([
    p,
    new Promise<PcmTestResult>((_, reject) =>
      setTimeout(() => reject(new Error(`Runner timeout after ${ms}ms`)), ms)
    ),
  ]);
}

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
  return isPassed(p)
    ? <span className="text-emerald-400">✅</span>
    : <span className="text-red-400">❌</span>;
}

/** Accept both `passed` (canonical) and `pass` (legacy inline runners) */
function isPassed(p: PcmPropertyResult) {
  return p.passed === true || (p as unknown as Record<string, unknown>).pass === true;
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
            <span className="font-mono text-[13px] font-bold text-primary/80 tracking-widest shrink-0">
              {ran ? result.pcmId : pcmLabel}
            </span>
            {ran && (
              <span className={[
                "text-[13px] font-semibold uppercase tracking-wider border rounded px-1 py-0.5 shrink-0",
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
        <p className="text-[13px] font-semibold text-foreground/90 leading-tight mb-1 line-clamp-1">
          {ran ? result.name : <span className="text-muted-foreground">—</span>}
        </p>
        <p className="font-mono text-[13px] text-muted-foreground/60 mb-2">
          {ran ? result.patent : ""}
        </p>

        {/* Properties */}
        <div className="space-y-0.5">
          {ran ? result.properties.map((p, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <span className="mt-0.5 shrink-0 text-[13px] leading-none">{propertyIcon(p, ran)}</span>
              <span className={[
                "text-[13px] leading-tight line-clamp-1",
                isPassed(p) ? "text-muted-foreground" : "text-red-300",
              ].join(" ")}>
                {p.id}: {p.description}
              </span>
            </div>
          )) : (
            [0, 1, 2].map(i => (
              <div key={i} className="flex items-center gap-1.5">
                <span className="text-[13px] text-muted-foreground/40">⬜</span>
                <span className="text-[13px] text-muted-foreground/30">pending</span>
              </div>
            ))
          )}
        </div>

        {/* Timing */}
        {ran && (
          <p className="mt-2 font-mono text-[13px] text-muted-foreground/40 text-right">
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
            "text-[13px] border rounded px-1.5 py-0.5 font-semibold uppercase tracking-wider",
            statusColor(result.status),
          ].join(" ")}>
            {statusLabel(result.status)}
          </span>
          <span className="font-mono text-[13px] text-muted-foreground">{result.patent}</span>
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
          <p className="text-[13px] text-muted-foreground uppercase tracking-wider font-semibold mb-1">Description</p>
          <p className="text-sm text-foreground/80 leading-relaxed">{result.description}</p>
        </div>

        {/* Properties detail */}
        <div>
          <p className="text-[13px] text-muted-foreground uppercase tracking-wider font-semibold mb-2">Formal Properties</p>
          <div className="space-y-2">
            {result.properties.map((p, i) => (
              <div key={i} className={[
                "rounded p-2 border text-xs",
                isPassed(p) ? "border-emerald-500/20 bg-emerald-500/5" : "border-red-500/20 bg-red-500/5",
              ].join(" ")}>
                <div className="flex items-center gap-2 mb-1">
                  <span>{isPassed(p) ? "✅" : "❌"} </span>
                  <span className="font-mono text-[13px] text-primary/70">{p.id}</span>
                  <span className={["font-medium", isPassed(p) ? "text-foreground/90" : "text-red-300"].join(" ")}>
                    {p.description}
                  </span>
                </div>
                <p className={["text-[13px] leading-relaxed pl-5", isPassed(p) ? "text-muted-foreground" : "text-red-300/80"].join(" ")}>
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
            className="text-[13px] text-muted-foreground hover:text-primary transition-colors font-mono uppercase tracking-wider"
          >
            {showRaw ? "▲ Hide raw output" : "▼ Show raw output"}
          </button>
          <AnimatePresence>
            {showRaw && (
              <motion.pre
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2 text-[13px] font-mono bg-background/60 border border-border/30 rounded p-3 text-muted-foreground overflow-x-auto"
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
          <p className="text-[13px] font-mono text-red-400 uppercase tracking-wider font-semibold mb-1">Runtime Error</p>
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
        <p className="text-[13px] text-muted-foreground mt-0.5 text-right">{pct}% pass rate</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section header between Nucleus core and OT/ICS
// ---------------------------------------------------------------------------

function OtSectionHeader() {
  return (
    <div className="col-span-full flex items-center gap-3 my-4">
      <div className="h-px flex-1 bg-orange-500/20" />
      <div className="flex items-center gap-2 px-3 py-1 rounded border border-orange-500/30 bg-orange-500/8">
        <span className="text-orange-400 font-mono text-[13px] font-bold uppercase tracking-widest">Family R — OT/ICS</span>
        <span className="text-[13px] text-orange-300/70 font-mono border border-orange-500/20 px-1 rounded">PLC · EWS · Topology · SIS</span>
        <span className="text-[13px] font-bold text-orange-300 border border-orange-500/40 px-1.5 py-0.5 rounded bg-orange-500/10">PROBLEM #1 SOLVED</span>
      </div>
      <div className="h-px flex-1 bg-orange-500/20" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Grid section (renders a range of results with optional detail panel)
// ---------------------------------------------------------------------------

interface GridSectionProps {
  from: number;
  to: number;
  results: (PcmTestResult | null)[];
  runningIdx: number | null;
  selectedIdx: number | null;
  onSelect: (i: number) => void;
  onCloseDetail: () => void;
  cols?: number;
}

function GridSection({ from, to, results, runningIdx, selectedIdx, onSelect, onCloseDetail, cols = 4 }: GridSectionProps) {
  return (
    <div className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-${cols} gap-3`}>
      {Array.from({ length: to - from }, (_, rel) => {
        const i = from + rel;
        const result = results[i] ?? null;
        const isRunning = runningIdx === i;
        const isSelected = selectedIdx === i;
        const label = PCM_LABELS[i] ?? `PCM-R${i}`;

        // Row-based detail panel insertion
        const rowStart = from + Math.floor(rel / cols) * cols;
        const rowEnd   = Math.min(rowStart + cols - 1, to - 1);
        const isEndOfRow   = (rel + 1) % cols === 0 || i === to - 1;
        const inSelectedRow = selectedIdx !== null && selectedIdx >= rowStart && selectedIdx <= rowEnd;
        const showPanel = isEndOfRow && inSelectedRow && selectedIdx !== null
          && selectedIdx >= from && selectedIdx < to && results[selectedIdx];

        return (
          <div key={label} className="contents">
            <PcmCard
              result={result}
              pcmLabel={label}
              running={isRunning}
              selected={isSelected}
              onSelect={() => onSelect(isSelected ? -1 : i)}
            />
            {showPanel && (
              <AnimatePresence>
                <DetailPanel
                  key={`detail-${selectedIdx}`}
                  result={results[selectedIdx] as PcmTestResult}
                  onClose={onCloseDetail}
                />
              </AnimatePresence>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function NucleusTestbed() {
  const [results, setResults] = useState<(PcmTestResult | null)[]>(() => Array(TOTAL_RUNNERS).fill(null));
  const [running,    setRunning]    = useState(false);
  const [runningIdx, setRunningIdx] = useState<number | null>(null);
  const [selectedIdx,setSelectedIdx]= useState<number | null>(null);
  const [ran,        setRan]        = useState(false);
  const abortRef = useRef(false);

  const handleRunAll = useCallback(async () => {
    // ── Abort: immediately reset UI, let the running loop detect the flag ──
    if (running) {
      abortRef.current = true;
      setRunning(false);
      setRunningIdx(null);
      return;
    }

    abortRef.current = false;
    setRunning(true);
    setRan(false);
    setResults(Array(TOTAL_RUNNERS).fill(null));
    setSelectedIdx(null);

    const newResults: (PcmTestResult | null)[] = Array(TOTAL_RUNNERS).fill(null);

    for (let i = 0; i < PCM_RUNNERS.length; i++) {
      if (abortRef.current) break;

      setRunningIdx(i);

      // Yield 1: let React paint the running indicator
      await new Promise<void>(r => setTimeout(r, 10));
      // Yield 2: let browser process any queued events (e.g. Abort click)
      await new Promise<void>(r => setTimeout(r, 0));

      if (abortRef.current) break;

      const label = PCM_LABELS[i] ?? `PCM-R${i}`;
      try {
        newResults[i] = await withTimeout(
          Promise.resolve().then(() => PCM_RUNNERS[i]!()),
          10_000
        );
      } catch (e) {
        newResults[i] = {
          pcmId:       label,
          name:        label,
          abbrev:      label,
          patent:      "—",
          status:      "scaffolded",
          description: "",
          properties:  [{ id: `${label}.E`, description: "Runtime error", passed: false, detail: String(e) }],
          durationMs:  0,
          error:       String(e),
        };
      }

      setResults([...newResults]);
    }

    setRunningIdx(null);
    setRunning(false);
    if (!abortRef.current) setRan(true);
  }, [running]);

  const completedResults = results.filter(Boolean) as PcmTestResult[];

  const reduce = useReducedMotion();

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Mission Hero ───────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden border-b border-border/40">
        {/* Ambient glow */}
        <div className="absolute inset-0 pointer-events-none" aria-hidden>
          <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-primary/8 blur-3xl" />
          <div className="absolute top-0 right-0 w-72 h-72 rounded-full bg-violet-500/6 blur-3xl" />
        </div>

        <div className="relative max-w-screen-xl mx-auto px-4 pt-12 pb-10">
          {/* Eyebrow */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[13px] font-mono font-bold uppercase tracking-[0.2em] text-primary">
              <motion.span className="w-1.5 h-1.5 rounded-full bg-primary"
                animate={reduce ? undefined : { opacity: [1, 0.3, 1] }}
                transition={reduce ? undefined : { duration: 0.9, repeat: Infinity }} />
              Guardian Posse™ — PCM^RTOS Testbed
            </span>
            <span className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest">
              {TOTAL_RUNNERS} formal-property proofs · live in browser
            </span>
          </div>

          {/* Headline */}
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-foreground mb-3 leading-tight">
            Video Telemetry{" "}
            <span className="text-primary">at RTOS Speeds.</span>
            <br />
            <span className="text-2xl md:text-3xl font-semibold text-foreground/70">
              AI Governance that moves as fast as the machine.
            </span>
          </h1>

          {/* Plain-English mission statement */}
          <p className="text-base text-muted-foreground max-w-3xl mb-6 leading-relaxed">
            Think of a modern fighter jet, a nuclear plant, or a self-driving car. These machines make
            thousands of decisions per second — too fast for a human to review. <strong className="text-foreground/90">Guardian Posse</strong> built
            a tiny software wrapper called <strong className="text-primary">PCM^RTOS</strong> that rides
            inside those real-time operating systems and stamps a cryptographic receipt on <em>every</em>{" "}
            decision — before it leaves the chip. Now the same wrapper captures{" "}
            <strong className="text-amber-400">live video telemetry streams</strong>, compresses them
            with Guardian Posse's <strong className="text-amber-400">Nucleus codec</strong> (up to 90 %+
            smaller than standard), and seals each frame into a tamper-evident chain. The result: you
            can prove <em>exactly what the AI saw, decided, and did</em> — at hardware speed, with no
            latency penalty. That is what nobody else has ever shipped.
          </p>

          {/* 4-card pitch deck */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
            {[
              { icon: <Cpu className="w-4 h-4" />, color: "text-primary border-primary/30 bg-primary/8",
                title: "PCM^RTOS", sub: "Receipts stamped at kernel interrupt speed — FreeRTOS, VxWorks, QNX, SafeRTOS" },
              { icon: <Video className="w-4 h-4" />, color: "text-amber-400 border-amber-400/30 bg-amber-400/8",
                title: "Video Telemetry", sub: "Frame-level pHash chain + GOP Merkle tree at real-time encode speeds — unheard of" },
              { icon: <ShieldCheck className="w-4 h-4" />, color: "text-violet-400 border-violet-400/30 bg-violet-400/8",
                title: "V³ Compliance", sub: "VeriGate · VPS³ · PCM chain — every AI output governed, logged, and legally defensible" },
              { icon: <Zap className="w-4 h-4" />, color: "text-lime-400 border-lime-400/30 bg-lime-400/8",
                title: "Compression-Agnostic", sub: "Nucleus wrapper governs any AI type or codec — swap the engine, keep the receipts" },
            ].map(c => (
              <div key={c.title} className={`rounded-xl border p-4 ${c.color}`}>
                <div className="flex items-center gap-2 mb-2">
                  {c.icon}
                  <span className="text-xs font-bold tracking-tight">{c.title}</span>
                </div>
                <p className="text-[13px] text-muted-foreground leading-relaxed">{c.sub}</p>
              </div>
            ))}
          </div>

          {/* Install Ready */}
          <div className="rounded-xl border border-primary/25 bg-primary/5 px-5 py-4 mb-6">
            <div className="flex items-center gap-2 mb-3">
              <motion.div className="w-2 h-2 rounded-full bg-primary"
                animate={reduce ? undefined : { opacity: [1, 0.3, 1] }}
                transition={reduce ? undefined : { duration: 1.2, repeat: Infinity }} />
              <span className="font-mono text-[13px] text-primary uppercase tracking-widest font-bold">Install Ready</span>
              <span className="font-mono text-[13px] text-muted-foreground/40 ml-auto">110 proofs · zero server deps</span>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <p className="font-mono text-[13px] text-muted-foreground/50 uppercase tracking-widest mb-2">Package</p>
                <div className="rounded bg-black/50 border border-border/30 px-3 py-2.5 font-mono text-[13px] text-primary">
                  <span className="text-muted-foreground/40">$ </span>pnpm add @guardianposse/nucleus-codec
                </div>
              </div>
              <div>
                <p className="font-mono text-[13px] text-muted-foreground/50 uppercase tracking-widest mb-2">Quick Start — governed from line 1</p>
                <div className="rounded bg-black/50 border border-border/30 px-3 py-2.5 font-mono text-[13px] text-foreground/80 leading-relaxed">
                  <div className="text-muted-foreground/35">{'// chain genesis before first byte'}</div>
                  <div><span className="text-violet-400">import</span> {'{ nucleusBootInstall }'} <span className="text-violet-400">from</span> <span className="text-amber-400/80">'@guardianposse/nucleus-codec'</span>;</div>
                  <div><span className="text-cyan-400">const</span> codec = <span className="text-violet-400">await</span> nucleusBootInstall(<span className="text-amber-400/80">'my-deployment'</span>);</div>
                  <div><span className="text-cyan-400">const</span> {'{ compressed, receipt }'} = <span className="text-violet-400">await</span> codec.encode(payload);</div>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              {['PAGA — install is chain genesis', 'NGBI — one-call boot', 'CGHP — CI/CD health probe included', 'no manual CRTA setup'].map(f => (
                <span key={f} className="font-mono text-[8px] text-primary/50 border border-primary/15 rounded px-2 py-0.5">{f}</span>
              ))}
            </div>
          </div>

          {/* Partnership CTA */}
          <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 px-5 py-4 flex flex-col md:flex-row md:items-center gap-4 mb-8">
            <Globe className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-foreground mb-0.5">
                We are actively seeking silicon and licensing partners.
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Want to see PCM^RTOS running on your hardware in person? Guardian Posse, LLC is ready to
                demonstrate 90 %+ AI-governed video compression on your RTOS of choice — license a production
                build and we will deliver the best embedded-AI governance software you have ever imagined.
                This technology is a gift to the Nation. Let's get it funded and deployed.
              </p>
            </div>
            <a href="mailto:kojie@guardianposse.com?subject=PCM^RTOS Partnership Inquiry"
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-xs font-bold text-amber-400 hover:bg-amber-400/20 transition-colors whitespace-nowrap"
            >
              Contact Us <ChevronRight className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* Testbed header row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-4 border-t border-border/40">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="font-mono text-[13px] text-amber-400/70 uppercase tracking-widest">Guardian Posse Nucleus</span>
                <span className="text-muted-foreground/40 text-xs">·</span>
                <span className="font-mono text-[13px] text-lime-400/70 uppercase tracking-widest">Guardian Posse™ PCM<sup className="text-[0.7em] align-super">rtos</sup></span>
                <span className="text-muted-foreground/40 text-xs">›</span>
                <span className="font-mono text-[13px] text-primary/60 uppercase tracking-widest">PCM Integration Testbed</span>
              </div>
              <h2 className="text-lg font-bold text-foreground tracking-tight">
                PCM Integration Testbed
                <span className="ml-2 text-sm font-normal text-amber-400/80 font-mono">PCM-I–CVIII (Nucleus + AI Gov)</span>
                <span className="ml-1 text-sm font-normal text-lime-400/80 font-mono">· LXIX–CV (PCM<sup className="text-[0.7em] align-super">rtos</sup>)</span>
                <span className="ml-1 text-sm font-normal text-orange-400/70 font-mono">+ OT/ICS</span>
              </h2>
              <p className="text-sm text-muted-foreground mt-1 max-w-xl">
                Browser-safe formal-property harness:{" "}
                <span className="text-amber-400/80">73 Guardian Posse Nucleus innovations</span> (PCM-I–CVIII incl. PQC × RTOS cross-family) and{" "}
                <span className="text-lime-400/80">37 Guardian Posse™ PCM<sup className="text-[0.7em] align-super">rtos</sup> innovations</span> (FAM-S–AD hardware-rooted compliance).{" "}
                <span className="font-mono text-primary/80">{TOTAL_RUNNERS} browser-runnable proofs</span>.{" "}
                The full Guardian Posse patent chain spans{" "}
                <span className="text-violet-400/80">1,347+ GP-numbered inventions</span> across{" "}
                <span className="text-cyan-400/80">90+ receipt families</span> — VeriGate, Secure Law Infrastructure, Sensor Fusion, CIED, CGM, BCI, PSY, EHR, Pharmacy, SpiderClaw V2, MINT Networking, Sovereign Messenger, and more.
                Additional families are being ported to browser-runnable harnesses continuously.
              </p>
            </div>

            <div className="flex flex-col gap-2 items-end">
              <button
                onClick={handleRunAll}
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
              {running && runningIdx !== null && (
                <p className="text-[13px] font-mono text-muted-foreground/60">
                  Running {PCM_LABELS[runningIdx] ?? `PCM-R${runningIdx}`} ({runningIdx + 1}/{TOTAL_RUNNERS})
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="max-w-screen-xl mx-auto px-4 pt-4">
        <div className="flex flex-wrap items-center gap-4 text-[13px] text-muted-foreground mb-4">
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

      {/* Grid — Core PCMs (0 … OT_START_IDX-1) */}
      <div className="max-w-screen-xl mx-auto px-4 pb-4">
        <GridSection
          from={0}
          to={OT_START_IDX}
          results={results}
          runningIdx={runningIdx}
          selectedIdx={selectedIdx}
          onSelect={i => setSelectedIdx(i < 0 ? null : i)}
          onCloseDetail={() => setSelectedIdx(null)}
        />
      </div>

      {/* OT/ICS section */}
      <div className="max-w-screen-xl mx-auto px-4">
        <OtSectionHeader />
      </div>
      <div className="max-w-screen-xl mx-auto px-4 pb-12">
        <GridSection
          from={OT_START_IDX}
          to={TOTAL_RUNNERS}
          results={results}
          runningIdx={runningIdx}
          selectedIdx={selectedIdx}
          onSelect={i => setSelectedIdx(i < 0 ? null : i)}
          onCloseDetail={() => setSelectedIdx(null)}
        />
      </div>

      {/* Summary table */}
      {ran && completedResults.length > 0 && (
        <div className="max-w-screen-xl mx-auto px-4 pb-16">
          <div className="border-t border-border/40 pt-8 mb-4">
            <h2 className="text-sm font-bold text-foreground mb-4 tracking-tight">
              Summary — {completedResults.length} PCMs, {completedResults.reduce((s, r) => s + r.properties.length, 0)} properties
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-border/40">
                  <th className="text-left py-2 pr-4 font-mono text-primary/70 text-[13px] uppercase tracking-wider">PCM</th>
                  <th className="text-left py-2 pr-4 font-mono text-[13px] uppercase tracking-wider text-muted-foreground">Name</th>
                  <th className="text-left py-2 pr-4 font-mono text-[13px] uppercase tracking-wider text-muted-foreground">Status</th>
                  <th className="text-left py-2 pr-4 font-mono text-[13px] uppercase tracking-wider text-muted-foreground">Patent</th>
                  <th className="text-right py-2 font-mono text-[13px] uppercase tracking-wider text-muted-foreground">Props</th>
                </tr>
              </thead>
              <tbody>
                {completedResults.map((r, i) => {
                  const ok = allPass(r);
                  return (
                    <tr
                      key={r.pcmId ?? i}
                      className="border-b border-border/20 hover:bg-card/50 cursor-pointer"
                      onClick={() => setSelectedIdx(results.indexOf(r))}
                    >
                      <td className="py-1.5 pr-4 font-mono text-primary/80 text-[13px]">{r.pcmId}</td>
                      <td className="py-1.5 pr-4 text-foreground/80">{r.name}</td>
                      <td className="py-1.5 pr-4">
                        <span className={[
                          "text-[13px] border rounded px-1 py-0.5 font-semibold uppercase",
                          statusColor(r.status),
                        ].join(" ")}>{statusLabel(r.status)}</span>
                      </td>
                      <td className="py-1.5 pr-4 font-mono text-[13px] text-muted-foreground">{r.patent}</td>
                      <td className={["py-1.5 text-right font-mono text-[13px]", ok ? "text-emerald-400" : "text-amber-400"].join(" ")}>
                        {r.properties.filter(isPassed).length}/{r.properties.length} {ok ? "✅" : "⚠️"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
