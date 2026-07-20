// SpiderClaw.tsx
// FAM-SW — SpiderClaw Local Deployment Agent
// GP-#560–#563 · PCM-CCCCXLVII–CCCCL

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'wouter';
import { ChevronDown, ChevronUp, Cpu, Shield, Activity, Network, Lock, CheckCircle2, AlertTriangle, ExternalLink } from 'lucide-react';
import { PATENT_560, PATENT_561, PATENT_562, PATENT_563 } from '@/lib/patent';

const CRIMSON = '#FF3B3B';
const AMBER   = '#FFB800';
const DARK    = '#0a0a0a';

// ── RTOS target nodes on the web ─────────────────────────────────────────────
const WEB_NODES = [
  { id: 'vxworks',   label: 'VxWorks',        angle: 0,   status: 'anchored' },
  { id: 'qnx',       label: 'QNX',            angle: 60,  status: 'anchored' },
  { id: 'freertos',  label: 'FreeRTOS',       angle: 120, status: 'anchored' },
  { id: 'safertos',  label: 'SafeRTOS',       angle: 180, status: 'verifying' },
  { id: 'linux',     label: 'Embedded Linux', angle: 240, status: 'anchored' },
  { id: 'baremetal', label: 'Bare Metal OT',  angle: 300, status: 'lacing' },
];

const RADII = [60, 110, 160];

function toXY(angle: number, r: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return { x: 200 + r * Math.cos(rad), y: 200 + r * Math.sin(rad) };
}

// ── Animated SVG Web ──────────────────────────────────────────────────────────
function SpiderWeb({ activeNode }: { activeNode: string | null }) {
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPulse(p => (p + 1) % 6), 900);
    return () => clearInterval(id);
  }, []);

  return (
    <svg viewBox="0 0 400 400" className="w-full max-w-sm mx-auto select-none" aria-hidden>
      {/* concentric rings */}
      {RADII.map((r, ri) => (
        <motion.polygon
          key={r}
          points={WEB_NODES.map(n => {
            const p = toXY(n.angle, r);
            return `${p.x},${p.y}`;
          }).join(' ')}
          fill="none"
          stroke={ri === 2 ? CRIMSON : AMBER}
          strokeWidth={ri === 2 ? 0.8 : 0.5}
          strokeOpacity={ri === 2 ? 0.5 : 0.25}
          animate={{ strokeOpacity: [ri === 2 ? 0.5 : 0.25, ri === 2 ? 0.85 : 0.45, ri === 2 ? 0.5 : 0.25] }}
          transition={{ duration: 3 + ri, repeat: Infinity, ease: 'easeInOut' }}
        />
      ))}

      {/* radial threads */}
      {WEB_NODES.map((node, i) => {
        const outer = toXY(node.angle, 165);
        const isActive = activeNode === node.id || pulse === i;
        return (
          <motion.line
            key={node.id}
            x1={200} y1={200}
            x2={outer.x} y2={outer.y}
            stroke={isActive ? CRIMSON : AMBER}
            strokeWidth={isActive ? 1.5 : 0.6}
            strokeOpacity={isActive ? 0.9 : 0.35}
            animate={isActive ? {
              strokeOpacity: [0.4, 0.95, 0.4],
              strokeWidth:   [1, 2, 1],
            } : {}}
            transition={{ duration: 0.8, repeat: isActive ? Infinity : 0 }}
          />
        );
      })}

      {/* outer nodes */}
      {WEB_NODES.map((node, ni) => {
        const pos = toXY(node.angle, 167);
        const isActive = activeNode === node.id;
        const color = node.status === 'anchored' ? AMBER
                    : node.status === 'verifying' ? CRIMSON
                    : '#00E5FF';
        return (
          <g key={node.id} transform={`translate(${pos.x},${pos.y})`}>
            {/* pulse ring — scale instead of r animation */}
            <motion.circle
              cx={0} cy={0} r={12}
              fill="none" stroke={color} strokeWidth={0.5}
              strokeOpacity={0.3}
              animate={{ scale: [1, 1.5, 1], opacity: [0.3, 0, 0.3] }}
              transition={{ duration: 2, repeat: Infinity, delay: ni * 0.3 }}
            />
            {/* solid node */}
            <motion.circle
              cx={0} cy={0} r={isActive ? 9 : 6}
              fill={DARK} stroke={color} strokeWidth={1.5}
              animate={isActive ? { scale: [1, 1.3, 1] } : { scale: 1 }}
              transition={{ duration: 0.9, repeat: isActive ? Infinity : 0 }}
            />
          </g>
        );
      })}

      {/* center genesis node */}
      <g transform="translate(200,200)">
        <motion.circle cx={0} cy={0} r={28} fill={DARK} stroke={CRIMSON} strokeWidth={2}
          animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.circle cx={0} cy={0} r={40} fill="none" stroke={CRIMSON} strokeWidth={0.8}
          strokeOpacity={0.3}
          animate={{ scale: [1, 1.25, 1], opacity: [0.3, 0, 0.3] }}
          transition={{ duration: 2.5, repeat: Infinity }}
        />
      </g>
      {/* claw icon — 3 converging lines */}
      {[[-8, -14, -2, 0], [0, -16, 0, 0], [8, -14, 2, 0]].map(([x1,y1,x2,y2], i) => (
        <motion.line key={i}
          x1={200+x1} y1={200+y1} x2={200+x2} y2={200+y2}
          stroke={CRIMSON} strokeWidth={2} strokeLinecap="round"
          animate={{ opacity: [0.7, 1, 0.7] }} transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.2 }}
        />
      ))}
      <motion.line x1={200-8} y1={200} x2={200+8} y2={200}
        stroke={CRIMSON} strokeWidth={1.5} strokeLinecap="round"
        animate={{ opacity: [0.6, 1, 0.6] }} transition={{ duration: 1.5, repeat: Infinity }}
      />
    </svg>
  );
}

