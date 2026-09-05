import React, { useEffect, useState } from 'react';
import { motion, type Variants } from 'framer-motion';
import {
  ShieldCheck, FileText, AlertTriangle, CheckCircle2,
  Clock, Activity, Server, Lock, ChevronRight, ExternalLink,
  RefreshCw, BarChart2, Database, Network
} from 'lucide-react';

// ── Synthetic Demo Data ──────────────────────────────────────────────────────
const PROGRAM_DATA = {
  name: "Project OLYMPUS",
  agency: "Department of Energy (Simulated)",
  period: "FY26-Q3",
  schedule: "+4 Days (Ahead)",
  cost: "-1.2% (Under Budget)",
  milestones: [
    { id: 1, name: "Site Characterization", status: "Complete", date: "2026-05-15" },
    { id: 2, name: "Remediation Operations", status: "In Progress", date: "2026-09-30" },
    { id: 3, name: "Final Status Survey", status: "Pending", date: "2027-01-15" },
  ],
  risks: [
    { id: 1, title: "Supply Chain Latency (Sensors)", severity: "Medium", mitigation: "Alternative sourcing activated. Baseline monitoring unchanged." },
  ]
};

const KPI_STATS = [
  { label: "Node Availability", value: "3 / 3", trend: "Synthetic", icon: Network },
  { label: "Receipt Acceptance", value: "100%", trend: "Illustrative", icon: ShieldCheck },
  { label: "Telemetry Freshness", value: "Current", trend: "Snapshot", icon: Clock },
  { label: "Attention Required", value: "1", trend: "Review", icon: AlertTriangle },
];

const SIGNALS = [
  { id: "SIG-01", source: "Pi-Telemetry (Node 4A)", status: "Active", metric: "0.014 mR/hr", trend: "Stable", evidenceId: "REC-8991" },
  { id: "SIG-02", source: "Waste Tracking System", status: "Active", metric: "142 Tons", trend: "Up", evidenceId: "REC-8992" },
  { id: "SIG-03", source: "Air Monitor (Perimeter)", status: "Active", metric: "Baseline", trend: "Stable", evidenceId: "REC-8993" },
  { id: "SIG-04", source: "Network IDS", status: "Warning", metric: "3 Blocks", trend: "Down", evidenceId: "REC-8994" },
];

const CONTROLS = [
  { id: "AC.L2-3.1.1", family: "Access Control", status: "Compliant", coverage: "100%", note: "Verified via SSO logs and identity provider." },
  { id: "AC.L2-3.1.2", family: "Access Control", status: "Compliant", coverage: "100%", note: "Role-based access constraints enforced." },
  { id: "AU.L2-3.3.1", family: "Audit & Account", status: "Compliant", coverage: "100%", note: "Centralized SIEM logging active and sealed." },
  { id: "CM.L2-3.4.1", family: "Config Management", status: "Review", coverage: "85%", note: "Baseline variance detected on 2 edge nodes." },
  { id: "IR.L2-3.6.1", family: "Incident Response", status: "Compliant", coverage: "100%", note: "Tabletop exercise completed Q2. Logs recorded." },
];

const RECEIPTS = [
  { id: "REC-8991", hash: "a8f9c...4b1", source: "Pi-Telemetry", control: "AU.L2-3.3.1", time: "08:12:00Z" },
  { id: "REC-8992", hash: "b2c3d...9a2", source: "Waste System", control: "SI.L2-3.14.1", time: "09:45:00Z" },
  { id: "REC-8993", hash: "c4d5e...1c3", source: "Air Monitor", control: "PE.L2-3.10.1", time: "10:30:00Z" },
  { id: "REC-8994", hash: "d6e7f...2d4", source: "Network IDS", control: "SC.L2-3.13.1", time: "11:15:00Z" },
  { id: "REC-8995", hash: "e8f90...3e5", source: "SSO Provider", control: "AC.L2-3.1.1", time: "12:00:00Z" },
];

