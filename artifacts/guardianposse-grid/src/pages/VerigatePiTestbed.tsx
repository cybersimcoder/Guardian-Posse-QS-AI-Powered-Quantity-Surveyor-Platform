/**
 * VeriGate Pi Testbed
 * Two simulated Raspberry Pi field agents → Cloud Hub
 * Scenarios: Clean · Drift · Replay
 * Persists all receipts to DB; supports JSON + CSV export.
 */
import React, { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, ShieldCheck, AlertTriangle, XCircle,
  Activity, Download, ChevronRight, Terminal,
  Cpu, Server, Wifi, RotateCcw, Play,
  FileJson, FileText, Clock, CheckCircle2,
  ArrowRight, Circle,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";
import { API_BASE } from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────
type Scenario = "clean" | "drift" | "replay";
type Verdict  = "VERIFIED" | "CAVEATED" | "REJECTED";

interface Check { name: string; verdict: "PASS" | "FAIL" | "WARN" | "SKIP"; note?: string }
interface Receipt {
  node_id: string; seq: number; verdict: Verdict; confidence: number;
  crta_tag: string; prev_tag: string; payload: Record<string, unknown>;
  checks_run: Check[];
}
interface RunSummary {
  total: number; verified: number; caveated: number; rejected: number;
  nodes: string[]; scenario: string;
}
interface RunRow {
  run_id: string; scenario: string; frame_count: number;
  summary: RunSummary; started_at: string;
}
interface RunResult { runId: string; scenario: Scenario; summary: RunSummary; receipts: Receipt[] }

// ── Scenario metadata ─────────────────────────────────────────────────────────
const SCENARIOS: Array<{
  id: Scenario; label: string; tag: string; color: string;
  border: string; icon: React.ReactNode; desc: string; expected: string;
}> = [
  {
    id: "clean",
    label: "Clean Stream",
    tag: "ALL VERIFIED",
    color: "text-emerald-400",
    border: "border-emerald-500/40",
    icon: <ShieldCheck className="w-5 h-5 text-emerald-400" />,
    desc: "Sequential telemetry from both field agents. All CRTA chains valid. Codebook version stable throughout.",
    expected: "10 frames × 2 nodes → 20 receipts, all VERIFIED ≥ 0.94 confidence",
  },
  {
    id: "drift",
    label: "Codec Drift",
    tag: "CAVEATED ON BOUNDARY",
    color: "text-amber-400",
    border: "border-amber-500/40",
    icon: <AlertTriangle className="w-5 h-5 text-amber-400" />,
    desc: "Codebook rotates from v2.1.0 → v2.2.0 at frame 8. Chain continues; provenance gap flagged on the boundary frame.",
    expected: "Frames 0–7 VERIFIED · frame 8 CAVEATED · frames 9–11 VERIFIED",
  },
  {
    id: "replay",
    label: "Replay Attack",
    tag: "REJECTED",
    color: "text-red-400",
    border: "border-red-500/40",
    icon: <XCircle className="w-5 h-5 text-red-400" />,
    desc: "Pi-Beta re-sends sequence #3 at frame 6. The monotone-sequence check catches the duplicate immediately.",
    expected: "Frames 0–5 VERIFIED · Pi-Beta frame 6 REJECTED · frames 7–11 VERIFIED",
  },
];

// ── Verdict helpers ───────────────────────────────────────────────────────────
function verdictColor(v: Verdict) {
  if (v === "VERIFIED") return "text-emerald-400";
  if (v === "CAVEATED") return "text-amber-400";
  return "text-red-400";
}
function verdictBg(v: Verdict) {
  if (v === "VERIFIED") return "bg-emerald-500/10 border-emerald-500/30";
  if (v === "CAVEATED") return "bg-amber-500/10 border-amber-500/30";
  return "bg-red-500/10 border-red-500/30";
}
function verdictIcon(v: Verdict) {
  if (v === "VERIFIED") return <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />;
  if (v === "CAVEATED") return <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />;
  return <XCircle className="w-3 h-3 text-red-400 shrink-0" />;
}
function checkColor(v: string) {
  if (v === "PASS") return "text-emerald-400";
  if (v === "FAIL") return "text-red-400";
  if (v === "WARN") return "text-amber-400";
  return "text-muted-foreground";
}

// ── Sub-components ────────────────────────────────────────────────────────────
function NodeCard({ id, label, active }: { id: string; label: string; active: boolean }) {
  return (
    <div className={`rounded border px-4 py-3 min-w-[148px] transition-colors ${
      active ? "border-primary/60 bg-primary/10" : "border-border/50 bg-muted/10"
    }`}>
      <div className="flex items-center gap-2 mb-1.5">
        <Cpu className={`w-4 h-4 ${active ? "text-primary" : "text-muted-foreground/60"}`} />
        <span className={`text-xs font-mono font-bold uppercase tracking-widest ${
          active ? "text-primary" : "text-muted-foreground/60"
        }`}>{label}</span>
      </div>
      <div className="text-[10px] font-mono text-muted-foreground/70 leading-relaxed space-y-0.5">
        <div>role: <span className="text-foreground/60">field-agent</span></div>
        <div>id: <span className="text-foreground/60">{id}</span></div>
        <div className="flex items-center gap-1">
          <Circle className={`w-1.5 h-1.5 fill-current ${active ? "text-emerald-400" : "text-muted-foreground/40"}`} />
          <span>{active ? "simulated · online" : "idle"}</span>
        </div>
      </div>
    </div>
  );
}

function HubCard({ active }: { active: boolean }) {
  return (
    <div className={`rounded border px-4 py-3 min-w-[148px] transition-colors ${
      active ? "border-cyan-500/60 bg-cyan-500/10" : "border-border/50 bg-muted/10"
    }`}>
      <div className="flex items-center gap-2 mb-1.5">
        <Server className={`w-4 h-4 ${active ? "text-cyan-400" : "text-muted-foreground/60"}`} />
        <span className={`text-xs font-mono font-bold uppercase tracking-widest ${
          active ? "text-cyan-400" : "text-muted-foreground/60"
        }`}>Hub</span>
      </div>
      <div className="text-[10px] font-mono text-muted-foreground/70 leading-relaxed space-y-0.5">
        <div>role: <span className="text-foreground/60">cloud-hub</span></div>
        <div>id: <span className="text-foreground/60">guardian-posse-api</span></div>
        <div className="flex items-center gap-1">
          <Circle className="w-1.5 h-1.5 fill-current text-cyan-400" />
          <span>VeriGate gate · live</span>
        </div>
      </div>
    </div>
  );
}

function ReceiptRow({ r, idx }: { r: Receipt; idx: number }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: idx * 0.04, duration: 0.2 }}
      className={`rounded border ${verdictBg(r.verdict)} overflow-hidden`}
    >
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-white/5 transition-colors"
      >
        {verdictIcon(r.verdict)}
        <span className={`text-xs font-mono font-bold uppercase tracking-widest w-16 ${verdictColor(r.verdict)}`}>
          {r.verdict}
        </span>
        <span className="text-[10px] font-mono text-muted-foreground/80 min-w-[72px]">
          {r.node_id}
        </span>
        <span className="text-[10px] font-mono text-muted-foreground/60">
          seq <span className="text-foreground/70">{r.seq}</span>
        </span>
        <span className="text-[10px] font-mono text-muted-foreground/50 ml-auto hidden sm:block">
          {r.crta_tag.slice(0, 12)}…
        </span>
        <span className="text-[10px] font-mono text-muted-foreground/50 ml-2">
          {(r.confidence * 100).toFixed(1)}%
        </span>
        <ChevronRight className={`w-3 h-3 text-muted-foreground/40 ml-1 transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3 pt-1 space-y-2 border-t border-white/5">
              {/* Checks */}
              <div className="flex flex-wrap gap-2">
                {r.checks_run.map((c, ci) => (
                  <span key={ci} className={`text-[10px] font-mono px-1.5 py-0.5 rounded border border-current/20 ${checkColor(c.verdict)}`}>
                    {c.name} <span className="font-bold">{c.verdict}</span>
                    {c.note && <span className="text-muted-foreground/60"> · {c.note}</span>}
                  </span>
                ))}
              </div>
              {/* Tags */}
              <div className="text-[10px] font-mono text-muted-foreground/60 space-y-0.5">
                <div>crta_tag: <span className="text-foreground/60">{r.crta_tag}</span></div>
                <div>prev_tag: <span className="text-foreground/50">{r.prev_tag.slice(0, 32)}{r.prev_tag.length > 32 ? "…" : ""}</span></div>
              </div>
              {/* Payload snippet */}
              <div className="text-[10px] font-mono bg-black/30 rounded px-2 py-1.5 text-muted-foreground/70 leading-relaxed">
                {Object.entries(r.payload).filter(([k]) => !["nodeId", "ts"].includes(k)).map(([k, v]) => (
                  <span key={k} className="mr-3">{k}: <span className="text-foreground/60">{String(v)}</span></span>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function VerigatePiTestbed() {
  const [scenario, setScenario]         = useState<Scenario>("clean");
  const [running, setRunning]           = useState(false);
  const [result, setResult]             = useState<RunResult | null>(null);
  const [visibleCount, setVisibleCount] = useState(0);
  const [history, setHistory]           = useState<RunRow[]>([]);
  const [histLoading, setHistLoading]   = useState(false);
  const [error, setError]               = useState<string | null>(null);
  const revealRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load run history
  const loadHistory = useCallback(async () => {
    setHistLoading(true);
    try {
      const r = await fetch(`${API_BASE}verigate/testbed/runs`);
      if (r.ok) { const d = await r.json(); setHistory(d.runs ?? []); }
    } catch { /* non-critical */ }
    setHistLoading(false);
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  // Progressive reveal after run
  useEffect(() => {
    if (!result) return;
    setVisibleCount(0);
    let i = 0;
    revealRef.current = setInterval(() => {
      i++;
      setVisibleCount(i);
      if (i >= result.receipts.length) clearInterval(revealRef.current!);
    }, 80);
    return () => { if (revealRef.current) clearInterval(revealRef.current); };
  }, [result]);

  const runScenario = async () => {
    setRunning(true);
    setResult(null);
    setError(null);
    try {
      const resp = await fetch(`${API_BASE}verigate/testbed/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      if (!resp.ok) { const e = await resp.json(); throw new Error(e.error ?? "Run failed"); }
      const data = await resp.json();
      setResult({ runId: data.runId, scenario, summary: data.summary, receipts: data.receipts });
      await loadHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Run failed");
    }
    setRunning(false);
  };

  const exportRun = (runId: string, fmt: "json" | "csv") => {
    const suffix = fmt === "csv" ? "/csv" : "";
    window.open(`${API_BASE}verigate/testbed/export/${runId}${suffix}`, "_blank");
  };

  const currentScenario = SCENARIOS.find(s => s.id === scenario)!;
  const isActive = running || (result !== null && visibleCount < (result?.receipts.length ?? 0));

  return (
    <>
      <PageMeta
        title="VeriGate Pi Testbed — Guardian Posse"
        description="Two simulated Raspberry Pi field agents posting to the VeriGate cloud Hub. Run Clean, Drift, and Replay scenarios with persisted CRTA receipts."
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-5xl mx-auto px-4 py-10 space-y-10">

          {/* ── Breadcrumb ──────────────────────────────────────────────── */}
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground/60">
            <Link href="/verigate-pi-testbed" className="hover:text-primary transition-colors">VeriGate</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-foreground/80">Pi Testbed</span>
          </div>

          {/* ── Header ──────────────────────────────────────────────────── */}
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 text-[10px] font-mono uppercase tracking-widest">
              <span className="border border-primary/40 text-primary px-2 py-0.5 rounded">VG-PITB-001</span>
              <span className="border border-border/50 text-muted-foreground px-2 py-0.5 rounded">Simulated · 2 Field Agents</span>
              <span className="border border-border/50 text-muted-foreground px-2 py-0.5 rounded">DB + Export</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground font-mono">
              VeriGate <span className="text-primary">Pi Testbed</span>
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
              Two Raspberry Pi field agents posting CRTA-attested telemetry to the Guardian Posse
              cloud Hub. Run structured scenarios to exercise the VeriGate verdict pipeline end-to-end.
              All receipts are persisted to the DB and exportable as a signed audit package.
            </p>
          </div>

          {/* ── Topology ────────────────────────────────────────────────── */}
          <div className="rounded border border-border/40 bg-muted/5 p-5">
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-4">
              Node topology — 2 field agents · 1 cloud hub
            </p>
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <NodeCard id="pi-alpha" label="Pi-Alpha" active={isActive} />

              <div className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-1">
                  <ArrowRight className={`w-5 h-5 ${isActive ? "text-primary" : "text-muted-foreground/30"} transition-colors`} />
                </div>
                <div className="flex items-center gap-1">
                  <Wifi className={`w-3 h-3 ${isActive ? "text-primary/60" : "text-muted-foreground/20"} transition-colors`} />
                  <span className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-widest">CRTA chain</span>
                </div>
              </div>

              <HubCard active={isActive} />

              <div className="flex flex-col items-center gap-1">
                <div className="flex items-center gap-1 rotate-180">
                  <ArrowRight className={`w-5 h-5 ${isActive ? "text-primary" : "text-muted-foreground/30"} transition-colors`} />
                </div>
                <div className="flex items-center gap-1">
                  <Wifi className={`w-3 h-3 ${isActive ? "text-primary/60" : "text-muted-foreground/20"} transition-colors`} />
                  <span className="text-[9px] font-mono text-muted-foreground/50 uppercase tracking-widest">CRTA chain</span>
                </div>
              </div>

              <NodeCard id="pi-beta" label="Pi-Beta" active={isActive} />
            </div>

            <div className="mt-4 pt-3 border-t border-border/30 grid grid-cols-2 md:grid-cols-4 gap-3 text-[10px] font-mono text-muted-foreground/60">
              <div><span className="text-foreground/50">Pi-Alpha sensor:</span> temp / pressure</div>
              <div><span className="text-foreground/50">Pi-Beta sensor:</span> vibration / RPM</div>
              <div><span className="text-foreground/50">Gate:</span> VeriGate CRTA chain · live</div>
              <div><span className="text-foreground/50">Persistence:</span> DB + JSON / CSV export</div>
            </div>
          </div>

          {/* ── Scenario selector ───────────────────────────────────────── */}
          <div className="space-y-3">
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">
              Select a scenario
            </p>
            <div className="grid md:grid-cols-3 gap-3">
              {SCENARIOS.map(s => (
                <button
                  key={s.id}
                  onClick={() => { setScenario(s.id); setResult(null); setError(null); }}
                  className={`rounded border p-4 text-left transition-all ${
                    scenario === s.id
                      ? `${s.border} bg-muted/20`
                      : "border-border/40 bg-muted/5 hover:border-border/70"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    {s.icon}
                    <span className={`text-xs font-mono font-bold uppercase tracking-widest ${
                      scenario === s.id ? s.color : "text-muted-foreground/70"
                    }`}>{s.label}</span>
                  </div>
                  <p className="text-xs text-muted-foreground/70 leading-relaxed mb-2">{s.desc}</p>
                  <div className={`text-[10px] font-mono px-1.5 py-0.5 rounded border inline-block ${
                    scenario === s.id ? `${s.border} ${s.color}` : "border-border/30 text-muted-foreground/40"
                  }`}>
                    {s.expected}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* ── Run button ──────────────────────────────────────────────── */}
          <div className="flex items-center gap-4 flex-wrap">
            <button
              onClick={runScenario}
              disabled={running}
              className="inline-flex items-center gap-2 border border-primary bg-primary/10 hover:bg-primary/20 px-6 py-3 text-sm font-mono uppercase tracking-widest text-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed rounded"
            >
              {running ? (
                <>
                  <Activity className="w-4 h-4 animate-pulse" />
                  Running {currentScenario.label}…
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Run · {currentScenario.label}
                </>
              )}
            </button>

            {result && (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => exportRun(result.runId, "json")}
                  className="inline-flex items-center gap-1.5 border border-border/50 bg-muted/10 hover:bg-muted/20 px-3 py-2 text-xs font-mono text-muted-foreground transition-colors rounded"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  Export JSON
                </button>
                <button
                  onClick={() => exportRun(result.runId, "csv")}
                  className="inline-flex items-center gap-1.5 border border-border/50 bg-muted/10 hover:bg-muted/20 px-3 py-2 text-xs font-mono text-muted-foreground transition-colors rounded"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Export CSV
                </button>
                <span className="text-[10px] font-mono text-muted-foreground/50 hidden sm:block">
                  run-id: {result.runId}
                </span>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-mono text-red-400">
              {error}
            </div>
          )}

          {/* ── Live results ─────────────────────────────────────────────── */}
          <AnimatePresence>
            {result && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-4"
              >
                {/* Summary bar */}
                <div className="rounded border border-border/40 bg-muted/5 px-4 py-3">
                  <div className="flex items-center gap-3 flex-wrap mb-3">
                    <Terminal className="w-4 h-4 text-primary" />
                    <span className="text-xs font-mono font-bold text-foreground/80 uppercase tracking-widest">
                      Run complete — {result.scenario}
                    </span>
                    <span className="text-[10px] font-mono text-muted-foreground/50 ml-auto">
                      {result.runId}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="text-center rounded border border-emerald-500/20 bg-emerald-500/8 py-2">
                      <div className="text-lg font-mono font-bold text-emerald-400">{result.summary.verified}</div>
                      <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400/60">verified</div>
                    </div>
                    <div className="text-center rounded border border-amber-500/20 bg-amber-500/8 py-2">
                      <div className="text-lg font-mono font-bold text-amber-400">{result.summary.caveated}</div>
                      <div className="text-[10px] font-mono uppercase tracking-widest text-amber-400/60">caveated</div>
                    </div>
                    <div className="text-center rounded border border-red-500/20 bg-red-500/8 py-2">
                      <div className="text-lg font-mono font-bold text-red-400">{result.summary.rejected}</div>
                      <div className="text-[10px] font-mono uppercase tracking-widest text-red-400/60">rejected</div>
                    </div>
                  </div>
                </div>

                {/* Receipt stream */}
                <div className="space-y-1.5">
                  <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 flex items-center gap-2">
                    <Activity className="w-3 h-3" />
                    Frame receipts — {visibleCount} / {result.receipts.length}
                    {visibleCount < result.receipts.length && (
                      <span className="text-primary/60 animate-pulse">streaming…</span>
                    )}
                  </p>
                  <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
                    {result.receipts.slice(0, visibleCount).map((r, i) => (
                      <ReceiptRow key={`${r.node_id}-${r.seq}-${i}`} r={r} idx={i} />
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Run history ──────────────────────────────────────────────── */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-muted-foreground/60" />
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">
                Run history — last 20
              </p>
              <button
                onClick={loadHistory}
                disabled={histLoading}
                className="ml-auto text-[10px] font-mono text-muted-foreground/40 hover:text-muted-foreground/70 flex items-center gap-1 transition-colors"
              >
                <RotateCcw className={`w-3 h-3 ${histLoading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>

            {history.length === 0 && !histLoading && (
              <div className="rounded border border-border/30 bg-muted/5 px-4 py-6 text-center">
                <p className="text-xs font-mono text-muted-foreground/40">No runs yet — run a scenario above to populate history.</p>
              </div>
            )}

            {history.length > 0 && (
              <div className="rounded border border-border/40 overflow-hidden">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border/40 bg-muted/10">
                      <th className="text-left px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground/60 font-normal">Run</th>
                      <th className="text-left px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground/60 font-normal">Scenario</th>
                      <th className="text-center px-2 py-2 text-[10px] uppercase tracking-widest text-emerald-400/60 font-normal">✓</th>
                      <th className="text-center px-2 py-2 text-[10px] uppercase tracking-widest text-amber-400/60 font-normal">⚠</th>
                      <th className="text-center px-2 py-2 text-[10px] uppercase tracking-widest text-red-400/60 font-normal">✗</th>
                      <th className="text-left px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground/60 font-normal hidden md:table-cell">Started</th>
                      <th className="text-right px-3 py-2 text-[10px] uppercase tracking-widest text-muted-foreground/60 font-normal">Export</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((run, i) => {
                      const s = run.summary;
                      return (
                        <tr key={run.run_id} className={`border-b border-border/20 hover:bg-muted/10 transition-colors ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                          <td className="px-3 py-2 text-[10px] text-muted-foreground/60 max-w-[140px] truncate">{run.run_id}</td>
                          <td className="px-3 py-2">
                            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-widest ${
                              run.scenario === "clean"  ? "border-emerald-500/30 text-emerald-400" :
                              run.scenario === "drift"  ? "border-amber-500/30 text-amber-400" :
                                                          "border-red-500/30 text-red-400"
                            }`}>{run.scenario}</span>
                          </td>
                          <td className="px-2 py-2 text-center text-emerald-400">{s?.verified ?? "—"}</td>
                          <td className="px-2 py-2 text-center text-amber-400">{s?.caveated ?? "—"}</td>
                          <td className="px-2 py-2 text-center text-red-400">{s?.rejected ?? "—"}</td>
                          <td className="px-3 py-2 text-muted-foreground/50 hidden md:table-cell">
                            {new Date(run.started_at).toLocaleString()}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => exportRun(run.run_id, "json")}
                                title="Download JSON"
                                className="text-muted-foreground/40 hover:text-primary transition-colors"
                              >
                                <FileJson className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => exportRun(run.run_id, "csv")}
                                title="Download CSV"
                                className="text-muted-foreground/40 hover:text-primary transition-colors"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ── Wire-up note ─────────────────────────────────────────────── */}
          <div className="rounded border border-border/30 bg-muted/5 px-4 py-4 space-y-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-primary/70" />
              <p className="text-xs font-mono font-bold text-foreground/70 uppercase tracking-widest">
                Wiring real Pis
              </p>
            </div>
            <p className="text-xs text-muted-foreground/70 leading-relaxed">
              When your Pis are ready, each agent POSTs to{" "}
              <code className="font-mono text-xs bg-muted/60 px-1 rounded text-primary/80">
                POST /api/verigate/testbed/run
              </code>{" "}
              with <code className="font-mono text-xs bg-muted/60 px-1 rounded">scenario: "clean"</code>.
              The existing Pi telemetry install script (
              <Link href="/pi-telemetry" className="text-primary/70 hover:text-primary underline underline-offset-2">
                /pi-telemetry
              </Link>
              ) provisions each node with its ingest credentials. Replace the simulated
              payload generator with your sensor reads and the CRTA chain becomes live
              attestation with no other changes.
            </p>
            <div className="grid md:grid-cols-2 gap-2 text-[10px] font-mono text-muted-foreground/60">
              {[
                { step: "1", text: "Flash Raspberry Pi OS Lite on both Pis" },
                { step: "2", text: "Run the Pi Telemetry install script from /pi-telemetry" },
                { step: "3", text: "Set VERIGATE_NODE_ID=pi-alpha on Pi #1, pi-beta on Pi #2" },
                { step: "4", text: "Point sensor reads at the ingest endpoint — receipts appear here live" },
              ].map(s => (
                <div key={s.step} className="flex items-start gap-2 rounded border border-border/20 px-2 py-1.5">
                  <span className="text-primary/50 font-bold">{s.step}.</span>
                  <span>{s.text}</span>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
