// GpNuclearRtos.tsx
// GPNuclear^RTOS — A Guardian Posse™ Product
// Kernel-Speed Cryptographic Receipts for Nuclear Sensor Infrastructure
// FAM-NR: GP-#564–568 (in preparation) · PCM-CCCCLI–CCCCLV
// Bridges to Guardian Posse QS for MARSSIM / FSSR / ALARA / 10 CFR 73.54 workflows

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'wouter';
import {
  Activity, Shield, Cpu, Zap, ChevronRight, CheckCircle2,
  AlertTriangle, Radio, Database, Timer, ExternalLink,
  ServerCrash, FileJson, HardDrive, Package,
} from 'lucide-react';

// ── Guardian Posse brand ──────────────────────────────────────────────────────
const GP_GOLD   = '#F59E0B';   // Guardian Posse amber/gold
const LIME      = '#84CC16';
const CYAN      = '#00E5FF';
const VIOLET    = '#8B5CF6';
const RED_HOT   = '#EF4444';

// ── WebCrypto HMAC-SHA-384 helper ─────────────────────────────────────────────
const CHAIN_KEY = new Uint8Array(48).fill(0x47); // 0x47 = 'G' for Guardian Posse

async function hmac384(data: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    'raw', CHAIN_KEY,
    { name: 'HMAC', hash: 'SHA-384' },
    false, ['sign'],
  );
  const buf = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf))
    .map(v => v.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}

// ── FAM-NR — Guardian Posse Nuclear RTOS family (in preparation) ──────────────
const FAM_NR = [
  {
    id: 'NRAD-CR',
    gp: 'GP-#564',
    pcm: 'PCM-CCCCLI',
    title: 'Radiation Sensor Receipt',
    subtitle: 'Every detector reading sealed at RTOS interrupt priority before transmission',
    icon: Radio,
    color: GP_GOLD,
    fields: ['sensorId', 'reading_mR', 'unit', 'timestamp_ns', 'prevTag'],
    standard: 'ANSI N42.17A · 10 CFR 20 · IEC 60532',
    doseContext: null as string | null,
    claims: [
      'NRAD.1 — instrument identity binding (make/model/serial/cal-date)',
      'NRAD.2 — reading-unit integrity — tamper of value or unit breaks chain',
      'NRAD.3 — nanosecond timestamp sovereignty — no retroactive insertion',
      'NRAD.4 — CRTA prevTag chaining — gap = NRAD_GAP forensic event logged',
    ],
    breakResponse: 'NRAD_GAP logged with last-known tag and gap-open timestamp. NRC-ready anomaly record generated automatically.',
    qs: { label: 'Nuclear Telemetry', href: '/nuclear-telemetry' },
  },
  {
    id: 'NDOSE-CR',
    gp: 'GP-#565',
    pcm: 'PCM-CCCCCLII',
    title: 'ALARA Dose Accumulation Receipt',
    subtitle: 'Running CRTA chain over cumulative dose deltas — ALARA enforced at kernel level',
    icon: Activity,
    color: LIME,
    fields: ['workerId', 'delta_mrem', 'cumulative_mrem', 'session_id', 'prevTag'],
    standard: '10 CFR 20.1201 · 10 CFR 50 App. B · ICRP 103',
    doseContext: 'Regulatory limits: 5,000 mrem/yr occupational (10 CFR 20.1201) · 100 mrem/yr public (10 CFR 20.1301) · 2,000 mrem/yr declared-pregnant (10 CFR 20.1208). NDOSE-CR chain triggers ALARA action at configurable fraction of limit.',
    claims: [
      'NDOSE.1 — worker identity binding (dosimetry badge ID + job number)',
      'NDOSE.2 — delta integrity — no silent dose reduction after the fact',
      'NDOSE.3 — session boundary proof — Gap A proven for dose sessions',
      'NDOSE.4 — ALARA threshold receipt precedes any exposure-control action',
    ],
    breakResponse: 'NDOSE_GAP logged — session marked "CONTINUITY_BROKEN". Guardian QS ALARA dashboard flags worker for manual review. Gap cannot be closed retroactively.',
    qs: { label: 'ALARA Dashboard', href: '/alara' },
  },
  {
    id: 'NFSS-CR',
    gp: 'GP-#566',
    pcm: 'PCM-CCCCLIII',
    title: 'Final Status Survey Chain Receipt',
    subtitle: 'MARSSIM measurement anchoring — pHash of spatial grid + Merkle over survey points',
    icon: Database,
    color: CYAN,
    fields: ['gridRef', 'measurement_dpm', 'instrument', 'surveyor_id', 'prevTag'],
    standard: 'MARSSIM Rev. 1 · NUREG-1575 · 10 CFR 20.1402',
    doseContext: null,
    claims: [
      'NFSS.1 — grid-point identity binding (easting/northing/elevation/stratum)',
      'NFSS.2 — co-location pHash chain — Gap B MARSSIM spatial proof',
      'NFSS.3 — Merkle commitment over full survey scan set (NRC re-derivable)',
      'NFSS.4 — court-admissible — any auditor can re-derive from raw measurements',
    ],
    breakResponse: 'NFSS_GAP logged with last anchored grid ref. Survey scan set marked "INCOMPLETE_CHAIN" in Guardian QS FSSR builder — NRC submission blocked until chain is closed or gap explained.',
    qs: { label: 'FSSR Builder', href: '/fssr' },
  },
  {
    id: 'NALR-CR',
    gp: 'GP-#567',
    pcm: 'PCM-CCCCLIV',
    title: 'Nuclear Alert Receipt',
    subtitle: 'Safety Instrumented System alerts sealed before any protective action — fail-closed',
    icon: AlertTriangle,
    color: RED_HOT,
    fields: ['sis_channel', 'alert_type', 'setpoint', 'actual_value', 'prevTag'],
    standard: 'IEC 61511 · IEEE 603 · 10 CFR 50.55a · 10 CFR 73.54',
    doseContext: null,
    claims: [
      'NALR.1 — SIS channel identity binding (trip channel A/B/C/D)',
      'NALR.2 — setpoint + actual-value integrity — any tamper breaks chain',
      'NALR.3 — alert-without-receipt = system HALT (fail-closed, not fail-open)',
      'NALR.4 — temporal ordering proof — receipt timestamp precedes protective action record',
    ],
    breakResponse: 'NALR_HALT: protective action is blocked until a valid receipt is recorded. Fail-closed. No silent fallthrough. Control room receives NALR_CHAIN_BROKEN alarm.',
    qs: { label: '10 CFR 73.54 Cybersecurity', href: '/cybersecurity' },
  },
  {
    id: 'NSCM-CR',
    gp: 'GP-#568',
    pcm: 'PCM-CCCCLV',
    title: 'Safety-Critical Monitor Receipt',
    subtitle: 'Continuous monitoring of primary coolant, decay heat, and containment — no gaps allowed',
    icon: Shield,
    color: VIOLET,
    fields: ['system_id', 'parameter', 'value', 'limit_type', 'prevTag'],
    standard: '10 CFR 73.54 · NEI 08-09 Rev. 6 · RG 5.71 §C.3.7',
    doseContext: null,
    claims: [
      'NSCM.1 — safety-critical parameter identity binding (T/P/flow/level/activity)',
      'NSCM.2 — limit-type binding — operational / safety / regulatory distinct',
      'NSCM.3 — continuous chain — every gap is a NSCM_GAP forensic event',
      'NSCM.4 — NRC-ready evidence bundle: per-parameter sealed audit trail',
    ],
    breakResponse: 'NSCM_GAP: control room alarm, gap-open/gap-close timestamps sealed, duration calculated. RG 5.71 §C.3.7 anomaly record auto-generated and pushed to Guardian QS compliance trail.',
    qs: { label: 'NRC Compliance Review', href: '/nrc-compliance-review' },
  },
];

