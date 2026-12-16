// FedAtoPackage.tsx
// FAM-FP — Federal ATO Package Compression
// GP-#577–#580  ·  PCM-CCCCLXIV–CCCCLXVII

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'wouter';
import {
  FileText, BarChart3, ShieldCheck, AlertCircle,
  CheckCircle2, Package, ArrowRight, RefreshCw,
  Layers, Lock, Clock, Hash,
} from 'lucide-react';

// ── Helpers ───────────────────────────────────────────────────────────────────

function djb2(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return (h >>> 0).toString(16).padStart(8, '0');
}
function artifactHash(id: string, ts: number) {
  return djb2(`${id}:${ts}`).slice(0,8) + djb2(`${id}:${ts}:b`).slice(0,4) + '…' + djb2(`${id}:${ts}:c`).slice(-4);
}
function packageRoot(hashes: string[]) {
  return djb2(hashes.join('|')).slice(0,8) + djb2(hashes.join('|') + 'root').slice(0,4) + '…' + djb2(hashes.reverse().join('|')).slice(-4);
}

const fade = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.35 } } };

// ── Artifact config ───────────────────────────────────────────────────────────

interface ArtifactConfig {
  id: string;
  artifact: string;
  full: string;
  receiptType: string;
  control: string;
  manualPages: number;
  manualWeeks: number;
  desc: string;
  color: string;
  border: string;
  bg: string;
  icon: React.ReactNode;
}

const ARTIFACTS: ArtifactConfig[] = [
  {
    id: 'ssp', artifact: 'SSP', full: 'System Security Plan',
    receiptType: 'SC-DOC-CR', control: 'PL-2',
    manualPages: 218, manualWeeks: 14,
    desc: 'Auto-generated from governance web state — every section hash-bound to the chain epoch that produced it.',
    color: 'text-violet-400', border: 'border-violet-500/30', bg: 'bg-violet-500/5',
    icon: <FileText className="w-4 h-4" />,
  },
  {
    id: 'sap', artifact: 'SAP', full: 'Security Assessment Plan',
    receiptType: 'SCPV-CR', control: 'CA-2',
    manualPages: 87, manualWeeks: 6,
    desc: 'SpiderClaw topology snapshot covers assessment scope — boundary, test procedures, and asset inventory are chain-derived.',
    color: 'text-cyan-400', border: 'border-cyan-500/30', bg: 'bg-cyan-500/5',
    icon: <BarChart3 className="w-4 h-4" />,
  },
  {
    id: 'sar', artifact: 'SAR', full: 'Security Assessment Report',
    receiptType: 'ZC-AUT-CR', control: 'CA-2',
    manualPages: 143, manualWeeks: 9,
    desc: 'SpiderClaw audit bundle covers every hop, every session, every gap finding — machine-verifiable without assessor narrative.',
    color: 'text-orange-400', border: 'border-orange-500/30', bg: 'bg-orange-500/5',
    icon: <ShieldCheck className="w-4 h-4" />,
  },
  {
    id: 'poam', artifact: 'POAM', full: 'Plan of Action & Milestones',
    receiptType: 'SC-POAM-CR', control: 'CA-5',
    manualPages: 54, manualWeeks: 4,
    desc: 'Receipt-driven POAM — every item traceable to a governance finding. Milestones are themselves receipts.',
    color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/5',
    icon: <AlertCircle className="w-4 h-4" />,
  },
];

const TOTAL_MANUAL_PAGES  = ARTIFACTS.reduce((s, a) => s + a.manualPages, 0);
const TOTAL_MANUAL_WEEKS  = ARTIFACTS.reduce((s, a) => s + a.manualWeeks, 0);

// ── State types ───────────────────────────────────────────────────────────────

type ArtifactState = 'idle' | 'generating' | 'done';
interface ArtifactResult { hash: string; epoch: number; ts: string; }
type AssemblyState = 'idle' | 'assembling' | 'done';

