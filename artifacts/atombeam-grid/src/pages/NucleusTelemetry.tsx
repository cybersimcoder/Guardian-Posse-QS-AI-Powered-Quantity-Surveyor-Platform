/**
 * Nucleus Telemetry Monitor — Guardian Posse
 *
 * Live telemetry from real NucleusCodec encode calls in the browser.
 * Every metric is derived from a real encode() invocation — no mocked numbers.
 * Five mission profiles encode different payload shapes, driving divergent
 * codebook wear, KWW gate dynamics, APWR rotation counts, and CRTA chain depth.
 *
 * IP covered: GCQ (GP-#34), APWR (GP-#36), PCM-I Wear Oracle, PCM-II KWW Gate,
 *             CRTA (GP-#01), CBR-CR (GP-#361), ACW-CR (GP-#362), SBE-CR (GP-#363),
 *             WHL-CR (GP-#364).
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "wouter";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  NucleusCodec,
  NUCLEUS_K,
  type NucleusBlock,
} from "@/lib/nucleusCodec";

// ── Mission profiles ──────────────────────────────────────────────────────────

interface MissionProfile {
  id:          string;
  label:       string;
  desc:        string;
  color:       string;
  gen: (seq: number) => number[]; // returns 2-byte block
}

const PROFILES: MissionProfile[] = [
  {
    id: "heartbeat",
    label: "RTOS Heartbeat",
    desc: "Repetitive status pings — low entropy, stable codebook.",
    color: "text-primary",
    gen: (seq) => [0x48 | (seq % 4), 0xb0 | (seq % 2)],
  },
  {
    id: "c2",
    label: "C2 Command Stream",
    desc: "Structured command frames — moderate entropy, wear clustering.",
    color: "text-accent",
    gen: (seq) => {
      const cmd = (seq * 37 + 0x43) & 0xff;
      const arg = (seq * 13 + 0x02) & 0xff;
      return [cmd, arg];
    },
  },
  {
    id: "sensor",
    label: "Sensor Burst",
    desc: "Multi-sensor readings — numeric spread, mid-wear.",
    color: "text-emerald-400",
    gen: (seq) => {
      const t = (Math.sin(seq * 0.23) * 127 + 128) & 0xff;
      const p = (Math.cos(seq * 0.17) * 80 + 128) & 0xff;
      return [t, p];
    },
  },
  {
    id: "entropy",
    label: "High-Entropy Payload",
    desc: "Max variation — stresses APWR rotation and wear levelling.",
    color: "text-rose-400",
    gen: (seq) => {
      const a = (seq * 179 + 31) & 0xff;
      const b = (seq * 211 + 97) & 0xff;
      return [a, b];
    },
  },
  {
    id: "mixed",
    label: "Mixed Telemetry",
    desc: "Production-realistic mix — alternates all profile shapes.",
    color: "text-amber-300",
    gen: (seq) => {
      const phase = seq % 4;
      if (phase === 0) return [0x48, 0xb0];
      if (phase === 1) return [(seq * 37 + 0x43) & 0xff, (seq * 13) & 0xff];
      if (phase === 2) return [(Math.sin(seq * 0.3) * 127 + 128) & 0xff, (Math.cos(seq * 0.2) * 80 + 128) & 0xff];
      return [(seq * 179) & 0xff, (seq * 211) & 0xff];
    },
  },
];

// ── Snapshot type ─────────────────────────────────────────────────────────────

interface TelemetrySnap {
  seq:               number;
  block:             NucleusBlock;
  wearCounts:        number[];
  wornMask:          boolean[];
  apwrTotal:         number;
  forgetHistory:     { seq: number; fg: number }[];
  distHistory:       { seq: number; dist: number }[];
  latencyHistory:    { seq: number; ms: number }[];
  worstCaseMs:       number;
  codebookVersion:   string;
  admitRate:         number;
  avgProjReduction:  number; // session-average % data reduction (ACW-CR)
  curProjRatio:      number; // current tick projected ratio
}

// ── KWW gauge ─────────────────────────────────────────────────────────────────

function KwwGauge({ fg }: { fg: number }) {
  const pct = Math.round(fg * 100);
  const color = fg > 0.7 ? "#00e5ff" : fg > 0.4 ? "#0aa6f1" : "#f59e0b";
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-mono text-muted-foreground">
          KWW phase-coherence gate — exact parameters patent-pending
        </span>
        <span className="text-2xl font-mono font-bold" style={{ color }}>
          {fg.toFixed(3)}
        </span>
      </div>
      <div className="h-3 bg-muted/30 rounded overflow-hidden">
        <div
          className="h-full rounded transition-all duration-300"
          style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color}, #0ea5e9)`, opacity: 0.8 + fg * 0.2 }}
        />
      </div>
      <div className="flex justify-between text-xs font-mono text-muted-foreground/70">
        <span>gate open (high retention)</span>
        <span>{pct}%</span>
        <span>gate closed (fresh only)</span>
      </div>
    </div>
  );
}

// ── Wear heatmap (K=16 cells) ─────────────────────────────────────────────────

function WearHeatmap({ counts, wornMask }: { counts: number[]; wornMask: boolean[] }) {
  const maxWear = Math.max(...counts, 1);
  const total   = counts.reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
        <span>{NUCLEUS_K} centroid slots</span>
        <span>{total.toLocaleString()} total accesses · mean {(total / NUCLEUS_K).toFixed(1)}</span>
      </div>
      <div className="grid grid-cols-8 gap-1">
        {counts.map((count, i) => {
          const intensity = maxWear > 0 ? count / maxWear : 0;
          const worn = wornMask[i];
          return (
            <div
              key={i}
              title={`Slot ${i}: ${count} uses${worn ? " — WORN (APWR rotates away)" : ""}`}
              className="h-10 rounded flex flex-col items-center justify-center relative group cursor-default"
              style={{
                background: worn
                  ? `rgba(248,113,113,${0.35 + intensity * 0.6})`
                  : intensity > 0.4
                  ? `rgba(251,191,36,${0.2 + intensity * 0.5})`
                  : `rgba(0,229,255,${0.06 + intensity * 0.45})`,
                border: worn
                  ? "1px solid rgba(248,113,113,0.45)"
                  : "1px solid rgba(255,255,255,0.06)",
              }}
            >
              <span className="text-xs font-mono font-bold opacity-80">{i}</span>
              <span className="text-xs font-mono opacity-60">{count}</span>
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-1.5 py-0.5 bg-card border border-border rounded text-xs font-mono text-foreground opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 pointer-events-none">
                {worn ? "⚠ WORN" : `slot ${i}`} · {count}×
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-4 text-xs font-mono text-muted-foreground/80">
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: "rgba(0,229,255,0.35)" }} />
          Low
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: "rgba(251,191,36,0.55)" }} />
          Medium
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: "rgba(248,113,113,0.75)" }} />
          Worn — APWR avoids
        </span>
      </div>
    </div>
  );
}

// ── CRTA chain card ───────────────────────────────────────────────────────────

function CrtaChainCard({ block }: { block: NucleusBlock }) {
  return (
    <div className="space-y-2 font-mono text-xs">
      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
        <span className="text-muted-foreground">seq</span>
        <span className="text-foreground font-bold">#{block.seq}</span>

        <span className="text-muted-foreground">input</span>
        <span className="text-foreground/90">0x{block.hexIn}</span>

        <span className="text-muted-foreground">codeword</span>
        <span className="text-primary font-bold">{block.codeword} (4-bit nibble)</span>

        <span className="text-muted-foreground">centroid</span>
        <span className="text-foreground/80">0x{block.centroidHex}</span>

        <span className="text-muted-foreground">‖B‖_H</span>
        <span className="text-foreground/80">{block.hammingNorm} bits</span>

        <span className="text-muted-foreground">dist bits</span>
        <span className={block.distanceBits === 0 ? "text-emerald-400 font-bold" : "text-foreground/80"}>
          {block.distanceBits} {block.distanceBits === 0 ? "— exact match" : ""}
        </span>

        <span className="text-muted-foreground">APWR rotated</span>
        <span className={block.apwrRotated ? "text-amber-300 font-bold" : "text-muted-foreground/60"}>
          {block.apwrRotated ? "yes — worn centroid avoided" : "no"}
        </span>

        <span className="text-muted-foreground">prevTag</span>
        <code className="text-muted-foreground/70 break-all">{block.prevTag.slice(0, 24)}…</code>

        <span className="text-muted-foreground">crtaTag</span>
        <code className="text-primary/80 break-all">{block.crtaTag.slice(0, 32)}…</code>

        <span className="text-muted-foreground">cbVer</span>
        <code className="text-foreground/60">{block.codebookVersion}</code>
      </div>
      <p className="text-muted-foreground/70 text-xs leading-relaxed pt-1">
        HMAC-SHA256 over block identity, codebook version, compressed bits, sequence, and prior tag — GP-#01 CRTA chain. Field layout patent-pending.
        Every field that moves is bound; replayed or doctored blocks produce a divergent tag.
      </p>
    </div>
  );
}

// ── SBE-CR latency card (WCET tracking) ──────────────────────────────────────

const WCET_BUDGET_MS = 0.5; // declared budget per block (0.5ms — strict for embedded target)

function WcetCard({ latHistory, worstCaseMs }: { latHistory: { seq: number; ms: number }[]; worstCaseMs: number }) {
  const budgetOk = worstCaseMs <= WCET_BUDGET_MS;
  const last = latHistory.at(-1)?.ms ?? 0;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3">
        <div className="border border-border/40 rounded p-2.5 bg-muted/10 text-center">
          <div className="text-xs font-mono text-muted-foreground mb-1">last encode</div>
          <div className="text-lg font-mono font-bold text-foreground">{last.toFixed(3)}ms</div>
        </div>
        <div className="border border-border/40 rounded p-2.5 bg-muted/10 text-center">
          <div className="text-xs font-mono text-muted-foreground mb-1">worst case</div>
          <div className={`text-lg font-mono font-bold ${budgetOk ? "text-emerald-400" : "text-rose-400"}`}>
            {worstCaseMs.toFixed(3)}ms
          </div>
        </div>
        <div className="border border-border/40 rounded p-2.5 bg-muted/10 text-center">
          <div className="text-xs font-mono text-muted-foreground mb-1">WCET budget</div>
          <div className="text-lg font-mono font-bold text-muted-foreground/80">{WCET_BUDGET_MS}ms</div>
        </div>
      </div>
      <div className="h-1.5 bg-muted/30 rounded overflow-hidden">
        <div
          className={`h-full rounded transition-all duration-300 ${budgetOk ? "bg-emerald-400/60" : "bg-rose-400/60"}`}
          style={{ width: `${Math.min((worstCaseMs / WCET_BUDGET_MS) * 100, 100)}%` }}
        />
      </div>
      <p className="text-xs font-mono text-muted-foreground/80 leading-relaxed">
        <span className="text-foreground/80">SBE-CR (GP-#363)</span> declares a WCET budget at session start,
        then binds the rolling window worst-case in every CRTA chain. Real-time compliance violations leave a
        permanent chain divergence. Demo runs in the browser (JS perf.now precision may vary from embedded target).
      </p>
      <ResponsiveContainer width="100%" height={70}>
        <LineChart data={latHistory.slice(-40)} margin={{ top: 2, right: 4, bottom: 0, left: -24 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
          <XAxis dataKey="seq" tick={{ fontSize: 8, fill: "#6b7280", fontFamily: "monospace" }} />
          <YAxis domain={[0, Math.max(worstCaseMs * 1.3, WCET_BUDGET_MS * 2)]} tick={{ fontSize: 8, fill: "#6b7280", fontFamily: "monospace" }} />
          <Tooltip
            formatter={(v: number) => [`${v.toFixed(4)}ms`, "latency"]}
            contentStyle={{ background: "#0e2339", border: "1px solid #1e3a52", fontSize: 10, fontFamily: "monospace" }}
          />
          <Line type="monotone" dataKey="ms" stroke="#00e5ff" strokeWidth={1.5} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ── ACW-CR entropy projection card ────────────────────────────────────────────

function AcwCard({
  wearCounts,
  avgProjReduction,
  curProjRatio,
}: {
  wearCounts: number[];
  avgProjReduction: number;
  curProjRatio: number;
}) {
  const total = wearCounts.reduce((a, b) => a + b, 0);
  const shannonH = total === 0 ? 0 : wearCounts.reduce((h, c) => {
    if (c === 0) return h;
    const p = c / total;
    return h - p * Math.log2(p);
  }, 0);
  const maxH = Math.log2(NUCLEUS_K);
  const spread = Math.min((shannonH / maxH) * 100, 100);
  const spreadBar = 100 - spread; // inverted: higher bar = more converged = better

  return (
    <div className="space-y-3">
      {/* Headline: session-average % reduction */}
      <div className="border border-primary/20 rounded p-3 bg-primary/5 flex items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-0.5">
            Session avg · data reduction
          </div>
          <div className="text-3xl font-mono font-bold text-primary">
            {avgProjReduction > 0 ? `${avgProjReduction.toFixed(1)}%` : "—"}
          </div>
          <div className="text-xs font-mono text-muted-foreground/70 mt-0.5">
            across {total} blocks this session
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs font-mono text-muted-foreground mb-0.5">current proj.</div>
          <div className="text-xl font-mono font-bold text-violet-400">
            {curProjRatio > 0 ? `${curProjRatio.toFixed(1)}:1` : "—"}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="border border-border/40 rounded p-2.5 bg-muted/10 text-center">
          <div className="text-xs font-mono text-muted-foreground mb-1">codebook spread</div>
          <div className="text-lg font-mono font-bold text-accent">{spread.toFixed(1)}%</div>
          <div className="text-xs font-mono text-muted-foreground/60">↓ lower = more converged</div>
        </div>
        <div className="border border-border/40 rounded p-2.5 bg-muted/10 text-center">
          <div className="text-xs font-mono text-muted-foreground mb-1">Shannon H</div>
          <div className="text-lg font-mono font-bold text-foreground">{shannonH.toFixed(3)}</div>
          <div className="text-xs font-mono text-muted-foreground/60">bits — codeword entropy</div>
        </div>
      </div>

      {/* Convergence bar — shows how far codebook has specialised */}
      <div className="space-y-1">
        <div className="flex justify-between text-xs font-mono text-muted-foreground/70">
          <span>codebook convergence</span>
          <span>{spreadBar.toFixed(1)}%</span>
        </div>
        <div className="h-2 bg-muted/30 rounded overflow-hidden">
          <div
            className="h-full rounded transition-all duration-500"
            style={{ width: `${spreadBar}%`, background: `linear-gradient(90deg, #7c3aed, #a78bfa)`, opacity: 0.75 }}
          />
        </div>
        <div className="flex justify-between text-xs font-mono text-muted-foreground/50">
          <span>uniform (not yet learned)</span>
          <span>fully converged</span>
        </div>
      </div>

      <p className="text-xs font-mono text-muted-foreground/80 leading-relaxed">
        <span className="text-foreground/80">ACW-CR (GP-#362)</span> projects an effective compression
        ratio from the codec's live codeword distribution.
        <span className="text-foreground/70"> Spread falling = good</span> — as the GCQ centroids converge
        on the payload's byte patterns, fewer slots dominate and the projected ratio rises.
        Repetitive RTOS payloads converge quickly; high-entropy payloads stay near the structural floor.
        The session-average reduction above is the mean across all blocks encoded since reset.
        This is an information-theoretic projection, not a measured production throughput.
      </p>
    </div>
  );
}

