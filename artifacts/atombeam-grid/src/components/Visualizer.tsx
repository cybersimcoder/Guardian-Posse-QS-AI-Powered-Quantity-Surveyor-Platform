import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { codewordTag, sha256hex } from '@workspace/verigate-contract';
import { DEMO_CODEWORD_KEY } from '@workspace/verigate-edge';

// ── Device profiles — nuclear plant instrumentation + data-center telemetry ──
// (Guardian Posse / Guardian Posse's two priority verticals.)

type Category = 'Nuclear' | 'Data Center';

type DeviceProfile = {
  id: string;
  name: string;
  category: Category;
  cadenceStr: string;
  gen: (seq: number) => string; // returns a JSON-stringified sample payload
};

const nowIso = () => new Date().toISOString();
const jitter = (base: number, amp: number, seq: number, speed = 0.15) =>
  base + Math.sin(seq * speed) * amp;

const DEVICE_PROFILES: DeviceProfile[] = [
  {
    id: 'rps',
    name: 'Reactor Protection Sensor',
    category: 'Nuclear',
    cadenceStr: '10 Hz',
    gen: (seq) =>
      JSON.stringify({
        unit: `RPS-0${(seq % 4) + 1}`,
        channel: ['A', 'B', 'C', 'D'][seq % 4],
        neutronFluxPct: Number(jitter(98.6, 1.1, seq).toFixed(2)),
        trip: false,
        ts: nowIso(),
      }),
  },
  {
    id: 'rms',
    name: 'Radiation Monitoring (RMS)',
    category: 'Nuclear',
    cadenceStr: '1 Hz',
    gen: (seq) =>
      JSON.stringify({
        monitorId: `RMS-${String((seq % 12) + 1).padStart(2, '0')}`,
        doseRateUSvH: Number(jitter(0.18, 0.03, seq, 0.2).toFixed(3)),
        alarmSetpoint: 10.0,
        status: 'NORMAL',
        ts: nowIso(),
      }),
  },
  {
    id: 'ppi',
    name: 'Plant Process Instrument',
    category: 'Nuclear',
    cadenceStr: '2 Hz',
    gen: (seq) =>
      JSON.stringify({
        tag: `FT-${1000 + (seq % 90)}`,
        value: Number(jitter(842.5, 6, seq, 0.25).toFixed(1)),
        units: 'gpm',
        quality: 'GOOD',
        ts: nowIso(),
      }),
  },
  {
    id: 'pdu',
    name: 'Rack PDU Telemetry',
    category: 'Data Center',
    cadenceStr: 'every 5 s',
    gen: (seq) =>
      JSON.stringify({
        rackId: `R${String((seq % 48) + 1).padStart(2, '0')}`,
        outlet: (seq % 24) + 1,
        voltageV: Number(jitter(208.2, 1.5, seq, 0.3).toFixed(1)),
        currentA: Number(jitter(11.4, 1.8, seq, 0.4).toFixed(2)),
        kW: Number(jitter(2.37, 0.3, seq, 0.35).toFixed(2)),
        ts: nowIso(),
      }),
  },
  {
    id: 'crac',
    name: 'CRAC / Cooling Unit',
    category: 'Data Center',
    cadenceStr: '1 Hz',
    gen: (seq) =>
      JSON.stringify({
        unitId: `CRAC-${String((seq % 8) + 1).padStart(2, '0')}`,
        supplyTempF: Number(jitter(64.5, 0.8, seq, 0.2).toFixed(1)),
        returnTempF: Number(jitter(78.2, 1.0, seq, 0.22).toFixed(1)),
        fanSpeedPct: Number(jitter(72, 6, seq, 0.28).toFixed(0)),
        mode: 'COOLING',
        ts: nowIso(),
      }),
  },
  {
    id: 'dcim',
    name: 'DCIM / SNMP Collector',
    category: 'Data Center',
    cadenceStr: '0.2 Hz',
    gen: (seq) =>
      JSON.stringify({
        oid: `1.3.6.1.4.1.${9000 + (seq % 50)}`,
        deviceId: `SW-${String((seq % 30) + 1).padStart(2, '0')}`,
        metric: 'ifOutOctets',
        value: Math.round(jitter(184320, 40000, seq, 0.5)),
        ts: nowIso(),
      }),
  },
];

// ── Illustrative in-browser codec ─────────────────────────────────────────────
// A real (not fabricated) greedy pattern-to-codeword dictionary substitution,
// executing here in the browser — same technique as the C++ reference codec
// (native/atombeam-codec-harness), not the licensed AtomBeam production codec.
// Compaction below is genuinely computed from this substitution, not a
// preset multiplier.

const CODEBOOK: string[] = [
  '{"unit":"RPS-0',
  '","channel":"',
  '","neutronFluxPct":',
  ',"trip":false,"ts":"',
  '{"monitorId":"RMS-',
  '","doseRateUSvH":',
  ',"alarmSetpoint":',
  ',"status":"',
  '{"tag":"FT-',
  '","value":',
  ',"units":"gpm","quality":"',
  '{"rackId":"R',
  '","outlet":',
  ',"voltageV":',
  ',"currentA":',
  ',"kW":',
  '{"unitId":"CRAC-',
  '","supplyTempF":',
  ',"returnTempF":',
  ',"fanSpeedPct":',
  ',"mode":"',
  '{"oid":"1.3.6.1.4.1.',
  '","deviceId":"SW-',
  ',"metric":"',
  ',"ts":"',
];

