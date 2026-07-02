import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Cpu, BookMarked, Radio, RefreshCcw, CheckCircle2 } from 'lucide-react';

/**
 * Animated "Sub-1ms Path" showcase for the Technology section.
 *
 * Shows a single payload travelling the kojie.works / AtomBeam encode → wire →
 * decode pipeline: a 200-bit sourceblock is compacted to a 3–10-bit codeword,
 * transmitted statelessly, then restored bit-exact by reverse lookup — with a live
 * latency budget counter that lands under 1 ms.
 *
 * HONESTY: the per-stage millisecond figures are an ILLUSTRATIVE breakdown of
 * AtomBeam's DISCLOSED ~1 ms figure on low-end microcontrollers — not a measured
 * per-stage benchmark by this team. Labelled inline as such.
 */

const STAGES = [
  { id: 'capture', label: 'Capture', sub: '200-bit sourceblock', ms: 0.05, icon: Cpu },
  { id: 'encode', label: 'Codebook Lookup', sub: 'encode → codeword', ms: 0.3, icon: BookMarked },
  { id: 'wire', label: 'Stateless Wire', sub: '3–10-bit codeword', ms: 0.05, icon: Radio },
  { id: 'decode', label: 'Reverse Lookup', sub: 'decode codeword', ms: 0.25, icon: RefreshCcw },
  { id: 'restore', label: 'Bit-Exact Restore', sub: 'lossless output', ms: 0.05, icon: CheckCircle2 },
];

const TOTAL_MS = STAGES.reduce((s, st) => s + st.ms, 0); // 0.70 ms
const CYCLE_MS = 3200;

// Cumulative progress thresholds (0..1) for each stage boundary.
const THRESHOLDS = (() => {
  const out: number[] = [];
  let acc = 0;
  for (const st of STAGES) {
    acc += st.ms / TOTAL_MS;
    out.push(acc);
  }
  return out;
})();

function packetScale(p: number) {
  // Big sourceblock → shrink across encode → tiny codeword on the wire → grow on restore.
  if (p < THRESHOLDS[0]) return 1;
  if (p < THRESHOLDS[1]) {
    const t = (p - THRESHOLDS[0]) / (THRESHOLDS[1] - THRESHOLDS[0]);
    return 1 - 0.62 * t; // 1 → 0.38
  }
  if (p < THRESHOLDS[3]) return 0.38; // wire + during decode lookup
  const t = (p - THRESHOLDS[3]) / (1 - THRESHOLDS[3]);
  return 0.38 + 0.62 * t; // 0.38 → 1 (restore)
}