// ── PCM inventions ────────────────────────────────────────────────────────────
const INVENTIONS = [
  {
    code:    'SCSL-CR',
    gp:      'GP-#560',
    pcm:     'PCM-CCCCXLVII',
    patent:  PATENT_560,
    title:   'SpiderClaw Site Lace',
    color:   AMBER,
    icon:    Network,
    summary: 'SpiderClaw begins every deployment with a site lace pass — a structured crawl of the local environment that discovers RTOS nodes, OT endpoints, AI inference hosts, and network segments. Each discovered asset is sealed into an SCSL-CR receipt before a single anchor is placed. No anchor may be issued for an asset absent from a committed SCSL-CR receipt, preventing shadow-node insertion.',
    claims: [
      'SCSL.1 — asset discovery binding: each discovered node sealed into chain before deployment',
      'SCSL.2 — topology hash: network segment adjacency map committed at lace time',
      'SCSL.3 — shadow-node prevention: anchor gate verifies asset presence in SCSL-CR',
      'SCSL.4 — re-lace delta: incremental updates produce a diff receipt chained to prior SCSL-CR',
    ],
    standards: 'NIST SP 800-82r3 §6.2 · IEC 62443-2-1 §4.2.3 · CMMC L2 AM.L2-3.1.1 · NERC CIP-005-7 R1',
  },
  {
    code:    'SCAW-CR',
    gp:      'GP-#561',
    pcm:     'PCM-CCCCXLVIII',
    patent:  PATENT_561,
    title:   'SpiderClaw Anchor Web',
    color:   CRIMSON,
    icon:    Lock,
    summary: 'After the site lace, SpiderClaw deploys a governance anchor on each discovered asset. SCAW-CR is the per-node anchor receipt — binding the node to the SpiderClaw genesis web. Every anchor binds the node to the lace root, ensuring no node can report governance receipts that predate its anchor issuance. The web is the set of all live SCAW-CR receipts. A broken anchor is a broken thread, immediately detectable.',
    claims: [
      'SCAW.1 — anchor binding: SCAW[node] chains to SCSL-CR root, preventing pre-anchor forgery',
      'SCAW.2 — RTOS profile seal: scheduler type, task count, and memory map bound at anchor time',
      'SCAW.3 — governance config commit: policy version and receipt cadence locked per node',
      'SCAW.4 — web membership proof: anchor receipt is the membership token for the SpiderClaw web',
    ],
    standards: 'IEC 61508-3 §7.4.10 · NIST SP 800-53r5 SC-3 · DO-178C §6.4 · CMMC L2 SC.L2-3.13.3',
  },
  {
    code:    'SCWV-CR',
    gp:      'GP-#562',
    pcm:     'PCM-CCCCXLIX',
    patent:  PATENT_562,
    title:   'SpiderClaw Web Verify',
    color:   '#00E5FF',
    icon:    Activity,
    summary: 'A governance web that cannot detect its own damage is not a web — it is a snapshot. SCWV-CR is SpiderClaw\'s continuous integrity pass: every anchor is re-challenged at a configured cadence. A node that fails a verify pass produces a broken-thread receipt instead of silence, preserving forensic evidence of when the web first degraded. Re-anchoring on recovery chains back to the SCWV-CR break record.',
    claims: [
      'SCWV.1 — freshness challenge: SCWV-CR binds a per-cycle freshness nonce, defeating replay',
      'SCWV.2 — broken-thread receipt: failed verify produces a sealed gap record, not silence',
      'SCWV.3 — re-anchor delta: recovery SCAW-CR chains back to the originating SCWV-CR break',
      'SCWV.4 — web health score: aggregate SCWV-CR pass rate is the live onsite posture metric',
    ],
    standards: 'NERC CIP-007-6 R3 · IEC 62443-3-3 SR 3.3 · NIST SP 800-137 §2.5 · 10 CFR 73.54 §(c)(4)',
  },
  {
    code:    'SCGN-CR',
    gp:      'GP-#563',
    pcm:     'PCM-CCCCL',
    patent:  PATENT_563,
    title:   'SpiderClaw Genesis Node',
    color:   '#8B5CF6',
    icon:    Shield,
    summary: 'The genesis node is the center of the SpiderClaw web — the master root receipt that cryptographically aggregates all SCAW-CR anchors and the SCSL-CR lace root into a single tamper-evident governance genesis. The genesis node is the artifact submitted to AIGoverner^RTOS as the local deployment attestation. All downstream governance receipts — TSOV-CR, ISRI-CR, MSOV-CR — anchor to SCGN-CR, making SpiderClaw the root of the entire onsite AIGoverner^RTOS chain.',
    claims: [
      'SCGN.1 — aggregate binding: SCGN-CR commits all SCAW-CR anchors in a Merkle fold',
      'SCGN.2 — lace-root binding: SCSL-CR topology root embedded in genesis, preventing topology swap',
      'SCGN.3 — AIGoverner^RTOS bridge: SCGN-CR is the designated SpiderClaw → QGOV-CR link',
      'SCGN.4 — deployment attestation: SCGN-CR is the artifact submitted for onsite certification',
    ],
    standards: 'NIST SP 800-155 · IEC 62443-2-3 §8 · CMMC L2 CA.L2-3.12.4 · DoD 8500.01 §3.4',
  },
];