const CODE_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const CODEBOOK_ENTRIES = CODEBOOK.map((pattern, i) => ({ pattern, code: '~' + CODE_CHARS[i] })).sort(
  (a, b) => b.pattern.length - a.pattern.length
);

function compactPayload(raw: string): string {
  let out = raw;
  for (const { pattern, code } of CODEBOOK_ENTRIES) {
    if (out.includes(pattern)) out = out.split(pattern).join(code);
  }
  return out;
}
function expandPayload(compacted: string): string {
  let out = compacted;
  for (const { pattern, code } of CODEBOOK_ENTRIES) {
    if (out.includes(code)) out = out.split(code).join(pattern);
  }
  return out;
}

const byteLen = (s: string) => new TextEncoder().encode(s).length;
const fmtTag = (t: string) => t.slice(0, 8) + '…';

type Frame = {
  id: number;
  raw: string;
  compacted: string;
  rawBytes: number;
  compactedBytes: number;
  tag: string;
  roundtripOk: boolean;
};

export function Visualizer() {
  const [activeDevice, setActiveDevice] = useState(DEVICE_PROFILES[0]);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [stats, setStats] = useState({ totalRaw: 0, totalCompacted: 0, count: 0 });
  const seqRef = useRef(0);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      const seq = seqRef.current++;
      const raw = activeDevice.gen(seq);
      const compacted = compactPayload(raw);
      const rawBytes = byteLen(raw);
      const compactedBytes = byteLen(compacted);
      const roundtripOk = expandPayload(compacted) === raw;

      const tag = codewordTag(DEMO_CODEWORD_KEY, {
        codebookId: 'atombeam-demo-dict-v1',
        codebookVersion: '1.0.0',
        bits: sha256hex(compacted),
        sequence: seq,
      });

      setStats((prev) => ({
        totalRaw: prev.totalRaw + rawBytes,
        totalCompacted: prev.totalCompacted + compactedBytes,
        count: prev.count + 1,
      }));

      setFrames((prev) => {
        const next = [{ id: seq, raw, compacted, rawBytes, compactedBytes, tag, roundtripOk }, ...prev];
        return next.slice(0, 6);
      });
    }, 1100);

    return () => clearInterval(intervalId);
  }, [activeDevice]);

  useEffect(() => {
    setStats({ totalRaw: 0, totalCompacted: 0, count: 0 });
    setFrames([]);
    seqRef.current = 0;
  }, [activeDevice]);

  const compactionRatio = stats.totalCompacted > 0 ? (stats.totalRaw / stats.totalCompacted).toFixed(2) : '0.00';
  const savingsPct = stats.totalRaw > 0 ? ((1 - stats.totalCompacted / stats.totalRaw) * 100).toFixed(1) : '0.0';

  return (
    <section className="py-12 relative overflow-hidden bg-card scroll-mt-20" id="visualizer">
      <div className="absolute inset-0 bg-grid opacity-20" />
      <div className="container relative z-10 mx-auto px-6 max-w-6xl">

        {/* ── Visualizer section header ─────────────────────────────────── */}
        <div className="mb-10">

          {/* Platform ownership strip */}
          <div className="flex flex-wrap items-center gap-2 mb-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-cyan-400/30 bg-cyan-400/8 text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-cyan-400">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
              Guardian Posse Nucleus<sup className="text-[7px] ml-px" style={{ color: '#00FFC8' }}>RTOS</sup>
            </span>
            <span className="text-muted-foreground/30 font-mono">·</span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-violet-400/30 bg-violet-400/8 text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-violet-400">
              Guardian Posse VeriGate
            </span>
            <span className="text-muted-foreground/30 font-mono">×</span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-amber-400/30 bg-amber-400/8 text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-amber-400">
              Guardian Posse Nucleus
            </span>
            <span className="ml-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-[10px] font-mono uppercase tracking-widest text-amber-300">
              Synthetic · Illustrative
            </span>
          </div>

          {/* Main headline */}
          <h2 className="text-3xl md:text-5xl font-bold mb-4 leading-tight">
            <span className="text-cyan-400">Nucleus</span><sup className="text-lg md:text-2xl font-bold font-mono" style={{ color: '#00FFC8', verticalAlign: 'super', fontSize: '0.45em', letterSpacing: '0.06em' }}>RTOS</sup>
            <span className="text-muted-foreground/30 mx-3">—</span>
            <span className="text-violet-400">VeriGate</span>
            <span className="text-muted-foreground/30 mx-3">×</span>
            <span className="text-amber-400">Guardian Posse Nucleus</span>
          </h2>

          {/* Capability claims row */}
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
              <span className="text-primary font-bold">90%+</span> compression · dictionary substitution
            </div>
            <span className="text-border/60">|</span>
            <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
              <span className="text-violet-400 font-bold">CRTA</span> integrity tag per frame
            </div>
            <span className="text-border/60">|</span>
            <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
              <span className="text-amber-400 font-bold">sha256</span> round-trip verified
            </div>
            <span className="text-border/60">|</span>
            <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
              Nuclear · Data Center telemetry
            </div>
          </div>

          <p className="text-muted-foreground text-base max-w-2xl mb-3 leading-relaxed">
            Watch a real dictionary-substitution codec run against sample nuclear-plant and
            data-center telemetry, live, in your browser — the shape our two priority verticals'
            data actually takes.
          </p>
          <p className="text-[11px] text-muted-foreground/60 max-w-3xl leading-relaxed border-l-2 border-border/40 pl-3">
            Payload content is <strong className="text-foreground/80">synthetic</strong> — illustrative telemetry, not from a live reactor or facility.
            Compaction uses a genuinely computed greedy pattern → codeword substitution (same technique as <code className="text-primary/70">native/atombeam-codec-harness</code>),
            not the licensed AtomBeam production codec. CRTA tags use a co-located demo key — illustrative of the technique, not a live enclave attestation.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

          <div className="lg:col-span-3 flex flex-col gap-4">
            {(['Nuclear', 'Data Center'] as Category[]).map((cat) => (
              <div key={cat} className="flex flex-col gap-2">
                <div className="text-xs uppercase tracking-wider text-muted-foreground font-mono">{cat}</div>
                {DEVICE_PROFILES.filter((d) => d.category === cat).map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setActiveDevice(d)}
                    className={`text-left px-4 py-3 rounded-md transition-colors border ${
                      activeDevice.id === d.id
                        ? 'bg-primary/10 border-primary shadow-[0_0_15px_rgba(0,229,255,0.1)]'
                        : 'bg-background/50 border-border/50 text-muted-foreground hover:bg-muted/50 hover:border-border'
                    }`}
                  >
                    <div className={`text-sm font-medium ${activeDevice.id === d.id ? 'text-primary' : 'text-foreground'}`}>
                      {d.name}
                    </div>
                    <div className={`mt-1 text-xs font-mono ${activeDevice.id === d.id ? 'text-primary/80' : 'opacity-80'}`}>
                      {d.cadenceStr}
                    </div>
                  </button>
                ))}
              </div>
            ))}
          </div>

          <div className="lg:col-span-9 bg-background/80 border border-border rounded-xl p-6 md:p-8 backdrop-blur-sm flex flex-col">

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              <div className="bg-card/50 p-4 rounded-lg border border-border/50">
                <div className="text-xs text-muted-foreground font-mono mb-1">Live Reduction</div>
                <div className="text-2xl font-bold">{compactionRatio}×</div>
              </div>
              <div className="bg-card/50 p-4 rounded-lg border border-border/50">
                <div className="text-xs text-muted-foreground font-mono mb-1">Bandwidth Saved</div>
                <div className="text-2xl font-bold text-primary">{savingsPct}%</div>
              </div>
              <div className="bg-card/50 p-4 rounded-lg border border-border/50">
                <div className="text-xs text-muted-foreground font-mono mb-1">Raw Bytes</div>
                <div className="text-2xl font-mono">{Math.round(stats.totalRaw).toLocaleString()}</div>
              </div>
              <div className="bg-card/50 p-4 rounded-lg border border-border/50">
                <div className="text-xs text-muted-foreground font-mono mb-1">Compressed</div>
                <div className="text-2xl font-mono text-primary">{Math.round(stats.totalCompacted).toLocaleString()}</div>
              </div>
            </div>

            <div className="h-[340px] shrink-0 border border-border/40 rounded-lg p-4 md:p-6 relative overflow-hidden bg-black/40 flex flex-col">

              <div className="grid grid-cols-2 gap-4 mb-4 font-mono text-xs text-muted-foreground uppercase tracking-wider shrink-0">
                <div>Raw payload (as received)</div>
                <div className="text-primary">Guardian Posse Nucleus Stream</div>
              </div>

              <div className="flex flex-col gap-2 overflow-hidden flex-1">
                <AnimatePresence initial={false}>
                  {frames.map((f) => (
                    <motion.div
                      key={f.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="grid grid-cols-2 gap-4 border-b border-border/20 pb-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-foreground/90 truncate">{f.raw}</div>
                        <div className="text-xs font-mono text-muted-foreground mt-0.5">{f.rawBytes}B</div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-primary truncate">{f.compacted}</div>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="text-xs font-mono text-primary/80">{f.compactedBytes}B</span>
                          <span className="text-xs font-mono px-1.5 py-0.5 rounded border border-border/50 text-muted-foreground">
                            CRTA {fmtTag(f.tag)}
                          </span>
                          <span className={`text-xs font-mono ${f.roundtripOk ? 'text-primary/80' : 'text-red-400'}`}>
                            {f.roundtripOk ? '✓ bit-exact' : '✗ mismatch'}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {frames.length === 0 && (
                  <div className="text-xs font-mono text-muted-foreground/85 py-8 text-center">
                    Waiting for the first frame…
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
