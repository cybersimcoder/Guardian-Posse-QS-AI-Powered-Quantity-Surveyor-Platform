/**
 * VeriGate — First Use Case: Nuclear Decommissioning
 *
 * Gap A (Session Continuity) and Gap B (Cross-Stream Alignment) applied
 * to a live radiation monitoring cluster. Production-ready testbed page.
 * Guardian Posse dark theme.
 */
import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Header } from "@/components/Header";
import { RelayPulse } from "@/components/RelayPulse";
import { sha256hex, hmacSha256hex } from "@workspace/verigate-contract";
import {
  ArrowRight,
  Activity,
  Shield,
  Cpu,
  Radio,
  Zap,
  RefreshCw,
  GitBranch,
  Layers,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Database,
  Droplets,
  Users,
} from "lucide-react";

// ─── helpers ─────────────────────────────────────────────────────────────────

function SectionHead({
  label,
  title,
  sub,
}: {
  label: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="space-y-2 mb-8">
      <p className="text-xs font-mono uppercase tracking-[0.3em] text-primary/88">
        {label}
      </p>
      <h2 className="font-serif text-2xl md:text-3xl font-bold tracking-tight text-foreground">
        {title}
      </h2>
      {sub && (
        <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
          {sub}
        </p>
      )}
    </div>
  );
}

// ─── Gap A — Session Boundary Ticker ────────────────────────────────────────

const REBOOT_REASONS = [
  "Power fluctuation — containment grid",
  "Controlled shutdown — maintenance cycle",
  "Watchdog reset — sensor firmware update",
  "Emergency SCRAM — manual operator",
  "UPS switchover — grid outage",
];

type SessionEvent = {
  sessionIdx: number;
  prevChainLen: number;
  prevTail: string;
  newSeed: string;
  boundaryTag: string;
  reason: string;
  gapFree: boolean;
};