// ── Live demo ─────────────────────────────────────────────────────────────────
type PhaseKey = 'idle' | 'lacing' | 'anchoring' | 'verifying' | 'genesis';

interface DemoState {
  phase: PhaseKey;
  log: string[];
  nodes: { id: string; status: 'pending' | 'laced' | 'anchored' | 'verified' }[];
  genesis: string | null;
}

const INITIAL: DemoState = {
  phase: 'idle',
  log: [],
  nodes: WEB_NODES.map(n => ({ id: n.id, status: 'pending' })),
  genesis: null,
};

async function hmac(prev: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new Uint8Array(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const buf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(prev + data));
  return Array.from(new Uint8Array(buf)).map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 12);
}

export default function SpiderClawPage() {
  const [open, setOpen]               = useState<number | null>(null);
  const [hoverNode, setHoverNode]     = useState<string | null>(null);
  const [demo, setDemo]               = useState<DemoState>(INITIAL);
  const [running, setRunning]         = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [demo.log]);

  async function runDeployment() {
    if (running) return;
    setRunning(true);
    setDemo(INITIAL);

    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
    const push  = (msg: string) => setDemo(d => ({ ...d, log: [...d.log, msg] }));

    // Phase 1 — Site Lace
    setDemo(d => ({ ...d, phase: 'lacing' }));
    push('▶  SCSL-CR  Initiating site lace pass…');
    let laceRoot = '0000000000000000';
    for (const node of WEB_NODES) {
      await sleep(320);
      laceRoot = await hmac(laceRoot, node.id + ':' + node.angle);
      push(`   SCSL[${node.label.padEnd(16)}] → ${laceRoot}`);
      setDemo(d => ({ ...d, nodes: d.nodes.map(n => n.id === node.id ? { ...n, status: 'laced' } : n) }));
    }
    push(`✔  SCSL-CR  Lace root committed: ${laceRoot}`);
    await sleep(400);

    // Phase 2 — Anchor Web
    setDemo(d => ({ ...d, phase: 'anchoring' }));
    push('▶  SCAW-CR  Deploying governance anchors…');
    const anchors: string[] = [];
    for (const node of WEB_NODES) {
      await sleep(350);
      const anchor = await hmac(laceRoot, node.id + ':anchored');
      anchors.push(anchor);
      push(`   SCAW[${node.label.padEnd(16)}] → ${anchor}`);
      setDemo(d => ({ ...d, nodes: d.nodes.map(n => n.id === node.id ? { ...n, status: 'anchored' } : n) }));
    }
    push(`✔  SCAW-CR  ${anchors.length} anchors deployed`);
    await sleep(400);

    // Phase 3 — Web Verify
    setDemo(d => ({ ...d, phase: 'verifying' }));
    push('▶  SCWV-CR  Running integrity verify pass…');
    const verifyResults: boolean[] = [];
    for (const node of WEB_NODES) {
      await sleep(280);
      const ok = true;
      verifyResults.push(ok);
      push(`   SCWV[${node.label.padEnd(16)}] → ${ok ? '✔ PASS' : '✘ FAIL'}`);
      setDemo(d => ({ ...d, nodes: d.nodes.map(n => n.id === node.id ? { ...n, status: 'verified' } : n) }));
    }
    const health = Math.round((verifyResults.filter(Boolean).length / verifyResults.length) * 100);
    push(`✔  SCWV-CR  Web health: ${health}%`);
    await sleep(400);

    // Phase 4 — Genesis Node
    setDemo(d => ({ ...d, phase: 'genesis' }));
    push('▶  SCGN-CR  Sealing genesis node…');
    let genesisRoot = laceRoot;
    for (const a of anchors) genesisRoot = await hmac(genesisRoot, a);
    const ts = new Date().toISOString();
    genesisRoot = await hmac(genesisRoot, ts);
    await sleep(500);
    push(`✔  SCGN-CR  Genesis node sealed: ${genesisRoot}`);
    push(`   Deployment timestamp: ${ts}`);
    push(`   AIGoverner^RTOS bridge: SCGN-CR → QGOV-CR ready`);
    push('');
    push('✦  SpiderClaw web is live. Onsite posture established.');

    setDemo(d => ({ ...d, genesis: genesisRoot }));
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">

      {/* ── Hero ─────────────────────────────────────────────────────────────── */}
      <section className="pt-24 pb-12 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
            <div className="flex items-center gap-3 mb-5">
              <div className="px-2 py-1 rounded text-[10px] font-mono tracking-widest font-bold border"
                style={{ borderColor: CRIMSON, color: CRIMSON }}>
                FAM-SW · GP-#560–#563
              </div>
              <div className="px-2 py-1 rounded text-[10px] font-mono tracking-widest font-bold border border-amber-500/40 text-amber-400">
                PCM-CCCCXLVII–CCCCL
              </div>
              <div className="px-2 py-1 rounded text-[10px] font-mono tracking-widest font-bold border border-violet-500/40 text-violet-400">
                ZERO ATOMBEAM IP
              </div>
            </div>

            <h1 className="text-5xl md:text-7xl font-black tracking-tight mb-4 leading-none">
              Spider<span style={{ color: CRIMSON }}>Claw™</span>
            </h1>
            <p className="text-xl md:text-2xl text-zinc-400 font-light max-w-3xl leading-relaxed mb-3">
              Local deployment agent for{' '}
              <span className="text-violet-400 font-semibold">AIGoverner^RTOS</span>.
              SpiderClaw crawls the site, laces the first threads, anchors governance
              to every RTOS node, and weaves the tamper-evident web before a single
              workload runs.
            </p>
            <p className="text-sm text-zinc-600 font-mono">
              SCSL-CR · SCAW-CR · SCWV-CR · SCGN-CR
            </p>
          </motion.div>
        </div>
      </section>

      {/* ── Web + Deploy Demo ─────────────────────────────────────────────────── */}
      <section className="py-10 px-6 border-y border-zinc-800/60">
        <div className="max-w-5xl mx-auto grid md:grid-cols-2 gap-10 items-start">

          {/* Left — animated web */}
          <div className="relative">
            <SpiderWeb activeNode={hoverNode} />

            {/* node labels */}
            <div className="absolute inset-0 pointer-events-none">
              {WEB_NODES.map(node => {
                const pos = toXY(node.angle, 167);
                const xPct = (pos.x / 400) * 100;
                const yPct = (pos.y / 400) * 100;
                const isLeft = xPct < 45;
                return (
                  <div
                    key={node.id}
                    className="absolute text-[9px] font-mono font-bold whitespace-nowrap pointer-events-auto cursor-default"
                    style={{
                      left: `${xPct}%`,
                      top:  `${yPct}%`,
                      transform: `translate(${isLeft ? '-108%' : '12%'}, -50%)`,
                      color: demo.nodes.find(n => n.id === node.id)?.status === 'verified' ? AMBER
                           : demo.nodes.find(n => n.id === node.id)?.status === 'anchored' ? CRIMSON
                           : '#71717a',
                    }}
                    onMouseEnter={() => setHoverNode(node.id)}
                    onMouseLeave={() => setHoverNode(null)}
                  >
                    {node.label}
                  </div>
                );
              })}
            </div>

            <div className="text-center mt-3">
              <span className="text-[10px] font-mono text-zinc-600">
                {demo.phase === 'idle'      && 'web dormant — awaiting deployment'}
                {demo.phase === 'lacing'    && 'SCSL-CR · site lace in progress…'}
                {demo.phase === 'anchoring' && 'SCAW-CR · anchoring nodes…'}
                {demo.phase === 'verifying' && 'SCWV-CR · verifying web integrity…'}
                {demo.phase === 'genesis'   && 'SCGN-CR · genesis node sealed ✦'}
              </span>
            </div>
          </div>

          {/* Right — live console */}
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden">
              <div className="px-4 py-2 border-b border-zinc-800 flex items-center justify-between">
                <span className="text-[10px] font-mono text-zinc-500 tracking-widest">SPIDERCLAW · DEPLOYMENT CONSOLE</span>
                {demo.genesis && (
                  <CheckCircle2 className="w-4 h-4" style={{ color: AMBER }} />
                )}
              </div>
              <div ref={logRef}
                className="h-64 overflow-y-auto p-4 font-mono text-[10px] leading-relaxed space-y-0.5"
                style={{ color: '#a1a1aa' }}>
                {demo.log.length === 0 && (
                  <span className="text-zinc-700">Waiting for deployment trigger…</span>
                )}
                {demo.log.map((line, i) => (
                  <div key={i}
                    style={{
                      color: line.startsWith('✦') ? AMBER
                           : line.startsWith('✔') ? '#4ade80'
                           : line.startsWith('▶') ? CRIMSON
                           : '#71717a',
                    }}>
                    {line}
                  </div>
                ))}
                {running && (
                  <motion.div
                    className="inline-block w-1.5 h-3 ml-1"
                    style={{ backgroundColor: CRIMSON }}
                    animate={{ opacity: [1, 0, 1] }}
                    transition={{ duration: 0.8, repeat: Infinity }}
                  />
                )}
              </div>
            </div>

            <button
              onClick={runDeployment}
              disabled={running}
              className="w-full py-3 rounded-xl font-bold tracking-wide text-sm transition-all disabled:opacity-40"
              style={{
                background: running ? '#1a0505' : `linear-gradient(135deg, ${CRIMSON}, #b91c1c)`,
                border: `1px solid ${CRIMSON}40`,
                color: 'white',
              }}
            >
              {running ? 'Deploying SpiderClaw…' : demo.genesis ? 'Re-deploy SpiderClaw' : '▶ Deploy SpiderClaw'}
            </button>

            {demo.genesis && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border p-4 text-xs font-mono"
                style={{ borderColor: `${AMBER}40`, background: '#0d0a00' }}
              >
                <div className="text-amber-500 font-bold mb-1">SCGN-CR · GENESIS NODE</div>
                <div className="text-zinc-400 break-all">{demo.genesis}</div>
                <div className="text-zinc-600 mt-2 text-[10px]">
                  AIGoverner^RTOS bridge ready → QGOV-CR
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </section>

      {/* ── How the web gets built ────────────────────────────────────────────── */}
      <section className="py-14 px-6">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-8 tracking-tight">
            How SpiderClaw builds the governance web
          </h2>
          <div className="grid md:grid-cols-4 gap-5">
            {[
              { step: '01', label: 'Site Lace', desc: 'Crawls every local node, seals the topology map into SCSL-CR before a single anchor is placed', color: AMBER, icon: Network },
              { step: '02', label: 'Anchor Web', desc: 'Deploys a governance anchor on each discovered RTOS node — every anchor chains to the lace root', color: CRIMSON, icon: Lock },
              { step: '03', label: 'Web Verify', desc: 'Continuously re-challenges each anchor — broken threads produce sealed gap records, not silence', color: '#00E5FF', icon: Activity },
              { step: '04', label: 'Genesis Node', desc: 'Seals all anchors into a single root artifact, bridges to AIGoverner^RTOS via QGOV-CR', color: '#8B5CF6', icon: Shield },
            ].map(({ step, label, desc, color, icon: Icon }) => (
              <div key={step} className="rounded-xl border border-zinc-800 p-5 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono font-bold" style={{ color }}>{step}</span>
                  <Icon className="w-4 h-4" style={{ color }} />
                </div>
                <div className="font-bold text-sm">{label}</div>
                <div className="text-xs text-zinc-500 leading-relaxed">{desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Invention cards ───────────────────────────────────────────────────── */}
      <section className="py-10 px-6 bg-zinc-950/50">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-2 tracking-tight">Patent Family FAM-SW</h2>
          <p className="text-sm text-zinc-500 mb-8">4 inventions · Guardian Posse IP only · Zero AtomBeam content</p>
          <div className="space-y-3">
            {INVENTIONS.map((inv, i) => {
              const Icon = inv.icon;
              const isOpen = open === i;
              return (
                <div key={inv.code}
                  className="rounded-xl border border-zinc-800 overflow-hidden"
                  style={{ borderColor: isOpen ? `${inv.color}40` : undefined }}>
                  <button
                    className="w-full flex items-center gap-4 px-5 py-4 text-left hover:bg-zinc-900/60 transition-colors"
                    onClick={() => setOpen(isOpen ? null : i)}
                  >
                    <Icon className="w-5 h-5 shrink-0" style={{ color: inv.color }} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold" style={{ color: inv.color }}>{inv.code}</span>
                        <span className="text-zinc-600 text-xs font-mono">{inv.gp}</span>
                        <span className="text-zinc-700 text-xs font-mono">{inv.pcm}</span>
                      </div>
                      <div className="font-semibold text-sm mt-0.5">{inv.title}</div>
                    </div>
                    <div className="text-xs font-mono px-2 py-0.5 rounded border shrink-0"
                      style={{ borderColor: `${inv.color}40`, color: inv.color }}>
                      {inv.patent.stage}
                    </div>
                    {isOpen ? <ChevronUp className="w-4 h-4 text-zinc-600 shrink-0" /> : <ChevronDown className="w-4 h-4 text-zinc-600 shrink-0" />}
                  </button>

                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 border-t border-zinc-800/60">
                          <p className="text-sm text-zinc-400 leading-relaxed mt-4 mb-4">{inv.summary}</p>
                          <div className="space-y-1.5 mb-4">
                            {inv.claims.map(c => (
                              <div key={c} className="flex items-start gap-2 text-xs text-zinc-500">
                                <span className="mt-0.5 shrink-0 font-mono" style={{ color: inv.color }}>›</span>
                                <span>{c}</span>
                              </div>
                            ))}
                          </div>
                          <div className="text-[10px] font-mono text-zinc-700 pt-3 border-t border-zinc-800/40">
                            {inv.standards}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Bridge bar ───────────────────────────────────────────────────────── */}
      <section className="py-10 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="rounded-xl border p-6"
            style={{ borderColor: `${CRIMSON}30`, background: 'linear-gradient(135deg, #0d0000, #0a0a0a)' }}>
            <div className="flex items-start justify-between gap-6 flex-wrap">
              <div>
                <div className="text-xs font-mono font-bold mb-2" style={{ color: CRIMSON }}>
                  GOVERNANCE CHAIN BRIDGE
                </div>
                <p className="text-sm text-zinc-400 max-w-xl leading-relaxed">
                  SpiderClaw's genesis node (SCGN-CR) bridges directly into{' '}
                  <strong className="text-violet-400">AIGoverner^RTOS · QGOV-CR</strong> — the Quadradisic
                  Governer sovereignty root. Once SCGN-CR is submitted, all four RTOS governance pillars
                  (Task Sovereignty, ISR Integrity, Memory Sovereignty, Temporal Proof) are pre-authorized
                  for the site. SpiderClaw is the onsite bootstrap; AIGoverner^RTOS is the standing governance layer.
                </p>
              </div>
              <div className="flex flex-col gap-2 shrink-0">
                <a href="/aigoverner-rtos" className="flex items-center gap-2 text-xs font-mono text-violet-400 hover:text-violet-300 transition-colors">
                  <ExternalLink className="w-3 h-3" />
                  AIGoverner^RTOS
                </a>
                <a href="/nucleus-aigoverner-rtos" className="flex items-center gap-2 text-xs font-mono text-violet-400 hover:text-violet-300 transition-colors">
                  <ExternalLink className="w-3 h-3" />
                  Nucleus Bridge
                </a>
                <a href="/aigoverner-rtos-fips" className="flex items-center gap-2 text-xs font-mono text-violet-400 hover:text-violet-300 transition-colors">
                  <ExternalLink className="w-3 h-3" />
                  FIPS Boundary
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer nav ───────────────────────────────────────────────────────── */}
      <div className="px-6 pb-16">
        <div className="max-w-5xl mx-auto flex items-center gap-4 flex-wrap">
          <a href="/ai-governer" className="text-xs font-mono text-zinc-600 hover:text-zinc-400 transition-colors">← AI Governer Hub</a>
          <span className="text-zinc-800">·</span>
          <a href="/aigoverner-rtos" className="text-xs font-mono text-zinc-600 hover:text-zinc-400 transition-colors">RTOS Quadradisic Governer</a>
          <span className="text-zinc-800">·</span>
          <a href="/aigoverner-rtos-maritime" className="text-xs font-mono text-zinc-600 hover:text-zinc-400 transition-colors">Maritime Extension</a>
        </div>
      </div>
    </div>
  );
}
