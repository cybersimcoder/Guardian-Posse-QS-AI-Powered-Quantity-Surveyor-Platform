// NucleusRtosMaritime.tsx
// Nucleus bridge — AIGoverner^RTOS Safety Grade + Maritime
// FAM-QS: GP-#548–551 · FAM-QM: GP-#552–555

import { useState, useCallback } from 'react';
import { Link } from 'wouter';
import {
  Shield, Layers, AlertTriangle, CheckCircle2,
  Radio, Clock, Navigation, Anchor,
  ShieldCheck, ChevronRight, Play, ArrowRight,
} from 'lucide-react';
import {
  PATENT_548, PATENT_549, PATENT_550, PATENT_551,
  PATENT_552, PATENT_553, PATENT_554, PATENT_555,
} from '@/lib/patent';
import { PcmCellGrid } from '@/components/PcmCellGrid';
import { PcmBridgeModal, type PcmBridgeItem } from '@/components/PcmBridgeModal';

const VIOLET = '#8B5CF6';
const VIOLET_MID = '#a78bfa';
const CYAN = '#00E5FF';
const AMBER = '#F59E0B';
const EMERALD = '#10B981';
const BLUE = '#3B82F6';
const ROSE = '#F43F5E';

const KEY = new Uint8Array(48);
async function h(d: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', KEY, { name: 'HMAC', hash: 'SHA-384' }, false, ['sign']);
  const b = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

interface RunResult {
  stkg: string; kmit: string; sflt: string; sild: string;
  nmea: string; vdr: string; brdg: string; iacr: string;
  ms: number;
}

async function run(): Promise<RunResult> {
  const t0 = performance.now();
  const epoch = new Date().toISOString().slice(0, 7);
  const v = `V-${Date.now().toString(36).toUpperCase()}`;
  const stkg = await h(`stkg:sentinel=ok:headroom=1800:epoch=${epoch}`);
  const kmit = await h(`kmit:kernel_ok=true:epoch=${epoch}`);
  const sflt = await h(`sflt:class=SFLT_OK:epoch=${epoch}`);
  const sild = await h(`sild:stkg=${stkg}:kmit=${kmit}:sflt=${sflt}:sil=3:period=${epoch}`);
  const nmea = await h(`nmea:GP_GGA=ok:AI_VDM=ok:epoch=${epoch}`);
  const vdr  = await h(`vdr:vessel=${v}:source=GPS+AIS+GYRO:epoch=${epoch}`);
  const brdg = await h(`brdg:ecdis=ok:ais=ok:gmdss=ok:nmea=${nmea}:watch=${epoch}`);
  const iacr = await h(`iacr:sild=${sild}:nmea=${nmea}:vdr=${vdr}:brdg=${brdg}:vessel=${v}:period=${epoch}`);
  return { stkg, kmit, sflt, sild, nmea, vdr, brdg, iacr, ms: Math.round(performance.now() - t0) };
}

const QS_INVENTIONS = [
  { pcm: 'PCM-CCCCXXXV',   id: 'STKG-CR', gp: 'GP-#548', patent: PATENT_548, icon: Layers,         color: VIOLET,  title: 'Stack Guard Receipt',          sub: 'Per-task stack watermark sentinel sealed at every context switch — IEC 61508 SIL 3 stack protection requirement.' },
  { pcm: 'PCM-CCCCXXXVI',  id: 'KMIT-CR', gp: 'GP-#549', patent: PATENT_549, icon: Shield,          color: EMERALD, title: 'Kernel Integrity Receipt',      sub: 'SHA-384 measurement of kernel .text + .rodata sealed every epoch — corruption = KMIT_CORRUPTION evidence event.' },
  { pcm: 'PCM-CCCCXXXVII', id: 'SFLT-CR', gp: 'GP-#550', patent: PATENT_550, icon: AlertTriangle,   color: AMBER,   title: 'Safety Fault Receipt',         sub: 'Every detected fault sealed as SIL 3 evidence before corrective action — pre-action ordering enforced.' },
  { pcm: 'PCM-CCCCXXXVIII',id: 'SILD-CR', gp: 'GP-#551', patent: PATENT_551, icon: CheckCircle2,    color: BLUE,    title: 'Safety Isolation Declaration', sub: 'Annual SIL-level declaration sealing all STKG + KMIT + SFLT records — period evidence anchor.' },
];

const QM_INVENTIONS = [
  { pcm: 'PCM-CCCCXXXIX',  id: 'NMEA-CR', gp: 'GP-#552', patent: PATENT_552, icon: Radio,           color: CYAN,    title: 'NMEA Protocol Governance Receipt',  sub: 'Every NMEA 0183/2000 sentence sealed per talker — GPS jamming and AIS spoofing become evidence events.' },
  { pcm: 'PCM-CCCCXL',     id: 'VDR-CR',  gp: 'GP-#553', patent: PATENT_553, icon: Clock,           color: AMBER,   title: 'Voyage Data Recorder Governance',    sub: 'Every VDR write sealed before reaching the capsule — cryptographic pre-image independent of physical capsule.' },
  { pcm: 'PCM-CCCCXLI',    id: 'BRDG-CR', gp: 'GP-#554', patent: PATENT_554, icon: Navigation,      color: EMERALD, title: 'Bridge System Integrity Root',       sub: 'ECDIS + AIS + GMDSS + radar freshness sealed into a composite watch-period root — IACS UR E27 §3.1.' },
  { pcm: 'PCM-CCCCXLII',   id: 'IACR-CR', gp: 'GP-#555', patent: PATENT_555, icon: Anchor,          color: ROSE,    title: 'IACS Cyber Resilience Receipt',      sub: 'Annual IACS UR E26/E27 compliance seal aggregating FAM-QM + FAM-QS + QGOV-CR — DNV/LR/BV class anchor.' },
];

const BRIDGE_ITEMS: PcmBridgeItem[] = [
  ...QS_INVENTIONS.map(i => ({ id: i.id, pcm: i.pcm, gp: i.gp, title: i.title, desc: i.sub })),
  ...QM_INVENTIONS.map(i => ({ id: i.id, pcm: i.pcm, gp: i.gp, title: i.title, desc: i.sub })),
];

export default function NucleusRtosMaritime() {
  const [result, setResult] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const handleRun = useCallback(async () => {
    setRunning(true);
    setResult(await run());
    setRunning(false);
  }, []);

  const ROWS = result ? [
    { fam: 'QS', label: 'STKG-CR · Stack Guard',       value: result.stkg, color: VIOLET },
    { fam: 'QS', label: 'KMIT-CR · Kernel Integrity',  value: result.kmit, color: EMERALD },
    { fam: 'QS', label: 'SFLT-CR · Safety Fault',      value: result.sflt, color: AMBER },
    { fam: 'QS', label: 'SILD-CR · Safety Declaration', value: result.sild, color: BLUE },
    { fam: 'QM', label: 'NMEA-CR · NMEA Protocol',     value: result.nmea, color: CYAN },
    { fam: 'QM', label: 'VDR-CR · Voyage Data',        value: result.vdr,  color: AMBER },
    { fam: 'QM', label: 'BRDG-CR · Bridge Root',       value: result.brdg, color: EMERALD },
    { fam: 'QM', label: 'IACR-CR · IACS Annual Seal',  value: result.iacr, color: ROSE },
  ] : [];

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* breadcrumb */}
      <div className="border-b border-border bg-card/30 px-6 py-2.5 flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
        <Link href="/aigoverner-rtos" className="hover:text-foreground transition-colors">Quadradisic Governer</Link>
        <ChevronRight className="w-3 h-3" />
        <Link href="/aigoverner-rtos-maritime" className="hover:text-foreground transition-colors">Safety + Maritime</Link>
        <ChevronRight className="w-3 h-3" />
        <span style={{ color: ROSE }}>Nucleus Bridge</span>
      </div>

      {/* header */}
      <div className="border-b border-border py-10 px-6 bg-gradient-to-b from-rose-950/10 to-transparent">
        <div className="container mx-auto max-w-6xl">
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div>
              <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: ROSE }} />
                Nucleus Bridge · FAM-QS + FAM-QM · GP-#548–555 · PCM-CCCCXXXV–CCCCXLII
              </div>
              <h1 className="text-3xl font-bold mb-2">
                <span style={{ color: VIOLET }}>Safety Grade</span>{' '}
                <span className="text-white">+</span>{' '}
                <span style={{ color: ROSE }}>Maritime</span>{' '}
                <span className="text-muted-foreground/60 text-xl font-mono">Extension</span>
              </h1>
              <p className="text-muted-foreground text-sm max-w-2xl">
                8 inventions across two families — FAM-QS elevates FAM-QD to IEC 61508 SIL 3 /
                DO-178C DAL A parity; FAM-QM applies maritime vessel governance under
                IACS UR E26/E27, SOLAS, and IMO MSC-FAL.1/Circ.3.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button onClick={() => setModalOpen(true)} className="px-4 py-2 rounded border text-xs font-mono font-bold uppercase tracking-widest transition-all hover:bg-muted" style={{ borderColor: `${ROSE}35`, color: ROSE }}>
                PCM Inventions
              </button>
              <Link href="/aigoverner-rtos-maritime" className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-mono font-bold uppercase transition-all" style={{ background: ROSE, color: '#fff' }}>
                Hub Page <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* PCM cell grid — 8 cells */}
          <div className="mt-6">
            <PcmCellGrid
              cells={[
                { pcm: 'PCM-CCCCXXXV',    id: 'STKG-CR', gp: 'GP-#548', color: VIOLET },
                { pcm: 'PCM-CCCCXXXVI',   id: 'KMIT-CR', gp: 'GP-#549', color: EMERALD },
                { pcm: 'PCM-CCCCXXXVII',  id: 'SFLT-CR', gp: 'GP-#550', color: AMBER },
                { pcm: 'PCM-CCCCXXXVIII', id: 'SILD-CR', gp: 'GP-#551', color: BLUE },
                { pcm: 'PCM-CCCCXXXIX',   id: 'NMEA-CR', gp: 'GP-#552', color: CYAN },
                { pcm: 'PCM-CCCCXL',      id: 'VDR-CR',  gp: 'GP-#553', color: AMBER },
                { pcm: 'PCM-CCCCXLI',     id: 'BRDG-CR', gp: 'GP-#554', color: EMERALD },
                { pcm: 'PCM-CCCCXLII',    id: 'IACR-CR', gp: 'GP-#555', color: ROSE },
              ]}
            />
          </div>
        </div>
      </div>

      {/* FAM-QS inventions */}
      <div className="container mx-auto max-w-6xl px-6 py-10">
        <div className="flex items-center gap-3 mb-5">
          <h2 className="text-base font-mono font-bold uppercase tracking-widest" style={{ color: VIOLET }}>FAM-QS — Safety Grade (SIL 3 · DO-178C)</h2>
        </div>
        <div className="space-y-4">
          {QS_INVENTIONS.map(inv => {
            const Icon = inv.icon;
            return (
              <div key={inv.id} className="rounded-xl border bg-card/50 p-5 flex gap-4" style={{ borderColor: `${inv.color}25` }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${inv.color}15` }}>
                  <Icon className="w-5 h-5" style={{ color: inv.color }} />
                </div>
                <div>
                  <div className="flex items-center flex-wrap gap-2 mb-1">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: inv.color }}>{inv.id}</span>
                    <span className="text-[9.5px] font-mono text-muted-foreground/60">{inv.gp} · {inv.pcm}</span>
                    <span className="text-[8px] font-mono px-1.5 py-px rounded border" style={{ borderColor: `${inv.color}30`, color: inv.color }}>SIL 3</span>
                    <span className="text-[8px] font-mono px-1.5 py-px rounded border border-violet-500/25 text-violet-400">Preparing</span>
                  </div>
                  <div className="text-sm font-bold mb-1">{inv.title}</div>
                  <div className="text-[11px] text-muted-foreground">{inv.sub}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* FAM-QM inventions */}
      <div className="container mx-auto max-w-6xl px-6 pb-10">
        <div className="flex items-center gap-3 mb-5">
          <h2 className="text-base font-mono font-bold uppercase tracking-widest" style={{ color: ROSE }}>FAM-QM — Maritime Governance (IACS · SOLAS · IMO)</h2>
        </div>
        <div className="space-y-4">
          {QM_INVENTIONS.map(inv => {
            const Icon = inv.icon;
            return (
              <div key={inv.id} className="rounded-xl border bg-card/50 p-5 flex gap-4" style={{ borderColor: `${inv.color}25` }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${inv.color}15` }}>
                  <Icon className="w-5 h-5" style={{ color: inv.color }} />
                </div>
                <div>
                  <div className="flex items-center flex-wrap gap-2 mb-1">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: inv.color }}>{inv.id}</span>
                    <span className="text-[9.5px] font-mono text-muted-foreground/60">{inv.gp} · {inv.pcm}</span>
                    <span className="text-[8px] font-mono px-1.5 py-px rounded border border-rose-500/25 text-rose-400">Maritime</span>
                    <span className="text-[8px] font-mono px-1.5 py-px rounded border border-violet-500/25 text-violet-400">Preparing</span>
                  </div>
                  <div className="text-sm font-bold mb-1">{inv.title}</div>
                  <div className="text-[11px] text-muted-foreground">{inv.sub}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live runner */}
      <div className="border-t border-border bg-card/20 py-10 px-6">
        <div className="container mx-auto max-w-6xl">
          <h2 className="text-lg font-bold mb-1">Live FAM-QS + FAM-QM Chain Runner</h2>
          <p className="text-muted-foreground text-sm mb-5">SHA-384 HMAC · 8 receipts → IACR-CR annual class evidence seal</p>
          <div className="rounded-xl border bg-black/40 overflow-hidden max-w-2xl" style={{ borderColor: `${ROSE}28` }}>
            <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: `${ROSE}18` }}>
              <span className="text-[10px] font-mono uppercase tracking-widest text-rose-400/80">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse inline-block mr-1.5 align-middle" />
                Safety + Maritime Chain
              </span>
              <button onClick={handleRun} disabled={running} className="flex items-center gap-1.5 px-3 py-1 rounded text-[10px] font-mono font-bold uppercase transition-all disabled:opacity-50" style={{ background: `${ROSE}18`, color: ROSE, border: `1px solid ${ROSE}35` }}>
                <Play className="w-2.5 h-2.5" />
                {running ? 'Running…' : 'Run'}
              </button>
            </div>
            <div className="px-4 py-3 font-mono text-[10.5px] space-y-1 min-h-[200px]">
              {!result && !running && <div className="text-muted-foreground/50 pt-4">Click Run to execute the 8-receipt chain…</div>}
              {running && <div className="text-muted-foreground/60 pt-4">⟳ Computing SHA-384 chain…</div>}
              {result && ROWS.map(r => (
                <div key={r.label} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[8.5px] font-bold px-1 py-px rounded" style={{
                      background: r.fam === 'QS' ? `${VIOLET}18` : `${ROSE}15`,
                      color: r.fam === 'QS' ? VIOLET_MID : ROSE,
                    }}>FAM-{r.fam}</span>
                    <span className="text-muted-foreground/70">{r.label}</span>
                  </div>
                  <span style={{ color: r.color }}>{r.value}…</span>
                </div>
              ))}
              {result && (
                <div className="pt-2 text-muted-foreground/40 text-[9px]">{result.ms}ms · WebCrypto · zero server round-trips</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* nav links */}
      <div className="border-t border-border py-8 px-6">
        <div className="container mx-auto max-w-6xl flex items-center gap-6 flex-wrap">
          <Link href="/aigoverner-rtos" className="inline-flex items-center gap-1.5 text-xs font-mono hover:text-foreground text-muted-foreground transition-colors">
            ← Quadradisic Governer <ChevronRight className="w-3 h-3" />
          </Link>
          <Link href="/nucleus-aigoverner-rtos" className="inline-flex items-center gap-1.5 text-xs font-mono text-violet-400 hover:text-violet-300 transition-colors">
            Quadradisic Nucleus Bridge <ChevronRight className="w-3 h-3" />
          </Link>
          <Link href="/nucleus-maritime-gov" className="inline-flex items-center gap-1.5 text-xs font-mono text-cyan-400 hover:text-cyan-300 transition-colors">
            Maritime Ops Bridge (FAM-MAR) <ChevronRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      <PcmBridgeModal open={modalOpen} onClose={() => setModalOpen(false)} items={BRIDGE_ITEMS} title="FAM-QS + FAM-QM — Safety Grade + Maritime" />
    </div>
  );
}