// ── Animation Variants ────────────────────────────────────────────────────────
const fadeUp: Variants = {
  hidden: { opacity: 0, y: 15 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.25, 0.4, 0.25, 1] } },
};
const stagger: Variants = { show: { transition: { staggerChildren: 0.08 } } };

const PAGE_TITLE = 'Brown Federal Services | Federal Program Intelligence Demo';
const PAGE_DESCRIPTION = 'Explore a public, read-only Brown Federal Services workspace using synthetic federal-program compliance, evidence, schedule, and operational data.';

function useBrownFederalMetadata() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = PAGE_TITLE;

    const metadata = [
      ['meta[name="description"]', PAGE_DESCRIPTION],
      ['meta[name="theme-color"]', '#050D1A'],
      ['meta[property="og:title"]', PAGE_TITLE],
      ['meta[property="og:description"]', PAGE_DESCRIPTION],
      ['meta[property="og:site_name"]', 'Brown Federal Services'],
      ['meta[property="og:url"]', `${window.location.origin}/brown-federal-demo`],
      ['meta[name="twitter:title"]', PAGE_TITLE],
      ['meta[name="twitter:description"]', PAGE_DESCRIPTION],
    ] as const;

    const previousMetadata = metadata.map(([selector, content]) => {
      const element = document.querySelector<HTMLMetaElement>(selector);
      const previousContent = element?.content;
      if (element) element.content = content;
      return { element, previousContent };
    });

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const previousCanonical = canonical?.href;
    if (canonical) canonical.href = `${window.location.origin}/brown-federal-demo`;

    return () => {
      document.title = previousTitle;
      for (const { element, previousContent } of previousMetadata) {
        if (element && previousContent !== undefined) element.content = previousContent;
      }
      if (canonical && previousCanonical) canonical.href = previousCanonical;
    };
  }, []);
}

// ── Shared UI Components ──────────────────────────────────────────────────────
function BfsLogo({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="chrome" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#D4DDE8" />
          <stop offset="40%" stopColor="#8BA0B8" />
          <stop offset="100%" stopColor="#4A6280" />
        </linearGradient>
        <linearGradient id="blueSide" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2680E8" />
          <stop offset="100%" stopColor="#0F4FA0" />
        </linearGradient>
        <linearGradient id="ring" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#C0CEDD" />
          <stop offset="50%" stopColor="#6A8AAE" />
          <stop offset="100%" stopColor="#1A6FD6" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="56" stroke="url(#ring)" strokeWidth="5" fill="none" />
      <path d="M60 12 A48 48 0 0 0 60 108 Z" fill="url(#chrome)" />
      <path d="M60 12 A48 48 0 0 1 60 108 Z" fill="url(#blueSide)" />
      <text x="34" y="74" fontSize="40" fontWeight="900" fill="#0A1628" fontFamily="Arial, sans-serif">B</text>
      <text x="64" y="74" fontSize="40" fontWeight="900" fill="#E8F0FA" fontFamily="Arial, sans-serif">F</text>
      <line x1="60" y1="12" x2="60" y2="108" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
    </svg>
  );
}

function EmptyState({ message, icon: Icon }: { message: string; icon: React.ElementType }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="w-12 h-12 rounded-full bg-[#1A6FD6]/5 border border-[#1A6FD6]/10 flex items-center justify-center mb-3">
        <Icon className="w-6 h-6 text-[#1A6FD6]/40" />
      </div>
      <p className="text-[#7A9ABE] text-sm">{message}</p>
    </div>
  );
}

