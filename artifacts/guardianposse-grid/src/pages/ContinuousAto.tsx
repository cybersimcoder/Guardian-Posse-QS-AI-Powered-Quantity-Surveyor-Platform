// ContinuousAto.tsx
// FAM-CA — Continuous Authorization to Operate (cATO)
// GP-#573–#576  ·  PCM-CCCCLX–CCCCLXIII

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck, Lock, FileText, Activity,
  ArrowRight, CheckCircle2, AlertCircle, Clock,
  RefreshCw, Layers, BarChart3, Database,
} from 'lucide-react';

// ── Helpers ───────────────────────────────────────────────────────────────────

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(s: string) {
  return djb2(s).toString(16).padStart(8,'0') + djb2(s+'|ca').toString(16).padStart(4,'0') + '…' + djb2(s+'|x').toString(16).slice(-4);
}
function tsNow() { return new Date().toISOString().slice(0,19).replace('T',' '); }

const fade = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } };

// ── Types ─────────────────────────────────────────────────────────────────────

type LaneStatus = 'CURRENT' | 'UPDATING' | 'STALE';
type PostureVerdict = 'AUTHORIZED' | 'CONDITIONAL' | 'EXPIRED';

interface AuthLane {
  id: string;
  artifact: string;
  receiptType: string;
  desc: string;
  control: string;
  epochCount: number;
  lastTag: string;
  lastTs: string;
  status: LaneStatus;
  openItems?: number;
  pctSatisfied?: number;
  color: string;
  borderColor: string;
  bgColor: string;
  icon: React.ReactNode;
}

// ── Posture Monitor ───────────────────────────────────────────────────────────

const LANE_CONFIG = [
  { id:'ssp',  artifact:'System Security Plan',    receiptType:'SC-DOC-CR',  control:'PL-2',  desc:'Auto-generated SSP sections from governance web state — every section hash-bound to the chain epoch that produced it.',                          color:'text-violet-400', borderColor:'border-violet-500/30', bgColor:'bg-violet-500/6',  icon: <FileText className="w-4 h-4" />, intervalMs: 7000  },
  { id:'sar',  artifact:'Security Assessment Report', receiptType:'ZC-AUT-CR', control:'CA-2',  desc:'SpiderClaw audit bundle covers every hop, every session, every threat intel ingestion — packaged as a machine-verifiable SAR.',                  color:'text-cyan-400',   borderColor:'border-cyan-500/30',   bgColor:'bg-cyan-500/6',    icon: <Activity  className="w-4 h-4" />, intervalMs: 9000  },
  { id:'poam', artifact:'Plan of Action & Milestones', receiptType:'SC-POAM-CR', control:'CA-5', desc:'Receipt-driven POAM — every item derived from a governance finding. No item exists without a traceable receipt. Milestones are themselves receipts.', color:'text-orange-400', borderColor:'border-orange-500/30', bgColor:'bg-orange-500/6',  icon: <AlertCircle className="w-4 h-4" />, intervalMs: 11000 },
  { id:'ctrl', artifact:'Security Controls (800-53)', receiptType:'CA-SC-CR',  control:'CA-7',  desc:'Per-control evidence from the receipt chain — each control maps to specific receipt types. Satisfaction verdict updates every epoch automatically.', color:'text-emerald-400',borderColor:'border-emerald-500/30',bgColor:'bg-emerald-500/6', icon: <ShieldCheck className="w-4 h-4" />, intervalMs: 6000  },
];

function buildInitialLane(cfg: typeof LANE_CONFIG[0], seed: number): AuthLane {
  return {
    ...cfg,
    epochCount: 100 + seed,
    lastTag: mockTag(`${cfg.id}-init-${seed}`),
    lastTs: tsNow(),
    status: 'CURRENT',
    openItems: cfg.id === 'poam' ? 2 : undefined,
    pctSatisfied: cfg.id === 'ctrl' ? 94 : undefined,
  };
}