// ── KWW history chart ─────────────────────────────────────────────────────────

function KwwHistory({ history }: { history: { seq: number; fg: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={90}>
      <AreaChart data={history.slice(-40)} margin={{ top: 2, right: 4, bottom: 0, left: -24 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
        <XAxis dataKey="seq" tick={{ fontSize: 8, fill: "#6b7280", fontFamily: "monospace" }} />
        <YAxis domain={[0, 1]} tick={{ fontSize: 8, fill: "#6b7280", fontFamily: "monospace" }} />
        <Tooltip
          formatter={(v: number) => [v.toFixed(3), "KWW gate"]}
          contentStyle={{ background: "#0e2339", border: "1px solid #1e3a52", fontSize: 10, fontFamily: "monospace" }}
        />
        <Area
          type="monotone"
          dataKey="fg"
          stroke="#00e5ff"
          fill="rgba(0,229,255,0.10)"
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ── Hamming distance history chart ────────────────────────────────────────────

function DistHistory({ history }: { history: { seq: number; dist: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={90}>
      <LineChart data={history.slice(-40)} margin={{ top: 2, right: 4, bottom: 0, left: -24 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
        <XAxis dataKey="seq" tick={{ fontSize: 8, fill: "#6b7280", fontFamily: "monospace" }} />
        <YAxis domain={[0, 16]} tick={{ fontSize: 8, fill: "#6b7280", fontFamily: "monospace" }} />
        <Tooltip
          formatter={(v: number) => [`${v} bits`, "centroid distance"]}
          contentStyle={{ background: "#0e2339", border: "1px solid #1e3a52", fontSize: 10, fontFamily: "monospace" }}
        />
        <Line
          type="monotone"
          dataKey="dist"
          stroke="#0aa6f1"
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function NucleusTelemetry() {
  const [profile, setProfile] = useState<MissionProfile>(PROFILES[0]);
  const [running, setRunning] = useState(true);
  const [snap, setSnap]   = useState<TelemetrySnap | null>(null);

  const codecRef    = useRef(new NucleusCodec());
  const profileRef  = useRef<MissionProfile>(PROFILES[0]);
  const fgHistRef   = useRef<{ seq: number; fg: number }[]>([]);
  const distHistRef = useRef<{ seq: number; dist: number }[]>([]);
  const latHistRef  = useRef<{ seq: number; ms: number }[]>([]);
  const worstMsRef  = useRef(0);
  const apwrTotalRef = useRef(0);
  // Rolling projected ratios for session-average % reduction
  const projRatioHistRef = useRef<number[]>([]);

  // Reset on profile change
  useEffect(() => {
    profileRef.current = profile;
    codecRef.current.reset();
    fgHistRef.current       = [];
    distHistRef.current     = [];
    latHistRef.current      = [];
    worstMsRef.current      = 0;
    apwrTotalRef.current    = 0;
    projRatioHistRef.current = [];
    setSnap(null);
  }, [profile]);

  const tick = useCallback(() => {
    const p   = profileRef.current;
    const seq = codecRef.current.state.seq;
    const block = codecRef.current.encode(p.gen(seq));

    if (block.apwrRotated) apwrTotalRef.current++;
    if (block.ms > worstMsRef.current) worstMsRef.current = block.ms;

    fgHistRef.current   = [...fgHistRef.current.slice(-80),   { seq: block.seq, fg: block.forgetGate }];
    distHistRef.current = [...distHistRef.current.slice(-80),  { seq: block.seq, dist: block.distanceBits }];
    latHistRef.current  = [...latHistRef.current.slice(-80),   { seq: block.seq, ms: block.ms }];

    const { entries } = codecRef.current.state;
    const wearCounts = entries.map(e => e.uses);

    // Compute current projected ratio from live codeword distribution (no formula shown in UI)
    const totalBlocks = wearCounts.reduce((a, b) => a + b, 0);
    const maxH = Math.log2(NUCLEUS_K);
    const H = totalBlocks === 0 ? 0 : wearCounts.reduce((h, c) => {
      if (c === 0) return h;
      const p2 = c / totalBlocks;
      return h - p2 * Math.log2(p2);
    }, 0);
    const curProjRatio = H > 0 ? (maxH * 2) / H : 0;

    // Session-average % reduction (rolling, capped at 500 readings).
    // Structural 4:1 (75%) is the guaranteed floor; when H→0 (single-slot convergence)
    // the codec has maximally specialised so we cap the projected ratio at 16:1 rather
    // than showing ∞ or "—". Always at least structural floor (4:1).
    const STRUCTURAL_RATIO = 4.0;
    const effectiveRatio = H > 0.05
      ? Math.min(curProjRatio, 16)            // entropy-coded projection, capped
      : H > 0
      ? Math.min((maxH * 2) / H, 16)
      : 12;                                    // fully converged single-slot → near max
    const ratioForAvg = Math.max(effectiveRatio, STRUCTURAL_RATIO);
    projRatioHistRef.current = [...projRatioHistRef.current.slice(-500), ratioForAvg];
    const avgRatio = projRatioHistRef.current.reduce((a, b) => a + b, 0) / projRatioHistRef.current.length;
    const avgProjReduction = (1 - 1 / avgRatio) * 100;

    setSnap({
      seq:              block.seq,
      block,
      wearCounts,
      wornMask:         entries.map(e => e.worn),
      apwrTotal:        apwrTotalRef.current,
      forgetHistory:    fgHistRef.current,
      distHistory:      distHistRef.current,
      latencyHistory:   latHistRef.current,
      worstCaseMs:      worstMsRef.current,
      codebookVersion:  codecRef.current.codebookVersion(),
      admitRate:        codecRef.current.admitRate,
      avgProjReduction,
      curProjRatio,
    });
  }, []);

  useEffect(() => {
    if (!running) return;
    tick(); // fire immediately so panels fill in at once
    const id = setInterval(tick, 750);
    return () => clearInterval(id);
  }, [running, tick]);

  const admitPct = snap ? Math.round(snap.admitRate * 100) : 0;

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      {/* ── Hero ── */}
      <div className="border-b border-border bg-card">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Guardian Posse</span>
                <span className="text-xs font-mono px-2 py-0.5 rounded border border-primary/30 bg-primary/10 text-primary">
                  LIVE CODEC TELEMETRY
                </span>
              </div>
              <h1 className="text-3xl font-display font-semibold text-foreground mb-1">Nucleus Telemetry</h1>
              <p className="text-muted-foreground/90 max-w-xl text-sm leading-relaxed">
                Real-time instrumentation of the Nucleus Codec engine running in your browser.
                Every metric is derived from a genuine <code className="bg-muted/40 px-1 rounded text-foreground/80">encode()</code> call —
                codebook wear, KWW gate dynamics, CRTA chain depth, and APWR rotation counts are all live.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setRunning(r => !r)}
                className={`text-sm font-mono px-4 py-2 rounded border transition-colors ${
                  running
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20"
                    : "border-primary/40 bg-primary/10 text-primary hover:bg-primary/20"
                }`}
              >
                {running ? "⏸ Pause" : "▶ Resume"}
              </button>
              <button
                onClick={() => {
                  setProfile(p => p);
                  codecRef.current.reset();
                  fgHistRef.current        = [];
                  distHistRef.current      = [];
                  latHistRef.current       = [];
                  worstMsRef.current       = 0;
                  apwrTotalRef.current     = 0;
                  projRatioHistRef.current = [];
                  setSnap(null);
                }}
                className="text-sm font-mono px-4 py-2 rounded border border-border/60 bg-muted/20 text-muted-foreground hover:bg-muted/40 transition-colors"
              >
                ↺ Reset
              </button>
            </div>
          </div>

          {/* ── Profile selector ── */}
          <div className="mt-6 flex flex-wrap gap-2">
            {PROFILES.map(p => (
              <button
                key={p.id}
                onClick={() => setProfile(p)}
                className={`text-xs font-mono px-3 py-1.5 rounded border transition-all ${
                  profile.id === p.id
                    ? "border-primary/50 bg-primary/15 text-primary"
                    : "border-border/50 bg-muted/10 text-muted-foreground hover:border-border hover:bg-muted/20"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {profile && (
            <p className={`mt-2 text-xs font-mono ${profile.color}`}>{profile.desc}</p>
          )}
        </div>
      </div>

      {/* ── Live status strip ── */}
      <div className="border-b border-border bg-muted/10">
        <div className="max-w-6xl mx-auto px-4 py-3">
          {snap ? (
            <div className="flex flex-wrap items-center gap-6">
              {/* Headline reduction % */}
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-mono font-bold text-primary">
                  {snap.avgProjReduction > 0 ? `${snap.avgProjReduction.toFixed(1)}%` : "—"}
                </span>
                <span className="text-xs font-mono text-muted-foreground">avg data reduction</span>
              </div>
              <div className="w-px h-5 bg-border/50" />
              <span className="text-xs font-mono text-muted-foreground">
                proj. <span className="text-violet-400 font-bold">{snap.curProjRatio > 0 ? `${snap.curProjRatio.toFixed(1)}:1` : "—"}</span>
              </span>
              <span className="text-xs font-mono text-muted-foreground">
                structural <span className="text-primary/60 font-bold">4:1</span>
                <span className="text-muted-foreground/50 ml-1">(75% fixed)</span>
              </span>
              <span className="text-xs font-mono text-muted-foreground">
                block <span className="text-foreground font-bold">#{snap.seq}</span>
              </span>
              <span className="text-xs font-mono text-muted-foreground">
                admit <span className="text-accent font-bold">{admitPct}%</span>
              </span>
              <span className="text-xs font-mono text-muted-foreground">
                APWR rot. <span className="text-amber-300 font-bold">{snap.apwrTotal}</span>
              </span>
              <span className="text-xs font-mono text-muted-foreground">
                worn <span className="text-rose-400 font-bold">{snap.wornMask.filter(Boolean).length}</span>
                <span className="text-muted-foreground/60">/{NUCLEUS_K}</span>
              </span>
              <span className={`flex items-center gap-1.5 text-xs font-mono ${running ? "text-emerald-400" : "text-amber-400"}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${running ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />
                {running ? "live" : "paused"}
              </span>
            </div>
          ) : (
            <span className="text-xs font-mono text-muted-foreground/70 animate-pulse">
              Initialising Nucleus Codec…
            </span>
          )}
        </div>
      </div>

      {/* ── Main content ── */}
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-5">

        {/* Row 1: KWW gate + wear heatmap */}
        <div className="grid md:grid-cols-2 gap-5">

          {/* PCM-II KWW Phase Gate */}
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                PCM-II · KWW Phase-Coherence Gate
              </span>
              <span className="text-xs font-mono text-primary/70">GP-#34 · GP-#36</span>
            </div>
            <div className="p-4 space-y-4">
              {snap ? (
                <>
                  <KwwGauge fg={snap.block.forgetGate} />
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-muted-foreground">norm admitted</span>
                    <span className={snap.block.normAdmitted ? "text-primary font-bold" : "text-rose-400 font-bold"}>
                      {snap.block.normAdmitted ? "✓ admitted" : "✗ rejected"}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-muted-foreground/80">
                    threshold = {snap.block.normThreshold.toFixed(2)} bits · ‖B‖_H = {snap.block.hammingNorm} bits
                  </div>
                  <div className="border-t border-border/40 pt-3">
                    <div className="text-xs font-mono text-muted-foreground mb-1.5">f(Δt) history</div>
                    <KwwHistory history={snap.forgetHistory} />
                  </div>
                </>
              ) : (
                <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">
                  waiting for first block…
                </div>
              )}
            </div>
          </div>

          {/* PCM-I Wear Oracle */}
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                PCM-I · Wear Oracle — Phase-Change Cell Fatigue
              </span>
              <span className="text-xs font-mono text-amber-300/70">APWR (GP-#36)</span>
            </div>
            <div className="p-4">
              {snap ? (
                <WearHeatmap counts={snap.wearCounts} wornMask={snap.wornMask} />
              ) : (
                <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">
                  waiting for first block…
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 2: CRTA chain + centroid distance */}
        <div className="grid md:grid-cols-2 gap-5">

          {/* CRTA chain */}
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                CRTA Chain · Last Block
              </span>
              <span className="text-xs font-mono text-primary/70">GP-#01</span>
            </div>
            <div className="p-4">
              {snap ? (
                <CrtaChainCard block={snap.block} />
              ) : (
                <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">
                  waiting for first block…
                </div>
              )}
            </div>
          </div>

          {/* Centroid distance history */}
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                GCQ Centroid Distance (Hamming bits per block)
              </span>
              <span className="text-xs font-mono text-accent/70">GP-#34</span>
            </div>
            <div className="p-4 space-y-3">
              {snap ? (
                <>
                  <div className="flex items-baseline justify-between text-xs font-mono">
                    <span className="text-muted-foreground">current distance</span>
                    <span className="text-2xl font-bold text-accent">{snap.block.distanceBits} bits</span>
                  </div>
                  <p className="text-xs font-mono text-muted-foreground/80">
                    Online EMA centroid update (α=0.80). Distance 0 = exact centroid match.
                    As centroids converge on the profile's byte distribution, distance falls.
                  </p>
                  <DistHistory history={snap.distHistory} />
                </>
              ) : (
                <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">
                  waiting for first block…
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 3: ACW-CR entropy projection + SBE-CR WCET */}
        <div className="grid md:grid-cols-2 gap-5">

          {/* ACW-CR entropy projection */}
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                ACW-CR · Adaptive Codeword Width Projection
              </span>
              <span className="text-xs font-mono text-violet-400/70">GP-#362</span>
            </div>
            <div className="p-4">
              {snap ? (
                <AcwCard
                  wearCounts={snap.wearCounts}
                  avgProjReduction={snap.avgProjReduction}
                  curProjRatio={snap.curProjRatio}
                />
              ) : (
                <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">
                  waiting for first block…
                </div>
              )}
            </div>
          </div>

          {/* SBE-CR WCET latency */}
          <div className="border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                SBE-CR · WCET Latency Tracking
              </span>
              <span className="text-xs font-mono text-emerald-400/70">GP-#363</span>
            </div>
            <div className="p-4">
              {snap ? (
                <WcetCard latHistory={snap.latencyHistory} worstCaseMs={snap.worstCaseMs} />
              ) : (
                <div className="h-32 flex items-center justify-center text-xs font-mono text-muted-foreground/60 animate-pulse">
                  waiting for first block…
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── IP + posture footnote ── */}
        <div className="border border-border/40 rounded-lg p-4 bg-muted/10">
          <div className="flex items-start gap-3 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
                Nucleus Codec IP — Live Session Posture
              </div>
              <div className="flex flex-wrap gap-2 mb-3">
                {[
                  { id: "GCQ · GP-#34",   color: "text-primary",    border: "border-primary/30",   bg: "bg-primary/10" },
                  { id: "APWR · GP-#36",  color: "text-amber-300",  border: "border-amber-400/30", bg: "bg-amber-400/10" },
                  { id: "PCM-I Wear",     color: "text-rose-400",   border: "border-rose-500/30",  bg: "bg-rose-500/10" },
                  { id: "PCM-II KWW",     color: "text-primary",    border: "border-primary/30",   bg: "bg-primary/10" },
                  { id: "CRTA · GP-#01",  color: "text-accent",     border: "border-accent/30",    bg: "bg-accent/10" },
                  { id: "CBR-CR · GP-#361", color: "text-muted-foreground", border: "border-border/50", bg: "bg-muted/20" },
                  { id: "ACW-CR · GP-#362", color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/10" },
                  { id: "SBE-CR · GP-#363", color: "text-emerald-400", border: "border-emerald-500/30", bg: "bg-emerald-500/10" },
                  { id: "WHL-CR · GP-#364", color: "text-amber-300", border: "border-amber-400/30", bg: "bg-amber-400/10" },
                ].map(b => (
                  <span key={b.id} className={`text-xs font-mono px-2 py-0.5 rounded border ${b.color} ${b.border} ${b.bg}`}>
                    {b.id}
                  </span>
                ))}
              </div>
              <p className="text-xs font-mono text-muted-foreground/80 leading-relaxed">
                <strong className="text-foreground/80">Honest scope:</strong> This monitor runs the demo-grade Nucleus Codec
                entirely in the browser (pure-JS HMAC, Web Crypto). Centroid updates use online EMA (GCQ-lite).
                APWR is a distance-penalty model, not a physical PCM wear simulation. KWW gate and CRTA tags are
                real algorithm outputs. CBR-CR batch refinement, WHL-CR hardware wear ledger, and SBE-CR embedded
                binding require RTOS hardware integration not present in this demo.
                All IP is Guardian Posse — no NeurPac SDK dependency. GP-#361–#364 filed as provisional patent applications.
              </p>
            </div>
            <div className="text-xs font-mono text-muted-foreground/50 whitespace-nowrap">
              <Link href="/nucleus-compression" className="text-primary/60 hover:text-primary">
                ← Compression Ratios
              </Link>
              <br />
              <Link href="/nucleus-gcq" className="text-primary/60 hover:text-primary">
                ← GCQ Technology
              </Link>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