function Card({ children, title, icon: Icon, action }: { children: React.ReactNode, title: string, icon?: React.ElementType, action?: React.ReactNode }) {
  return (
    <div className="bg-[#0A1628]/80 backdrop-blur-sm border border-[#1A6FD6]/20 rounded-xl flex flex-col shadow-lg shadow-[#050D1A]/50 h-full">
      <div className="px-5 py-4 border-b border-[#1A6FD6]/10 flex items-center justify-between bg-[#0F1F3A]/40 rounded-t-xl">
        <div className="flex items-center gap-2.5">
          {Icon && <Icon className="w-4 h-4 text-[#1A6FD6]" />}
          <h3 className="font-semibold text-sm text-[#E8EDF4] uppercase tracking-wider">{title}</h3>
        </div>
        {action && <div>{action}</div>}
      </div>
      <div className="p-5 flex-1 rounded-b-xl flex flex-col">
        {children}
      </div>
    </div>
  );
}

function KpiCard({ stat }: { stat: typeof KPI_STATS[0] }) {
  const Icon = stat.icon;
  return (
    <div className="bg-[#0A1628]/60 backdrop-blur-sm border border-[#1A6FD6]/15 rounded-xl p-5 hover:bg-[#0A1628] hover:border-[#1A6FD6]/30 transition-all duration-300 shadow-md shadow-[#050D1A]/40">
      <div className="flex items-start justify-between mb-4">
        <div className="w-10 h-10 rounded-lg bg-[#1A6FD6]/10 border border-[#1A6FD6]/20 flex items-center justify-center">
          <Icon className="w-5 h-5 text-[#1A6FD6]" />
        </div>
        <div className="text-xs font-medium text-[#1A6FD6] bg-[#1A6FD6]/10 px-2 py-1 rounded-md border border-[#1A6FD6]/20">
          {stat.trend}
        </div>
      </div>
      <h4 className="text-[#7A9ABE] text-sm font-medium mb-1">{stat.label}</h4>
      <p className="text-2xl font-bfs-serif font-bold text-white">{stat.value}</p>
    </div>
  );
}