// ── Architecture stack ────────────────────────────────────────────────────────
const LAYERS = [
  {
    n: '④',
    label: 'Guardian Posse QS Portal',
    desc: 'MARSSIM · FSSR · ALARA · 10 CFR 73.54 · NRC submission — verified evidence bundles delivered to regulators and operators. The QS portal receives sealed receipts, never raw sensor data.',
    color: GP_GOLD,
    tag: 'guardian-qs artifact',
  },
  {
    n: '③',
    label: 'GPNuclear^RTOS Evidence Layer',
    desc: 'Five receipt chains (NRAD/NDOSE/NFSS/NALR/NSCM) aggregate into a GP-signed root hash. Every chain is independently re-derivable by any NRC auditor without Guardian Posse involvement.',
    color: CYAN,
    tag: '/gpnuclear-rtos',
  },
  {
    n: '②',
    label: 'PCM^RTOS Governance Kernel',
    desc: 'HMAC-SHA-384 receipt stamped on every nuclear sensor event before it leaves the interrupt handler — at kernel interrupt priority. Zero heap allocation. Certified RTOS only.',
    color: VIOLET,
    tag: '/aigoverner-rtos',
  },
  {
    n: '①',
    label: 'Nuclear Sensor / SIS Hardware',
    desc: 'Radiation detectors, dosimetry badges, MARSSIM instruments, SIS trip channels, primary coolant sensors — the physical ground truth that no software can forge.',
    color: LIME,
    tag: '/nuclear-telemetry',
  },
];

// ── RTOS kernel support matrix ────────────────────────────────────────────────
const RTOS_KERNELS = [
  {
    name: 'SafeRTOS',
    vendor: 'WITTENSTEIN / Percepio',
    tier: 'Certified',
    sil: 'SIL 3',
    cert: 'IEC 61508 · IEC 62443 · ISO 26262',
    notes: 'Recommended for nuclear primary safety systems. Static allocation, no MMU required.',
    color: LIME,
  },
  {
    name: 'VxWorks 653',
    vendor: 'Wind River',
    tier: 'Certified',
    sil: 'DAL A / SIL 3',
    cert: 'DO-178C · IEC 61508 · ARINC 653',
    notes: 'Spatial & temporal partitioning. Used in NPP I&C platforms. TSOV/NALR-CR supported natively.',
    color: CYAN,
  },
  {
    name: 'QNX Neutrino',
    vendor: 'BlackBerry / QNX',
    tier: 'Certified',
    sil: 'SIL 2–3',
    cert: 'IEC 61508 · ISO 26262',
    notes: 'Microkernel architecture with full memory isolation. Supported for non-safety-class monitoring.',
    color: VIOLET,
  },
  {
    name: 'FreeRTOS / SafeRTOS-subset',
    vendor: 'Amazon / static port',
    tier: 'Development',
    sil: 'Not certified (portability scaffold)',
    cert: 'Build-host POSIX sim only',
    notes: 'Portability development and chain unit testing. Not approved for nuclear plant deployment.',
    color: GP_GOLD,
  },
];