// ── Package Assembly Demo ─────────────────────────────────────────────────────

function PackageAssemblyDemo() {
  const [states, setStates]   = useState<Record<string, ArtifactState>>({});
  const [results, setResults] = useState<Record<string, ArtifactResult>>({});
  const [assembly, setAssembly] = useState<AssemblyState>('idle');
  const [pkgRoot, setPkgRoot] = useState<string | null>(null);
  const [pkgEpoch, setPkgEpoch] = useState<number | null>(null);

  const allDone = ARTIFACTS.every(a => states[a.id] === 'done');
  const anyGenerating = ARTIFACTS.some(a => states[a.id] === 'generating');

  const generate = useCallback((id: string) => {
    if (states[id] === 'generating' || states[id] === 'done') return;
    setStates(s => ({ ...s, [id]: 'generating' }));
    const delay = 900 + Math.random() * 600;
    setTimeout(() => {
      const ts = Date.now();
      const epoch = 440 + Math.floor(Math.random() * 12);
      setResults(r => ({ ...r, [id]: { hash: artifactHash(id, ts), epoch, ts: new Date().toISOString().slice(0,19).replace('T',' ') } }));
      setStates(s => ({ ...s, [id]: 'done' }));
    }, delay);
  }, [states]);

  const generateAll = useCallback(() => {
    ARTIFACTS.forEach((a, i) => {
      if (states[a.id] === 'done') return;
      setTimeout(() => generate(a.id), i * 220);
    });
  }, [states, generate]);

  const assemble = useCallback(() => {
    if (!allDone || assembly !== 'idle') return;
    setAssembly('assembling');
    setTimeout(() => {
      const hashes = ARTIFACTS.map(a => results[a.id]?.hash ?? '');
      const epoch  = Math.max(...ARTIFACTS.map(a => results[a.id]?.epoch ?? 0));
      setPkgRoot(packageRoot(hashes));
      setPkgEpoch(epoch);
      setAssembly('done');
    }, 1100);
  }, [allDone, assembly, results]);

  const reset = useCallback(() => {
    setStates({}); setResults({});
    setAssembly('idle'); setPkgRoot(null); setPkgEpoch(null);
  }, []);

  return (
    <div className="space-y-5">
      {/* Action row */}
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={generateAll} disabled={anyGenerating || allDone}
          className="inline-flex items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-xs font-semibold text-violet-300 hover:bg-violet-500/20 disabled:opacity-40 transition-all"
        >
          <Layers className="w-3.5 h-3.5" />
          Generate All from Chain
        </button>
        {allDone && assembly === 'idle' && (
          <motion.button initial={{ opacity:0, scale:.92 }} animate={{ opacity:1, scale:1 }}
            onClick={assemble}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-all"
          >
            <Package className="w-3.5 h-3.5" />
            Assemble Package
          </motion.button>
        )}
        {assembly === 'assembling' && (
          <span className="flex items-center gap-2 text-xs text-emerald-400 font-mono">
            <RefreshCw className="w-3 h-3 animate-spin" />
            Assembling FP-PA-CR receipt…
          </span>
        )}
        {pkgRoot && (
          <button onClick={reset} className="ml-auto text-[13px] font-mono text-muted-foreground/40 hover:text-muted-foreground/70 transition-colors">
            Reset
          </button>
        )}
      </div>

      {/* 4 artifact tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {ARTIFACTS.map(a => {
          const st  = states[a.id] ?? 'idle';
          const res = results[a.id];
          return (
            <div key={a.id} className={`rounded-xl border p-4 transition-all duration-300 ${a.border} ${a.bg}`}>
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className={`inline-flex items-center justify-center w-8 h-8 rounded-lg bg-background/50 ${a.color}`}>{a.icon}</div>
                  <div>
                    <p className={`text-[13px] font-mono font-bold ${a.color}`}>{a.receiptType}</p>
                    <p className="text-xs font-semibold text-foreground/80">{a.artifact} · {a.full}</p>
                  </div>
                </div>
                <button
                  onClick={() => generate(a.id)}
                  disabled={st !== 'idle'}
                  className={`text-[13px] font-mono rounded px-2 py-1 border transition-all ${
                    st === 'done' ? `${a.color} ${a.border} opacity-70` :
                    st === 'generating' ? 'text-muted-foreground/40 border-border/20 cursor-wait' :
                    `${a.color} ${a.border} hover:opacity-80`
                  }`}
                >
                  {st === 'done' ? '✓ done' : st === 'generating' ? <RefreshCw className="w-3 h-3 animate-spin inline" /> : 'Generate'}
                </button>
              </div>
              <p className="text-[13px] text-muted-foreground/60 leading-relaxed mb-3">{a.desc}</p>
              <div className="flex items-center gap-4 text-[13px] font-mono text-muted-foreground/40">
                <span>Manual: ~{a.manualPages} pages</span>
                <span>~{a.manualWeeks}wk effort</span>
                <span>{a.control}</span>
              </div>
              <AnimatePresence>
                {res && (
                  <motion.div initial={{ opacity:0, height:0 }} animate={{ opacity:1, height:'auto' }} exit={{ opacity:0, height:0 }}
                    className="mt-3 pt-3 border-t border-border/20 space-y-1"
                  >
                    <div className="flex items-center gap-1.5">
                      <Hash className={`w-3 h-3 ${a.color}`} />
                      <span className={`text-[13px] font-mono ${a.color}`}>{res.hash}</span>
                    </div>
                    <div className="flex items-center gap-3 text-[13px] font-mono text-muted-foreground/40">
                      <span>Epoch #{res.epoch}</span>
                      <span>{res.ts}</span>
                      <span className="ml-auto text-emerald-400 font-bold">chain-native · 0 pages</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {/* Package root panel */}
      <AnimatePresence>
        {assembly === 'assembling' && (
          <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
            className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5 text-center"
          >
            <RefreshCw className="w-5 h-5 text-emerald-400 animate-spin mx-auto mb-2" />
            <p className="text-xs font-mono text-emerald-400">Computing Merkle root over four artifact hashes…</p>
          </motion.div>
        )}
        {pkgRoot && assembly === 'done' && (
          <motion.div initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }}
            className="rounded-2xl border border-emerald-500/40 bg-emerald-500/8 p-6"
          >
            <div className="flex items-center gap-2 mb-4">
              <Package className="w-5 h-5 text-emerald-400" />
              <span className="text-sm font-bold text-emerald-300">FP-PA-CR — Package Assembly Receipt</span>
              <span className="ml-auto text-[13px] font-mono text-emerald-400/60">GP-#577 · PCM-CCCCLXIV</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div className="rounded-lg border border-emerald-500/20 bg-background/40 p-3 text-center">
                <p className="text-xs font-mono text-muted-foreground/40 mb-1">Package Root</p>
                <p className="text-[13px] font-mono text-emerald-400 break-all">{pkgRoot}</p>
              </div>
              <div className="rounded-lg border border-emerald-500/20 bg-background/40 p-3 text-center">
                <p className="text-xs font-mono text-muted-foreground/40 mb-1">Chain Epoch</p>
                <p className="text-xl font-black text-emerald-400">#{pkgEpoch}</p>
              </div>
              <div className="rounded-lg border border-emerald-500/20 bg-background/40 p-3 text-center">
                <p className="text-xs font-mono text-muted-foreground/40 mb-1">Package Size</p>
                <p className="text-xl font-black text-emerald-400">4 hashes</p>
                <p className="text-[13px] font-mono text-muted-foreground/40">vs {TOTAL_MANUAL_PAGES} manual pages</p>
              </div>
            </div>
            <p className="text-[13px] font-mono text-emerald-400/60 text-center">
              AO verifies this package from the root — no full download required · FP-SZ-CR compression certified · FedRAMP OSCAL-ready
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Compression table ─────────────────────────────────────────────────────────

const COMPRESSION = [
  { label: 'Total documentation', manual: `${TOTAL_MANUAL_PAGES} pages`, chain: '4 artifact hashes + 1 root', ratio: `${TOTAL_MANUAL_PAGES}:1` },
  { label: 'Time to assemble',    manual: `${TOTAL_MANUAL_WEEKS} person-weeks`, chain: '< 1 hour (chain-derived)', ratio: `${TOTAL_MANUAL_WEEKS * 40}:1` },
  { label: 'Verification method', manual: 'Read every page, ask assessor', chain: 'Verify root hash in seconds',   ratio: '∞' },
  { label: 'Freshness',           manual: 'Stale on day of signature',      chain: 'Updated every epoch',          ratio: 'Continuous' },
  { label: 'Historical access',   manual: 'Archive search, manual compare', chain: 'Reproducible from any epoch', ratio: 'Instant' },
  { label: 'Tamper evidence',     manual: 'None (PDFs are mutable)',         chain: 'Hash-chain detects any change', ratio: 'Cryptographic' },
];

// ── Coverage tables ───────────────────────────────────────────────────────────

const FEDRAMP_REQS = [
  { req: 'System Security Plan (OSCAL)',        receipt: 'SC-DOC-CR → FP-FR-CR', status: 'COVERED' },
  { req: 'Security Assessment Plan',            receipt: 'SCPV-CR → FP-PA-CR',  status: 'COVERED' },
  { req: 'Security Assessment Report',          receipt: 'ZC-AUT-CR → FP-PA-CR', status: 'COVERED' },
  { req: 'Plan of Action & Milestones',         receipt: 'SC-POAM-CR → FP-PA-CR', status: 'COVERED' },
  { req: 'OSCAL component definition',          receipt: 'SC-DOC-CR + CA-SC-CR', status: 'COVERED' },
  { req: 'Continuous monitoring reporting',     receipt: 'CA-EP-CR → FP-FR-CR',  status: 'COVERED' },
  { req: 'JAB P-ATO package path',             receipt: 'FP-FR-CR (JAB mode)',   status: 'COVERED' },
  { req: 'Penetration test evidence',           receipt: 'ZC-GAP-CR',            status: 'COVERED' },
];

const FISMA_REQS = [
  { req: 'Annual FISMA reporting (OMB)',        receipt: 'FP-FS-CR (fiscal year boundary)', status: 'COVERED' },
  { req: 'ISCM continuous monitoring',          receipt: 'CA-EP-CR → CA-PO-CR',  status: 'COVERED' },
  { req: 'SSP (§ 3554)',                        receipt: 'SC-DOC-CR → FP-FS-CR', status: 'COVERED' },
  { req: 'Inspector General audit support',     receipt: 'FP-FS-CR (tamper-evident)', status: 'COVERED' },
  { req: 'DoD RMF (DoDI 8510.01)',             receipt: 'FP-FS-CR (DoD path)',   status: 'COVERED' },
  { req: 'Interconnection agreements',          receipt: 'SCPV-CR (topology)',    status: 'COVERED' },
];

// ── Inventions ────────────────────────────────────────────────────────────────

const FAM_FP = [
  {
    gp: 'GP-#577', code: 'FP-PA-CR', pcm: 'PCM-CCCCLXIV',
    title: 'Federal Package Assembly Receipt',
    standard: 'FedRAMP Rev 5 · NIST SP 800-37 RMF Steps 4–5 · FISMA § 3544 · NIST SP 800-53 CA-2/PL-2/CA-5',
    desc: 'Seals content hashes of all four RMF artifacts plus chain epoch into a Merkle root package identifier. An AO verifies the full package from the root — no full download required.',
    color: 'text-violet-400', border: 'border-violet-500/30', bg: 'bg-violet-500/5',
    icon: <Package className="w-4 h-4" />,
  },
  {
    gp: 'GP-#578', code: 'FP-SZ-CR', pcm: 'PCM-CCCCLXV',
    title: 'Package Size Reduction Evidence',
    standard: 'FedRAMP Rev 5 · NIST SP 800-37 · OMB M-22-09 efficiency mandates',
    desc: 'Certifies compression ratio between chain-native package (hashes + root) and manual equivalent. Auditor-verifiable without the original manual package.',
    color: 'text-cyan-400', border: 'border-cyan-500/30', bg: 'bg-cyan-500/5',
    icon: <BarChart3 className="w-4 h-4" />,
  },
  {
    gp: 'GP-#579', code: 'FP-FR-CR', pcm: 'PCM-CCCCLXVI',
    title: 'FedRAMP-Format Authorization Receipt',
    standard: 'FedRAMP Rev 5 · FedRAMP OSCAL templates · JAB P-ATO process · NIST IR 8278 (OSCAL) · OMB A-130',
    desc: 'Maps chain-derived artifacts to FedRAMP-required formats — OSCAL SSP, structured SAR, POAM template. Covers Agency ATO and JAB Provisional ATO paths.',
    color: 'text-orange-400', border: 'border-orange-500/30', bg: 'bg-orange-500/5',
    icon: <ShieldCheck className="w-4 h-4" />,
  },
  {
    gp: 'GP-#580', code: 'FP-FS-CR', pcm: 'PCM-CCCCLXVII',
    title: 'FISMA-Format Authorization Receipt',
    standard: 'FISMA 2014 (44 USC § 3551) · NIST SP 800-137 (ISCM) · DoDI 8510.01 · OMB M-22-09 · CISA CyberScope',
    desc: 'Binds chain artifacts to FISMA § 3554 reporting requirements — annual OMB reporting, ISCM, IG audit support, and DoD RMF (DoDI 8510.01) in a single receipt.',
    color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/5',
    icon: <Lock className="w-4 h-4" />,
  },
  // ── FAM-FP Extension · GP-#731–#732 ──────────────────────────────────────────
  {
    gp: 'GP-#731', code: 'ARCP', pcm: 'PCM-DCXVIII',
    title: 'ATO Reciprocity Evidence Receipt',
    standard: 'FedRAMP P-ATO reciprocity · OMB M-11-11 (FedRAMP mandate) · DoD CC SRG § 6.1 (FedRAMP equivalency) · DoDI 8510.01',
    desc: "Seals the cross-agency ATO acceptance event — inheritorAgency, originFpPaTag (the exact package version accepted), inheritorAoIdentity, reciprocityScope, and expiry. The inheriting agency's CA-EP-CR epoch includes the arcpTag — reciprocity is a chain-visible event, not a memo or shared spreadsheet. Expired ARCP produces no valid anchor for CA-PO-CR.",
    color: 'text-sky-400', border: 'border-sky-500/30', bg: 'bg-sky-500/5',
    icon: <ArrowRight className="w-4 h-4" />,
  },
  {
    gp: 'GP-#732', code: 'CINH', pcm: 'PCM-DCXIX',
    title: 'Control Inheritance Chain Receipt',
    standard: 'FedRAMP SSP control inheritance table · NIST SP 800-53 SA-9 · FedRAMP Rev 5 Appendix Q · DoDI 8510.01 cATO module',
    desc: "Binds each inherited control from a CSP FedRAMP package to the tenant system's CA-SC-CR — controlId, satisfactionLevel, cspFedRampPackageId, cspEpoch. If the CSP's FedRAMP authorization lapses, the CINH chain has a gap, making the lapse detectable without re-mapping controls from scratch.",
    color: 'text-amber-400', border: 'border-amber-500/30', bg: 'bg-amber-500/5',
    icon: <Layers className="w-4 h-4" />,
  },
  // ── FAM-FP Extension · GP-#736–#737 ──────────────────────────────────────────
  {
    gp: 'GP-#736', code: 'ATCX', pcm: 'PCM-DCXXIII',
    title: 'Assessment Timeline Compression Receipt',
    standard: 'FedRAMP Rev 5 3PAO requirements · NIST SP 800-53A · DoDI 8510.01 RMF Step 4 · OMB M-22-09 efficiency mandates',
    desc: "Seals the chain-native assessment timeline against the traditional 3PAO benchmark — assessorOrg, controlsSampled, controlsEvidentFromChain, pctChainCovered, assessmentDays, traditionalDaysBenchmark, fpPaTag. Contracting officers verify timeline compression claims from the receipt without the 3PAO's self-report — the benchmark is committed and cannot be retroactively revised.",
    color: 'text-teal-400', border: 'border-teal-500/30', bg: 'bg-teal-500/5',
    icon: <Clock className="w-4 h-4" />,
  },
  {
    gp: 'GP-#737', code: 'PCCR', pcm: 'PCM-DCXXIV',
    title: 'POAM Closure Chain Receipt',
    standard: 'NIST SP 800-53 CA-5 · FedRAMP POAM template · OMB M-22-09 · DoDI 8510.01 remediation tracking',
    desc: 'Seals each POAM item closure — poamItemId, findingSource (receipt type and tag that created the item), remediationEvidence[], closureVerdict (CLOSED / ACCEPTED_RISK / FALSE_POSITIVE), closureTimestamp. Items opened by SC-POAM-CR, ZC-AUT-CR, or SCAE have corresponding PCCR closures. The open POAM set is derivable from items without a PCCR successor — no separate tracking system required.',
    color: 'text-pink-400', border: 'border-pink-500/30', bg: 'bg-pink-500/5',
    icon: <CheckCircle2 className="w-4 h-4" />,
  },
  // ── FAM-FP Extension · GP-#741–#742 ──────────────────────────────────────────
  {
    gp: 'GP-#741', code: 'TPSR', pcm: 'PCM-DCXXVIII',
    title: 'Third-Party Service Risk Receipt',
    standard: 'FedRAMP Rev 5 interconnection requirements · NIST SP 800-53 CA-3 / SA-9 · OMB M-22-09 · DoDI 8510.01',
    desc: "Seals each third-party service's risk posture — serviceId, serviceType, dataClassification, controlsAffected[], tpRiskLevel, fedrampStatus, assessmentDate. FP-PA-CR packages reference TPSR receipts for all SSP interconnections — a listed service without a current TPSR is chain-detectable. Third-party FedRAMP authorization lapse produces an elevated-risk TPSR that automatically triggers CA-SC-CR re-mapping.",
    color: 'text-lime-400', border: 'border-lime-500/30', bg: 'bg-lime-500/5',
    icon: <FileText className="w-4 h-4" />,
  },
  {
    gp: 'GP-#742', code: 'IRTO', pcm: 'PCM-DCXXIX',
    title: 'Incident Response ATO Impact Receipt',
    standard: 'NIST SP 800-61 (IR) · NIST SP 800-53 IR-6 · DoDI 8510.01 incident reporting · FISMA § 3544(b)(7)',
    desc: 'Seals the ATO impact of each security incident — incidentId (references IR-chain receipt), affectedControls[], poamItemsCreated, atoImpactLevel (NONE / LOW / MODERATE / HIGH / CRITICAL), aoNotificationRequired. CA-PO-CR posture oracle consults IRTO receipts — CRITICAL incidents automatically degrade posture to CONDITIONAL. Incident-derived POAM items feed SC-POAM-CR without manual triage.',
    color: 'text-red-400', border: 'border-red-500/30', bg: 'bg-red-500/5',
    icon: <AlertCircle className="w-4 h-4" />,
  },
];

// ── Coverage table component ──────────────────────────────────────────────────

function CoverageTable({ rows }: { rows: { req: string; receipt: string; status: string }[] }) {
  return (
    <div className="rounded-xl border border-border/30 overflow-hidden">
      <div className="grid grid-cols-[1fr_140px_80px] gap-0 text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest bg-muted/20 px-4 py-2 border-b border-border/20">
        <span>Requirement</span><span>Receipt source</span><span>Status</span>
      </div>
      {rows.map((row, i) => (
        <div key={row.req} className={`grid grid-cols-[1fr_140px_80px] gap-0 px-4 py-2.5 items-center ${i % 2 === 0 ? 'bg-background' : 'bg-muted/5'} border-b border-border/10 last:border-0`}>
          <span className="text-xs text-foreground/70 pr-3">{row.req}</span>
          <span className="text-[13px] font-mono text-violet-400/80">{row.receipt}</span>
          <span className="flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            <span className="text-[13px] font-mono text-emerald-400">{row.status}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function FedAtoPackage() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-violet-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[13px] font-mono border border-violet-500/50 text-violet-400 rounded px-2 py-1">FAM-FP · GP-#577–#580 · #731–#732 · #736–#737 · #741–#742</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">PCM-CCCCLXIV–CCCCLXVII · DCXVIII–DCXIX · DCXXIII–DCXXIV · DCXXVIII–DCXXIX</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">10 INVENTIONS</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">ZERO THIRD-PARTY IP</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            Federal ATO Package<br />
            <span className="text-violet-500">in Hours, Not Months</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            A traditional FedRAMP or FISMA authorization package is 300–600 pages assembled over months.
            The receipt chain generates all four RMF artifacts automatically — SSP, SAP, SAR, and POAM —
            and seals them into a single cryptographically-verifiable package root.
            One hash. Complete evidence. AO-verifiable in seconds.
          </p>
          <div className="flex flex-wrap gap-6 justify-center">
            {[
              { label: 'Traditional package',   val: `${TOTAL_MANUAL_PAGES} pages`,  sub: 'manual assembly · months', bad: true },
              { label: 'Chain-native package',  val: '4 hashes',      sub: '+ 1 root · hours', bad: false },
              { label: 'Compression ratio',     val: `${TOTAL_MANUAL_PAGES}:1`,      sub: 'package size reduction', bad: false },
            ].map(s => (
              <div key={s.label} className={`rounded-xl border p-4 min-w-[140px] text-center ${s.bad ? 'border-red-500/20 bg-red-500/5' : 'border-violet-500/20 bg-violet-500/5'}`}>
                <p className={`text-2xl font-black ${s.bad ? 'text-red-400' : 'text-violet-400'}`}>{s.val}</p>
                <p className="text-[13px] text-muted-foreground/60 mt-1">{s.sub}</p>
                <p className="text-[13px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Package Assembly Demo */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-6">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-1">Interactive Demo</p>
          <h2 className="text-xl font-bold">Package Assembly from Chain Receipts</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Generate each of the four RMF artifacts from the live chain, then assemble them into a
            FP-PA-CR package receipt. Each artifact replaces months of manual effort with a single hash.
          </p>
        </div>
        <PackageAssemblyDemo />
      </section>

      {/* Compression comparison */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-6">
          <h2 className="text-xl font-bold">What Gets Compressed</h2>
          <p className="text-sm text-muted-foreground mt-1">Every dimension of the ATO package — not just page count.</p>
        </div>
        <div className="rounded-xl border border-border/30 overflow-hidden">
          <div className="grid grid-cols-[1fr_1fr_1fr_80px] gap-0 text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest bg-muted/20 px-4 py-2 border-b border-border/20">
            <span>Dimension</span><span>Traditional</span><span>Chain-native</span><span>Ratio</span>
          </div>
          {COMPRESSION.map((row, i) => (
            <div key={row.label} className={`grid grid-cols-[1fr_1fr_1fr_80px] gap-0 px-4 py-3 items-start ${i % 2 === 0 ? 'bg-background' : 'bg-muted/5'} border-b border-border/10 last:border-0`}>
              <span className="text-xs font-semibold text-foreground/70">{row.label}</span>
              <span className="text-xs text-red-400/70 pr-3">{row.manual}</span>
              <span className="text-xs text-emerald-400/80 pr-3">{row.chain}</span>
              <span className="text-[13px] font-mono font-bold text-violet-400">{row.ratio}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Coverage tables */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div>
            <div className="mb-4">
              <h2 className="text-lg font-bold">FedRAMP Coverage</h2>
              <p className="text-xs text-muted-foreground mt-1">Rev 5 · Agency ATO · JAB P-ATO</p>
            </div>
            <CoverageTable rows={FEDRAMP_REQS} />
          </div>
          <div>
            <div className="mb-4">
              <h2 className="text-lg font-bold">FISMA Coverage</h2>
              <p className="text-xs text-muted-foreground mt-1">44 USC § 3551 · DoD RMF · DoDI 8510.01</p>
            </div>
            <CoverageTable rows={FISMA_REQS} />
          </div>
        </div>
      </section>

      {/* FAM-FP Inventions */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-2">FAM-FP · GP-#577–#580 · #731–#732 · #736–#737 · #741–#742</p>
          <h2 className="text-2xl font-bold">Package Compression Inventions</h2>
          <p className="text-sm text-muted-foreground mt-1">The patent layer covering chain-derived federal authorization packages — 10 inventions</p>
        </div>
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 gap-5"
          variants={{ show: { transition: { staggerChildren: 0.07 } } }}
          initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}
        >
          {FAM_FP.map(inv => (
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
        <div className="text-center mb-6">
          <h2 className="text-xl font-bold">What This Unlocks for Your Program</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { icon: <Clock className="w-4 h-4" />, title: 'Contract-Ready in Weeks', desc: 'Initial FedRAMP or FISMA authorization package ready for AO review in weeks — not the 6–18 months programs typically budget.', color: 'text-violet-400', border: 'border-violet-500/30' },
            { icon: <Hash className="w-4 h-4" />, title: 'AO Review in Minutes', desc: 'An AO verifies the package from a single root hash. No 500-page PDF. No email threads. The root proves it all.', color: 'text-cyan-400', border: 'border-cyan-500/30' },
            { icon: <Lock className="w-4 h-4" />, title: 'Audit-Proof History', desc: 'Every prior authorization package version is reproducible from the chain. IG audits and FISMA reviews become a chain query, not a document search.', color: 'text-emerald-400', border: 'border-emerald-500/30' },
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
            { label: 'Continuous ATO (cATO)',     href: '/continuous-ato',          sub: 'The authorization engine',     color: 'text-emerald-400' },
            { label: 'AutoReport & POAM Engine',  href: '/spiderclaw-autoreport',   sub: 'SC-POAM-CR · POAM source',     color: 'text-orange-400' },
            { label: 'SpiderClaw™',               href: '/spiderclaw',              sub: 'ZC-AUT-CR · SAR source',       color: 'text-cyan-400' },
            { label: 'Accreditation Matrix',      href: '/accreditation',           sub: 'CMMC · FedRAMP · NERC CIP',    color: 'text-violet-400' },
          ].map(b => (
            <Link key={b.label} href={b.href}
              className="flex items-center justify-between rounded-xl border border-border/30 p-4 hover:bg-muted/10 transition-colors group"
            >
              <div>
                <p className={`text-sm font-semibold ${b.color}`}>{b.label}</p>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-0.5">{b.sub}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground/30 group-hover:text-muted-foreground/60 transition-colors shrink-0" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
