// NucleusNuclearRtos.tsx
// Nucleus bridge for GPNuclear^RTOS — Guardian Posse Nuclear Sensor Governance
// FAM-NR: GP-#564–568 · PCM-CCCCLI–CCCCLV (in preparation)

import { useState, useCallback } from 'react';
import { Link } from 'wouter';
import { Radio, Activity, Database, AlertTriangle, Shield, ShieldCheck, ChevronRight, Play, ArrowRight } from 'lucide-react';
import { PATENT_564, PATENT_565, PATENT_566, PATENT_567, PATENT_568 } from '@/lib/patent';
import { PcmCellGrid } from '@/components/PcmCellGrid';
import { PcmBridgeModal, type PcmBridgeItem } from '@/components/PcmBridgeModal';

const GOLD   = '#F59E0B';
const GOLD_M = '#FCD34D';
const LIME   = '#84CC16';
const CYAN   = '#00E5FF';
const VIOLET = '#8B5CF6';
const RED    = '#EF4444';

const CHAIN_KEY = new Uint8Array(48).fill(0x47); // 'G' for Guardian Posse
async function h(d: string) {
  const k = await crypto.subtle.importKey('raw', CHAIN_KEY, { name: 'HMAC', hash: 'SHA-384' }, false, ['sign']);
  const b = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

interface NrResult {
  nrad: string; ndose: string; nfss: string; nalr: string; nscm: string;
  nrgrRoot: string; nrsdSeal: string; ms: number;
}

async function runNrChain(): Promise<NrResult> {
  const t0 = performance.now();
  const ts  = Date.now();
  const site = 'SITE-NRC-01';

  // NRAD-CR — radiation sensor receipt
  const nradRead  = await h(`nrad:read:sensor=LDM-2241-2A:val=${(0.02 + Math.random() * 4.8).toFixed(2)}mRhr:ts=${ts}:site=${site}`);
  const nrad      = await h(`nrad:seal:prev=${nradRead}:cal=2026-01-15:ansi=N42.17A`);

  // NDOSE-CR — ALARA dose accumulation receipt
  const ndoseDelta = await h(`ndose:delta:worker=BADGE-0047:delta=${(0.1 + Math.random() * 1.2).toFixed(2)}mrem:session=S-${ts}`);
  const ndose      = await h(`ndose:seal:prev=${ndoseDelta}:limit=5000mremyr:10CFR20.1201`);

  // NFSS-CR — Final Status Survey chain receipt
  const nfssGrid  = await h(`nfss:point:grid=G${String.fromCharCode(65 + Math.floor(Math.random() * 10))}4:dpm=${(0.8 + Math.random() * 17).toFixed(1)}:marssim=Rev1`);
  const nfss      = await h(`nfss:merkle:prev=${nfssGrid}:nureg=1575:stratum=I`);

  // NALR-CR — SIS alert receipt (fail-closed)
  const nalrAlert = await h(`nalr:sis:channel=A:type=HI-HI-PRESSURE:setpoint=2255:actual=${(2255 + Math.random() * 10).toFixed(0)}psig`);
  const nalr      = await h(`nalr:seal:prev=${nalrAlert}:iec=61511:10CFR73.54:fail=closed`);

  // NSCM-CR — continuous safety monitor receipt
  const nscmRead  = await h(`nscm:param=RCS-T-0101:val=${(545 + Math.random() * 17).toFixed(1)}F:limit=OL:ts=${ts}`);
  const nscm      = await h(`nscm:seal:prev=${nscmRead}:rg=5.71:nei=08-09`);

  // NRGR-CR composite root
  const nrgrRoot  = await h(`nrgr:nrad=${nrad}:ndose=${ndose}:nfss=${nfss}:nalr=${nalr}:nscm=${nscm}:site=${site}`);
  // NRSD-CR annual seal
  const nrsdSeal  = await h(`nrsd:nrgr=${nrgrRoot}:period=${new Date().toISOString().slice(0, 7)}:regs=10CFR73.54-MARSSIM-NEI08-09-RG5.71`);

  return { nrad, ndose, nfss, nalr, nscm, nrgrRoot, nrsdSeal, ms: Math.round(performance.now() - t0) };
}

const FAM_NR = [
  {
    pcm: 'PCM-CCCCLI', id: 'NRAD-CR', gp: 'GP-#564', patent: PATENT_564,
    icon: Radio, color: GOLD, border: 'border-amber-400/30', bg: 'bg-amber-400/5',
    title: 'Radiation Sensor Receipt',
    subtitle: 'Every detector reading sealed at RTOS interrupt priority before transmission — instrument identity, reading value, unit, nanosecond timestamp, and prev-chain tag bound atomically; extends FAM-QD TSOV-CR into the nuclear sensor acquisition domain',
    what: 'Nuclear radiation instruments (Ludlum, Mirion, Thermo, Berthold) transmit readings through data acquisition systems with no cryptographic binding on the value. Any software layer — DAS firmware, historian, export pipeline — can silently alter readings with no forensic trace. NRAD-CR introduces the ag^NuclearSensorHook API: at interrupt priority, before the DAS stack runs, a SHA-384 HMAC tag is computed from sensor identity (make/model/serial/cal-date), reading value, unit, nanosecond timestamp, and the chain\'s previous tag. The result is appended to the sensor\'s CRTA receipt chain. Any gap in the chain produces an NRAD_GAP forensic event with the last-known tag and gap-open timestamp. Extends FAM-QD TSOV-CR: the RTOS task sealing the sensor read becomes the parent sovereignty anchor.',
    claims: ['NRAD.1 — instrument identity binding (make/model/serial/cal-date)', 'NRAD.2 — reading-unit integrity — tamper of value or unit breaks chain', 'NRAD.3 — nanosecond timestamp sovereignty — no retroactive insertion', 'NRAD.4 — CRTA prevTag chaining — gap = NRAD_GAP forensic event → FAM-QD TSOV-CR'],
  },
  {
    pcm: 'PCM-CCCCLII', id: 'NDOSE-CR', gp: 'GP-#565', patent: PATENT_565,
    icon: Activity, color: LIME, border: 'border-lime-400/30', bg: 'bg-lime-400/5',
    title: 'ALARA Dose Accumulation Receipt',
    subtitle: 'Running CRTA chain over cumulative dose deltas in real time — ALARA enforced at kernel level; extends FAM-QD ISRI-CR into occupational dose integrity, closing the loop on 10 CFR 20.1201 audit trails',
    what: 'Nuclear worker dose records are traditionally maintained in post-hoc spreadsheets and dosimetry tracking systems where entries can be adjusted without forensic consequence. NDOSE-CR introduces dose-delta sealing: every dosimetry badge read produces a delta value (in mrem) that is immediately sealed by the ag^NuclearDoseHook API into a CRTA chain binding worker identity (badge ID + job number), dose delta, running cumulative total, and session ID. The seal fires at the same RTOS interrupt priority as ISRI-CR — below the dosimetry tracking software stack. A gap in the NDOSE chain produces NDOSE_CONTINUITY_BROKEN, flagging the worker\'s session for manual review in Guardian QS. Regulatory limits (10 CFR 20.1201: 5,000 mrem/yr occupational; 10 CFR 20.1208: 2,000 mrem/yr declared-pregnant) are enforced via configurable threshold receipts that fire before any exposure-control action.',
    claims: ['NDOSE.1 — worker identity binding (badge ID + job number + session ID)', 'NDOSE.2 — delta integrity — no silent dose reduction after the fact', 'NDOSE.3 — session boundary proof (Gap A proved for dose sessions)', 'NDOSE.4 — ALARA threshold receipt precedes exposure-control action → FAM-QD ISRI-CR'],
  },
  {
    pcm: 'PCM-CCCCLIII', id: 'NFSS-CR', gp: 'GP-#566', patent: PATENT_566,
    icon: Database, color: CYAN, border: 'border-cyan-400/30', bg: 'bg-cyan-400/5',
    title: 'Final Status Survey Chain Receipt',
    subtitle: 'MARSSIM measurement anchoring — pHash of spatial grid ref + Merkle tree over full survey scan set — any auditor can re-derive from raw field measurements without involving Guardian Posse; extends FAM-QS SFLT-CR safety-floor anchor into the MARSSIM measurement domain',
    what: 'MARSSIM Final Status Survey measurements are collected by field surveyors and entered into software systems where grid-point values and location assignments are mutable until submission. NFSS-CR introduces a two-layer anchor: (1) pHash of the spatial grid reference (easting/northing/elevation/stratum) and (2) a Merkle commitment over the full scan-set for that stratum. Every field measurement fires the ag^MarssimHook API at RTOS kernel level, producing a SHA-384 HMAC tag binding grid ref, dpm value, instrument identity, surveyor ID, and prev-chain tag. At the end of the survey session, a Merkle root over all NFSS tags is computed — this root is what the NRC auditor uses to re-derive without involving Guardian Posse. A gap in the chain sets the survey scan set to INCOMPLETE_CHAIN status in Guardian QS FSSR Builder, blocking NRC submission until the gap is closed or formally documented.',
    claims: ['NFSS.1 — grid-point identity binding (easting/northing/elevation/stratum)', 'NFSS.2 — co-location pHash chain (Gap B MARSSIM spatial proof)', 'NFSS.3 — Merkle commitment over full survey scan set (NRC re-derivable)', 'NFSS.4 — court-admissible re-derivation path → FAM-QS SFLT-CR safety-floor anchor'],
  },
  {
    pcm: 'PCM-CCCCLIV', id: 'NALR-CR', gp: 'GP-#567', patent: PATENT_567,
    icon: AlertTriangle, color: RED, border: 'border-red-500/30', bg: 'bg-red-500/5',
    title: 'Nuclear Alert Receipt',
    subtitle: 'Safety Instrumented System alerts sealed before any protective action — fail-closed architecture; extends FAM-QS SILD-CR SIL integrity link into NRC nuclear safety class, satisfying IEC 61511, IEEE 603, and 10 CFR 73.54 action-authorization requirements',
    what: 'SIS trip events in nuclear plants (reactor scram, ECCS initiation, containment isolation) produce alerts that are logged by the plant computer system after the protective action is already in flight. There is no cryptographic proof that the alert value, setpoint, and actual reading are the same values that triggered the SIS — a post-hoc log entry can be adjusted. NALR-CR inverts this: the ag^SisAlertHook fires at RTOS kernel priority before the SIS protective action logic executes. It seals SIS channel identity (A/B/C/D trip channels), alert type, setpoint, actual value, and prev-chain tag into a SHA-384 HMAC tag. Critically, NALR-CR operates fail-closed: if the receipt generation fails (RTOS overload, crypto fault), the protective action is blocked and a NALR_HALT alarm fires to the control room. No protective action without a receipt. Extends FAM-QS SILD-CR: the SIL integrity link becomes the parent anchor for every SIS event.',
    claims: ['NALR.1 — SIS channel identity binding (trip channel A/B/C/D + instrument)', 'NALR.2 — setpoint + actual-value integrity — any tamper breaks chain', 'NALR.3 — receipt-before-action (fail-closed — no action without receipt)', 'NALR.4 — temporal ordering proof → FAM-QS SILD-CR SIL integrity link'],
  },
  {
    pcm: 'PCM-CCCCLV', id: 'NSCM-CR', gp: 'GP-#568', patent: PATENT_568,
    icon: Shield, color: VIOLET, border: 'border-violet-500/30', bg: 'bg-violet-500/5',
    title: 'Safety-Critical Monitor Receipt',
    subtitle: 'Continuous monitoring of primary coolant, decay heat, containment, and RCS parameters — every gap is a sealed forensic event; extends FAM-QD TPRF-CR temporal proof into continuous nuclear parameter monitoring, satisfying RG 5.71 §C.3.7 anomaly documentation requirements',
    what: 'RG 5.71 §C.3.7 requires continuous monitoring of safety-critical digital systems with documentation of anomalies. Current implementations produce periodic snapshots without proof that monitoring was actually continuous between snapshots. NSCM-CR introduces gap-free safety parameter monitoring: every safety parameter read (primary coolant temperature, RCS pressure, decay heat, containment pressure/activity) fires ag^SafetyMonitorHook at RTOS temporal-proof priority, producing a SHA-384 HMAC tag binding system identity, parameter type (T/P/flow/level/activity), value, limit type (operational/safety/regulatory), and prev-chain tag. Every gap in the NSCM chain is a sealed forensic event with open-timestamp, close-timestamp, and calculated duration — exactly the anomaly record RG 5.71 requires. The NRSD-CR annual seal binds the NSCM root with a summary of all gaps, enabling a single-document NRC submission. Extends FAM-QD TPRF-CR: temporal proof bounds become the foundation for continuous monitoring evidence.',
    claims: ['NSCM.1 — safety parameter identity binding (T/P/flow/level/activity + limit type)', 'NSCM.2 — continuous chain (every gap = NSCM_GAP sealed forensic event with duration)', 'NSCM.3 — RG 5.71 anomaly record auto-generated per gap event', 'NSCM.4 — NRSD-CR annual seal bundles all gaps for NRC submission → FAM-QD TPRF-CR'],
  },
];

const BRIDGE_ITEMS: PcmBridgeItem[] = FAM_NR.map(f => ({
  id: f.id, pcm: f.pcm, gp: f.gp, title: f.title, desc: f.subtitle,
}));

export default function NucleusNuclearRtos() {
  const [result, setResult] = useState<NrResult | null>(null);
  const [running, setRunning] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const run = useCallback(async () => {
    setRunning(true);
    const r = await runNrChain();
    setResult(r);
    setRunning(false);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── breadcrumb ── */}
      <div className="border-b border-border bg-card/30 px-6 py-2.5 flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
        <Link href="/nucleus-aigoverner-rtos" className="hover:text-foreground transition-colors">AIGoverner^RTOS Bridge</Link>
        <ChevronRight className="w-3 h-3" />
        <Link href="/nucleus-rtos-maritime" className="hover:text-foreground transition-colors">RTOS Maritime Bridge</Link>
        <ChevronRight className="w-3 h-3" />
        <span style={{ color: GOLD_M }}>GPNuclear^RTOS — FAM-NR</span>
      </div>

      {/* ── header ── */}
      <div className="border-b border-border py-10 px-6 bg-gradient-to-b from-amber-950/20 to-transparent">
        <div className="container mx-auto max-w-6xl">
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div>
              <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
                <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: GOLD }} />
                Nucleus Bridge · FAM-NR · GP-#564–568 · PCM-CCCCLI–CCCCLV · Guardian Posse™
              </div>
              <h1 className="text-4xl font-bold mb-2">
                <span style={{ color: GOLD }}>GPNuclear</span>
                <sup className="text-[0.45em] font-mono tracking-wider align-super ml-1" style={{ color: LIME }}>RTOS</sup>
                {' '}<span className="text-white">Nuclear Sensor</span>{' '}
                <span className="font-serif italic" style={{ color: GOLD_M }}>Governance</span>
              </h1>
              <p className="text-muted-foreground text-sm max-w-2xl">
                Guardian Posse's five-chain nuclear governance stack — NRAD · NDOSE · NFSS · NALR · NSCM —
                each extending a FAM-QD/QS chain head into a distinct nuclear sensor domain, composing
                into the NRGR-CR composite root for NRC evidence submission.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0 flex-wrap">
              <button onClick={() => setModalOpen(true)} className="px-4 py-2 rounded border text-xs font-mono font-bold uppercase tracking-widest transition-all hover:bg-muted" style={{ borderColor: `${GOLD}40`, color: GOLD_M }}>
                PCM Inventions
              </button>
              <Link href="/gpnuclear-rtos" className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-mono font-bold uppercase tracking-widest transition-all" style={{ background: GOLD, color: '#000' }}>
                Hub Page <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* PCM cell grid */}
          <div className="mt-6">
            <PcmCellGrid
              cells={[
                { pcm: 'PCM-CCCCLI',   id: 'NRAD-CR',  gp: 'GP-#564', color: GOLD   },
                { pcm: 'PCM-CCCCLII',  id: 'NDOSE-CR', gp: 'GP-#565', color: LIME   },
                { pcm: 'PCM-CCCCLIII', id: 'NFSS-CR',  gp: 'GP-#566', color: CYAN   },
                { pcm: 'PCM-CCCCLIV',  id: 'NALR-CR',  gp: 'GP-#567', color: RED    },
                { pcm: 'PCM-CCCCLV',   id: 'NSCM-CR',  gp: 'GP-#568', color: VIOLET },
              ]}
            />
          </div>
        </div>
      </div>

      {/* ── inventions ── */}
      <div className="container mx-auto max-w-6xl px-6 py-12 space-y-6">
        {FAM_NR.map((f) => {
          const Icon = f.icon;
          return (
            <div key={f.id} className={`rounded-xl border ${f.border} ${f.bg} overflow-hidden`}>
              <div className="flex items-start gap-4 p-5">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${f.color}18` }}>
                  <Icon className="w-5 h-5" style={{ color: f.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-wrap gap-2 mb-1">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: f.color }}>{f.id}</span>
                    <span className="text-[10px] font-mono text-muted-foreground/60">{f.gp} · {f.pcm}</span>
                    <span className="text-[9px] font-mono px-1.5 py-px rounded border" style={{ borderColor: `${GOLD}30`, color: GOLD_M }}>
                      {f.patent.stage === 'preparing' ? 'In Preparation' : `Filed ${f.patent.filingDate}`}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white mb-1">{f.title}</h3>
                  <p className="text-sm text-muted-foreground mb-3 leading-relaxed">{f.subtitle}</p>
                  <details className="group">
                    <summary className="cursor-pointer text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 hover:text-muted-foreground transition-colors select-none">
                      What problem does this solve? ▸
                    </summary>
                    <p className="mt-2 text-[11px] text-muted-foreground leading-relaxed border-l-2 pl-3 ml-1" style={{ borderColor: `${f.color}40` }}>{f.what}</p>
                  </details>
                  <div className="mt-3 grid sm:grid-cols-2 gap-1">
                    {f.claims.map(c => (
                      <div key={c} className="flex items-start gap-1.5 text-[10px] font-mono text-muted-foreground">
                        <ShieldCheck className="w-3 h-3 mt-px shrink-0" style={{ color: f.color }} />
                        {c}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── live runner ── */}
      <div className="border-t border-border bg-card/20 py-10 px-6">
        <div className="container mx-auto max-w-6xl">
          <h2 className="text-lg font-bold mb-1">Live NRGR-CR Chain Runner</h2>
          <p className="text-muted-foreground text-sm mb-5">
            WebCrypto HMAC-SHA-384 · runs NRAD + NDOSE + NFSS + NALR + NSCM → NRGR-CR composite root + NRSD-CR annual seal
          </p>

          <div className="rounded-xl border bg-black/40 overflow-hidden max-w-2xl" style={{ borderColor: `${GOLD}30` }}>
            <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: `${GOLD}20` }}>
              <span className="text-[10px] font-mono uppercase tracking-widest" style={{ color: GOLD_M }}>
                <span className="w-1.5 h-1.5 rounded-full animate-pulse inline-block mr-1.5 align-middle" style={{ background: GOLD }} />
                FAM-NR · Nuclear Composite Chain
              </span>
              <button onClick={run} disabled={running} className="flex items-center gap-1.5 px-3 py-1 rounded text-[10px] font-mono font-bold uppercase transition-all disabled:opacity-50" style={{ background: `${GOLD}20`, color: GOLD_M, border: `1px solid ${GOLD}40` }}>
                <Play className="w-2.5 h-2.5" />
                {running ? 'Running…' : 'Run'}
              </button>
            </div>
            <div className="px-4 py-3 font-mono text-[10.5px] space-y-1.5 min-h-[200px]">
              {!result && !running && (
                <div className="text-muted-foreground/50 pt-4">Click Run to execute the five-chain nuclear composite…</div>
              )}
              {running && (
                <div className="text-muted-foreground/60 pt-4 flex items-center gap-2">
                  <span className="animate-spin">⟳</span> Computing SHA-384 nuclear chain…
                </div>
              )}
              {result && (
                <>
                  {[
                    { label: 'NRAD-CR  (Radiation Sensor)',       value: result.nrad,     color: GOLD_M  },
                    { label: 'NDOSE-CR (ALARA Dose)',             value: result.ndose,    color: '#BEF264' },
                    { label: 'NFSS-CR  (Final Status Survey)',    value: result.nfss,     color: CYAN    },
                    { label: 'NALR-CR  (SIS Alert · fail-closed)',value: result.nalr,     color: '#FCA5A5' },
                    { label: 'NSCM-CR  (Safety Monitor)',         value: result.nscm,     color: '#C4B5FD' },
                    { label: 'NRGR-CR  (Composite Root)',         value: result.nrgrRoot, color: GOLD    },
                    { label: 'NRSD-CR  (Annual NRC Seal)',        value: result.nrsdSeal, color: GOLD_M  },
                  ].map(r => (
                    <div key={r.label} className="flex items-center justify-between gap-3">
                      <span style={{ color: r.label.includes('NRGR') || r.label.includes('NRSD') ? r.color : '#6b7280' }}>{r.label}</span>
                      <span style={{ color: r.color }}>{r.value}…</span>
                    </div>
                  ))}
                  <div className="pt-2 text-muted-foreground/40">{result.ms}ms · SHA-384 · WebCrypto API · zero server round-trips</div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── FAM-QD / FAM-QS foundation ── */}
      <div className="border-t border-border py-10 px-6">
        <div className="container mx-auto max-w-6xl">
          <h2 className="text-base font-mono uppercase tracking-widest text-muted-foreground mb-5">
            FAM-QD / FAM-QS Parent Foundation
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { src: 'TSOV-CR', dest: 'NRAD-CR',  desc: 'Task Sovereignty → Sensor Receipt',     srcHref: '/nucleus-aigoverner-rtos' },
              { src: 'ISRI-CR', dest: 'NDOSE-CR', desc: 'ISR Integrity → Dose Accumulation',     srcHref: '/nucleus-aigoverner-rtos' },
              { src: 'SFLT-CR', dest: 'NFSS-CR',  desc: 'Safety Floor → MARSSIM Survey',         srcHref: '/nucleus-rtos-maritime'   },
              { src: 'SILD-CR', dest: 'NALR-CR',  desc: 'SIL Integrity → SIS Alert Receipt',     srcHref: '/nucleus-rtos-maritime'   },
              { src: 'TPRF-CR', dest: 'NSCM-CR',  desc: 'Temporal Proof → Continuous Monitoring',srcHref: '/nucleus-aigoverner-rtos' },
            ].map(b => (
              <div key={b.src} className="rounded-lg border border-border bg-card/40 px-4 py-3 space-y-2">
                <div className="flex items-center gap-2">
                  <Link href={b.srcHref}>
                    <span className="text-[10px] font-mono font-bold text-cyan-400 px-1.5 py-px rounded border border-cyan-400/30 bg-cyan-400/5 hover:bg-cyan-400/15 transition-colors cursor-pointer">
                      {b.src}
                    </span>
                  </Link>
                  <ChevronRight className="w-3 h-3 text-muted-foreground/30" />
                  <span className="text-[10px] font-mono font-bold px-1.5 py-px rounded border" style={{ color: GOLD_M, borderColor: `${GOLD}35`, background: `${GOLD}0C` }}>{b.dest}</span>
                </div>
                <p className="text-[10.5px] text-muted-foreground">{b.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-6 flex-wrap">
            <Link href="/aigoverner-rtos" className="inline-flex items-center gap-1.5 text-xs font-mono hover:opacity-80 transition-colors" style={{ color: VIOLET }}>
              AIGoverner^RTOS Hub <ChevronRight className="w-3 h-3" />
            </Link>
            <Link href="/nucleus-aigoverner-rtos" className="inline-flex items-center gap-1.5 text-xs font-mono hover:opacity-80 transition-colors" style={{ color: VIOLET }}>
              FAM-QD Nucleus Bridge <ChevronRight className="w-3 h-3" />
            </Link>
            <Link href="/nucleus-rtos-maritime" className="inline-flex items-center gap-1.5 text-xs font-mono hover:opacity-80 transition-colors" style={{ color: CYAN }}>
              FAM-QS Nucleus Bridge <ChevronRight className="w-3 h-3" />
            </Link>
            <Link href="/gpnuclear-rtos" className="inline-flex items-center gap-1.5 text-xs font-mono hover:opacity-80 transition-colors" style={{ color: GOLD }}>
              GPNuclear^RTOS Hub <ChevronRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>

      <PcmBridgeModal open={modalOpen} onClose={() => setModalOpen(false)} items={BRIDGE_ITEMS} title="FAM-NR — GPNuclear^RTOS Nuclear Sensor Governance" />
    </div>
  );
}