// ── Views ─────────────────────────────────────────────────────────────────────
function ControlsMatrix() {
  if (CONTROLS.length === 0) return <EmptyState message="No compliance controls found." icon={ShieldCheck} />;

  return (
    <table className="w-full text-left text-sm min-w-[500px]">
      <thead>
        <tr className="text-[#7A9ABE] border-b border-[#1A6FD6]/20">
          <th className="pb-3 font-medium">Control</th>
          <th className="pb-3 font-medium">Family</th>
          <th className="pb-3 font-medium">Status</th>
          <th className="pb-3 font-medium hidden sm:table-cell">Assessor Note</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[#1A6FD6]/10">
        {CONTROLS.map(ctrl => (
          <tr key={ctrl.id} className="group hover:bg-[#1A6FD6]/5 transition-colors">
            <td className="py-3 px-1 font-mono font-medium text-[#C0CEDD]">{ctrl.id}</td>
            <td className="py-3 px-1 text-[#7A9ABE]">{ctrl.family}</td>
            <td className="py-3 px-1">
              <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider border ${
                ctrl.status === 'Compliant' ? 'bg-[#1A6FD6]/10 text-[#6A9ED8] border-[#1A6FD6]/20' : 'bg-purple-500/10 text-purple-400 border-purple-500/20'
              }`}>
                {ctrl.status === 'Compliant' ? <CheckCircle2 className="w-3 h-3" /> : <RefreshCw className="w-3 h-3" />}
                {ctrl.status}
              </span>
            </td>
            <td className="py-3 px-1 text-[#7A9ABE] text-xs hidden sm:table-cell max-w-[200px] truncate" title={ctrl.note}>
              {ctrl.note}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SignalsTable({ onOpenEvidence }: { onOpenEvidence: (receiptId: string) => void }) {
  if (SIGNALS.length === 0) return <EmptyState message="No operational signals found." icon={Network} />;

  return (
    <table className="w-full text-left text-sm min-w-[500px]">
      <thead>
        <tr className="text-[#7A9ABE] border-b border-[#1A6FD6]/20">
          <th className="pb-3 font-medium">Source</th>
          <th className="pb-3 font-medium">Status</th>
          <th className="pb-3 font-medium">Metric</th>
          <th className="pb-3 font-medium text-right">Evidence Link</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[#1A6FD6]/10">
        {SIGNALS.map(sig => (
          <tr key={sig.id} className="group hover:bg-[#1A6FD6]/5 transition-colors">
            <td className="py-3 px-1 font-medium text-[#C0CEDD]">{sig.source}</td>
            <td className="py-3 px-1">
              <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider border ${
                sig.status === 'Active' ? 'bg-[#1A6FD6]/10 text-[#6A9ED8] border-[#1A6FD6]/20' : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
              }`}>
                {sig.status === 'Active' ? <Activity className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                {sig.status}
              </span>
            </td>
            <td className="py-3 px-1 text-[#7A9ABE]">{sig.metric}</td>
            <td className="py-3 px-1 text-right">
              <button
                type="button"
                onClick={() => onOpenEvidence(sig.evidenceId)}
                aria-label={`Open synthetic evidence receipt ${sig.evidenceId}`}
                className="text-[#1A6FD6] hover:text-[#6A9ED8] text-xs font-mono font-medium inline-flex items-center gap-1 transition-colors"
              >
                {sig.evidenceId} <ExternalLink className="w-3 h-3" />
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MilestonesRisks() {
  return (
    <div className="space-y-6">
      <div>
        <h4 className="text-xs font-semibold text-[#6A9ED8] tracking-[0.1em] uppercase mb-3 flex items-center gap-2">
          <Clock className="w-3.5 h-3.5" /> Milestones
        </h4>
        <div className="space-y-3 relative before:absolute before:inset-y-0 before:left-[11px] before:w-px before:bg-[#1A6FD6]/20">
          {PROGRAM_DATA.milestones.map(m => (
            <div key={m.id} className="relative pl-7">
              <div className={`absolute left-0 top-1 w-[23px] h-[23px] rounded-full border-2 border-[#0A1628] flex items-center justify-center ${m.status === 'Complete' ? 'bg-[#1A6FD6] text-white' : m.status === 'In Progress' ? 'bg-[#2680E8]/20 border-[#1A6FD6] text-[#1A6FD6]' : 'bg-[#050D1A] border-[#1A6FD6]/40 text-transparent'}`}>
                {m.status === 'Complete' && <CheckCircle2 className="w-3 h-3" />}
                {m.status === 'In Progress' && <div className="w-1.5 h-1.5 rounded-full bg-[#1A6FD6] animate-pulse motion-reduce:animate-none" />}
              </div>
              <div className="flex justify-between items-baseline mb-0.5">
                <span className="text-sm font-medium text-[#E8EDF4]">{m.name}</span>
                <span className="text-[10px] text-[#7A9ABE] font-mono shrink-0 ml-2">{m.date}</span>
              </div>
              <span className="text-[11px] text-[#7A9ABE] uppercase tracking-wider">{m.status}</span>
            </div>
          ))}
        </div>
      </div>
      
      <div className="pt-4 border-t border-[#1A6FD6]/10">
        <h4 className="text-xs font-semibold text-[#6A9ED8] tracking-[0.1em] uppercase mb-3 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5" /> Program Risks
        </h4>
        <div className="space-y-3">
          {PROGRAM_DATA.risks.map(r => (
            <div key={r.id} className="bg-amber-500/5 border border-amber-500/10 rounded-lg p-3">
              <div className="flex items-start justify-between mb-1.5 gap-2">
                <span className="text-xs font-medium text-[#C0CEDD] leading-tight">{r.title}</span>
                <span className="text-[10px] font-bold text-amber-500 uppercase tracking-widest bg-amber-500/10 px-1.5 py-0.5 rounded shrink-0">{r.severity}</span>
              </div>
              <p className="text-[11px] text-[#7A9ABE] leading-relaxed">{r.mitigation}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function EvidenceLedger({ selectedReceiptId }: { selectedReceiptId: string | null }) {
  if (RECEIPTS.length === 0) return <EmptyState message="No evidence receipts logged." icon={Server} />;

  return (
    <div className="space-y-3">
      {RECEIPTS.map(rec => (
        <div
          key={rec.id}
          id={`brown-federal-${rec.id}`}
          className={`bg-[#050D1A]/50 border rounded-lg p-3 transition-all ${
            selectedReceiptId === rec.id
              ? 'border-[#6A9ED8] ring-2 ring-[#1A6FD6]/20 bg-[#1A6FD6]/10'
              : 'border-[#1A6FD6]/10 hover:border-[#1A6FD6]/30'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#1A6FD6] tracking-wider">{rec.id}</span>
            <span className="text-[10px] text-[#7A9ABE] font-mono">{rec.time}</span>
          </div>
          <div className="flex items-center gap-2 mb-2">
            <Lock className="w-3.5 h-3.5 text-[#8BA0B8] shrink-0" />
            <span className="text-xs text-[#C0CEDD] font-mono truncate">{rec.hash}</span>
          </div>
          <div className="flex flex-wrap items-center justify-between text-[11px] text-[#7A9ABE] gap-2">
            <span><span className="text-[#4A6280]">Src:</span> {rec.source}</span>
            <span><span className="text-[#4A6280]">Ctrl:</span> {rec.control}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Main Page Component ───────────────────────────────────────────────────────
export default function BrownFederalDemo() {
  useBrownFederalMetadata();
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState('Synthetic snapshot ready');

  const refreshSignals = () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshStatus('Refreshing synthetic snapshot');
    window.setTimeout(() => {
      setRefreshing(false);
      setRefreshStatus('Synthetic snapshot refreshed just now');
    }, 500);
  };

  const openEvidenceReceipt = (receiptId: string) => {
    setSelectedReceiptId(receiptId);
    window.requestAnimationFrame(() => {
      document.getElementById(`brown-federal-${receiptId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
  };

  return (
    <div className="min-h-screen bg-[#050D1A] text-[#E8EDF4] font-sans selection:bg-[#1A6FD6]/30 relative overflow-x-hidden">
      {/* Required typography and global styling overrides for this namespace */}
      <style>
        {`
          @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&display=swap');
          .font-bfs-serif {
            font-family: 'Playfair Display', Georgia, serif;
          }
          .bfs-scrollbar::-webkit-scrollbar {
            width: 6px;
            height: 6px;
          }
          .bfs-scrollbar::-webkit-scrollbar-track {
            background: transparent;
          }
          .bfs-scrollbar::-webkit-scrollbar-thumb {
            background: rgba(26, 111, 214, 0.2);
            border-radius: 10px;
          }
          .bfs-scrollbar::-webkit-scrollbar-thumb:hover {
            background: rgba(26, 111, 214, 0.4);
          }
        `}
      </style>

      {/* Subtle background dot grid matching marketing site */}
      <div className="pointer-events-none fixed inset-0 z-0" style={{
        backgroundImage: "radial-gradient(circle, rgba(26,111,214,0.07) 1px, transparent 1px)",
        backgroundSize: "28px 28px",
      }} />

      <div className="relative z-10 flex flex-col min-h-screen">
        {/* Nav */}
        <nav className="border-b border-[#1A6FD6]/15 bg-[#050D1A]/90 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-50">
          <div className="flex items-center gap-4">
            <BfsLogo size={32} />
            <div>
              <p className="text-white font-bold text-xs leading-none tracking-wide">BROWN FEDERAL</p>
              <p className="text-[#5A7EA8] text-[9px] tracking-[0.18em] uppercase mt-0.5">S E R V I C E S</p>
            </div>
          </div>
          <a 
            href="/partners/brown-ai"
            aria-label="Brown Federal Services partner overview"
            className="text-[#7A9ABE] hover:text-white text-xs font-medium transition-colors flex items-center gap-1.5"
          >
            <ChevronRight className="w-3.5 h-3.5 rotate-180" /> <span className="hidden sm:inline">Partner overview</span>
          </a>
        </nav>

        {/* Boundary / Context Banner */}
        <div className="bg-[#1A6FD6]/10 border-b border-[#1A6FD6]/20 px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm z-40 relative">
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-2 h-2 rounded-full bg-[#1A6FD6] animate-pulse motion-reduce:animate-none" />
            <span className="font-semibold text-[#6A9ED8] tracking-wider uppercase text-xs">Synthetic Demo Environment</span>
          </div>
          <p className="text-[#7A9ABE] text-xs text-center sm:text-left max-w-xl">
            Public synthetic snapshot only — read-only, illustrative, and not connected to production telemetry. Refresh actions update this demonstration locally; real connected workspaces require authenticated access and contract-specific data isolation.
          </p>
          <div className="flex flex-wrap justify-center sm:justify-end gap-2 shrink-0">
            <a
              href="/brown-federal-workspace"
              data-testid="link-connected-workspace"
              className="bg-[#0A1628] hover:bg-[#0F1F3A] text-[#C0CEDD] text-xs font-semibold px-4 py-2 rounded-lg border border-[#1A6FD6]/30 transition-colors flex items-center gap-2"
            >
              <Lock className="w-3.5 h-3.5" /> Pilot sign in
            </a>
            <a
              href="https://brownfederalservices.com"
              target="_blank"
              rel="noreferrer"
              className="bg-[#1A6FD6] hover:bg-[#2680E8] text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors flex items-center gap-2 shadow-lg shadow-[#1A6FD6]/20"
            >
              Request a connected pilot <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Main Workspace */}
        <main className="flex-1 w-full max-w-[1400px] mx-auto px-6 py-10 relative">
          <motion.div variants={stagger} initial="hidden" animate="show">
            
            {/* Header */}
            <motion.div variants={fadeUp} className="mb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div>
                <div className="flex items-center gap-3 mb-3">
                  <span className="px-2.5 py-1 rounded-full bg-[#1A6FD6]/10 border border-[#1A6FD6]/20 text-[#1A6FD6] text-[10px] font-bold tracking-widest uppercase">
                    Connected Workspace (Synthetic)
                  </span>
                  <span className="text-[#7A9ABE] text-sm font-medium">{PROGRAM_DATA.period}</span>
                </div>
                <h1 className="font-bfs-serif text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-3 tracking-tight">
                  Where Cybersecurity Meets AI Governance
                </h1>
                <div className="flex flex-wrap items-center gap-2 sm:gap-4 mt-2 mb-4 text-[10px] sm:text-xs font-bold text-[#6A9ED8] uppercase tracking-wider">
                  <span className="flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> See Risk</span>
                  <ChevronRight className="w-3 h-3 text-[#1A6FD6]/40" />
                  <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> Prove Controls</span>
                  <ChevronRight className="w-3 h-3 text-[#1A6FD6]/40" />
                  <span className="flex items-center gap-1.5"><Activity className="w-3.5 h-3.5" /> Govern AI</span>
                  <ChevronRight className="w-3 h-3 text-[#1A6FD6]/40" />
                  <span className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" /> Install Guardrails</span>
                  <ChevronRight className="w-3 h-3 text-[#1A6FD6]/40" />
                  <span className="flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" /> Keep Checking</span>
                </div>
                <p className="text-[#7A9ABE] flex items-center gap-2 text-sm sm:text-base font-medium">
                  <Database className="w-4 h-4" /> <span>{PROGRAM_DATA.name}</span> · Operational telemetry &amp; receipt ledger · {PROGRAM_DATA.agency}
                </p>
              </div>
              
              <div className="flex gap-4 text-sm bg-[#0A1628]/80 backdrop-blur-sm border border-[#1A6FD6]/15 rounded-xl p-1.5 shadow-lg shadow-[#050D1A]/50">
                <div className="px-5 py-2.5 flex flex-col">
                  <span className="text-[#7A9ABE] text-[10px] uppercase tracking-wider font-semibold mb-1">Schedule Posture</span>
                  <span className="text-emerald-400 font-medium font-mono text-base">{PROGRAM_DATA.schedule}</span>
                </div>
                <div className="w-px bg-[#1A6FD6]/15 my-2" />
                <div className="px-5 py-2.5 flex flex-col">
                  <span className="text-[#7A9ABE] text-[10px] uppercase tracking-wider font-semibold mb-1">Cost Posture</span>
                  <span className="text-emerald-400 font-medium font-mono text-base">{PROGRAM_DATA.cost}</span>
                </div>
              </div>
            </motion.div>

            {/* KPIs */}
            <motion.div variants={fadeUp} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
              {KPI_STATS.map((stat, i) => <KpiCard key={i} stat={stat} />)}
            </motion.div>

            {/* Dashboard Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              
              {/* Left Column (8) */}
              <motion.div variants={stagger} className="lg:col-span-8 flex flex-col gap-8">
                <motion.div variants={fadeUp} className="flex-1">
                  <Card title="Compliance Posture (CMMC L2 / NIST 800-171)" icon={ShieldCheck} action={
                    <span className="text-[10px] text-[#7A9ABE] uppercase tracking-wider border border-[#1A6FD6]/20 px-2 py-1 rounded">Read Only</span>
                  }>
                    <div className="overflow-x-auto pb-2 bfs-scrollbar">
                      <ControlsMatrix />
                    </div>
                  </Card>
                </motion.div>

                <motion.div variants={fadeUp} className="flex-1">
                  <Card title="Synthetic Operational Signals" icon={Network} action={
                     <div className="flex items-center gap-2">
                       <span
                         className="hidden sm:inline text-[10px] text-[#7A9ABE]"
                         aria-live="polite"
                         data-testid="signal-refresh-status"
                       >
                         {refreshStatus}
                       </span>
                       <button
                         type="button"
                         onClick={refreshSignals}
                         disabled={refreshing}
                         aria-label="Refresh synthetic operational signals"
                         className="text-[#1A6FD6] hover:text-[#6A9ED8] transition-colors disabled:opacity-60"
                       >
                         <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`} />
                       </button>
                     </div>
                  }>
                    <div className="overflow-x-auto pb-2 bfs-scrollbar">
                       <SignalsTable onOpenEvidence={openEvidenceReceipt} />
                    </div>
                  </Card>
                </motion.div>
              </motion.div>

              {/* Right Column (4) */}
              <motion.div variants={stagger} className="lg:col-span-4 flex flex-col gap-8">
                <motion.div variants={fadeUp}>
                  <Card title="Program Schedule & Risks" icon={BarChart2}>
                    <MilestonesRisks />
                  </Card>
                </motion.div>

                <motion.div variants={fadeUp} className="flex-1">
                  <Card title="Simulated Evidence Ledger" icon={Server} action={
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse motion-reduce:animate-none" />
                       <span className="text-[10px] text-emerald-400 uppercase tracking-widest font-semibold">Simulated sequence</span>
                    </div>
                  }>
                    <div className="h-[300px] overflow-y-auto pr-2 bfs-scrollbar">
                       <EvidenceLedger selectedReceiptId={selectedReceiptId} />
                    </div>
                  </Card>
                </motion.div>
              </motion.div>

            </div>

          </motion.div>
        </main>
        
        {/* Footer */}
        <footer className="border-t border-[#1A6FD6]/10 py-6 px-6 relative z-10 mt-auto">
          <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-[#4A6A8E] text-xs">
            <p>Brown Federal Services · Synthetic Demo Environment</p>
            <p>All data presented is simulated for demonstration purposes.</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