function PostureOrb({ verdict }: { verdict: PostureVerdict }) {
  const cfg = {
    AUTHORIZED:  { color: 'text-emerald-400', ring: 'ring-emerald-500/40', bg: 'bg-emerald-500/10', pulse: 'bg-emerald-400' },
    CONDITIONAL: { color: 'text-amber-400',   ring: 'ring-amber-500/40',   bg: 'bg-amber-500/10',   pulse: 'bg-amber-400' },
    EXPIRED:     { color: 'text-red-400',      ring: 'ring-red-500/40',     bg: 'bg-red-500/10',     pulse: 'bg-red-400' },
  }[verdict];
  return (
    <div className={`relative inline-flex items-center justify-center w-28 h-28 rounded-full ring-4 ${cfg.ring} ${cfg.bg}`}>
      <div className={`absolute w-3 h-3 rounded-full ${cfg.pulse} animate-ping opacity-60`} />
      <div className={`absolute w-3 h-3 rounded-full ${cfg.pulse}`} />
      <div className="text-center">
        <p className={`text-[13px] font-mono font-bold ${cfg.color} leading-tight`}>{verdict}</p>
      </div>
    </div>
  );
}

function AuthorizationPostureMonitor() {
  const [lanes, setLanes] = useState<AuthLane[]>(() =>
    LANE_CONFIG.map((cfg, i) => buildInitialLane(cfg, i * 17 + 31))
  );
  const [chainRoot, setChainRoot] = useState(() => mockTag('ca-ep-init-0'));
  const [epochNum, setEpochNum] = useState(441);
  const epochRef = useRef(441);

  // Ticker per lane
  useEffect(() => {
    const timers = LANE_CONFIG.map((cfg, idx) => {
      return setInterval(() => {
        setLanes(prev => {
          const updated = [...prev];
          const lane = { ...updated[idx] };
          lane.status = 'UPDATING';
          updated[idx] = lane;
          return updated;
        });
        setTimeout(() => {
          setLanes(prev => {
            const updated = [...prev];
            const lane = { ...updated[idx] };
            const n = ++epochRef.current;
            lane.epochCount = lane.epochCount + 1;
            lane.lastTag = mockTag(`${cfg.id}-epoch-${n}`);
            lane.lastTs = tsNow();
            lane.status = 'CURRENT';
            if (lane.id === 'poam') lane.openItems = Math.max(0, (lane.openItems ?? 2) + (Math.random() > 0.7 ? 1 : Math.random() > 0.5 ? -1 : 0));
            if (lane.id === 'ctrl') lane.pctSatisfied = Math.min(100, Math.max(88, (lane.pctSatisfied ?? 94) + (Math.random() > 0.5 ? 1 : -1)));
            updated[idx] = lane;
            return updated;
          });
          setChainRoot(mockTag(`ca-ep-root-${epochRef.current}`));
          setEpochNum(epochRef.current);
        }, 600);
      }, cfg.intervalMs);
    });
    return () => timers.forEach(clearInterval);
  }, []);

  const openPoam = lanes.find(l => l.id === 'poam')?.openItems ?? 0;
  const pctCtrl  = lanes.find(l => l.id === 'ctrl')?.pctSatisfied ?? 94;
  const verdict: PostureVerdict =
    openPoam >= 3 ? 'CONDITIONAL' :
    pctCtrl < 90  ? 'CONDITIONAL' : 'AUTHORIZED';

  return (
    <div className="space-y-6">
      {/* Top bar: verdict + chain root */}
      <div className="flex flex-col sm:flex-row items-center gap-6 rounded-2xl border border-border/30 bg-background/60 p-6">
        <PostureOrb verdict={verdict} />
        <div className="flex-1 min-w-0 text-center sm:text-left">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-1">CA-PO-CR · Authorization Posture Oracle</p>
          <h3 className="text-xl font-bold text-foreground">
            {verdict === 'AUTHORIZED' ? 'Authorization Active' : verdict === 'CONDITIONAL' ? 'Conditionally Authorized' : 'Authorization Lapsed'}
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {verdict === 'AUTHORIZED'
              ? 'All four RMF artifact domains current. Posture chain intact. No AO meeting required.'
              : 'Open findings require remediation. Posture automatically updates on receipt.'}
          </p>
          <div className="flex items-center gap-3 mt-3 flex-wrap justify-center sm:justify-start">
            <div>
              <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">CA-EP-CR Epoch</p>
              <p className="text-[13px] font-mono text-foreground/70">#{epochNum}</p>
            </div>
            <div>
              <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Chain Root</p>
              <p className="text-[13px] font-mono text-emerald-400/70">{chainRoot}</p>
            </div>
            <div>
              <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Open POAMs</p>
              <p className={`text-[13px] font-mono ${openPoam >= 3 ? 'text-amber-400' : 'text-emerald-400'}`}>{openPoam}</p>
            </div>
            <div>
              <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Controls Satisfied</p>
              <p className={`text-[13px] font-mono ${pctCtrl < 90 ? 'text-amber-400' : 'text-emerald-400'}`}>{pctCtrl}%</p>
            </div>
          </div>
        </div>
      </div>

      {/* 4 lanes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {lanes.map(lane => (
          <div key={lane.id}
            className={`rounded-xl border p-4 transition-all duration-300 ${lane.borderColor} ${lane.bgColor} ${lane.status === 'UPDATING' ? 'opacity-70' : ''}`}
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <div className={`inline-flex items-center justify-center w-7 h-7 rounded-lg bg-background/50 ${lane.color}`}>{lane.icon}</div>
                <div>
                  <p className={`text-[13px] font-mono font-bold ${lane.color}`}>{lane.receiptType}</p>
                  <p className="text-[13px] font-semibold text-foreground/80 leading-tight">{lane.artifact}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {lane.status === 'UPDATING'
                  ? <RefreshCw className={`w-3 h-3 ${lane.color} animate-spin`} />
                  : <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                }
                <span className={`text-[13px] font-mono ${lane.status === 'UPDATING' ? lane.color : 'text-emerald-400'}`}>
                  {lane.status}
                </span>
              </div>
            </div>
            <p className="text-[13px] text-muted-foreground/60 leading-relaxed mb-3">{lane.desc}</p>
            <div className="flex items-center gap-4 flex-wrap">
              <div>
                <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Epochs</p>
                <p className={`text-[13px] font-mono ${lane.color}`}>{lane.epochCount}</p>
              </div>
              {lane.openItems !== undefined && (
                <div>
                  <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Open Items</p>
                  <p className={`text-[13px] font-mono ${lane.openItems >= 3 ? 'text-amber-400' : 'text-emerald-400'}`}>{lane.openItems}</p>
                </div>
              )}
              {lane.pctSatisfied !== undefined && (
                <div>
                  <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Satisfied</p>
                  <p className={`text-[13px] font-mono ${lane.pctSatisfied < 90 ? 'text-amber-400' : 'text-emerald-400'}`}>{lane.pctSatisfied}%</p>
                </div>
              )}
              <div className="ml-auto">
                <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Last Receipt</p>
                <p className={`text-[13px] font-mono ${lane.color} opacity-70`}>{lane.lastTag}</p>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[13px] font-mono text-muted-foreground/30">{lane.control}</span>
              <span className="text-[13px] font-mono text-muted-foreground/30">·</span>
              <span className="text-[13px] font-mono text-muted-foreground/30">{lane.lastTs}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Side-by-side comparison ───────────────────────────────────────────────────

const COMPARISON = [
  { step: 'Evidence',    old: 'Manual collection over weeks — spreadsheets, screenshots, policy docs', chain: 'Receipt chain — every governance event sealed automatically per epoch' },
  { step: 'SSP',         old: 'Written manually by ISSO · 200+ pages · months of effort', chain: 'SC-DOC-CR derives SSP sections from chain state · always current · hash-bound' },
  { step: 'SAR',         old: 'Independent assessor reviews controls over 4–8 weeks', chain: 'ZC-AUT-CR audit bundle covers all control evidence · machine-verifiable' },
  { step: 'POAM',        old: 'Manually triaged by security team · risk of omission · stale by definition', chain: 'SC-POAM-CR generates from findings automatically · every item receipt-backed' },
  { step: 'Authorization', old: 'AO signs based on point-in-time package · valid 3 years · then repeat', chain: 'CA-PO-CR oracle computes posture continuously · AO verifies from live chain root' },
  { step: 'Timeline',    old: '18–24 months to initial ATO · 12–18 months for re-authorization', chain: 'Weeks to initial ATO · continuous re-authorization from the chain' },
];

// ── Control mapping ───────────────────────────────────────────────────────────

const CTRL_MAP = [
  { control: 'PL-2',  name: 'System Security Plan',         receipt: 'SC-DOC-CR', color: 'text-violet-400', status: 'SATISFIED' },
  { control: 'CA-2',  name: 'Control Assessments',          receipt: 'ZC-AUT-CR', color: 'text-cyan-400',   status: 'SATISFIED' },
  { control: 'CA-5',  name: 'Plan of Action & Milestones',  receipt: 'SC-POAM-CR',color: 'text-orange-400', status: 'SATISFIED' },
  { control: 'CA-7',  name: 'Continuous Monitoring',        receipt: 'CA-SC-CR',  color: 'text-emerald-400',status: 'SATISFIED' },
  { control: 'AU-9',  name: 'Protection of Audit Info',     receipt: 'ZC-AUT-CR', color: 'text-cyan-400',   status: 'SATISFIED' },
  { control: 'CM-3',  name: 'Configuration Change Control', receipt: 'SC-ART-CR', color: 'text-sky-400',    status: 'SATISFIED' },
  { control: 'SI-7',  name: 'Software & Firmware Integrity',receipt: 'SCWV-CR',   color: 'text-red-400',    status: 'SATISFIED' },
  { control: 'RA-5',  name: 'Vulnerability Monitoring',     receipt: 'ZC-GAP-CR', color: 'text-amber-400',  status: 'SATISFIED' },
  { control: 'IA-3',  name: 'Device Identification & Auth', receipt: 'SCPV-CR',   color: 'text-indigo-400', status: 'SATISFIED' },
  { control: 'SC-28', name: 'Protection of Info at Rest',   receipt: 'SC-ART-CR', color: 'text-sky-400',    status: 'SATISFIED' },
];

// ── Inventions ────────────────────────────────────────────────────────────────

const FAM_CA_INVENTIONS = [
  {
    gp: 'GP-#573', code: 'CA-EP-CR', pcm: 'PCM-CCCCLX',
    title: 'Continuous Authorization Evidence Pipeline',
    standard: 'NIST SP 800-137 (ISCM) · NIST SP 800-37 RMF Step 6 · DoD cATO policy',
    desc: 'Every governance epoch automatically produces a sealed CA-EP-CR authorization bundle covering all four RMF artifact domains. The bundle is hash-chained — an AO verifies posture from the live chain root without scheduling an assessment.',
    color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/5',
    icon: <Layers className="w-4 h-4" />,
  },
  {
    gp: 'GP-#574', code: 'CA-PO-CR', pcm: 'PCM-CCCCLXI',
    title: 'Chain-Native Authorization Posture Oracle',
    standard: 'NIST SP 800-37 § 3.6 · NIST SP 800-53 CA-6 · DoD cATO DISA guidance',
    desc: 'Real-time posture computation — AUTHORIZED / CONDITIONAL / EXPIRED — derived from open POAM severity, gap count, and artifact divergences. Verdict is sealed as a CA-PO-CR receipt; it cannot be changed retroactively without breaking the chain.',
    color: 'text-violet-400', border: 'border-violet-500/30', bg: 'bg-violet-500/5',
    icon: <ShieldCheck className="w-4 h-4" />,
  },
  {
    gp: 'GP-#575', code: 'CA-RM-CR', pcm: 'PCM-CCCCLXII',
    title: 'RMF Artifact Auto-Generator',
    standard: 'NIST SP 800-18 · NIST SP 800-53A · NIST SP 800-37 RMF Steps 3–5 · FedRAMP',
    desc: 'The four RMF artifacts (SSP, SAP, SAR, POAM) generated automatically from the governance receipt chain. Every artifact is hash-bound to the chain epoch that produced it — artifact freshness is cryptographically verifiable, not self-reported.',
    color: 'text-orange-400', border: 'border-orange-500/30', bg: 'bg-orange-500/5',
    icon: <FileText className="w-4 h-4" />,
  },
  {
    gp: 'GP-#576', code: 'CA-SC-CR', pcm: 'PCM-CCCCLXIII',
    title: 'Security Control Evidence Receipt',
    standard: 'NIST SP 800-53 rev 5 · OSCAL (NIST IR 8278) · FedRAMP ATO package · DoD cATO',
    desc: 'Each in-scope control maps to specific receipt types. Satisfaction verdict (SATISFIED / PARTIAL / NOT SATISFIED) is computed from receipt presence, recency, and chain validity — per epoch, automatically. Exports to OSCAL assessment results format.',
    color: 'text-cyan-400', border: 'border-cyan-500/30', bg: 'bg-cyan-500/5',
    icon: <BarChart3 className="w-4 h-4" />,
  },
  // ── FAM-CA Extension · GP-#729–#730 ──────────────────────────────────────────
  {
    gp: 'GP-#729', code: 'AODX', pcm: 'PCM-DCXVI',
    title: 'Authorizing Official Decision Chain Receipt',
    standard: 'NIST SP 800-37 § 3.6 · DoD cATO policy · NIST SP 800-53 CA-6 · DoDI 8510.01 Step 5',
    desc: 'Seals the AO decision (AUTHORIZE / CONDITIONALLY_AUTHORIZE / DENY / REVOKE) as a CRTA chain event — binding aoIdentity, the CA-PO-CR epoch reviewed, decision timestamp, and conditionList. The AO cannot later claim to have authorized a different posture epoch; the epoch is committed at decision time. REVOKE must reference a prior AUTHORIZE — orphaned revocations are chain-detectable.',
    color: 'text-amber-400', border: 'border-amber-500/30', bg: 'bg-amber-500/5',
    icon: <Lock className="w-4 h-4" />,
  },
  {
    gp: 'GP-#730', code: 'BNDX', pcm: 'PCM-DCXVII',
    title: 'Authorization Boundary Epoch Seal',
    standard: 'NIST SP 800-37 § 2.3 · FedRAMP Rev 5 System Description · NIST SP 800-18 §3.3 · DoDI 8510.01',
    desc: 'Chains every boundary change (asset delta, data-flow update, environment change) as a CRTA event — assetInventoryHash, dataflowHash, networkDiagramHash, scopeChanges[]. AODX receipts embed the bndxTag reviewed — scope expansion after an AO decision produces no valid chain path for the expanded assets.',
    color: 'text-sky-400', border: 'border-sky-500/30', bg: 'bg-sky-500/5',
    icon: <Database className="w-4 h-4" />,
  },
  // ── FAM-CA Extension · GP-#734–#735 ──────────────────────────────────────────
  {
    gp: 'GP-#734', code: 'RACP', pcm: 'PCM-DCXXI',
    title: 'Risk Acceptance Chain Receipt',
    standard: 'NIST SP 800-37 § 3.6 · NIST SP 800-53 RA-3 · DoD RMF Step 5 · DoDI 8510.01',
    desc: 'Seals each AO risk acceptance as a CRTA chain event — findingId (references the receipt that produced the finding), riskLevel (CRITICAL/HIGH/MODERATE/LOW), acceptedRiskRationale, mitigatingControls[], aoIdentity, acceptanceExpiry. AODX CONDITIONALLY_AUTHORIZE receipts reference RACP items — unmitigated CRITICAL risk with no RACP is chain-detectable without querying a risk register.',
    color: 'text-rose-400', border: 'border-rose-500/30', bg: 'bg-rose-500/5',
    icon: <AlertCircle className="w-4 h-4" />,
  },
  {
    gp: 'GP-#735', code: 'MSAP', pcm: 'PCM-DCXXII',
    title: 'Multi-System ATO Portfolio Receipt',
    standard: 'NIST SP 800-37 § 2.1 · OMB A-130 § II(3) · FISMA portfolio reporting · DoD RMF enterprise portfolio management',
    desc: "Seals portfolio-level posture across all systems under an AO or CISO — systemPoamRoots[] (each system's CA-PO-CR tag and verdict), portfolioVerdict (AUTHORIZED / CONDITIONAL / DEGRADED), openCriticals, expiredCount. A CISO verifies enterprise posture from one MSAP root without querying each system's posture oracle separately. DEGRADED propagates when any system holds EXPIRED verdict.",
    color: 'text-indigo-400', border: 'border-indigo-500/30', bg: 'bg-indigo-500/5',
    icon: <BarChart3 className="w-4 h-4" />,
  },
  // ── FAM-CA Extension · GP-#739–#740 ──────────────────────────────────────────
  {
    gp: 'GP-#739', code: 'ISCM', pcm: 'PCM-DCXXVI',
    title: 'ISCM Event Chain Receipt',
    standard: 'NIST SP 800-137 (ISCM) · NIST SP 800-53 CA-7 · DoD cATO monitoring requirements · CISA CDM program',
    desc: 'Seals each ISCM monitoring event as a CRTA chain event — metricType (VULN_SCAN / CONFIG_DRIFT / LOG_REVIEW / PATCH_STATUS), monitoringFrequency, scanResult (COMPLIANT / NON_COMPLIANT), affectedControls[]. CA-EP-CR epochs reference the ISCM chain — a missed monitoring cycle produces no valid iscmTag predecessor, making frequency gaps chain-detectable without a separate SIEM query.',
    color: 'text-lime-400', border: 'border-lime-500/30', bg: 'bg-lime-500/5',
    icon: <Activity className="w-4 h-4" />,
  },
  {
    gp: 'GP-#740', code: 'ADDR', pcm: 'PCM-DCXXVII',
    title: 'Authorization Delegation Receipt',
    standard: 'NIST SP 800-37 § 3.2 (AO role) · DoD SECNAV M-5239.2 · DoDI 8510.01 AO delegation guidance · FISMA § 3544(a)(1)',
    desc: 'Seals AO authority delegation — principalAo, delegateIdentity, delegationScope (systems[], decisionTypes[]), delegationExpiry, revocationConditions. AODX receipts by a delegate must reference addrTag — delegated authorization without a valid ADDR is chain-detectable. Expired delegation produces a chain-visible gap in delegate AODX authority; revocation does not retroactively erase prior decisions.',
    color: 'text-purple-400', border: 'border-purple-500/30', bg: 'bg-purple-500/5',
    icon: <ArrowRight className="w-4 h-4" />,
  },
];

// ── Main page ─────────────────────────────────────────────────────────────────

export default function ContinuousAto() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-950/25 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[13px] font-mono border border-emerald-500/50 text-emerald-400 rounded px-2 py-1">FAM-CA · GP-#573–#576 · #729–#730 · #734–#735 · #739–#740</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">PCM-CCCCLX–CCCCLXIII · DCXVI–DCXVII · DCXXI–DCXXII · DCXXVI–DCXXVII</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">10 INVENTIONS</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">ZERO THIRD-PARTY IP</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            Continuous <span className="text-emerald-500">ATO</span>
          </h1>
          <p className="text-xl text-muted-foreground font-light">Authorization that never expires.</p>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            DoD is moving from a 3-year point-in-time stamp to Continuous Authorization to Operate.
            The receipt chain is structurally cATO-native — every epoch produces new authorization
            evidence automatically. No assessment window. No package assembly. No stale docs.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            {['CA-EP-CR', 'CA-PO-CR', 'CA-RM-CR', 'CA-SC-CR', 'AODX', 'BNDX', 'RACP', 'MSAP', 'ISCM', 'ADDR'].map(c => (
              <span key={c} className="text-[13px] font-mono text-muted-foreground/40">· {c}</span>
            ))}
          </div>
          {/* Key stat */}
          <div className="flex flex-wrap gap-6 justify-center mt-4">
            {[
              { label: 'Traditional ATO cycle', val: '18–24 months', sub: 'point-in-time', bad: true },
              { label: 'Chain-native ATO',       val: '< 4 weeks',   sub: 'to initial authorization', bad: false },
              { label: 'Re-authorization',       val: 'Continuous',  sub: 'per chain epoch', bad: false },
            ].map(s => (
              <div key={s.label} className={`rounded-xl border p-4 min-w-[140px] text-center ${s.bad ? 'border-red-500/20 bg-red-500/5' : 'border-emerald-500/20 bg-emerald-500/5'}`}>
                <p className={`text-2xl font-black ${s.bad ? 'text-red-400' : 'text-emerald-400'}`}>{s.val}</p>
                <p className="text-[13px] text-muted-foreground/60 mt-1">{s.sub}</p>
                <p className="text-[13px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live Authorization Posture Monitor */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-6">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-1">Live Demo</p>
          <h2 className="text-xl font-bold">Authorization Posture Monitor</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Four RMF artifact lanes tick continuously. The posture oracle recomputes after each epoch.
            Every receipt tag is the actual CA-PO-CR verdict for that moment.
          </p>
        </div>
        <AuthorizationPostureMonitor />
      </section>

      {/* Point-in-time vs. Chain-native comparison */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <h2 className="text-xl font-bold">Point-in-Time vs. Chain-Native Authorization</h2>
          <p className="text-sm text-muted-foreground mt-1">The same process. One requires humans and time. The other requires receipts.</p>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] gap-0 items-center mb-3">
          <div className="text-center rounded-t-xl border border-red-500/20 bg-red-500/5 py-2 px-3">
            <p className="text-xs font-semibold text-red-400">Traditional ATO</p>
            <p className="text-[13px] font-mono text-muted-foreground/40">point-in-time · 3-year stamp</p>
          </div>
          <div className="w-8" />
          <div className="text-center rounded-t-xl border border-emerald-500/20 bg-emerald-500/5 py-2 px-3">
            <p className="text-xs font-semibold text-emerald-400">Chain-Native cATO</p>
            <p className="text-[13px] font-mono text-muted-foreground/40">continuous · per epoch</p>
          </div>
        </div>
        <div className="space-y-0">
          {COMPARISON.map((row, i) => (
            <div key={row.step} className={`grid grid-cols-[1fr_auto_1fr] gap-0 border-x border-b border-border/20 ${i === 0 ? 'border-t' : ''}`}>
              <div className="p-3 border-r border-red-500/10 bg-red-500/3">
                <p className="text-[13px] font-mono text-muted-foreground/40 mb-0.5">{row.step}</p>
                <p className="text-xs text-red-300/70 leading-relaxed">{row.old}</p>
              </div>
              <div className="flex items-center justify-center px-2 bg-muted/5">
                <ArrowRight className="w-3 h-3 text-muted-foreground/45" />
              </div>
              <div className="p-3 bg-emerald-500/3">
                <p className="text-[13px] font-mono text-muted-foreground/40 mb-0.5">{row.step}</p>
                <p className="text-xs text-emerald-300/80 leading-relaxed">{row.chain}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Control mapping */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-6">
          <h2 className="text-xl font-bold">Control → Receipt Mapping</h2>
          <p className="text-sm text-muted-foreground mt-1">Each NIST SP 800-53 control satisfied by a specific receipt type — satisfaction verdict per epoch.</p>
        </div>
        <div className="rounded-xl border border-border/30 overflow-hidden">
          <div className="grid grid-cols-[70px_1fr_100px_80px] gap-0 text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest bg-muted/20 px-4 py-2 border-b border-border/20">
            <span>Control</span><span>Name</span><span>Receipt</span><span>Status</span>
          </div>
          {CTRL_MAP.map((row, i) => (
            <div key={row.control} className={`grid grid-cols-[70px_1fr_100px_80px] gap-0 px-4 py-2.5 items-center ${i % 2 === 0 ? 'bg-background' : 'bg-muted/5'} border-b border-border/10 last:border-0`}>
              <span className="text-[13px] font-mono font-bold text-foreground/70">{row.control}</span>
              <span className="text-[13px] text-foreground/60 pr-3">{row.name}</span>
              <span className={`text-[13px] font-mono ${row.color}`}>{row.receipt}</span>
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                <span className="text-[13px] font-mono text-emerald-400">{row.status}</span>
              </span>
            </div>
          ))}
        </div>
        <p className="text-[13px] font-mono text-muted-foreground/30 mt-3 text-center">
          CA-SC-CR maps all in-scope controls to receipts · satisfaction verdict recomputed per epoch · OSCAL export available
        </p>
      </section>

      {/* FAM-CA Inventions */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-2">FAM-CA · GP-#573–#576 · #729–#730 · #734–#735 · #739–#740</p>
          <h2 className="text-2xl font-bold">Continuous ATO Inventions</h2>
          <p className="text-sm text-muted-foreground mt-1">The patent layer covering chain-native continuous authorization — 10 inventions</p>
        </div>
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 gap-5"
          variants={{ show: { transition: { staggerChildren: 0.07 } } }}
          initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}
        >
          {FAM_CA_INVENTIONS.map(inv => (
            <motion.div key={inv.gp} variants={fade}
              className={`rounded-2xl border p-5 space-y-3 ${inv.border} ${inv.bg}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>{inv.icon}</div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-[13px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.gp}</span>
                  <span className="text-[13px] font-mono text-muted-foreground/40">{inv.pcm}</span>
                </div>
              </div>
              <div>
                <span className={`text-[13px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{inv.title}</h3>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-1">{inv.standard}</p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* What this opens up */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <h2 className="text-xl font-bold">What Chain-Native cATO Opens Up</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { icon: <Clock className="w-4 h-4" />, title: 'ATO in Weeks', desc: 'Initial authorization package is ready in weeks because evidence is continuous — not months of manual collection. The chain IS the assessment.', color: 'text-emerald-400', border: 'border-emerald-500/30' },
            { icon: <Database className="w-4 h-4" />, title: 'No Package Assembly', desc: 'AOs receive a chain root, not a 500-page PDF. They verify posture from the live oracle — the package exists only if they need to export it.', color: 'text-violet-400', border: 'border-violet-500/30' },
            { icon: <Lock className="w-4 h-4" />, title: 'Tamper-Evident History', desc: 'Every past authorization posture is reproducible from the chain. An auditor can reconstruct the posture at any past epoch — retroactive manipulation is detectable.', color: 'text-cyan-400', border: 'border-cyan-500/30' },
          ].map(b => (
            <div key={b.title} className={`rounded-xl border p-5 ${b.border} bg-background/40`}>
              <div className={`mb-3 ${b.color}`}>{b.icon}</div>
              <h3 className={`text-sm font-semibold ${b.color} mb-2`}>{b.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Bridge bar */}
      <section className="max-w-5xl mx-auto px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {[
            { label: 'AutoReport & POAM Engine', href: '/spiderclaw-autoreport', sub: 'SC-POAM-CR · the POAM driver', color: 'text-orange-400' },
            { label: 'SpiderClaw™',              href: '/spiderclaw',            sub: 'Evidence pipeline foundation', color: 'text-red-400' },
            { label: 'SpiderClaw™',               href: '/zeroclaw',              sub: 'ZC-AUT-CR · SAR source',       color: 'text-cyan-400' },
            { label: 'CMMC Readiness Map',       href: '/cmmc',                  sub: 'Control satisfaction map',     color: 'text-violet-400' },
          ].map(b => (
            <a key={b.label} href={b.href}
              className="flex items-center justify-between rounded-xl border border-border/30 p-4 hover:bg-muted/10 transition-colors group"
            >
              <div>
                <p className={`text-sm font-semibold ${b.color}`}>{b.label}</p>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-0.5">{b.sub}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground/30 group-hover:text-muted-foreground/60 transition-colors shrink-0" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
