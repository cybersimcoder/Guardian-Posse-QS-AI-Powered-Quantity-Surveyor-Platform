// SpiderClaw.tsx
// Guardian Posse SpiderClaw C2 Relay — PCM Cybersecurity Chain
// FAM-ZC inventions GP-#138–#143 (submitted 2026-07-07)

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck, Activity, GitMerge, Zap,
  Network, Lock, Radio, AlertTriangle,
  ArrowRight, Eye, Cpu,
} from 'lucide-react';

// ── Helpers ─────────────────────────────────────────────────────────────────────

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}

function mockTag(data: string): string {
  const h  = djb2(data);
  const h2 = djb2(data + '|zc');
  return h.toString(16).padStart(8, '0') + djb2(data + 'chain').toString(16).padStart(4, '0') + '…' + h2.toString(16).slice(-4);
}

function seededFloat(min: number, max: number, seed: string): number {
  return min + (djb2(seed) % 10000) / 10000 * (max - min);
}

function PcmRtos() {
  return (
    <span>
      PCM<sup className="font-mono text-cyan-400 text-[0.55em] tracking-wider align-super">rtos</sup>
    </span>
  );
}

const fade = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0 } };

// ── Hero — radar sweep grid ──────────────────────────────────────────────────────

function HeroRadarGrid() {
  const [cells, setCells] = useState<number[]>(() =>
    Array.from({ length: 56 }, (_, i) => i % 5)
  );
  const [sweepAngle, setSweepAngle] = useState(0);

  useEffect(() => {
    const cellId = setInterval(() => {
      setCells(prev => prev.map((c, i) => {
        const row = Math.floor(i / 8), col = i % 7;
        const dist = Math.abs(row - 3.5) + Math.abs(col - 3);
        return Math.random() < 0.04 + (7 - dist) * 0.018 ? (c + 1) % 5 : c;
      }));
    }, 400);
    const sweepId = setInterval(() => {
      setSweepAngle(a => (a + 3) % 360);
    }, 40);
    return () => { clearInterval(cellId); clearInterval(sweepId); };
  }, []);

  const SHADES = [
    'bg-slate-900/30',
    'bg-cyan-900/20',
    'bg-cyan-800/25',
    'bg-red-900/20',
    'bg-cyan-700/15',
  ];

  return (
    <>
      <div className="absolute inset-0 grid grid-cols-7 grid-rows-8 opacity-30 pointer-events-none">
        {cells.map((c, i) => (
          <motion.div
            key={i}
            className={`${SHADES[c]} transition-colors duration-700 rounded-sm m-0.5`}
            animate={{ opacity: [0.25, 0.7, 0.3] }}
            transition={{ duration: 3.5 + (i % 4) * 0.5, repeat: Infinity, delay: i * 0.015, ease: 'easeInOut' }}
          />
        ))}
      </div>
      {/* Radar rings */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
        {[0, 1, 2, 3].map(n => (
          <motion.div
            key={n}
            className="absolute rounded-full border border-cyan-500/15"
            animate={{ width: ['30px', '800px'], height: ['30px', '800px'], opacity: [0.6, 0] }}
            transition={{ duration: 4.5, repeat: Infinity, delay: n * 1.125, ease: 'linear' }}
          />
        ))}
        {/* Sweep line */}
        <div
          className="absolute w-px origin-bottom pointer-events-none"
          style={{
            height: '50%',
            bottom: '50%',
            left: '50%',
            transform: `rotate(${sweepAngle}deg)`,
            background: 'linear-gradient(to top, rgba(0,200,255,0.6), transparent)',
            boxShadow: '0 0 8px rgba(0,200,255,0.3)',
            transition: 'transform 0.04s linear',
          }}
        />
      </div>
    </>
  );
}

// ── FAM-ZC innovations ─────────────────────────────────────────────────────────

const ZC_INNOVATIONS = [
  {
    id: 'GP-#138', code: 'C2P-CR', family: 'FAM-ZC',
    title: 'C2 Packet Compression CRTA Receipt',
    standard: 'NIST SP 800-53 SI-10 · CMMC L3 SC.3.177',
    desc: 'Nucleus PCM compresses each C2 command frame batch. The compressed payload is sealed as a wear-epoch-rooted CRTA receipt before relay. A tampered or replayed command packet diverges the chain — detected on the next relay verification, not during incident response.',
    ext: 'Extends Nucleus C2 session chain (#14)',
    color: 'text-cyan-400', border: 'border-cyan-500/30', bg: 'bg-cyan-500/6',
    icon: <Cpu className="w-5 h-5" />,
  },
  {
    id: 'GP-#139', code: 'ZCR-SR', family: 'FAM-ZC',
    title: 'SpiderClaw Relay Session Receipt',
    standard: 'NIST SP 800-53 SC-8 · NIST SP 800-207 §4',
    desc: 'HMAC-bound relay session boundary receipt anchoring every SpiderClaw exchange in a session epoch. prevRelayTag is declared before initSession() — each relay hop is cryptographically ordered. No session can be silently injected between two receipted exchanges.',
    ext: 'Extends Nucleus C2 sessionId binding (#14)',
    color: 'text-violet-400', border: 'border-violet-500/30', bg: 'bg-violet-500/6',
    icon: <Radio className="w-5 h-5" />,
  },
  {
    id: 'GP-#140', code: 'TIA-CR', family: 'FAM-ZC',
    title: 'Threat Intel Attestation CRTA Receipt',
    standard: 'NIST SP 800-53 SI-5 · CMMC L3 SI.3.218',
    desc: 'Threat feed ingestion events (IOCs, CVEs, indicators) sealed per batch as a PCM wear-epoch-rooted CRTA receipt. Every indicator ingested carries a provenance receipt — not a log entry. Stale or injected threat feeds diverge the chain.',
    ext: 'Extends FAM-L IAB Zero Trust Attestation (#25)',
    color: 'text-red-400', border: 'border-red-500/30', bg: 'bg-red-500/6',
    icon: <AlertTriangle className="w-5 h-5" />,
  },
  {
    id: 'GP-#141', code: 'RoE-BR', family: 'FAM-ZC',
    title: 'Rules of Engagement Bridge Receipt',
    standard: 'NIST SP 800-53 AC-3 · CMMC L3 AC.3.012',
    desc: 'Bridges C2 command receipts + RoE compliance tags + threat intel attestation into a single unified operational posture receipt. bridgeHash = sha256(c2pRoot ∥ roeRoot ∥ tiaRoot ∥ wearEpoch). One receipt — the complete C2 authorization posture per relay epoch.',
    ext: 'Bridges FAM-ZC C2P + RoE + TIA',
    color: 'text-amber-400', border: 'border-amber-500/30', bg: 'bg-amber-500/6',
    icon: <ShieldCheck className="w-5 h-5" />,
  },
  {
    id: 'GP-#142', code: 'ZTA-SR', family: 'FAM-ZC',
    title: 'Zero Trust Attestation Sync Receipt',
    standard: 'NIST SP 800-207 §6 · CISA ZTA Pillars',
    desc: 'Per-hop micro-segmentation attestation bound in a sync receipt. NIST SP 800-207 §6 continuous verification turns into a hardware-rooted receipt per network segment transition. No hop can be silently bypassed — every segment crossing is receipted across the full relay array.',
    ext: 'Extends FAM-L ZTA SPA (#22) + MPR (#23)',
    color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/6',
    icon: <Lock className="w-5 h-5" />,
  },
  {
    id: 'GP-#143', code: 'GPC-CR', family: 'FAM-ZC',
    title: 'Guardian Posse Cross-Domain Chain Receipt',
    standard: 'NIST SP 800-53 SC-16 · CMMC L3 SC.3.187',
    desc: 'Cross-domain chain bridge fusing the nuclear water wells chain + SpiderClaw C2 chain + VeriGate frame chain under a single Guardian Posse Chain root per epoch. GPC bridgeHash = sha256(nwRoot ∥ zcRoot ∥ vgRoot ∥ wearEpoch). One audit-ready root for every PCM receipt domain.',
    ext: 'Bridges FAM-NW #137 + FAM-ZC #141 + VeriGate',
    color: 'text-sky-400', border: 'border-sky-500/30', bg: 'bg-sky-500/6',
    icon: <GitMerge className="w-5 h-5" />,
  },
  {
    id: 'GP-#144', code: 'ZC-GAP-CR', family: 'FAM-ZC',
    title: 'Zero Trust Gap Analysis Report Receipt',
    standard: 'NIST SP 800-207 §6 · NIST SP 800-53 CA-7 · CMMC L2 CA.L2-3.12.3',
    desc: 'SpiderClaw continuously scans ZTA-SR receipts per epoch and auto-generates gap analysis findings — unanchored assets, expired micro-segmentation attestations, missing hop receipts. Each gap is a sealed ZC-GAP-CR receipt feeding directly into the SC-POAM-CR automated POAM engine.',
    ext: 'Feeds FAM-SW SC-POAM-CR (#572) — no gap goes unrecorded',
    color: 'text-amber-400', border: 'border-amber-500/30', bg: 'bg-amber-500/6',
    icon: <Activity className="w-5 h-5" />,
  },
  {
    id: 'GP-#145', code: 'ZC-PLAN-CR', family: 'FAM-ZC',
    title: 'Zero Trust POAM Planning Receipt',
    standard: 'NIST SP 800-53 CA-5 · NIST SP 800-30 · CMMC L2 CA.L2-3.12.2',
    desc: 'Maps each ZC-GAP-CR finding to a structured POAM line item — risk rating computed from receipt metadata (not manual triage), responsible office, remediation timeline, and milestone definitions. Milestones are specific receipt types (ZTA-SR renewal, RoE-BR update).',
    ext: 'Bridges ZC-GAP-CR (#144) → SC-POAM-CR (#572)',
    color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/6',
    icon: <ShieldCheck className="w-5 h-5" />,
  },
  {
    id: 'GP-#146', code: 'ZC-AUT-CR', family: 'FAM-ZC',
    title: 'Zero Trust Audit Trail Export Receipt',
    standard: 'NIST SP 800-53 AU-9 · FISMA § 3544 · CMMC L2 AU.L2-3.3.2',
    desc: 'Packages the complete SpiderClaw audit trail (C2P-CR · ZCR-SR · TIA-CR · RoE-BR · ZTA-SR · GPC-CR epochs) into a signed audit bundle sealed as ZC-AUT-CR. Human-readable report + machine-verifiable receipt chain. No Nucleus access required for auditor verification.',
    ext: 'Full FAM-ZC #138–#143 epoch coverage under one signed root',
    color: 'text-violet-400', border: 'border-violet-500/30', bg: 'bg-violet-500/6',
    icon: <Zap className="w-5 h-5" />,
  },
];

// ── C2 packet types ─────────────────────────────────────────────────────────────

const PKT_TYPES = ['CMD', 'ACK', 'TIA', 'RoE', 'ZTA', 'HB'] as const;
type PktType = typeof PKT_TYPES[number];

const PKT_COLOR: Record<PktType, string> = {
  CMD: 'text-cyan-400',
  ACK: 'text-emerald-400',
  TIA: 'text-red-400',
  RoE: 'text-amber-400',
  ZTA: 'text-violet-400',
  HB:  'text-slate-400',
};

interface C2Packet {
  tick: number;
  seq: number;
  type: PktType;
  rawBytes: number;
  compBytes: number;
  compressionPct: number;
  c2pTag: string;
  zcrTag: string;
  verdict: 'RELAYED' | 'REJECTED';
  hops: number;
}

function buildPacket(tick: number, seq: number): C2Packet {
  const typeIdx = djb2(`pkt-type-${tick}-${seq}`) % PKT_TYPES.length;
  const type = PKT_TYPES[typeIdx];
  const rawBytes = Math.round(seededFloat(220, 1400, `raw-${tick}-${seq}`));
  const ratio = seededFloat(2.2, 5.8, `ratio-${tick}-${seq}`);
  const compBytes = Math.round(rawBytes / ratio);
  const compressionPct = Math.round((1 - compBytes / rawBytes) * 100);
  const c2pTag = mockTag(`C2P-${tick}-${seq}-${rawBytes}`);
  const zcrTag = mockTag(`ZCR-${tick}-${seq}-${c2pTag}`);
  const verdict: C2Packet['verdict'] =
    type === 'TIA' && djb2(`vt-${tick}`) % 7 === 0 ? 'REJECTED' : 'RELAYED';
  const hops = 1 + (djb2(`hops-${tick}`) % 4);
  return { tick, seq, type, rawBytes, compBytes, compressionPct, c2pTag, zcrTag, verdict, hops };
}

function C2ChainDemo() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [packets, setPackets] = useState<C2Packet[]>([]);
  const [sessionTag, setSessionTag] = useState('0000000000000000');
  const prevZcrRef = useRef('0000000000000000');
  const seqRef = useRef(0);
  const tickRef = useRef(0);

  const runTick = useCallback(() => {
    const t = ++tickRef.current;
    const batchSize = 1 + (djb2(`bs-${t}`) % 3);
    const newPkts: C2Packet[] = [];
    for (let i = 0; i < batchSize; i++) {
      newPkts.push(buildPacket(t, ++seqRef.current));
    }
    // Update session chain tag
    const combinedTag = newPkts.map(p => p.zcrTag).join('|');
    const newSession = mockTag(`${prevZcrRef.current}|${combinedTag}|${t}`);
    prevZcrRef.current = newSession;
    setSessionTag(newSession);
    setTick(t);
    setPackets(prev => [...newPkts.reverse(), ...prev].slice(0, 20));
  }, []);

  useEffect(() => {
    runTick();
    if (!running) return;
    const id = setInterval(runTick, 1400);
    return () => clearInterval(id);
  }, [running, runTick]);

  const relayed = packets.filter(p => p.verdict === 'RELAYED').length;
  const rejected = packets.filter(p => p.verdict === 'REJECTED').length;
  const avgComp = packets.length
    ? Math.round(packets.reduce((s, p) => s + p.compressionPct, 0) / packets.length)
    : 0;
  const totalRaw = packets.reduce((s, p) => s + p.rawBytes, 0);
  const totalComp = packets.reduce((s, p) => s + p.compBytes, 0);

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/8 px-3 py-1 text-xs font-mono text-cyan-400 mb-2">
            <Activity className="w-3 h-3 animate-pulse" />
            C2P-CR · ZCR-SR · TIA-CR chain · browser-simulated
          </div>
          <h2 className="text-xl font-bold">SpiderClaw Relay — C2 PCM Chain Demo</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Live C2 packets · Nucleus PCM compression · CRTA receipt per relay hop
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs text-muted-foreground/50">tick #{tick}</span>
          <button
            onClick={() => setRunning(v => !v)}
            className={`flex items-center gap-1.5 text-xs font-mono border rounded px-3 py-1.5 transition-colors ${
              running
                ? 'border-cyan-500/40 text-cyan-400 hover:bg-cyan-500/10'
                : 'border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            {running ? '⏸ PAUSE' : '▶ RUN'}
          </button>
        </div>
      </div>

      {/* Session stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {[
          { label: 'Relayed', value: relayed, color: 'text-emerald-400 border-emerald-500/30' },
          { label: 'Rejected', value: rejected, color: 'text-red-400 border-red-500/30' },
          { label: 'Avg Compression', value: `${avgComp}%`, color: 'text-cyan-400 border-cyan-500/30' },
          { label: 'Bytes Saved', value: `${((totalRaw - totalComp) / 1024).toFixed(1)} kB`, color: 'text-violet-400 border-violet-500/30' },
        ].map(({ label, value, color }) => (
          <div key={label} className={`rounded-xl border bg-muted/5 p-4 ${color}`}>
            <p className="text-xs font-mono text-muted-foreground/60 mb-1">{label}</p>
            <p className={`text-2xl font-bold font-mono ${color.split(' ')[0]}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Session chain tag + relay status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/4 p-5">
          <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-3">
            ZCR Session Tag — chain head
          </p>
          <p className="text-xs font-mono text-cyan-400 break-all mb-3">{sessionTag}</p>
          <div className="space-y-1.5 text-[13px] font-mono">
            {[
              { k: 'relay',    v: 'SpiderClaw → gpcybersecurity.com',  cls: 'text-cyan-400' },
              { k: 'standard', v: 'NIST SP 800-207 §6 · SC-8',        cls: '' },
              { k: 'receipt',  v: 'ZCR-SR · FAM-ZC · GP-#139',        cls: 'text-violet-400' },
              { k: 'status',   v: running ? '● LIVE' : '○ PAUSED',    cls: running ? 'text-emerald-400' : 'text-muted-foreground' },
            ].map(({ k, v, cls }) => (
              <div key={k} className="flex justify-between gap-4">
                <span className="text-muted-foreground/50 shrink-0">{k}</span>
                <span className={`truncate ${cls}`}>{v}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Latest packet */}
        {packets[0] && (
          <div className="rounded-xl border border-border/40 bg-muted/5 p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">
                Latest C2P-CR Receipt
              </p>
              <span className={`text-[13px] font-mono border rounded px-2 py-0.5 ${
                packets[0].verdict === 'RELAYED'
                  ? 'text-emerald-400 border-emerald-500/30'
                  : 'text-red-400 border-red-500/30'
              }`}>
                {packets[0].verdict}
              </span>
            </div>
            <div className="space-y-1.5 text-[13px] font-mono">
              {[
                { k: 'type',     v: packets[0].type,                               cls: PKT_COLOR[packets[0].type] },
                { k: 'raw',      v: `${packets[0].rawBytes}B → ${packets[0].compBytes}B (${packets[0].compressionPct}% saved)`, cls: 'text-cyan-400' },
                { k: 'c2pTag',   v: packets[0].c2pTag,                             cls: 'text-amber-400' },
                { k: 'zcrTag',   v: packets[0].zcrTag,                             cls: 'text-violet-400' },
                { k: 'hops',     v: `${packets[0].hops} zero-trust seg(s) crossed`, cls: '' },
              ].map(({ k, v, cls }) => (
                <div key={k} className="flex justify-between gap-4">
                  <span className="text-muted-foreground/50 shrink-0">{k}</span>
                  <span className={`truncate ${cls}`}>{v}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Packet chain log */}
      <div className="rounded-xl border border-border/40 bg-background/50 overflow-hidden">
        <div className="px-4 py-2 border-b border-border/40 flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/60">
            C2P-CR chain log
          </span>
          <span className="text-[13px] font-mono text-muted-foreground/40">
            PCM compressed · CRTA-sealed · SpiderClaw relay
          </span>
        </div>
        <div className="max-h-52 overflow-y-auto">
          <AnimatePresence initial={false}>
            {packets.map((p, i) => (
              <motion.div
                key={`${p.tick}-${p.seq}`}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25 }}
                className={`flex items-center gap-3 px-4 py-2 text-[13px] font-mono border-b border-border/20 last:border-0 ${i === 0 ? 'bg-cyan-500/4' : ''}`}
              >
                <span className="text-muted-foreground/40 shrink-0">
                  #{p.seq.toString().padStart(4, '0')}
                </span>
                <span className={`shrink-0 font-bold ${PKT_COLOR[p.type]}`}>{p.type}</span>
                <span className={`shrink-0 px-1.5 py-px rounded border text-[13px] ${
                  p.verdict === 'RELAYED'
                    ? 'text-emerald-400 border-emerald-500/30'
                    : 'text-red-400 border-red-500/30'
                }`}>
                  {p.verdict}
                </span>
                <span className="text-cyan-400/70 shrink-0">{p.compressionPct}%↓</span>
                <span className="text-violet-400/80 truncate">{p.zcrTag}</span>
                <span className="text-muted-foreground/40 shrink-0 ml-auto">{p.hops}h</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

// ── Compliance mapping ─────────────────────────────────────────────────────────

const COMPLIANCE_ROWS = [
  { std: 'NIST SP 800-53 SI-10',   clause: 'Information input validation',      pcm: 'C2P-CR', id: 'GP-#138', color: 'text-cyan-400' },
  { std: 'CMMC L3 SC.3.177',       clause: 'Transmission confidentiality',       pcm: 'C2P-CR', id: 'GP-#138', color: 'text-cyan-400' },
  { std: 'NIST SP 800-53 SC-8',    clause: 'Transmission integrity',             pcm: 'ZCR-SR', id: 'GP-#139', color: 'text-violet-400' },
  { std: 'NIST SP 800-207 §4',     clause: 'ZTA session binding',                pcm: 'ZCR-SR', id: 'GP-#139', color: 'text-violet-400' },
  { std: 'NIST SP 800-53 SI-5',    clause: 'Security alerts & advisories',       pcm: 'TIA-CR', id: 'GP-#140', color: 'text-red-400' },
  { std: 'CMMC L3 SI.3.218',       clause: 'Threat intelligence provenance',     pcm: 'TIA-CR', id: 'GP-#140', color: 'text-red-400' },
  { std: 'NIST SP 800-53 AC-3',    clause: 'Access enforcement / RoE',           pcm: 'RoE-BR', id: 'GP-#141', color: 'text-amber-400' },
  { std: 'CMMC L3 AC.3.012',       clause: 'Employ least privilege',             pcm: 'RoE-BR', id: 'GP-#141', color: 'text-amber-400' },
  { std: 'NIST SP 800-207 §6',     clause: 'Continuous verification ZTA',        pcm: 'ZTA-SR', id: 'GP-#142', color: 'text-emerald-400' },
  { std: 'CISA ZTA Pillars',       clause: 'Network micro-segmentation',         pcm: 'ZTA-SR', id: 'GP-#142', color: 'text-emerald-400' },
  { std: 'NIST SP 800-53 SC-16',   clause: 'Cross-domain security attributes',   pcm: 'GPC-CR', id: 'GP-#143', color: 'text-sky-400' },
  { std: 'CMMC L3 SC.3.187',       clause: 'Cross-domain chain provenance',      pcm: 'GPC-CR', id: 'GP-#143', color: 'text-sky-400' },
];

// ── Chain bridges ──────────────────────────────────────────────────────────────

const CHAIN_BRIDGES = [
  {
    from: 'FAM-ZC C2P + RoE + TIA', to: 'RoE-BR · GP-#141',
    desc: 'Three C2 receipt families fused into a unified Rules of Engagement Bridge Receipt. bridgeHash = sha256(c2pRoot ∥ roeRoot ∥ tiaRoot ∥ wearEpoch). One receipt — the complete C2 authorization posture for any cyber incident audit.',
    color: 'border-amber-500/30 text-amber-400',
  },
  {
    from: 'FAM-NW #137 (nuclear water) + FAM-ZC #141 + VeriGate', to: 'GPC-CR · GP-#143',
    desc: 'The Guardian Posse Cross-Domain Chain fuses the nuclear water wells chain with the SpiderClaw C2 chain and the VeriGate frame chain under one root per epoch. A single GPC receipt spans the operational domain — water compliance, cyber chain, and frame integrity.',
    color: 'border-sky-500/30 text-sky-400',
  },
  {
    from: 'FAM-L ZTA SPA/MPR + FAM-ZC ZCR', to: 'ZTA-SR · GP-#142',
    desc: 'Zero Trust Architecture continuous verification from NIST SP 800-207 §6 turned into hardware-rooted sync receipts. Each micro-segmentation hop is receipted — not just logged. Extends the ZTA family SPA (#22) and MPR (#23) with relay-aware per-hop attestation.',
    color: 'border-emerald-500/30 text-emerald-400',
  },
];

// ── Compliance ticker ──────────────────────────────────────────────────────────

const TICKER_EVENTS = [
  { std: 'NIST SP 800-207 §6 ZTA',    receipt: 'ZTA-SR',  color: 'text-emerald-400' },
  { std: 'CMMC L3 SC.3.177',          receipt: 'C2P-CR',  color: 'text-cyan-400' },
  { std: 'NIST SP 800-53 SI-5',       receipt: 'TIA-CR',  color: 'text-red-400' },
  { std: 'NIST SP 800-53 AC-3 RoE',   receipt: 'RoE-BR',  color: 'text-amber-400' },
  { std: 'NIST SP 800-53 SC-16',      receipt: 'GPC-CR',  color: 'text-sky-400' },
  { std: 'CMMC L3 AC.3.012',          receipt: 'RoE-BR',  color: 'text-amber-400' },
  { std: 'CISA ZTA Network Pillars',   receipt: 'ZTA-SR',  color: 'text-emerald-400' },
  { std: 'NIST SP 800-53 SC-8',       receipt: 'ZCR-SR',  color: 'text-violet-400' },
];

function ComplianceTicker() {
  const all = [...TICKER_EVENTS, ...TICKER_EVENTS];
  return (
    <div className="overflow-hidden border-t border-b border-border/30 bg-muted/4 py-3 my-6 relative">
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />
      <motion.div
        className="flex gap-6 w-max"
        animate={{ x: ['0%', '-50%'] }}
        transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
      >
        {all.map((item, i) => (
          <div key={i} className="flex items-center gap-2 shrink-0">
            <span className={`font-mono text-[13px] uppercase tracking-widest ${item.color}`}>
              {item.std}
            </span>
            <span className="text-muted-foreground/30">·</span>
            <span className="font-mono text-[13px] text-foreground/60">{item.receipt}</span>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function SpiderClaw() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Hero */}
      <section className="relative pt-32 pb-20 overflow-hidden">
        <HeroRadarGrid />
        <div className="relative z-10 text-center max-w-4xl mx-auto px-6">
          <motion.div
            variants={fade} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/8 px-4 py-1.5 text-xs font-mono text-cyan-400 mb-6"
          >
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            FAM-ZC · GP-#138–#146 · submitted 2026-07-07
          </motion.div>

          <motion.h1
            variants={fade} initial="hidden" animate="show" transition={{ delay: 0.08 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight mb-4"
          >
            SpiderClaw{' '}
            <span className="text-cyan-400">C2</span>{' '}
            Cyber Chain
          </motion.h1>

          <motion.p
            variants={fade} initial="hidden" animate="show" transition={{ delay: 0.14 }}
            className="text-base sm:text-lg font-semibold text-foreground/70 tracking-wide mb-2"
          >
            PCM-Compressed C2 Relay · Zero Trust Attestation · Cross-Domain Chain
          </motion.p>

          <motion.div
            variants={fade} initial="hidden" animate="show" transition={{ delay: 0.18 }}
            className="mt-4 inline-flex items-center gap-2.5 text-xs sm:text-sm font-mono uppercase tracking-widest text-muted-foreground"
          >
            <span className="font-bold text-foreground">
              Guardian Posse<span className="text-cyan-400">™</span>
            </span>
            <span className="text-border">×</span>
            <a
              href="https://gpcybersecurity.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-foreground hover:text-cyan-400 transition-colors"
            >
              gpcybersecurity.com
            </a>
          </motion.div>

          <motion.p
            variants={fade} initial="hidden" animate="show" transition={{ delay: 0.22 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed"
          >
            Nucleus PCM compresses every C2 command frame. SpiderClaw seals each relay hop as a
            wear-epoch-rooted CRTA receipt — the same hardware-bound chain running the nuclear
            water wells network, now spanning the cyber operations domain.
          </motion.p>

          <motion.div
            variants={fade} initial="hidden" animate="show" transition={{ delay: 0.28 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            {[
              { label: '9 FAM-ZC Inventions',  color: 'border-cyan-500/40 text-cyan-400 bg-cyan-500/6' },
              { label: 'NIST SP 800-207 ZTA',   color: 'border-emerald-500/40 text-emerald-400 bg-emerald-500/6' },
              { label: 'CMMC L3',               color: 'border-violet-500/40 text-violet-400 bg-violet-500/6' },
              { label: 'Cross-Domain GPC-CR',   color: 'border-sky-500/40 text-sky-400 bg-sky-500/6' },
              { label: 'NW Wells Chain Bridge', color: 'border-amber-500/40 text-amber-400 bg-amber-500/6' },
            ].map(({ label, color }) => (
              <span key={label} className={`inline-flex items-center gap-1.5 border rounded-full px-3 py-1 text-xs font-mono ${color}`}>
                <ShieldCheck className="w-3 h-3" />
                {label}
              </span>
            ))}
          </motion.div>

          {/* Cross-domain bridge callout */}
          <motion.div
            variants={fade} initial="hidden" animate="show" transition={{ delay: 0.34 }}
            className="mt-8 max-w-2xl mx-auto rounded-xl border border-sky-500/25 bg-sky-500/5 p-5 text-left"
          >
            <div className="flex items-start gap-3">
              <GitMerge className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-sky-400 mb-1">
                  Same chain — nuclear wells + cyber ops
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  GPC-CR (#143) fuses the nuclear water monitoring chain (FAM-NW, GP-#132–#137)
                  with the SpiderClaw C2 chain and VeriGate frame chain under one Guardian Posse
                  Cross-Domain root per epoch. One receipt — the full operational posture across
                  water compliance, cyber relay, and frame integrity.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <ComplianceTicker />

      {/* Live C2 chain demo */}
      <C2ChainDemo />

      {/* Innovation cards */}
      <section className="max-w-5xl mx-auto px-6 py-12 border-t border-border/30">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/8 px-4 py-1.5 text-xs font-mono text-cyan-400 mb-4">
            <Zap className="w-3.5 h-3.5" />
            FAM-ZC — 9 cybersecurity chain innovations
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold">
            <PcmRtos /> Cybersecurity Innovations
          </h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-2xl mx-auto">
            Each innovation seals a cybersecurity event as a hardware-rooted CRTA receipt —
            extending the same PCM wear-epoch chain running nuclear water compliance.
          </p>
        </div>

        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          variants={{ show: { transition: { staggerChildren: 0.07 } } }}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: '-60px' }}
        >
          {ZC_INNOVATIONS.map((inv) => (
            <motion.div
              key={inv.id}
              variants={fade}
              className={`rounded-2xl border p-5 space-y-3 transition-colors hover:bg-muted/8 ${inv.border} ${inv.bg}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>
                  {inv.icon}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-[13px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>
                    {inv.id}
                  </span>
                  <span className="text-[13px] font-mono text-muted-foreground/50">
                    {inv.family}
                  </span>
                </div>
              </div>
              <div>
                <span className={`text-[13px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5 leading-snug">
                  {inv.title}
                </h3>
                <p className="text-[13px] font-mono text-muted-foreground/60 mt-1">
                  {inv.standard}
                </p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
              <p className={`text-[13px] font-mono ${inv.color} opacity-70`}>{inv.ext}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Chain bridges */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <div className="text-center mb-8">
          <h2 className="text-xl font-bold">Cross-Domain Chain Bridges</h2>
          <p className="text-sm text-muted-foreground mt-1">
            How FAM-ZC receipts link to the nuclear water wells chain and VeriGate frame chain
          </p>
        </div>
        <div className="space-y-4">
          {CHAIN_BRIDGES.map((b) => (
            <div key={b.to} className={`rounded-xl border p-5 ${b.color}`}>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="text-xs font-mono text-muted-foreground/60">{b.from}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span className="text-xs font-mono font-bold">{b.to}</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Compliance table */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <div className="text-center mb-8">
          <h2 className="text-xl font-bold">Compliance Mapping</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Each FAM-ZC receipt addresses a specific NIST / CMMC control
          </p>
        </div>
        <div className="rounded-xl border border-border/40 overflow-hidden">
          <div className="grid grid-cols-12 px-4 py-2 border-b border-border/40 bg-muted/10 text-[13px] font-mono uppercase tracking-widest text-muted-foreground/60">
            <span className="col-span-4">Standard</span>
            <span className="col-span-4">Clause</span>
            <span className="col-span-2">Receipt</span>
            <span className="col-span-2 text-right">Patent</span>
          </div>
          {COMPLIANCE_ROWS.map((r, i) => (
            <div
              key={i}
              className={`grid grid-cols-12 px-4 py-2.5 text-[13px] border-b border-border/20 last:border-0 ${i % 2 === 0 ? 'bg-muted/3' : ''}`}
            >
              <span className="col-span-4 font-mono text-foreground/70">{r.std}</span>
              <span className="col-span-4 text-muted-foreground">{r.clause}</span>
              <span className={`col-span-2 font-mono font-bold ${r.color}`}>{r.pcm}</span>
              <span className={`col-span-2 text-right font-mono ${r.color}`}>{r.id}</span>
            </div>
          ))}
        </div>
      </section>

      {/* SpiderClaw relay posture */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-t border-border/30">
        <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/4 p-7">
          <div className="flex items-start gap-4">
            <div className="inline-flex items-center justify-center h-12 w-12 shrink-0 rounded-lg bg-background/50 text-cyan-400">
              <Network className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                SpiderClaw Relay — Deployment Posture
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                SpiderClaw is the Guardian Posse cybersecurity relay at{' '}
                <a
                  href="https://gpcybersecurity.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-400 hover:underline"
                >
                  gpcybersecurity.com
                </a>
                . In C2 server deployment mode, Nucleus PCM compresses every
                outbound command frame, sealing the compressed payload as a CRTA receipt before relay.
                The same wear-epoch chain running nuclear water monitoring receipts runs every
                C2 packet — tampered frames diverge the chain on the next relay verification.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                {[
                  { label: 'Ingest',   val: 'Public browser C2 frame submission',  color: 'text-cyan-400' },
                  { label: 'Compact',  val: 'Nucleus PCM · 2.2×–5.8× ratio',       color: 'text-cyan-400' },
                  { label: 'Seal',     val: 'CRTA receipt · wear-epoch-rooted',    color: 'text-violet-400' },
                  { label: 'Relay',    val: 'SpiderClaw → gpcybersecurity.com',      color: 'text-emerald-400' },
                  { label: 'ZTA hop',  val: 'Per-segment ZTA-SR receipt',          color: 'text-emerald-400' },
                  { label: 'GPC root', val: 'Cross-domain bridge · FAM-ZC #143',   color: 'text-sky-400' },
                ].map(({ label, val, color }) => (
                  <div key={label} className="rounded-lg border border-border/40 bg-background/40 p-3">
                    <p className="text-muted-foreground/60 mb-1">{label}</p>
                    <p className={`${color} leading-tight`}>{val}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Honesty footer */}
      <section className="max-w-5xl mx-auto px-6 py-8 border-t border-border/30">
        <div className="flex items-start gap-3 rounded-xl border border-border/30 bg-muted/5 p-5">
          <Eye className="w-4 h-4 text-muted-foreground/50 shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-semibold text-foreground/70">Honesty tier. </span>
            The C2 chain demo on this page is browser-simulated using the same DJB2-seeded
            deterministic mock used across Nucleus demos — no live gpcybersecurity.com Fleet
            API traffic flows through it (Fleet API returns 403 until licensed deployment).
            The SpiderClaw Platform Registry is a separate, live mechanism: 6 GP platforms
            enrolled with real HMAC-SHA384 tokens; any enrolled platform POSTs a heartbeat
            and receives a chained PCM receipt in real time — see the{' '}
            <a href="/zeroclaw-platforms" className="text-cyan-400 hover:underline">Platform Hub</a>
            {' '}in Guardian QS.
            FAM-ZC inventions GP-#138–#143 (core) and GP-#144–#146 (gap/audit/reporting) are at{' '}
            <span className="font-mono text-cyan-400">submitted</span> stage — filed
            2026-07-07; stage flips to <span className="font-mono text-sky-400">pending</span> on
            USPTO receipt. CRTA math, PCM compression ratios, and ZTA attestation chain are
            real PCM constructions; production C2 deployment requires server-side Nucleus integration.
          </p>
        </div>
      </section>

      <footer className="border-t border-border/30 mt-8 py-8 text-center text-xs text-muted-foreground/40 font-mono">
        Guardian Posse™ SpiderClaw C2 Chain · FAM-ZC · GP-#138–#146 ·{' '}
        <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer" className="hover:text-cyan-400 transition-colors">
          gpcybersecurity.com
        </a>
      </footer>
    </div>
  );
}