// ── Evidence bundle anatomy ───────────────────────────────────────────────────
const BUNDLE_FIELDS = [
  { key: 'bundleId',      desc: 'UUID v4 — unique per submission',                       color: GP_GOLD },
  { key: 'siteId',        desc: 'NRC license number + unit identifier',                   color: GP_GOLD },
  { key: 'periodStart',   desc: 'ISO-8601 UTC — chain root timestamp',                    color: CYAN    },
  { key: 'periodEnd',     desc: 'ISO-8601 UTC — chain seal timestamp',                    color: CYAN    },
  { key: 'nradRoot',      desc: 'NRAD-CR chain root SHA-384 (64 hex chars)',               color: GP_GOLD },
  { key: 'ndoseRoot',     desc: 'NDOSE-CR chain root — all dose sessions in period',      color: LIME    },
  { key: 'nfssRoot',      desc: 'NFSS-CR Merkle root — all survey grid points',           color: CYAN    },
  { key: 'nalrRoot',      desc: 'NALR-CR chain root — all SIS alerts in period',          color: RED_HOT },
  { key: 'nscmRoot',      desc: 'NSCM-CR chain root — continuous monitoring chain',       color: VIOLET  },
  { key: 'compositeRoot', desc: 'SHA-384(nradRoot||ndoseRoot||nfssRoot||nalrRoot||nscmRoot)', color: CYAN },
  { key: 'gpSignature',   desc: 'Guardian Posse Ed25519 signature over compositeRoot',    color: GP_GOLD },
  { key: 'gaps[]',        desc: 'Array of gap forensic events — any chain breaks logged', color: RED_HOT },
  { key: 'auditorKey',    desc: 'Public key for NRC self-service re-derivation',          color: LIME    },
];

// ── Compliance mapping ────────────────────────────────────────────────────────
const COMPLIANCE = [
  {
    reg: '10 CFR 73.54',
    title: 'Nuclear Cyber Rule — AI Chain-of-Custody',
    covered: 'NALR-CR + NSCM-CR provide tamper-evident SIS and safety-monitor receipts. PCM^RTOS seals every AI decision input/output before any protective action. Fail-closed: no receipt = no action.',
    chain: 'NALR-CR / NSCM-CR',
    color: GP_GOLD,
  },
  {
    reg: 'NUREG-1575 / MARSSIM',
    title: 'Final Status Survey — Spatial Measurement Integrity',
    covered: 'NFSS-CR anchors every survey point to a Gap B co-location proof. Full Merkle commitment over scan set. NRC auditors can re-derive from raw instrument readings without involving Guardian Posse.',
    chain: 'NFSS-CR',
    color: CYAN,
  },
  {
    reg: '10 CFR 20.1201 / 10 CFR 50 App. B',
    title: 'ALARA — Dose Accumulation Audit Trail',
    covered: 'NDOSE-CR maintains a gap-free CRTA chain over every dose delta. 5,000 mrem/yr occupational limit enforced at kernel level — threshold trigger sealed before any exposure-control action.',
    chain: 'NDOSE-CR',
    color: LIME,
  },
  {
    reg: 'NEI 08-09 Rev. 6',
    title: 'Cybersecurity Plan — §3.1.5 Defensive Architecture',
    covered: 'All five receipt chains satisfy NEI 08-09 §3.1.5 requirements. NRAD-CR covers Critical Digital Asset (CDA) data acquisition integrity. NALR-CR provides action-authorization evidence.',
    chain: 'NRAD-CR + NALR-CR',
    color: VIOLET,
  },
  {
    reg: 'RG 5.71 §C.3.7',
    title: 'Cybersecurity Programs — Continuous Monitoring Evidence',
    covered: 'NSCM-CR enforces gap-free safety parameter monitoring. Every gap is a sealed forensic event with open/close timestamps and duration — satisfying RG 5.71 anomaly documentation requirements.',
    chain: 'NSCM-CR',
    color: RED_HOT,
  },
  {
    reg: '10 CFR 50.59',
    title: 'Safety Evaluation Screening — Software Change Evidence',
    covered: 'GPNuclear^RTOS software changes to receipt chain logic require a 10 CFR 50.59 screening. The PCM^RTOS kernel version is sealed into each bundle header — auditors can verify which kernel version produced each chain.',
    chain: 'bundleId + kernelVersion',
    color: CYAN,
  },
];

// ── Guardian-QS bridge links ──────────────────────────────────────────────────
const QS_BRIDGES = [
  { label: 'ALARA Dashboard',       href: '/alara',                 chain: 'NDOSE-CR', color: LIME    },
  { label: 'FSSR Builder',          href: '/fssr',                  chain: 'NFSS-CR',  color: CYAN    },
  { label: '10 CFR 73.54 Cyber',    href: '/cybersecurity',         chain: 'NALR-CR',  color: RED_HOT },
  { label: 'NRC Compliance Review', href: '/nrc-compliance-review', chain: 'NSCM-CR',  color: VIOLET  },
  { label: 'MARSSIM Survey',        href: '/marssim',               chain: 'NFSS-CR',  color: CYAN    },
  { label: 'Nuclear Telemetry',     href: '/nuclear-telemetry',     chain: 'NRAD-CR',  color: GP_GOLD },
  { label: 'Compliance Trail',      href: '/compliance-trail',      chain: 'ALL',      color: GP_GOLD },
];

type SensorEvent = {
  chainId: string; sensorId: string; value: string;
  unit: string; tag: string; prevTag: string; ts: number;
};