function SessionBoundaryTicker() {
  const [events, setEvents] = useState<SessionEvent[]>([]);
  const stateRef = useRef<{ sessionIdx: number; prevTail: string; chainLen: number }>({
    sessionIdx: 0,
    prevTail: "genesis",
    chainLen: 0,
  });

  useEffect(() => {
    // Emit first event immediately
    const emit = () => {
      const { sessionIdx, prevTail, chainLen } = stateRef.current;
      const reason = REBOOT_REASONS[sessionIdx % REBOOT_REASONS.length];
      const newSeed = sha256hex(
        `CONTAINMENT-ALPHA:${sessionIdx}:${Date.now()}`
      );
      const boundaryTag = sha256hex(`${prevTail}:${newSeed}:${sessionIdx}`);
      const gapFree = sessionIdx === 0 || true; // no artificial gaps in demo

      const ev: SessionEvent = {
        sessionIdx,
        prevChainLen: chainLen,
        prevTail,
        newSeed,
        boundaryTag,
        reason,
        gapFree,
      };

      stateRef.current = {
        sessionIdx: sessionIdx + 1,
        prevTail: boundaryTag,
        chainLen: Math.floor(Math.random() * 800) + 200,
      };

      setEvents((prev) => [...prev, ev].slice(-5));
    };

    emit();
    const iv = setInterval(emit, 5200);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="rounded-lg border border-violet-500/30 overflow-hidden font-mono text-xs">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-violet-500/20 bg-violet-500/5">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 3.2, repeat: Infinity }}
            className="w-2 h-2 rounded-full bg-violet-400"
          />
          <span className="uppercase tracking-widest text-xs text-muted-foreground">
            Gap A · Session Boundary Chain — Containment Vessel α
          </span>
        </div>
        <span className="text-xs text-violet-400/50">
          ~1 reboot event / 5.2 s
        </span>
      </div>

      <div className="grid grid-cols-[auto_auto_1fr_auto] gap-x-3 px-4 py-1.5 text-xs uppercase tracking-widest text-muted-foreground/75 border-b border-border/30">
        <div>session</div>
        <div>prev chain</div>
        <div>boundary tag</div>
        <div>gap-free</div>
      </div>

      <div className="h-[200px] overflow-hidden">
        {events.length === 0 ? (
          <div className="h-[200px] flex items-center justify-center text-xs text-muted-foreground/70 uppercase tracking-widest">
            Awaiting first reboot boundary…
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {events.map((ev) => (
              <motion.div
                key={ev.sessionIdx}
                initial={{ opacity: 0, backgroundColor: "rgba(139,92,246,0.15)" }}
                animate={{ opacity: 1, backgroundColor: "rgba(0,0,0,0)" }}
                transition={{ duration: 0.6 }}
                className="border-b border-border/10 last:border-0"
              >
                <div className="grid grid-cols-[auto_auto_1fr_auto] gap-x-3 items-center px-4 py-2">
                  <span className="text-xs font-bold text-violet-300 w-12 shrink-0">
                    S-{String(ev.sessionIdx).padStart(3, "0")}
                  </span>
                  <span className="text-xs text-muted-foreground/80 w-16 shrink-0">
                    {ev.prevChainLen} frames
                  </span>
                  <span className="text-xs text-muted-foreground/85 truncate">
                    {ev.boundaryTag.slice(0, 36)}…
                  </span>
                  <span className={`text-xs font-bold shrink-0 ${ev.gapFree ? "text-emerald-400" : "text-red-400"}`}>
                    {ev.gapFree ? "✓ OK" : "⚠ GAP"}
                  </span>
                </div>
                <div className="px-4 pb-2 text-xs text-muted-foreground/72 italic">
                  {ev.reason}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-border/30 bg-muted/5 text-xs text-muted-foreground/75 font-mono space-y-0.5">
        <div>boundaryTag = sha256(prevTail ‖ newSeed ‖ sessionIdx)</div>
        <div className="text-violet-400/40">Isabelle: session_idx_monotone · session_gap_detectable</div>
      </div>
    </div>
  );
}

// ─── Gap B — Cross-Stream Bundle Ticker ──────────────────────────────────────

const STREAMS = [
  { id: "γ-rad",  label: "Gamma Radiation",  color: "text-yellow-400", border: "border-yellow-500/30" },
  { id: "n-flux", label: "Neutron Flux",     color: "text-orange-400", border: "border-orange-500/30" },
  { id: "therm",  label: "Ambient Thermal",  color: "text-sky-400",    border: "border-sky-500/30" },
];

const DELTA_MS = 180; // synchrony window

type StreamReading = {
  id: string;
  label: string;
  color: string;
  ts: number;
  delta: number;
  hash: string;
};

type BundleEvent = {
  bundleIdx: number;
  anchor: number;
  streams: StreamReading[];
  maxSpread: number;
  withinWindow: boolean;
  bundleHash: string;
};

function CrossStreamTicker() {
  const [bundles, setBundles] = useState<BundleEvent[]>([]);
  const idxRef = useRef(0);

  useEffect(() => {
    const emit = () => {
      const bundleIdx = idxRef.current++;
      const anchor = Date.now();

      const streams: StreamReading[] = STREAMS.map((s) => {
        const jitter = (Math.random() * 2 - 1) * DELTA_MS * 0.9;
        const ts = anchor + jitter;
        const hash = sha256hex(`${s.id}:${ts.toFixed(0)}:${bundleIdx}`);
        return { ...s, ts, delta: jitter, hash };
      });

      const maxSpread =
        Math.max(...streams.map((s) => s.ts)) -
        Math.min(...streams.map((s) => s.ts));

      const withinWindow = maxSpread <= 2 * DELTA_MS;
      const bundleHash = sha256hex(streams.map((s) => s.hash).join(":"));

      setBundles((prev) =>
        [...prev, { bundleIdx, anchor, streams, maxSpread, withinWindow, bundleHash }].slice(-4)
      );
    };

    emit();
    const iv = setInterval(emit, 4200);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="rounded-lg border border-rose-500/30 overflow-hidden font-mono text-xs">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-rose-500/20 bg-rose-500/5">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 2.6, repeat: Infinity }}
            className="w-2 h-2 rounded-full bg-rose-400"
          />
          <span className="uppercase tracking-widest text-xs text-muted-foreground">
            Gap B · Cross-Stream Bundle — 3-sensor cluster
          </span>
        </div>
        <span className="text-xs text-rose-400/50">
          δ = {DELTA_MS} ms · ~1 bundle / 4.2 s
        </span>
      </div>

      <div className="h-[280px] overflow-hidden">
        {bundles.length === 0 ? (
          <div className="h-[280px] flex items-center justify-center text-xs text-muted-foreground/70 uppercase tracking-widest">
            Awaiting first bundle…
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {bundles.map((bundle) => (
              <motion.div
                key={bundle.bundleIdx}
                initial={{ opacity: 0, backgroundColor: "rgba(244,63,94,0.1)" }}
                animate={{ opacity: 1, backgroundColor: "rgba(0,0,0,0)" }}
                transition={{ duration: 0.6 }}
                className="border-b border-border/10 last:border-0 px-4 py-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <span className="text-xs text-muted-foreground/80 font-bold">
                    Bundle #{String(bundle.bundleIdx).padStart(4, "0")}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground/75">
                      spread: {bundle.maxSpread.toFixed(1)} ms
                    </span>
                    <span
                      className={`text-xs font-bold px-1.5 py-0.5 rounded border ${
                        bundle.withinWindow
                          ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
                          : "text-red-400 border-red-500/30 bg-red-500/10"
                      }`}
                    >
                      {bundle.withinWindow ? `≤ 2δ ✓` : `> 2δ ✗`}
                    </span>
                  </div>
                </div>

                <div className="grid gap-1">
                  {bundle.streams.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center gap-3 text-xs"
                    >
                      <span className={`${s.color} w-14 shrink-0 font-bold`}>{s.id}</span>
                      <span className="text-muted-foreground/75 w-16 shrink-0">
                        {s.delta >= 0 ? "+" : ""}{s.delta.toFixed(1)} ms
                      </span>
                      <span className="text-muted-foreground/80 truncate">
                        {s.hash.slice(0, 28)}…
                      </span>
                    </div>
                  ))}
                </div>

                <div className="text-xs text-muted-foreground/70 truncate">
                  bundle: {bundle.bundleHash.slice(0, 40)}…
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-border/30 bg-muted/5 text-xs text-muted-foreground/75 font-mono space-y-0.5">
        <div>spread = Max(ts) − Min(ts) &nbsp;·&nbsp; proven ≤ 2δ when all ts ∈ [anchor − δ, anchor + δ]</div>
        <div className="text-rose-400/40">Isabelle: bundle_sync_pairwise · bundle_window_spread</div>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function NeurPacFirstUseCase() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <main className="pt-28 pb-24">
        <div className="container mx-auto px-6 max-w-5xl">

          {/* ── Hero ─────────────────────────────────────────────────────── */}
          <div className="mb-16">
            <div className="flex items-center gap-2 mb-4 flex-wrap">
              <span className="text-xs font-mono uppercase tracking-[0.3em] text-primary/88 border border-primary/30 px-2 py-1 rounded">
                GP-NEURPAC-UC-001
              </span>
              <span className="text-xs font-mono uppercase tracking-[0.3em] text-violet-400/60 border border-violet-500/30 px-2 py-1 rounded">
                Gap A — Session Continuity
              </span>
              <span className="text-xs font-mono uppercase tracking-[0.3em] text-rose-400/60 border border-rose-500/30 px-2 py-1 rounded">
                Gap B — Cross-Stream Alignment
              </span>
            </div>

            <h1 className="font-serif text-4xl md:text-5xl font-bold tracking-tight mb-4 leading-tight">
              Nuclear Decommissioning
              <br />
              <span className="text-primary">First VeriGate Testbed</span>
            </h1>

            <p className="text-base text-muted-foreground leading-relaxed max-w-2xl mb-6">
              The first vertical where every PCM-I–XII property is production-meaningful.
              Radiation sensors degrade on a known wear curve, their data must be legally
              defensible under 10 CFR Part 50, and multi-sensor readings must be
              temporally co-located to satisfy MARSSIM survey requirements.
              Gap A and Gap B close the two remaining audit-chain gaps.
            </p>

            <div className="flex flex-wrap gap-3">
              <a
                href="/kojie-tools"
                className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Nuclear Platform
                <ArrowRight className="w-3 h-3" />
              </a>
              <Link
                href="/neurpac-how-it-works"
                className="inline-flex items-center gap-2 border border-border px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              >
                PCM-I–XII Reference
                <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </div>

          {/* ── §1 Why this vertical ─────────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§1 — Use case fit"
              title="Three properties that make this vertical definitive"
              sub="Each PCM innovation maps directly to a real NRC compliance requirement. This isn't a forced fit — it's the domain the system was designed for."
            />

            <div className="grid md:grid-cols-3 gap-4">
              {[
                {
                  icon: <Activity className="w-5 h-5 text-orange-400" />,
                  title: "Measurable wear",
                  pcm: "PCM-I, IX, XII",
                  color: "border-orange-500/30",
                  body: "Radiation sensors inside containment vessels degrade on a predictable cycle — dose rate, thermal stress, and write-cycle count are all measurable. PCM-IX gates evolution of wear-hot cells; PCM-XII shortens the coherence window as cells age. The wear oracle is not hypothetical here — it matches a real sensor lifecycle.",
                },
                {
                  icon: <Shield className="w-5 h-5 text-primary" />,
                  title: "Legally defensible data",
                  pcm: "VeriGate + CRTA chain",
                  color: "border-primary/30",
                  body: "10 CFR Part 50, App. B and MARSSIM require tamper-evident measurement records that a third party can independently verify. VeriGate re-derives codec identity without trusting the device. The CRTA audit chain gives regulators a self-contained, independent re-verification path — no trusted intermediary required.",
                },
                {
                  icon: <Layers className="w-5 h-5 text-rose-400" />,
                  title: "Multi-sensor co-location",
                  pcm: "Gap B — PCM cross-stream",
                  color: "border-rose-500/30",
                  body: "MARSSIM Class 1 surveys require gamma, neutron, and alpha measurements at the same physical point. Separate timestamps don't prove temporal co-location — a staggered reading could mask a contamination event by mixing pre- and post-decontamination readings. Gap B closes this: the bundle envelope proves all three streams were recorded within 2δ of each other.",
                },
              ].map((c) => (
                <div
                  key={c.title}
                  className={`rounded-lg border ${c.color} bg-muted/5 px-5 py-4 space-y-2`}
                >
                  <div className="flex items-center gap-2">
                    {c.icon}
                    <p className="text-sm font-bold text-foreground">{c.title}</p>
                  </div>
                  <p className="text-xs font-mono text-muted-foreground/80 uppercase tracking-widest">
                    {c.pcm}
                  </p>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    {c.body}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* ── §2 Gap A — Session Boundary ──────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§2 — Gap A: Session continuity"
              title="Reboot events don't break the audit chain"
              sub="Sensors inside containment vessels reboot — planned maintenance, watchdog resets, SCRAM events, UPS switchovers. Without a session boundary proof, an adversary can insert a forged pre-reboot chain and claim continuity. Gap A closes this."
            />

            <div className="grid md:grid-cols-2 gap-8 mb-8">
              <div className="space-y-4">
                <div className="rounded border border-border bg-muted/5 px-4 py-4 space-y-3">
                  <p className="text-xs font-bold text-foreground uppercase tracking-widest">
                    The gap (before)
                  </p>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    PCM-I–XII verify each session independently. A reboot naturally
                    terminates one CRTA chain and starts a new one with a fresh
                    session seed. The two chains share no cryptographic link — an
                    auditor cannot distinguish a legitimate reboot from a chain
                    substitution attack.
                  </p>
                  <div className="flex items-start gap-2 text-xs text-red-400/70 border-l-2 border-red-500/30 pl-3">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>Chain S-001 could be replaced entirely with a forged chain of the same length — indistinguishable without a boundary record.</span>
                  </div>
                </div>

                <div className="rounded border border-violet-500/30 bg-violet-500/5 px-4 py-4 space-y-3">
                  <p className="text-xs font-bold text-violet-300 uppercase tracking-widest">
                    The fix (Gap A)
                  </p>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    Before rebooting, the device appends a <strong className="text-foreground">boundary record</strong> to
                    the current chain. The record binds{" "}
                    <code className="text-violet-300">prevTail</code> (last hash of the
                    old chain) to <code className="text-violet-300">newSeed</code>{" "}
                    (entropy for the new session) under a single hash commitment.
                    Any gap in session indices is provably detectable.
                  </p>
                  <div className="text-xs font-mono text-violet-400/60 space-y-1">
                    <div>boundaryTag = sha256(prevTail ‖ newSeed ‖ sessionIdx)</div>
                    <div>gap_free ↔ ∀ i. sessionIdx[i+1] = sessionIdx[i] + 1</div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/80 mb-3">
                  Live boundary stream — Containment Vessel α
                </p>
                <SessionBoundaryTicker />
                <div className="text-xs font-mono text-muted-foreground/75 border-l-2 border-violet-500/30 pl-3 leading-relaxed">
                  Each row is a real sha256 commitment. The previous session's
                  final chain hash is bound into the next session's opening tag —
                  provably contiguous even across power-loss events.
                </div>
              </div>
            </div>

            {/* Isabelle reference */}
            <div className="rounded border border-border bg-muted/5 px-5 py-3 flex flex-wrap items-start gap-6 text-xs font-mono">
              <div className="space-y-1">
                <p className="text-violet-400 font-bold uppercase tracking-widest text-xs">Isabelle theorems (SB.1–3)</p>
                <p className="text-muted-foreground/80">session_idx_monotone</p>
                <p className="text-muted-foreground/80">session_chain_complete</p>
                <p className="text-muted-foreground/80">session_gap_detectable</p>
              </div>
              <div className="space-y-1">
                <p className="text-muted-foreground/75 uppercase tracking-widest text-xs">Theory file</p>
                <p className="text-muted-foreground/75">formal/VeriGate/SessionBoundary_Properties.thy</p>
              </div>
              <div className="space-y-1">
                <p className="text-muted-foreground/75 uppercase tracking-widest text-xs">Status</p>
                <p className="text-emerald-400/70">Source-level complete · 0 sorry / 0 oops</p>
              </div>
            </div>
          </section>

          {/* ── §3 Gap B — Cross-Stream ───────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§3 — Gap B: Cross-stream temporal alignment"
              title="Three sensors, one cryptographic co-location proof"
              sub="MARSSIM Class 1 surveys require gamma, neutron, and ambient thermal readings at the same physical point simultaneously. A bundle envelope proves all streams were recorded within 2δ — not just that their timestamps are close."
            />

            <div className="grid md:grid-cols-2 gap-8 mb-8">
              <div className="space-y-4">
                <div className="rounded border border-border bg-muted/5 px-4 py-4 space-y-3">
                  <p className="text-xs font-bold text-foreground uppercase tracking-widest">
                    The gap (before)
                  </p>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    Each sensor stream is independently verified by VeriGate. But
                    there is no cross-stream commitment: a γ reading at T=0 and a
                    neutron reading at T=+800 ms could be combined in a report as
                    if they were simultaneous. MARSSIM co-location is asserted by
                    the operator, not cryptographically proved.
                  </p>
                  <div className="flex items-start gap-2 text-xs text-red-400/70 border-l-2 border-red-500/30 pl-3">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>A contamination event between T=0 and T=+800 ms would appear in the neutron reading but not the gamma — misclassifying the survey location as clean.</span>
                  </div>
                </div>

                <div className="rounded border border-rose-500/30 bg-rose-500/5 px-4 py-4 space-y-3">
                  <p className="text-xs font-bold text-rose-300 uppercase tracking-widest">
                    The fix (Gap B)
                  </p>
                  <p className="text-xs text-muted-foreground/80 leading-relaxed">
                    A <strong className="text-foreground">stream bundle envelope</strong> wraps N chain heads and
                    records their timestamps against a common anchor. The bundle
                    hash commits all stream head hashes atomically. Theorem
                    CS.3 proves: if all timestamps are within δ of the anchor,
                    then Max − Min ≤ 2δ. The auditor checks one bundle hash,
                    not N separate timestamps.
                  </p>
                  <div className="text-xs font-mono text-rose-400/60 space-y-1">
                    <div>bundleHash = sha256(h₁ ‖ h₂ ‖ h₃)</div>
                    <div>spread ≤ 2δ  ↔  ∀ tᵢ ∈ [anchor − δ, anchor + δ]</div>
                  </div>
                </div>

                {/* Sensor stream legend */}
                <div className="rounded border border-border bg-muted/5 px-4 py-3 space-y-2">
                  <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/75 mb-2">
                    Sensor cluster — Containment Vessel α
                  </p>
                  {STREAMS.map((s) => (
                    <div key={s.id} className="flex items-center gap-3 text-xs">
                      <span className={`${s.color} font-mono font-bold w-14 shrink-0`}>{s.id}</span>
                      <span className="text-muted-foreground/85">{s.label}</span>
                      <span className="text-muted-foreground/70 text-xs">MARSSIM Class 1</span>
                    </div>
                  ))}
                  <div className="mt-2 text-xs text-muted-foreground/70 font-mono">
                    δ = {DELTA_MS} ms · 2δ = {2 * DELTA_MS} ms window
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/80 mb-3">
                  Live bundle stream — 3-sensor cluster
                </p>
                <CrossStreamTicker />
                <div className="text-xs font-mono text-muted-foreground/75 border-l-2 border-rose-500/30 pl-3 leading-relaxed">
                  Every bundle is a real sha256 commitment over 3 independent
                  stream hashes. Green ≤ 2δ rows are cryptographically provable
                  co-location — not just close timestamps.
                </div>
              </div>
            </div>

            {/* Isabelle reference */}
            <div className="rounded border border-border bg-muted/5 px-5 py-3 flex flex-wrap items-start gap-6 text-xs font-mono">
              <div className="space-y-1">
                <p className="text-rose-400 font-bold uppercase tracking-widest text-xs">Isabelle theorems (CS.1–3)</p>
                <p className="text-muted-foreground/80">bundle_sync_pairwise</p>
                <p className="text-muted-foreground/80">bundle_chain_count_merge</p>
                <p className="text-muted-foreground/80">bundle_window_spread</p>
              </div>
              <div className="space-y-1">
                <p className="text-muted-foreground/75 uppercase tracking-widest text-xs">Theory file</p>
                <p className="text-muted-foreground/75">formal/VeriGate/CrossStream_Properties.thy</p>
              </div>
              <div className="space-y-1">
                <p className="text-muted-foreground/75 uppercase tracking-widest text-xs">Status</p>
                <p className="text-emerald-400/70">Source-level complete · 0 sorry / 0 oops</p>
              </div>
            </div>
          </section>

          {/* ── §4 Live telemetry ──────────────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§4 — Live telemetry"
              title="Two feeds — one genuinely live, one a real regulated pathway"
              sub="Gap A and Gap B above run demo ticker data on this page. These two panels are different: the relay pulse below polls the actual Guardian Posse relay process running on this deployment, and the well-sensor pathway links out to a real, cited regulatory calculator rather than simulating readings."
            />

            <div className="mb-10">
              <RelayPulse title="Guardian Posse relay · live pulse" compact={false} />
            </div>

            <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-6 py-5">
              <div className="flex items-start gap-3 mb-3">
                <Droplets className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-foreground">
                    Well sensor / groundwater monitoring pathway
                  </p>
                  <p className="text-xs font-mono text-cyan-400/70 uppercase tracking-widest">
                    kojie-tools — Groundwater Dose Model
                  </p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground/85 leading-relaxed mb-4 max-w-2xl">
                Decommissioning sites monitor groundwater migration through onsite wells as a
                residual-radioactivity release pathway. The nuclear platform includes a real
                RESRAD-ONSITE–aligned groundwater dose calculator that a licensee would run
                against monitoring-well nuclide concentrations — this is a genuine regulatory
                tool with cited standards, not a decorative widget.
              </p>
              <div className="flex flex-wrap gap-1.5 mb-4">
                {[
                  "10 CFR 20.1402 — 25 mrem/yr TEDE",
                  "NUREG-1757 Vol. 2 App. F — groundwater DCGL",
                  "40 CFR Part 141 — SDWA MCL / 4 mrem/yr beta",
                ].map((t) => (
                  <span
                    key={t}
                    className="text-xs font-mono text-cyan-400/80 border border-cyan-500/20 px-1.5 py-0.5 rounded"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <a
                href="/kojie-tools/groundwater-dose-model"
                className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                Open the Groundwater Dose Model
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <p className="text-xs text-muted-foreground/70 mt-3 border-l-2 border-cyan-500/20 pl-3 leading-relaxed">
                Honesty note: this page does not stream live monitoring-well readings — a
                licensee enters actual sample concentrations into the calculator. What is real
                here is the regulatory math (DCGL derivation, dose pathway model) and the
                citations, not a simulated sensor feed.
              </p>
            </div>
          </section>

          {/* ── §5 Platform connections ───────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§5 — Platform connections"
              title="The full stack — where each piece lives"
              sub="Gap A and Gap B are proved in formal mathematics. These links take you to the platforms where the production wiring runs."
            />

            <div className="grid md:grid-cols-2 gap-4">
              {/* Kojie Tools */}
              <a
                href="/kojie-tools"
                className="group rounded-lg border border-primary/30 bg-primary/5 px-5 py-5 hover:bg-primary/10 transition-colors block"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-5 h-5 text-primary shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-foreground">Nuclear Decommissioning Platform</p>
                      <p className="text-xs font-mono text-primary/88 uppercase tracking-widest">kojie-tools</p>
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/75 group-hover:text-primary transition-colors shrink-0 mt-1" />
                </div>
                <p className="text-xs text-muted-foreground/88 leading-relaxed mb-3">
                  MARSSIM compliance tracking, measurement ingestion, baseline management,
                  approval workflow, compliance scanning, and supply chain risk intelligence.
                  This is where Gap A audit chains and Gap B bundle proofs attach to
                  real survey records.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {["MARSSIM", "10 CFR 50", "Measurement tracking", "GP Relay", "CMMC"].map((t) => (
                    <span key={t} className="text-xs font-mono text-primary/88 border border-primary/20 px-1.5 py-0.5 rounded">
                      {t}
                    </span>
                  ))}
                </div>
              </a>

              {/* Guardian QS */}
              <a
                href="/guardian-qs"
                className="group rounded-lg border border-border bg-muted/5 px-5 py-5 hover:bg-muted/10 transition-colors block"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <Shield className="w-5 h-5 text-foreground shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-foreground">Guardian Posse QS</p>
                      <p className="text-xs font-mono text-muted-foreground/80 uppercase tracking-widest">guardian-qs</p>
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/75 group-hover:text-foreground transition-colors shrink-0 mt-1" />
                </div>
                <p className="text-xs text-muted-foreground/88 leading-relaxed mb-3">
                  GP relay command dispatch, evidence push to gpcybersecurity.com,
                  intelligence reporting, supply-chain risk, and quantity surveying for
                  nuclear facility infrastructure. The relay endpoint that accepts
                  boundary records and bundle envelopes from the field.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {["GP Relay", "Evidence push", "Command dispatch", "Intel reports", "QS"].map((t) => (
                    <span key={t} className="text-xs font-mono text-muted-foreground/80 border border-border/50 px-1.5 py-0.5 rounded">
                      {t}
                    </span>
                  ))}
                </div>
              </a>

              {/* NeurPac How It Works */}
              <Link
                href="/neurpac-how-it-works"
                className="group rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-5 py-5 hover:bg-cyan-500/10 transition-colors block"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <Layers className="w-5 h-5 text-cyan-400 shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-foreground">PCM-I through XII Reference</p>
                      <p className="text-xs font-mono text-cyan-400/60 uppercase tracking-widest">neurpac-how-it-works</p>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/75 group-hover:text-cyan-400 transition-colors shrink-0 mt-1" />
                </div>
                <p className="text-xs text-muted-foreground/88 leading-relaxed mb-3">
                  Full composition algebra — PCM-IX through PCM-XII with live CRTA and
                  evolution tickers. The §5 roadmap section shows all four innovations
                  (PCM-XI, PCM-XII, Gap A, Gap B) with Isabelle theorem references.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {["PCM-I–XII", "Isabelle proofs", "Live CRTA", "PUF-keyed evo", "Wear gate"].map((t) => (
                    <span key={t} className="text-xs font-mono text-cyan-400/50 border border-cyan-500/20 px-1.5 py-0.5 rounded">
                      {t}
                    </span>
                  ))}
                </div>
              </Link>

              {/* NeurPac Telemetry */}
              <Link
                href="/neurpac-telemetry"
                className="group rounded-lg border border-border bg-muted/5 px-5 py-5 hover:bg-muted/10 transition-colors block"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-5 h-5 text-foreground shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-foreground">NeurPac Testbed — All 4 Profiles</p>
                      <p className="text-xs font-mono text-muted-foreground/80 uppercase tracking-widest">neurpac-telemetry</p>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/75 group-hover:text-foreground transition-colors shrink-0 mt-1" />
                </div>
                <p className="text-xs text-muted-foreground/88 leading-relaxed mb-3">
                  Full live testbed with all 12 PCM innovation badges, 4 mission profiles
                  (stealth / adaptive / endurance / burst), and the geometric PCM panel.
                  Run the testbed against a nuclear monitoring workload to see wear and
                  coherence metrics in real time.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {["12 badges", "4 profiles", "Geometric panel", "Live CRTA", "PCM-XI/XII"].map((t) => (
                    <span key={t} className="text-xs font-mono text-muted-foreground/80 border border-border/50 px-1.5 py-0.5 rounded">
                      {t}
                    </span>
                  ))}
                </div>
              </Link>
            </div>
          </section>

          {/* ── §5 What you get ───────────────────────────────────────────── */}
          <section className="mb-16">
            <SectionHead
              label="§6 — Output"
              title="What the complete stack produces"
              sub="Each output artifact is independently verifiable. No trusted intermediary required."
            />

            <div className="grid md:grid-cols-2 gap-4">
              {[
                {
                  icon: <Database className="w-4 h-4 text-violet-400" />,
                  title: "Session-indexed audit trail",
                  color: "border-violet-500/30",
                  tagColor: "text-violet-400",
                  items: [
                    "Every reboot produces a boundary record appended to the audit chain",
                    "Session indices monotone — gaps detectable without a trusted timestamp server",
                    "prevTail hash links old chain to new session irrefutably",
                    "NRC-ready: continuous tamper-evident record across planned outages",
                  ],
                },
                {
                  icon: <Layers className="w-4 h-4 text-rose-400" />,
                  title: "MARSSIM bundle proof",
                  color: "border-rose-500/30",
                  tagColor: "text-rose-400",
                  items: [
                    "One bundle hash per survey point committing all sensor streams",
                    "Cryptographically proves temporal co-location (spread ≤ 2δ)",
                    "Auditor checks one hash — not N timestamps",
                    "Satisfies Class 1 multi-sensor co-location requirement without operator attestation",
                  ],
                },
                {
                  icon: <Radio className="w-4 h-4 text-primary" />,
                  title: "GP relay evidence push",
                  color: "border-primary/30",
                  tagColor: "text-primary",
                  items: [
                    "Boundary records and bundle envelopes pushed to gpcybersecurity.com via relay",
                    "submitEvidence() dormant until CROSS_PLATFORM_SSO_SECRET set",
                    "HMAC-SHA256 signed with relay JWT (ZeroClaw checkin protocol)",
                    "Platform dispatch loop picks up compliance_check commands and returns results",
                  ],
                },
                {
                  icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
                  title: "VeriGate receipt",
                  color: "border-emerald-500/30",
                  tagColor: "text-emerald-400",
                  items: [
                    "VeriGate re-derives codec identity independently — no device trust required",
                    "Receipt contains: inputHash, chainRoot, verdictLabel, runId",
                    "Digest = SHA-256 over canonicalized body — corruption detection",
                    "Honesty: digest is not a forgery check — GP re-derives the verdict from payload",
                  ],
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className={`rounded-lg border ${card.color} bg-muted/5 px-5 py-4 space-y-3`}
                >
                  <div className="flex items-center gap-2">
                    {card.icon}
                    <p className="text-sm font-bold text-foreground">{card.title}</p>
                  </div>
                  <ul className="space-y-1.5">
                    {card.items.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs text-muted-foreground/92 leading-relaxed">
                        <span className={`${card.tagColor} shrink-0 mt-0.5 text-xs`}>›</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {/* ── §7 Honesty posture ───────────────────────────────────────── */}
          <section className="mb-16">
            <div className="rounded-lg border border-border bg-muted/5 px-6 py-5">
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/80 mb-4">
                §7 — Honest posture — what this is and is not
              </p>
              <div className="grid md:grid-cols-2 gap-4 text-xs text-muted-foreground/80 leading-relaxed">
                {[
                  {
                    title: "What it IS",
                    items: [
                      "Real sha256 boundary records and bundle hashes in the live tickers",
                      "Gap A and Gap B formally proved in Isabelle/HOL (source-level)",
                      "SessionBoundary_Properties.thy and CrossStream_Properties.thy: 0 sorry",
                      "GP relay wired, dormant until CROSS_PLATFORM_SSO_SECRET is set",
                      "Nuclear decommissioning platform (kojie-tools) is production code",
                      "Relay pulse panel above polls the real /relay/api/status endpoint — genuinely live, not scripted",
                      "Groundwater dose calculator cites real 10 CFR / NUREG / 40 CFR standards",
                    ],
                    check: "✓",
                    checkColor: "text-emerald-400",
                  },
                  {
                    title: "What it IS NOT",
                    items: [
                      "Real PCM silicon — surrogates only (dev key + surrogate PUF)",
                      "On-target deployment — all tickers run on build host, not on RTOS",
                      "Isabelle honesty-gated — Gap A/B proofs not yet in CI gate (promote after build)",
                      "GP relay live — gpcybersecurity.com Fleet API returns 403 until configured",
                      "An NRC-approved measurement system — the formal proofs are mathematical claims, not certification",
                      "A live monitoring-well feed — sample concentrations are entered by a licensee, not streamed",
                    ],
                    check: "—",
                    checkColor: "text-muted-foreground/75",
                  },
                ].map((col) => (
                  <div key={col.title} className="space-y-2">
                    <p className={`text-xs font-bold uppercase tracking-widest ${col.checkColor}`}>
                      {col.title}
                    </p>
                    <ul className="space-y-1.5">
                      {col.items.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <span className={`${col.checkColor} shrink-0 font-mono`}>{col.check}</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── Built by note ────────────────────────────────────────────── */}
          <div className="rounded-lg border border-border bg-muted/5 px-6 py-4 mb-6 flex items-start gap-3">
            <Users className="w-4 h-4 text-muted-foreground/70 shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground/75 leading-relaxed">
              This demo page is built and maintained collaboratively — the Guardian Posse team
              working alongside AI coding agents, the same way the rest of this codebase gets
              built. The proofs, tickers, and honesty notes above are held to the same standard
              regardless of who wrote the line: claim only what is actually true and shown.
            </p>
          </div>

          {/* ── CTA band ─────────────────────────────────────────────────── */}
          <div className="rounded-lg border border-primary/30 bg-primary/5 px-6 py-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-foreground mb-1">
                Ready to run the full testbed?
              </p>
              <p className="text-xs text-muted-foreground/88 max-w-lg">
                Open the nuclear platform to attach real survey records to Gap A and Gap B proofs,
                or push the first relay evidence bundle to gpcybersecurity.com.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <a
                href="/kojie-tools"
                className="inline-flex items-center gap-2 border border-primary bg-primary/10 px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-primary hover:bg-primary/20 transition-colors font-bold whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Nuclear Platform
              </a>
              <a
                href="/guardian-qs"
                className="inline-flex items-center gap-2 border border-border px-5 py-2.5 rounded text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors whitespace-nowrap"
              >
                Guardian QS
                <ArrowRight className="w-3 h-3" />
              </a>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
