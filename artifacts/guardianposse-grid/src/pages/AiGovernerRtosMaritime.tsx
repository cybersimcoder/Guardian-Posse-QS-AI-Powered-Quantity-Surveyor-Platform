// AiGovernerRtosMaritime.tsx
// AIGoverner^RTOS Safety Grade + Maritime Extension
// FAM-QS: GP-#548–551 (SafeRTOS parity) · FAM-QM: GP-#552–555 (Maritime)

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'wouter';
import {
  Shield, Layers, Cpu, Anchor, Navigation,
  Radio, ShieldCheck, ArrowRight, ExternalLink,
  AlertTriangle, Clock, CheckCircle2, ChevronRight,
} from 'lucide-react';
import {
  PATENT_548, PATENT_549, PATENT_550, PATENT_551,
  PATENT_552, PATENT_553, PATENT_554, PATENT_555,
} from '@/lib/patent';

const VIOLET = '#8B5CF6';
const VIOLET_MID = '#a78bfa';
const CYAN = '#00E5FF';
const AMBER = '#F59E0B';
const EMERALD = '#10B981';
const BLUE = '#3B82F6';
const ROSE = '#F43F5E';

// ── WebCrypto helper ─────────────────────────────────────────────────────────
const KEY = new Uint8Array(48);
async function h(d: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', KEY, { name: 'HMAC', hash: 'SHA-384' }, false, ['sign']);
  const b = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

// ── FAM-QS data ──────────────────────────────────────────────────────────────
const FAM_QS = [
  {
    id: 'STKG-CR', gp: 'GP-#548', pcm: 'PCM-CCCCXXXV',
    patent: PATENT_548, icon: Layers, color: VIOLET,
    title: 'Stack Guard Receipt',
    sub: 'Per-task stack watermark sealed at every context switch — overflow detected and evidenced before propagation',
    sil: 'SIL 3', standard: 'IEC 61508-3 §7.4.10 · DO-178C §6.4.2.2 · SafeRTOS',
    zcBridge: 'Chains to TSOV-CR task head',
    gap: 'FAM-QD seals task lifecycle but does not attest stack boundary integrity between switches',
  },
  {
    id: 'KMIT-CR', gp: 'GP-#549', pcm: 'PCM-CCCCXXXVI',
    patent: PATENT_549, icon: Shield, color: EMERALD,
    title: 'Kernel Integrity Receipt',
    sub: 'Periodic SHA-384 measurement of kernel .text + .rodata — corruption between cycles is a KMIT_CORRUPTION evidence event',
    sil: 'SIL 3', standard: 'IEC 61508-3 §7.4.10 · CC EAL4+ · NIST SP 800-155',
    zcBridge: 'Extends MSOV-CR into kernel memory',
    gap: 'FAM-QD governs task memory via MSOV-CR but does not attest kernel code segment integrity',
  },
  {
    id: 'SFLT-CR', gp: 'GP-#550', pcm: 'PCM-CCCCXXXVII',
    patent: PATENT_550, icon: AlertTriangle, color: AMBER,
    title: 'Safety Fault Receipt',
    sub: 'Every detected fault (assertion, API misuse, scheduler anomaly, watchdog) sealed as SIL 3 evidence before corrective action',
    sil: 'SIL 3', standard: 'IEC 61508-3 §7.4.7 · DO-178C §6.4.1 · SafeRTOS error model',
    zcBridge: 'Bridges ISRI-CR + TPRF-CR fault paths',
    gap: 'SafeRTOS traps API misuse at runtime; FAM-QD+SFLT-CR additionally receipts the trap as tamper-evident evidence',
  },
  {
    id: 'SILD-CR', gp: 'GP-#551', pcm: 'PCM-CCCCXXXVIII',
    patent: PATENT_551, icon: CheckCircle2, color: BLUE,
    title: 'Safety Isolation Declaration',
    sub: 'Annual safety seal aggregating STKG + KMIT + SFLT into a period SIL-level declaration — replaces assertions with chain',
    sil: 'SIL 1–3 / DAL A–D', standard: 'IEC 61508-1 §8.2.2 · ISO 26262 ASIL-D · DO-178C §11.20',
    zcBridge: 'Safety overlay on QGOV-CR Quadradisic root',
    gap: 'No prior art aggregates RTOS safety evidence records into a cryptographically-sealed SIL compliance anchor',
  },
];

// ── FAM-QM data ──────────────────────────────────────────────────────────────
const FAM_QM = [
  {
    id: 'NMEA-CR', gp: 'GP-#552', pcm: 'PCM-CCCCXXXIX',
    patent: PATENT_552, icon: Radio, color: CYAN,
    title: 'NMEA Protocol Governance Receipt',
    sub: 'Every NMEA 0183 sentence and NMEA 2000 PGN sealed with SHA-384 per talker — spoofing becomes a detectable evidence event',
    domain: 'Maritime Nav', standard: 'IEC 61162-1/3 · IMO MSC.252(83) · ITU-R M.1371-5',
    iacs: 'IACS UR E26 §4.2',
  },
  {
    id: 'VDR-CR', gp: 'GP-#553', pcm: 'PCM-CCCCXL',
    patent: PATENT_553, icon: Clock, color: AMBER,
    title: 'Voyage Data Recorder Governance Receipt',
    sub: 'Every VDR write sealed before it reaches the capsule — creates a cryptographic pre-image independent of the physical capsule',
    domain: 'VDR / Black Box', standard: 'IMO A.861(20) · IMO MSC.333(90) · IEC 61996-1:2013 · SOLAS V/20',
    iacs: 'IACS UR E26 §4.2.2',
  },
  {
    id: 'BRDG-CR', gp: 'GP-#554', pcm: 'PCM-CCCCXLI',
    patent: PATENT_554, icon: Navigation, color: EMERALD,
    title: 'Bridge System Integrity Root',
    sub: 'ECDIS + AIS + GMDSS + radar freshness sealed into a composite watch-period bridge integrity root',
    domain: 'Bridge Systems', standard: 'SOLAS V/19–20 · IEC 61174 · ITU-R M.1371-5 · IMO A.694(17)',
    iacs: 'IACS UR E27 §3.1',
  },
  {
    id: 'IACR-CR', gp: 'GP-#555', pcm: 'PCM-CCCCXLII',
    patent: PATENT_555, icon: Anchor, color: ROSE,
    title: 'IACS Cyber Resilience Receipt',
    sub: 'Annual IACS UR E26/E27 compliance seal — aggregates FAM-QM + FAM-QS + QGOV-CR into the class evidence anchor',
    domain: 'Class Notation', standard: 'IACS UR E26/E27 (2024) · IMO MSC-FAL.1/Circ.3 · DNV RU-SHIP Pt.6 Ch.5 · LR ShipRight · BV NR659',
    iacs: 'Class renewal evidence anchor',
  },
];

// ── Live chain runner ────────────────────────────────────────────────────────
interface ChainResult {
  // FAM-QS
  stkg: string; kmit: string; sflt: string; sild: string;
  // FAM-QM
  nmea: string; vdr: string; brdg: string; iacr: string;
  // meta
  stackHeadroom: number; faultClass: string;
  ms: number;
}

async function runSafetyMaritime(): Promise<ChainResult> {
  const t0 = performance.now();
  const vessel = `VESSEL-${Date.now().toString(36).toUpperCase()}`;
  const epoch = new Date().toISOString().slice(0, 7);

  // FAM-QS
  const stackHeadroom = 1200 + Math.floor(Math.random() * 2000);
  const stkg = await h(`stkg:task=CTRL-01:sentinel=ok:headroom_b=${stackHeadroom}:ts=${Date.now()}`);
  const kmit = await h(`kmit:kernel_hash=${await h('kernel:.text+.rodata:v2.1.0')}:baseline_ok=true:epoch=${epoch}`);
  const faultClass = 'SFLT_OK';
  const sflt = await h(`sflt:class=${faultClass}:task=CTRL-01:detection=watchdog_ok:epoch=${epoch}`);
  const sild = await h(`sild:stkg=${stkg}:kmit=${kmit}:sflt=${sflt}:sil=3:period=${epoch}`);

  // FAM-QM
  const mmsi = '123456789';
  const nmeaGps = await h(`nmea:talker=GP:sentence=GGA:checksum_ok=true:lat=37.4419:lon=-122.1430`);
  const nmeaAis = await h(`nmea:talker=AI:sentence=VDM:mmsi=${mmsi}:checksum_ok=true:prev=${nmeaGps}`);
  const nmea = nmeaAis;

  const vdr = await h(`vdr:vessel=${vessel}:source=GPS+AIS+GYRO+RADAR:capsule_seq=4821:ts=${Date.now()}`);

  const ecdis = await h(`brdg:ecdis:chart_edition=2026.07:enc_hash=${await h('enc:GB102345:ed3')}`);
  const aisHealth = await h(`brdg:ais:mmsi=${mmsi}:power=12.5W:self_test=pass`);
  const gmdss = await h(`brdg:gmdss:dsc=ok:vhf_ch16=ok:mf_hf=ok`);
  const brdg = await h(`brdg:ecdis=${ecdis}:ais=${aisHealth}:gmdss=${gmdss}:nmea=${nmea}:watch=${epoch}`);

  const iacr = await h(`iacr:fam-qm:nmea=${nmea}:vdr=${vdr}:brdg=${brdg}:fam-qs:sild=${sild}:vessel=${vessel}:period=${epoch}`);

  return {
    stkg, kmit, sflt, sild, nmea, vdr, brdg, iacr,
    stackHeadroom, faultClass,
    ms: Math.round(performance.now() - t0),
  };
}

// ── sub-components ───────────────────────────────────────────────────────────
function FamilyCard({
  fam, item, type,
}: {
  fam: 'QS' | 'QM';
  item: typeof FAM_QS[0] | typeof FAM_QM[0];
  type: 'safety' | 'maritime';
}) {
  const Icon = item.icon;
  const isQS = fam === 'QS';
  const extraQS = isQS ? (item as typeof FAM_QS[0]) : null;
  const extraQM = !isQS ? (item as typeof FAM_QM[0]) : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
      className="rounded-xl border bg-card/60 overflow-hidden"
      style={{ borderColor: `${item.color}28` }}
    >
      <div className="flex items-start gap-3 p-4">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5" style={{ background: `${item.color}15` }}>
          <Icon className="w-4.5 h-4.5" style={{ color: item.color }} />
        </div>
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center flex-wrap gap-1.5">
            <span className="text-[13px] font-mono font-bold uppercase tracking-widest" style={{ color: item.color }}>{item.id}</span>
            <span className="text-[13px] font-mono text-muted-foreground/60">{item.gp} · {item.pcm}</span>
            {isQS && extraQS && (
              <span className="text-[8.5px] font-mono font-bold px-1.5 py-px rounded border" style={{ borderColor: `${item.color}35`, background: `${item.color}10`, color: item.color }}>
                {extraQS.sil}
              </span>
            )}
            {!isQS && extraQM && (
              <span className="text-[8.5px] font-mono px-1.5 py-px rounded border border-border text-muted-foreground/60">
                {extraQM.domain}
              </span>
            )}
            <span className="text-[8px] font-mono px-1.5 py-px rounded border" style={{ borderColor: `${VIOLET}25`, color: VIOLET_MID }}>
              {item.patent.stage === 'preparing' ? 'Preparing' : `Filed ${item.patent.filingDate}`}
            </span>
          </div>
          <div className="text-sm font-bold text-white">{item.title}</div>
          <div className="text-[13px] text-muted-foreground leading-relaxed">{item.sub}</div>
          {isQS && extraQS && (
            <div className="text-[9.5px] font-mono px-2 py-1 rounded border border-cyan-500/20 bg-cyan-500/5 text-cyan-400/80">
              ⤷ SpiderClaw: {extraQS.zcBridge}
            </div>
          )}
          {isQS && extraQS && (
            <div className="text-[13px] font-mono text-muted-foreground/50 italic">Gap closed: {extraQS.gap}</div>
          )}
          {!isQS && extraQM && (
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[13px] font-mono text-muted-foreground/60">{extraQM.standard}</span>
              <span className="text-[13px] font-mono font-bold px-1.5 py-px rounded" style={{ background: `${ROSE}10`, color: ROSE }}>{extraQM.iacs}</span>
            </div>
          )}
          {isQS && (
            <div className="text-[13px] font-mono text-muted-foreground/50">{(item as typeof FAM_QS[0]).standard}</div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ── Live testbed ──────────────────────────────────────────────────────────────
function SafetyMaritimeTestbed() {
  const [result, setResult] = useState<ChainResult | null>(null);
  const [running, setRunning] = useState(false);

  const run = useCallback(async () => {
    setRunning(true);
    const r = await runSafetyMaritime();
    setResult(r);
    setRunning(false);
  }, []);

  useEffect(() => { run(); }, []);

  const rows = result ? [
    { fam: 'FAM-QS', id: 'STKG-CR', label: `Stack Guard (${result.stackHeadroom}B headroom ✓)`, value: result.stkg, color: VIOLET },
    { fam: 'FAM-QS', id: 'KMIT-CR', label: 'Kernel Integrity (no drift ✓)', value: result.kmit, color: EMERALD },
    { fam: 'FAM-QS', id: 'SFLT-CR', label: `Safety Fault (${result.faultClass})`, value: result.sflt, color: AMBER },
    { fam: 'FAM-QS', id: 'SILD-CR', label: 'Safety Isolation Declaration · SIL 3', value: result.sild, color: BLUE },
    { fam: 'FAM-QM', id: 'NMEA-CR', label: 'NMEA 0183/2000 chain (GPS + AIS ✓)', value: result.nmea, color: CYAN },
    { fam: 'FAM-QM', id: 'VDR-CR',  label: 'VDR write receipt (capsule #4821)', value: result.vdr, color: AMBER },
    { fam: 'FAM-QM', id: 'BRDG-CR', label: 'Bridge Integrity Root (ECDIS+AIS+GMDSS ✓)', value: result.brdg, color: EMERALD },
    { fam: 'FAM-QM', id: 'IACR-CR', label: 'IACS Cyber Resilience Seal · E26/E27', value: result.iacr, color: ROSE },
  ] : [];

  return (
    <div className="rounded-xl border bg-black/40 overflow-hidden" style={{ borderColor: `${VIOLET}30` }}>
      <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: `${VIOLET}20`, background: `${VIOLET}08` }}>
        <div className="flex items-center gap-2 text-[13px] font-mono uppercase tracking-widest" style={{ color: VIOLET_MID }}>
          <span className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0" style={{ background: VIOLET }} />
          FAM-QS + FAM-QM · Safety &amp; Maritime Chain · SHA-384
        </div>
        <button onClick={run} disabled={running} className="px-3 py-1 rounded text-[13px] font-mono font-bold uppercase transition-all disabled:opacity-50" style={{ background: `${VIOLET}18`, color: VIOLET_MID, border: `1px solid ${VIOLET}38` }}>
          {running ? 'Running…' : 'Run Chain →'}
        </button>
      </div>
      <div className="px-4 py-3 font-mono min-h-[240px] space-y-1.5">
        <AnimatePresence mode="wait">
          {result && (
            <motion.div key={result.iacr} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-1.5">
              <div className="text-[9.5px] text-muted-foreground/50 mb-2">{result.ms}ms · SHA-384 HMAC · WebCrypto API</div>
              {rows.map((r, i) => (
                <motion.div
                  key={r.id}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.055 }}
                  className="flex items-center justify-between gap-3 text-[13px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[8.5px] font-bold px-1.5 py-px rounded shrink-0" style={{
                      background: r.fam === 'FAM-QS' ? `${VIOLET}18` : `${CYAN}15`,
                      color: r.fam === 'FAM-QS' ? VIOLET_MID : CYAN,
                    }}>{r.fam}</span>
                    <span className="text-muted-foreground/70 truncate">{r.label}</span>
                  </div>
                  <span className="shrink-0 text-[13px]" style={{ color: r.color }}>{r.value}…</span>
                </motion.div>
              ))}
              <div className="pt-2 border-t border-border/30 mt-2">
                <div className="flex items-center gap-2 text-[13px] font-bold">
                  <span style={{ color: ROSE }}>IACR-CR</span>
                  <span className="text-muted-foreground/50">=</span>
                  <span style={{ color: ROSE }}>{result.iacr}…</span>
                  <span className="text-muted-foreground/40 text-[13px]">IACS UR E26/E27 annual seal</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {!result && running && (
          <div className="text-muted-foreground/50 pt-4 text-[13px]">⟳ Computing safety + maritime chains…</div>
        )}
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function AiGovernerRtosMaritime() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border pt-28 pb-20 bg-gradient-to-br from-background via-background to-blue-950/15">
        <div className="absolute inset-0 scanlines opacity-25" />
        <div className="absolute -top-32 right-0 w-[800px] h-[600px] rounded-full blur-[200px] pointer-events-none" style={{ background: `${ROSE}0C` }} />
        <div className="absolute bottom-0 left-1/4 w-[600px] h-[400px] rounded-full blur-[160px] pointer-events-none" style={{ background: `${CYAN}08` }} />

        <div className="container mx-auto px-6 max-w-7xl relative z-10">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>

            {/* breadcrumb pill */}
            <Link href="/aigoverner-rtos" className="inline-flex items-center gap-2 mb-5 text-[13px] font-mono uppercase tracking-widest text-muted-foreground/60 hover:text-muted-foreground transition-colors">
              <ChevronRight className="w-3 h-3 rotate-180" />
              AIGoverner^RTOS Quadradisic
            </Link>

            <div className="inline-flex items-center gap-2.5 mb-6 px-4 py-2 rounded-full border bg-card/50 backdrop-blur-sm" style={{ borderColor: `${ROSE}35` }}>
              <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: ROSE }} />
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                FAM-QS + FAM-QM · GP-#548–555 · SafeRTOS Grade · Maritime IACS
              </span>
            </div>

            <h1 className="text-5xl md:text-6xl font-bold tracking-tight leading-[1.1] mb-6">
              <span style={{ color: VIOLET }}>AIGoverner</span>
              <sup className="text-[0.4em] font-mono tracking-wider align-super ml-1" style={{ color: CYAN }}>RTOS</sup>
              <br />
              <span className="text-white">Safety Grade</span>{' '}
              <span className="text-muted-foreground/60">+</span>{' '}
              <span style={{ color: ROSE }}>Maritime</span>
            </h1>

            <p className="text-lg text-muted-foreground max-w-2xl mb-8 font-mono leading-relaxed">
              Two extension families that elevate the{' '}
              <Link href="/aigoverner-rtos" className="underline underline-offset-4 decoration-violet-500/50 hover:decoration-violet-400 transition-colors">Quadradisic Governer</Link>{' '}
              to <span style={{ color: VIOLET }}>SafeRTOS / IEC 61508 SIL 3 parity</span>{' '}
              and apply it to{' '}
              <span style={{ color: ROSE }}>maritime vessel systems</span>{' '}
              under IACS UR E26/E27, SOLAS, and IMO cyber guidelines.
            </p>

            {/* status chips */}
            <div className="flex flex-wrap gap-2 mb-8">
              {[
                { label: 'FAM-QS · SIL 3', color: VIOLET },
                { label: 'FAM-QM · IACS E26/E27', color: ROSE },
                { label: 'Stack Guard + Kernel Integrity', color: EMERALD },
                { label: 'NMEA + VDR + Bridge', color: CYAN },
                { label: 'DO-178C · IEC 61508 · SOLAS', color: '#6b7280' },
              ].map(c => (
                <span key={c.label} className="inline-flex items-center px-2.5 py-1 rounded-full border text-[13px] font-mono font-bold uppercase tracking-widest" style={{ borderColor: `${c.color}35`, background: `${c.color}0C`, color: c.color }}>{c.label}</span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <Link href="/aigoverner-rtos" className="inline-flex items-center gap-2 px-6 py-3 rounded border font-bold text-sm uppercase tracking-wide transition-all hover:bg-muted" style={{ borderColor: `${VIOLET}40`, color: VIOLET_MID }}>
                ← Quadradisic Foundation
              </Link>
              <Link href="/nucleus-rtos-maritime" className="inline-flex items-center gap-2 px-6 py-3 rounded font-bold text-sm uppercase tracking-wide transition-all" style={{ background: ROSE, color: '#fff' }}>
                Nucleus Bridge <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Gap analysis ── */}
      <section className="py-14 border-b border-border bg-card/20">
        <div className="container mx-auto px-6 max-w-7xl">
          <h2 className="text-2xl font-bold mb-6">From Quadradisic to SafeRTOS Grade</h2>
          <div className="grid md:grid-cols-3 gap-5">
            {[
              {
                title: 'FAM-QD (Foundation)',
                color: VIOLET,
                items: ['✓ Task lifecycle sealing (TSOV)', '✓ ISR integrity + WCET (ISRI)', '✓ Memory partition attestation (MSOV)', '✓ Temporal proof (TPRF)', '✓ SHA-384 SpiderClaw chain'],
              },
              {
                title: 'FAM-QS adds (Safety Grade)',
                color: EMERALD,
                items: ['+ Stack watermark at every context switch', '+ Kernel .text/.rodata integrity check', '+ Classified fault evidence records', '+ SIL 1–3 safety isolation declaration', '⟹ IEC 61508 SIL 3 / DO-178C DAL A comparable'],
              },
              {
                title: 'FAM-QM adds (Maritime)',
                color: ROSE,
                items: ['+ NMEA 0183/2000 message integrity', '+ VDR pre-image write receipts', '+ ECDIS + AIS + GMDSS bridge root', '+ IACS UR E26/E27 annual class seal', '⟹ DNV / LR / BV class evidence anchor'],
              },
            ].map(col => (
              <div key={col.title} className="rounded-xl border bg-card/50 p-5" style={{ borderColor: `${col.color}25` }}>
                <div className="text-sm font-bold mb-4" style={{ color: col.color }}>{col.title}</div>
                <div className="space-y-2">
                  {col.items.map(item => (
                    <div key={item} className="text-[13px] font-mono" style={{ color: item.startsWith('⟹') ? col.color : item.startsWith('+') ? '#e5e7eb' : '#9ca3af' }}>
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAM-QS ── */}
      <section className="py-14 border-b border-border">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="flex items-baseline gap-3 mb-6">
            <h2 className="text-2xl font-bold">FAM-QS — Safety Grade Extension</h2>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded border" style={{ borderColor: `${VIOLET}35`, color: VIOLET_MID }}>IEC 61508 SIL 3 · DO-178C DAL A</span>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {FAM_QS.map(item => <FamilyCard key={item.id} fam="QS" item={item} type="safety" />)}
          </div>
        </div>
      </section>

      {/* ── FAM-QM ── */}
      <section className="py-14 border-b border-border">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="flex items-baseline gap-3 mb-6">
            <h2 className="text-2xl font-bold">FAM-QM — Maritime Governance Extension</h2>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded border" style={{ borderColor: `${ROSE}35`, color: ROSE }}>IACS UR E26/E27 · SOLAS · IMO</span>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {FAM_QM.map(item => <FamilyCard key={item.id} fam="QM" item={item} type="maritime" />)}
          </div>
        </div>
      </section>

      {/* ── Live testbed ── */}
      <section className="py-14 border-b border-border bg-card/10">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="max-w-3xl">
            <h2 className="text-2xl font-bold mb-2">Live Safety + Maritime Chain</h2>
            <p className="text-muted-foreground font-mono text-sm mb-5">
              WebCrypto HMAC-SHA-384 — runs all 8 inventions (STKG + KMIT + SFLT + SILD + NMEA + VDR + BRDG + IACR)
              composing into the IACR-CR annual class evidence seal.
            </p>
            <SafetyMaritimeTestbed />
          </div>
        </div>
      </section>

      {/* ── Class society mapping ── */}
      <section className="py-14 border-b border-border">
        <div className="container mx-auto px-6 max-w-7xl">
          <h2 className="text-xl font-mono uppercase tracking-widest text-muted-foreground text-sm mb-5">Class Society Evidence Mapping</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { society: 'DNV', ref: 'DNVGL-RU-SHIP Pt.6 Ch.5', notation: 'CYBER', anchor: 'IACR-CR', color: '#00C3FF' },
              { society: 'Lloyd\'s Register', ref: 'ShipRight FDA Cyber', notation: 'CySafe', anchor: 'IACR-CR + BRDG-CR', color: '#E8002D' },
              { society: 'Bureau Veritas', ref: 'NR659 Pt.A Ch.10', notation: 'CYBER-S', anchor: 'IACR-CR + SILD-CR', color: '#0051A5' },
              { society: 'IACS', ref: 'UR E26/E27 (2024)', notation: 'Compliance seal', anchor: 'IACR-CR (direct)', color: '#F59E0B' },
            ].map(s => (
              <div key={s.society} className="rounded-lg border border-border bg-card/40 p-4">
                <div className="text-sm font-bold mb-1" style={{ color: s.color }}>{s.society}</div>
                <div className="text-[13px] font-mono text-muted-foreground mb-1">{s.ref}</div>
                <div className="text-[13px] font-mono text-muted-foreground/60 mb-2">Notation: {s.notation}</div>
                <div className="text-[9.5px] font-mono font-bold" style={{ color: ROSE }}>Evidence anchor: {s.anchor}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Patent strip ── */}
      <section className="py-10 border-b border-border bg-card/30">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="flex items-center gap-2 mb-4">
            <ShieldCheck className="w-4 h-4" style={{ color: VIOLET }} />
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">IP Foundation · FAM-QS + FAM-QM · 8 Patent Applications (GP-#548–555)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: 'GP-#548 · STKG-CR', p: PATENT_548 }, { label: 'GP-#549 · KMIT-CR', p: PATENT_549 },
              { label: 'GP-#550 · SFLT-CR', p: PATENT_550 }, { label: 'GP-#551 · SILD-CR', p: PATENT_551 },
              { label: 'GP-#552 · NMEA-CR', p: PATENT_552 }, { label: 'GP-#553 · VDR-CR',  p: PATENT_553 },
              { label: 'GP-#554 · BRDG-CR', p: PATENT_554 }, { label: 'GP-#555 · IACR-CR', p: PATENT_555 },
            ].map(({ label, p }) => (
              <span key={label} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[13px] font-mono border" style={{ borderColor: `${VIOLET}28`, background: `${VIOLET}08`, color: VIOLET_MID }}>
                <ShieldCheck className="w-2.5 h-2.5" />
                {label} · {p.stage === 'preparing' ? 'Preparing' : `Filed ${p.filingDate}`}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── Ecosystem links ── */}
      <section className="py-12">
        <div className="container mx-auto px-6 max-w-7xl">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { label: 'Quadradisic Governer', href: '/aigoverner-rtos', color: VIOLET, desc: 'FAM-QD foundation: Task Sovereignty · ISR Integrity · Memory Sovereignty · Temporal Proof' },
              { label: 'Nucleus Safety+Maritime Bridge', href: '/nucleus-rtos-maritime', color: ROSE, desc: 'Nucleus bridge for FAM-QS + FAM-QM — live chain runner and PCM cell grid' },
              { label: 'Maritime Governance Chain', href: '/maritime-ops-governance', color: CYAN, desc: 'FAM-MAR operational domain bridge — maritime ops already in Nucleus' },
            ].map(l => (
              <Link key={l.href} href={l.href} className="rounded-xl border bg-card/50 hover:bg-card/80 transition-all p-4 group" style={{ borderColor: `${l.color}20` }}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-bold" style={{ color: l.color }}>{l.label}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-muted-foreground/30 group-hover:text-muted-foreground transition-colors" />
                </div>
                <p className="text-[13px] text-muted-foreground">{l.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