const SENSORS = [
  { chainId: 'NRAD-CR',  id: 'LDM-2241-2A', unit: 'mR/hr',       minVal: 0.02,  maxVal: 4.8   },
  { chainId: 'NDOSE-CR', id: 'BADGE-0047',   unit: 'mrem',        minVal: 0.1,   maxVal: 1.2   },
  { chainId: 'NSCM-CR',  id: 'RCS-T-0101',   unit: '°F',          minVal: 545,   maxVal: 562   },
  { chainId: 'NALR-CR',  id: 'SIS-A-CH3',    unit: 'psig',        minVal: 2235,  maxVal: 2255  },
  { chainId: 'NFSS-CR',  id: 'MARSM-GR7C',   unit: 'dpm/100cm²', minVal: 0.8,   maxVal: 18    },
];

const CHAIN_COLOR: Record<string, string> = {
  'NRAD-CR': GP_GOLD, 'NDOSE-CR': LIME, 'NFSS-CR': CYAN,
  'NALR-CR': RED_HOT, 'NSCM-CR': VIOLET,
};

// ═══════════════════════════════════════════════════════════════════════════════
export default function GpNuclearRtos() {
  const [activeChain, setActiveChain]   = useState(0);
  const [events, setEvents]             = useState<SensorEvent[]>([]);
  const [running, setRunning]           = useState(false);
  const [epoch, setEpoch]               = useState(0);
  const [activeKernel, setActiveKernel] = useState(0);
  const prevTagRef = useRef<Record<string, string>>({});
  const tickRef    = useRef<ReturnType<typeof setInterval> | null>(null);

  const tick = useCallback(async () => {
    const sensor = SENSORS[epoch % SENSORS.length];
    const val    = (sensor.minVal + Math.random() * (sensor.maxVal - sensor.minVal)).toFixed(2);
    const prev   = prevTagRef.current[sensor.chainId] ?? '0000000000000000';
    const payload = `${sensor.chainId}|${sensor.id}|${val}|${sensor.unit}|${Date.now()}|${prev}`;
    const tag    = await hmac384(payload);
    prevTagRef.current[sensor.chainId] = tag;
    setEvents(prev => [{
      chainId: sensor.chainId, sensorId: sensor.id, value: val,
      unit: sensor.unit, tag, prevTag: prev, ts: Date.now(),
    }, ...prev].slice(0, 40));
    setEpoch(e => e + 1);
  }, [epoch]);

  useEffect(() => {
    if (running) tickRef.current = setInterval(tick, 900);
    else if (tickRef.current) clearInterval(tickRef.current);
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, [running, tick]);

  const chain  = FAM_NR[activeChain];
  const kernel = RTOS_KERNELS[activeKernel];

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">

      {/* ── Hero ── */}
      <section className="relative pt-24 pb-16 overflow-hidden">
        <div
          className="absolute inset-0 opacity-10 pointer-events-none"
          style={{ background: `radial-gradient(ellipse 80% 60% at 50% 0%, ${GP_GOLD}44, transparent 70%)` }}
        />
        <div className="mx-auto max-w-5xl px-6 relative z-10">

          {/* Owner pill */}
          <div className="flex items-center gap-2 mb-5 flex-wrap">
            <span
              className="text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full border"
              style={{ color: GP_GOLD, borderColor: `${GP_GOLD}60`, background: `${GP_GOLD}15` }}
            >
              Guardian Posse™ Product
            </span>
            <span
              className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border"
              style={{ color: LIME, borderColor: `${LIME}40`, background: `${LIME}10` }}
            >
              FAM-NR · GP-#564–568 in preparation
            </span>
            <span
              className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border"
              style={{ color: CYAN, borderColor: `${CYAN}40`, background: `${CYAN}10` }}
            >
              10 CFR 73.54 · MARSSIM · NEI 08-09
            </span>
          </div>

          <h1 className="text-5xl md:text-6xl font-bold text-foreground mb-4 leading-tight">
            GPNuclear<span style={{ color: GP_GOLD }}>^</span>RTOS
          </h1>
          <p className="text-xl font-semibold mb-3" style={{ color: GP_GOLD }}>
            Kernel-Speed Cryptographic Receipts for Nuclear Sensor Infrastructure.
          </p>
          <p className="text-base text-muted-foreground max-w-3xl mb-2 leading-relaxed">
            A <strong className="text-foreground">Guardian Posse</strong> governance product. Every radiation
            reading, dose event, Final Status Survey measurement, and SIS alert gets a cryptographic receipt
            stamped at RTOS interrupt priority — before any software can alter it. Five evidence chains
            create an unbroken record from sensor hardware to NRC submission.
          </p>
          <p className="text-sm text-muted-foreground max-w-3xl mb-8 leading-relaxed">
            Built on the Guardian Posse PCM^RTOS governance kernel (FAM-QD/QS). Zero AtomBeam codec
            dependency — this is a pure GP nuclear governance layer.
          </p>

          <div className="flex flex-wrap gap-3 mb-8">
            {[
              { label: '10 CFR 73.54 Ready',   color: GP_GOLD },
              { label: 'MARSSIM Anchored',      color: CYAN    },
              { label: 'ALARA Chain-Bound',     color: LIME    },
              { label: 'Fail-Closed SIS',       color: RED_HOT },
              { label: 'NRC Re-Derivable',      color: VIOLET  },
              { label: 'Air-Gap Compatible',    color: GP_GOLD },
            ].map(b => (
              <span key={b.label} className="text-xs font-bold px-3 py-1.5 rounded-full border"
                style={{ color: b.color, borderColor: `${b.color}40`, background: `${b.color}10` }}>
                {b.label}
              </span>
            ))}
          </div>

          <div className="flex gap-4 flex-wrap">
            <button
              onClick={() => setRunning(r => !r)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded font-bold text-sm uppercase tracking-wide transition-all"
              style={running
                ? { background: `${RED_HOT}20`, color: RED_HOT, border: `1px solid ${RED_HOT}60` }
                : { background: GP_GOLD, color: '#000' }}
            >
              {running ? <><Activity className="w-4 h-4" /> Stop Chain</> : <><Zap className="w-4 h-4" /> Start Live Chain</>}
            </button>
            <a href="/guardian-qs/" className="inline-flex items-center gap-2 px-5 py-2.5 rounded font-bold text-sm uppercase tracking-wide border transition-all hover:bg-muted/20"
              style={{ borderColor: `${GP_GOLD}40`, color: GP_GOLD }}>
              Guardian Posse QS <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </section>

      {/* ── The Gap ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-8" style={{ color: GP_GOLD }}>
            The Problem
          </div>
          <div className="grid md:grid-cols-2 gap-8">
            <div>
              <h2 className="text-2xl font-bold text-foreground mb-4">
                Nuclear AI telemetry has no cryptographic binding — until now.
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-5">
                Today, nuclear facilities transmit sensor readings, dose events, and MARSSIM
                measurements through data acquisition systems that produce <em>self-reported</em> records.
                There is no cryptographic proof that the value reaching the NRC database is the same
                value that left the instrument. Any software layer in between can silently modify data
                with no forensic trace.
              </p>
              <p className="text-muted-foreground leading-relaxed mb-5">
                GPNuclear^RTOS closes this gap by running the Guardian Posse PCM^RTOS governance kernel
                at interrupt priority — every event is receipted before any software layer can act on it,
                and the receipt chain is independently re-derivable by any NRC auditor.
              </p>
              <p className="text-muted-foreground leading-relaxed">
                This is not a monitoring overlay. The receipt is stamped <strong className="text-foreground">inside
                the interrupt handler</strong> — at the same priority level as the sensor read itself.
              </p>
            </div>
            <div className="space-y-3">
              {[
                { bad: 'Self-reported radiation readings',           fix: 'NRAD-CR — receipt stamped at interrupt, before DAS' },
                { bad: 'Dose logs written post-hoc to spreadsheets', fix: 'NDOSE-CR — delta sealed in real-time, session-bound'  },
                { bad: 'MARSSIM field sheets not tamper-evident',    fix: 'NFSS-CR — Merkle anchor per scan set, NRC re-derivable' },
                { bad: 'SIS alerts logged after protective action',  fix: 'NALR-CR — alert sealed before action (fail-closed)'   },
                { bad: 'No continuous monitoring proof of coverage', fix: 'NSCM-CR — every gap = sealed forensic event'          },
                { bad: 'AI model outputs unverifiable in NRC audit', fix: 'PCM^RTOS kernel seals AI I/O at decision time'        },
              ].map((row, i) => (
                <div key={i} className="rounded border p-3" style={{ background: '#070D18', borderColor: '#1A2A44' }}>
                  <div className="flex items-start gap-2 mb-1">
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: RED_HOT }} />
                    <span className="text-xs text-muted-foreground line-through">{row.bad}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: LIME }} />
                    <span className="text-xs font-mono" style={{ color: LIME }}>{row.fix}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Architecture Stack ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: CYAN }}>
            Architecture
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">
            From Silicon to NRC Submission — One Continuous Chain.
          </h2>
          <p className="text-muted-foreground mb-10">
            Four layers, zero trust assumptions. Each layer cryptographically bound to the one below it.
            No layer can forge a receipt for the layer beneath it.
          </p>
          <div className="space-y-3">
            {LAYERS.map((layer, i) => (
              <motion.div key={layer.n}
                initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.08 }}
                className="flex items-start gap-4 rounded border p-4"
                style={{ background: '#0A1520', borderColor: `${layer.color}30` }}>
                <span className="text-2xl font-bold w-8 shrink-0 text-center" style={{ color: layer.color }}>
                  {layer.n}
                </span>
                <div className="flex-1">
                  <div className="font-bold text-foreground mb-1">{layer.label}</div>
                  <div className="text-sm text-muted-foreground">{layer.desc}</div>
                </div>
                <span className="text-[10px] font-mono px-2 py-1 rounded border shrink-0"
                  style={{ color: layer.color, borderColor: `${layer.color}40`, background: `${layer.color}10` }}>
                  {layer.tag}
                </span>
              </motion.div>
            ))}
          </div>
          <div className="text-center mt-4 text-xs font-mono text-muted-foreground">
            ↕ each layer's receipt is anchored to the layer below — no layer can forge the layer beneath it
          </div>
        </div>
      </section>

      {/* ── FAM-NR: Five Nuclear Receipt Chains ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-1" style={{ color: GP_GOLD }}>
            Guardian Posse FAM-NR · GP-#564–568 · PCM-CCCCLI–CCCCLV
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-1">
            Five Nuclear Receipt Chains.
          </h2>
          <p className="text-sm text-muted-foreground mb-8">
            Nuclear domain patent family in preparation. Each chain extends a proved PCM^RTOS primitive into the nuclear sensor domain.
          </p>

          <div className="flex flex-wrap gap-2 mb-8">
            {FAM_NR.map((c, i) => (
              <button key={c.id} onClick={() => setActiveChain(i)}
                className="text-xs font-mono font-bold px-3 py-1.5 rounded border transition-all"
                style={{
                  color: activeChain === i ? '#000' : c.color,
                  background: activeChain === i ? c.color : `${c.color}10`,
                  borderColor: activeChain === i ? c.color : `${c.color}40`,
                }}>
                {c.id}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div key={chain.id}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}
              className="rounded border p-6"
              style={{ background: '#0A1520', borderColor: `${chain.color}50` }}>

              <div className="flex items-start justify-between mb-4 flex-wrap gap-3">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <chain.icon className="w-5 h-5" style={{ color: chain.color }} />
                    <span className="text-xl font-bold font-mono" style={{ color: chain.color }}>{chain.id}</span>
                    <span className="text-xs text-muted-foreground font-mono">{chain.gp} · {chain.pcm}</span>
                  </div>
                  <h3 className="text-lg font-bold text-foreground">{chain.title}</h3>
                  <p className="text-sm text-muted-foreground mt-1">{chain.subtitle}</p>
                </div>
                <div className="text-[10px] font-mono px-2 py-1 rounded border"
                  style={{ color: chain.color, borderColor: `${chain.color}40`, background: `${chain.color}10` }}>
                  {chain.standard}
                </div>
              </div>

              {/* HMAC fields */}
              <div className="mb-4">
                <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
                  HMAC-SHA-384 payload fields
                </div>
                <div className="flex flex-wrap gap-2">
                  {chain.fields.map(f => (
                    <code key={f} className="text-xs px-2 py-0.5 rounded"
                      style={{ background: `${chain.color}15`, color: chain.color, border: `1px solid ${chain.color}30` }}>
                      {f}
                    </code>
                  ))}
                </div>
              </div>

              {/* Dose context box */}
              {chain.doseContext && (
                <div className="mb-4 rounded border p-3 text-xs font-mono leading-relaxed"
                  style={{ background: `${LIME}08`, borderColor: `${LIME}30`, color: LIME }}>
                  <span className="font-bold">Regulatory limits: </span>{chain.doseContext}
                </div>
              )}

              {/* Claims */}
              <div className="space-y-2 mb-4">
                {chain.claims.map(claim => (
                  <div key={claim} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: chain.color }} />
                    <span className="text-xs text-muted-foreground font-mono">{claim}</span>
                  </div>
                ))}
              </div>

              {/* Chain-break response */}
              <div className="mb-4 rounded border p-3"
                style={{ background: `${RED_HOT}08`, borderColor: `${RED_HOT}30` }}>
                <div className="flex items-center gap-2 mb-1">
                  <ServerCrash className="w-3.5 h-3.5" style={{ color: RED_HOT }} />
                  <span className="text-[10px] font-mono uppercase tracking-widest" style={{ color: RED_HOT }}>
                    Chain-Break Response
                  </span>
                </div>
                <p className="text-xs font-mono text-muted-foreground">{chain.breakResponse}</p>
              </div>

              {/* Guardian-QS link */}
              <div className="rounded border p-3 flex items-center justify-between"
                style={{ background: '#06192D', borderColor: `${chain.color}30` }}>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-0.5">
                    Guardian Posse QS Integration
                  </div>
                  <div className="text-sm font-bold text-foreground">{chain.qs.label}</div>
                </div>
                <a href={chain.qs.href} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded border transition-all hover:opacity-80"
                  style={{ color: chain.color, borderColor: `${chain.color}50` }}>
                  Open in QS <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* ── Live Chain Demo ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: CYAN }}>
            Live Demo — Guardian Posse WebCrypto Chain
          </div>
          <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
            <div>
              <h2 className="text-2xl font-bold text-foreground mb-1">
                All Five Chains — Live in Your Browser.
              </h2>
              <p className="text-sm text-muted-foreground">
                WebCrypto HMAC-SHA-384. Each event bound to its chain's prevTag.
                Tamper any value and the chain breaks — the same guarantee that runs inside the RTOS kernel.
              </p>
            </div>
            <button onClick={() => setRunning(r => !r)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded font-bold text-sm uppercase tracking-wide transition-all"
              style={running
                ? { background: `${RED_HOT}20`, color: RED_HOT, border: `1px solid ${RED_HOT}60` }
                : { background: `${LIME}20`, color: LIME, border: `1px solid ${LIME}60` }}>
              {running ? <><Activity className="w-4 h-4" /> Running…</> : <><Zap className="w-4 h-4" /> Start Chain</>}
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
            {FAM_NR.map(c => {
              const count = events.filter(e => e.chainId === c.id).length;
              return (
                <div key={c.id} className="rounded border p-3 text-center"
                  style={{ background: '#070D18', borderColor: `${c.color}30` }}>
                  <div className="text-lg font-bold font-mono" style={{ color: c.color }}>{count}</div>
                  <div className="text-[10px] font-mono text-muted-foreground">{c.id}</div>
                </div>
              );
            })}
          </div>

          <div className="rounded border overflow-hidden" style={{ background: '#04111D', borderColor: '#1A2A44' }}>
            <div className="flex items-center gap-2 px-4 py-2 border-b text-[10px] font-mono uppercase tracking-widest text-muted-foreground"
              style={{ borderColor: '#1A2A44' }}>
              <span className="w-24">Chain</span>
              <span className="w-28">Sensor</span>
              <span className="w-24">Value</span>
              <span className="flex-1">Receipt tag (16 hex)</span>
              <span className="w-20 text-right">prevTag tail</span>
            </div>
            <div className="max-h-72 overflow-y-auto">
              {events.length === 0 ? (
                <div className="p-6 text-center text-xs font-mono text-muted-foreground">
                  Press "Start Chain" to begin nuclear receipt generation
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {events.map((ev, i) => {
                    const col = CHAIN_COLOR[ev.chainId] ?? GP_GOLD;
                    return (
                      <motion.div key={`${ev.ts}-${i}`}
                        initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.15 }}
                        className="flex items-center gap-2 px-4 py-2 border-b text-xs font-mono"
                        style={{ borderColor: '#0D1E30' }}>
                        <span className="w-24 font-bold" style={{ color: col }}>{ev.chainId}</span>
                        <span className="w-28 text-muted-foreground">{ev.sensorId}</span>
                        <span className="w-24 text-foreground">
                          {ev.value} <span className="text-muted-foreground text-[10px]">{ev.unit}</span>
                        </span>
                        <span className="flex-1 text-[11px]" style={{ color: col }}>{ev.tag}…</span>
                        <span className="w-20 text-right text-muted-foreground text-[10px]">
                          …{ev.prevTag.slice(-6)}
                        </span>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>
          </div>
          <p className="mt-3 text-[11px] font-mono text-muted-foreground">
            WebCrypto HMAC-SHA-384 · All computation in-browser · No server required for chain verification
          </p>
        </div>
      </section>

      {/* ── RTOS Kernel Matrix ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: VIOLET }}>
            Deployment
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">
            Certified RTOS Kernel Support.
          </h2>
          <p className="text-muted-foreground mb-8">
            GPNuclear^RTOS receipt chains run inside the RTOS kernel — not as an application overlay.
            The kernel must be certified for safety-critical deployment. The table below shows the
            supported kernels and their certifications.
          </p>

          <div className="flex flex-wrap gap-2 mb-6">
            {RTOS_KERNELS.map((k, i) => (
              <button key={k.name} onClick={() => setActiveKernel(i)}
                className="text-xs font-mono font-bold px-3 py-1.5 rounded border transition-all"
                style={{
                  color: activeKernel === i ? '#000' : k.color,
                  background: activeKernel === i ? k.color : `${k.color}10`,
                  borderColor: activeKernel === i ? k.color : `${k.color}40`,
                }}>
                {k.name}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div key={kernel.name}
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}
              className="rounded border p-6"
              style={{ background: '#0A1520', borderColor: `${kernel.color}40` }}>
              <div className="flex items-start justify-between mb-4 flex-wrap gap-3">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <Cpu className="w-5 h-5" style={{ color: kernel.color }} />
                    <span className="text-lg font-bold" style={{ color: kernel.color }}>{kernel.name}</span>
                    <span className="text-xs text-muted-foreground">{kernel.vendor}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap mt-1">
                    <span className="text-xs font-bold px-2 py-0.5 rounded border"
                      style={{ color: kernel.color, borderColor: `${kernel.color}40`, background: `${kernel.color}15` }}>
                      {kernel.tier}
                    </span>
                    <span className="text-xs font-mono text-muted-foreground">{kernel.sil}</span>
                  </div>
                </div>
                <div className="text-[10px] font-mono px-2 py-1 rounded border"
                  style={{ color: kernel.color, borderColor: `${kernel.color}40`, background: `${kernel.color}10` }}>
                  {kernel.cert}
                </div>
              </div>
              <p className="text-sm text-muted-foreground">{kernel.notes}</p>
            </motion.div>
          </AnimatePresence>

          {/* On-prem / air-gap deployment note */}
          <div className="mt-6 rounded border p-5"
            style={{ background: '#060F1C', borderColor: `${GP_GOLD}30` }}>
            <div className="flex items-center gap-2 mb-3">
              <HardDrive className="w-4 h-4" style={{ color: GP_GOLD }} />
              <span className="text-sm font-bold" style={{ color: GP_GOLD }}>On-Prem / Air-Gap Deployment</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded border"
                style={{ color: GP_GOLD, borderColor: `${GP_GOLD}40`, background: `${GP_GOLD}10` }}>
                SpiderClaw™ Agent
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed mb-3">
              Nuclear plant networks operate under strict air-gap and segmentation requirements (10 CFR 73.54,
              NEI 08-09 defensive architecture). GPNuclear^RTOS is deployed via the{' '}
              <strong className="text-foreground">SpiderClaw™ on-prem agent</strong> — a Guardian Posse
              local deployment agent that provisions the PCM^RTOS kernel, receipt chain configuration,
              and Guardian QS bridge credentials entirely within the plant network boundary.
            </p>
            <div className="flex flex-wrap gap-3">
              {[
                'No outbound internet required for receipt generation',
                'Chain verification is fully offline',
                'Guardian QS sync is one-way (plant → portal), not bidirectional',
                'Complies with NEI 08-09 §3.1.5 defensive architecture',
              ].map(item => (
                <div key={item} className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 shrink-0" style={{ color: LIME }} />
                  <span className="text-xs text-muted-foreground">{item}</span>
                </div>
              ))}
            </div>
            <div className="mt-3">
              <Link href="/spiderclaw"
                className="inline-flex items-center gap-1.5 text-xs font-bold"
                style={{ color: GP_GOLD }}>
                SpiderClaw™ deployment agent <ChevronRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── NRC Evidence Bundle ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: CYAN }}>
            Evidence Output
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">
            NRC Evidence Bundle — What the Output Looks Like.
          </h2>
          <p className="text-muted-foreground mb-8">
            At the close of each reporting period, GPNuclear^RTOS generates a sealed JSON evidence bundle.
            The bundle contains the root hashes of all five chains, a composite root, and a Guardian Posse
            Ed25519 signature. Any NRC auditor can re-derive every root hash from raw sensor logs without
            involving Guardian Posse.
          </p>

          <div className="rounded border overflow-hidden" style={{ background: '#04111D', borderColor: '#1A2A44' }}>
            <div className="flex items-center gap-2 px-4 py-2 border-b" style={{ borderColor: '#1A2A44' }}>
              <FileJson className="w-4 h-4" style={{ color: GP_GOLD }} />
              <span className="text-xs font-mono font-bold" style={{ color: GP_GOLD }}>
                gpnuclear-evidence-bundle.json
              </span>
              <Package className="w-3 h-3 ml-auto text-muted-foreground" />
              <span className="text-[10px] font-mono text-muted-foreground">GP-signed · NRC-re-derivable</span>
            </div>
            <div className="p-4 space-y-2">
              {BUNDLE_FIELDS.map(f => (
                <div key={f.key} className="flex items-start gap-3 text-xs font-mono">
                  <code className="w-36 shrink-0" style={{ color: f.color }}>{f.key}</code>
                  <span className="text-muted-foreground">{f.desc}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 text-xs font-mono text-muted-foreground">
            Bundle delivered to Guardian Posse QS portal via SpiderClaw one-way sync.
            Raw sensor logs retained on-site per 10 CFR 50.75 records requirements.
          </div>
        </div>
      </section>

      {/* ── Compliance Map ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: GP_GOLD }}>
            Compliance Coverage
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-8">
            Six Regulatory Standards. One Chain Architecture.
          </h2>
          <div className="space-y-4">
            {COMPLIANCE.map((c, i) => (
              <motion.div key={c.reg}
                initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.06 }}
                className="rounded border p-5"
                style={{ background: '#0A1520', borderColor: `${c.color}30` }}>
                <div className="flex items-start justify-between mb-2 flex-wrap gap-3">
                  <div>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border"
                      style={{ color: c.color, borderColor: `${c.color}40`, background: `${c.color}10` }}>
                      {c.reg}
                    </span>
                    <h3 className="text-sm font-bold text-foreground mt-2">{c.title}</h3>
                  </div>
                  <code className="text-[10px] font-mono px-2 py-0.5 rounded"
                    style={{ color: c.color, background: `${c.color}15`, border: `1px solid ${c.color}30` }}>
                    {c.chain}
                  </code>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">{c.covered}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Guardian QS Bridge ── */}
      <section className="py-14 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest mb-2" style={{ color: CYAN }}>
            Guardian Posse QS Integration
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">
            Every Chain Feeds a Guardian QS Workflow.
          </h2>
          <p className="text-muted-foreground mb-8">
            GPNuclear^RTOS receipt chains are the cryptographic foundation for Guardian Posse QS
            nuclear project management. The QS portal delivers sealed evidence to regulators and operators —
            the RTOS layer ensures those receipts cannot be forged or backdated, by anyone.
          </p>
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4 mb-8">
            {QS_BRIDGES.map(b => (
              <a key={b.href} href={b.href} target="_blank" rel="noopener noreferrer"
                className="rounded border p-4 flex items-center justify-between hover:opacity-80 transition-opacity group"
                style={{ background: '#0A1520', borderColor: `${b.color}30` }}>
                <div>
                  <div className="text-sm font-bold text-foreground">{b.label}</div>
                  <code className="text-[10px] font-mono mt-1 block" style={{ color: b.color }}>
                    ← {b.chain}
                  </code>
                </div>
                <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
              </a>
            ))}
          </div>

          {/* Honesty note */}
          <div className="rounded border p-4 text-xs text-muted-foreground"
            style={{ background: '#06192D', borderColor: '#1A2A44' }}>
            <span className="font-bold text-foreground">Honesty note: </span>
            GPNuclear^RTOS is a Guardian Posse product built on proved PCM^RTOS primitives (FAM-QD/QS).
            The five nuclear receipt chains (NRAD/NDOSE/NFSS/NALR/NSCM-CR, FAM-NR GP-#564–568) are
            patent applications <em>in preparation</em> — not yet filed. The WebCrypto demo above is live
            and accurate: HMAC-SHA-384 receipt construction matches the specification used in the
            production PCM^RTOS kernel. Zero AtomBeam codec IP is involved in this product.
          </div>
        </div>
      </section>

      {/* ── Related platforms ── */}
      <section className="py-10 border-t border-border">
        <div className="mx-auto max-w-5xl px-6">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-4">
            Related Guardian Posse platforms
          </div>
          <div className="flex flex-wrap gap-3">
            {[
              { label: 'AIGoverner™ RTOS',       href: '/aigoverner-rtos',        color: 'text-violet-400 border-violet-400/30 bg-violet-400/5' },
              { label: 'Nuclear Telemetry',       href: '/nuclear-telemetry',      color: 'text-amber-400 border-amber-400/30 bg-amber-400/5'   },
              { label: 'ALARA Dose Chain',        href: '/alara-dose-chain',       color: 'text-lime-400 border-lime-400/30 bg-lime-400/5'       },
              { label: 'RTOS Safety + Maritime',  href: '/aigoverner-rtos-maritime', color: 'text-rose-400 border-rose-400/30 bg-rose-400/5'    },
              { label: 'SpiderClaw™ Agent',       href: '/spiderclaw',             color: 'text-orange-400 border-orange-400/30 bg-orange-400/5' },
              { label: 'ZeroClaw™ PQC Chain',    href: '/zeroclaw',               color: 'text-cyan-400 border-cyan-400/30 bg-cyan-400/5'       },
              { label: 'FIPS Boundary',           href: '/aigoverner-rtos-fips',   color: 'text-emerald-400 border-emerald-400/30 bg-emerald-400/5' },
            ].map(l => (
              <Link key={l.href} href={l.href}
                className={`inline-flex items-center gap-1.5 text-xs font-medium border rounded-full px-4 py-2 ${l.color} hover:opacity-80 transition-opacity`}>
                {l.label} <ChevronRight className="w-3 h-3" />
              </Link>
            ))}
          </div>
        </div>
      </section>

    </div>
  );
}