export function LatencyPath() {
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | undefined>(undefined);
  const startRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const tick = (now: number) => {
      if (startRef.current === undefined) startRef.current = now;
      const elapsed = (now - startRef.current) % CYCLE_MS;
      setProgress(elapsed / CYCLE_MS);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const elapsedMs = progress * TOTAL_MS;
  const activeIdx = THRESHOLDS.findIndex((t) => progress <= t);
  const scale = packetScale(progress);

  return (
    <div
      data-testid="latency-path"
      className="relative border border-border bg-card rounded-xl p-6 md:p-8 overflow-hidden"
    >
      <div className="absolute inset-0 bg-grid opacity-[0.15] pointer-events-none" />
      <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 blur-[100px] pointer-events-none" />

      <div className="relative z-10">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-1">
          <div className="text-xs font-mono text-primary uppercase tracking-widest">
            The Sub-1ms Path
          </div>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono uppercase tracking-widest shrink-0">
            AtomBeam-disclosed · low-end MCU
          </span>
        </div>
        <p className="text-sm text-muted-foreground mb-7 leading-relaxed">
          One payload, end to end — captured, compacted to a codeword, sent statelessly, and
          restored bit-exact. The budget lands under a millisecond.
        </p>

        {/* Live latency readout */}
        <div className="flex items-end justify-between mb-6">
          <div>
            <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-1">
              Elapsed budget
            </div>
            <div className="font-mono font-bold leading-none tabular-nums">
              <span className="text-4xl md:text-5xl text-primary">{elapsedMs.toFixed(3)}</span>
              <span className="text-lg text-muted-foreground ml-1">ms</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-1">
              Round-trip budget
            </div>
            <div className="font-mono text-2xl font-bold text-foreground tabular-nums">
              &lt; 1.000 ms
            </div>
          </div>
        </div>

        {/* Budget bar */}
        <div className="relative h-2 rounded-full bg-background border border-border/60 overflow-hidden mb-1">
          <div
            className="absolute inset-y-0 left-0 bg-primary shadow-[0_0_10px_rgba(0,229,255,0.5)]"
            style={{ width: `${(elapsedMs / 1) * 100}%` }}
          />
          {/* 1ms ceiling marker is the full bar; total never exceeds ~0.70ms */}
        </div>
        <div className="flex justify-between text-[10px] font-mono text-muted-foreground/70 mb-7">
          <span>0 ms</span>
          <span>1 ms ceiling</span>
        </div>

        {/* Animated transport track */}
        <div className="relative h-16 mb-7">
          {/* rail */}
          <div className="absolute top-1/2 left-0 right-0 h-px bg-border -translate-y-1/2" />
          <div
            className="absolute top-1/2 left-0 h-px bg-primary/70 -translate-y-1/2 shadow-[0_0_8px_rgba(0,229,255,0.4)]"
            style={{ width: `${progress * 100}%` }}
          />
          {/* endpoint nodes */}
          <div className="absolute top-1/2 left-0 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-foreground/30 border border-border" />
          <div className="absolute top-1/2 right-0 -translate-y-1/2 translate-x-1/2 w-3 h-3 rounded-full bg-primary border border-primary shadow-[0_0_10px_rgba(0,229,255,0.6)]" />
          {/* travelling packet */}
          <motion.div
            className="absolute top-1/2 flex items-center justify-center rounded-sm bg-primary text-background font-mono font-bold shadow-[0_0_14px_rgba(0,229,255,0.6)]"
            style={{
              left: `${progress * 100}%`,
              width: 44,
              height: 44,
              x: '-50%',
              y: '-50%',
              scale,
            }}
          >
            <span className="text-[9px] leading-none px-0.5 text-center">
              {progress < THRESHOLDS[1] ? '200b' : progress < THRESHOLDS[3] ? '7b' : '200b'}
            </span>
          </motion.div>
          {/* labels */}
          <div className="absolute -bottom-1 left-0 text-[10px] font-mono text-muted-foreground -translate-x-1 translate-y-full">
            SOURCE
          </div>
          <div className="absolute -bottom-1 right-0 text-[10px] font-mono text-primary translate-x-1 translate-y-full text-right">
            RESTORED
          </div>
        </div>

        {/* Stage breakdown */}
        <div className="grid grid-cols-5 gap-1.5">
          {STAGES.map((st, i) => {
            const Icon = st.icon;
            const active = i === activeIdx;
            const done = i < activeIdx;
            return (
              <div
                key={st.id}
                className={`rounded-md border px-1.5 py-2 text-center transition-colors duration-150 ${
                  active
                    ? 'border-primary bg-primary/10'
                    : done
                      ? 'border-primary/30 bg-primary/[0.04]'
                      : 'border-border/60 bg-background/40'
                }`}
              >
                <Icon
                  className={`w-4 h-4 mx-auto mb-1 ${active || done ? 'text-primary' : 'text-muted-foreground'}`}
                />
                <div
                  className={`text-[9px] font-medium leading-tight mb-0.5 ${active ? 'text-foreground' : 'text-muted-foreground'}`}
                >
                  {st.label}
                </div>
                <div className="text-[9px] font-mono text-muted-foreground/70 tabular-nums">
                  {st.ms.toFixed(2)}ms
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[10px] text-muted-foreground/70 leading-relaxed mt-4 font-mono">
          Illustrative breakdown of AtomBeam's disclosed ~1&nbsp;ms figure on low-end MCUs — not a
          per-stage benchmark by this team. Stateless per packet: a dropped packet never corrupts the
          next decode.
        </p>
      </div>
    </div>
  );
}
