import { Link } from "wouter";
import {
  ShieldCheck, Activity, Zap, Bot, Music, AlertTriangle,
  Server, FileText, Database, Shield,
} from "lucide-react";

interface CertBreakdown { fn: string; score: number; }

interface Cert {
  id: string;
  name: string;
  body: string;
  status: "active" | "in_progress" | "early";
  score: number;
  metric: string;
  scope: string;
  gpChain: string;
  href: string;
  color: "emerald" | "blue" | "cyan" | "indigo" | "sky" | "amber" | "violet" | "rose" | "orange" | "yellow";
  note: string;
  breakdown?: CertBreakdown[];
}

const CMMC_DOMAINS: CertBreakdown[] = [
  { fn: "AC",  score: 88 },
  { fn: "AU",  score: 94 },
  { fn: "AT",  score: 91 },
  { fn: "CM",  score: 91 },
  { fn: "IA",  score: 91 },
  { fn: "IR",  score: 100 },
  { fn: "MA",  score: 100 },
  { fn: "MP",  score: 75 },
  { fn: "PS",  score: 100 },
  { fn: "PE",  score: 100 },
  { fn: "RA",  score: 100 },
  { fn: "CA",  score: 100 },
  { fn: "SC",  score: 88 },
  { fn: "SI",  score: 94 },
];

const CERTS: Cert[] = [
  {
    id: "soc2",
    name: "SOC 2 Type II",
    body: "AICPA",
    status: "active",
    score: 91,
    metric: "30 of 33 Trust Services Criteria implemented",
    scope: "Security · Availability · Confidentiality · Processing Integrity · Privacy",
    gpChain: "FAM-S2 GP-#601–#604 · FAM-MELO GP-#885–#894",
    href: "/soc2-readiness",
    color: "emerald",
    note: "SpiderClaw auto-monitors 20 technical controls continuously. MELODY (GP-#885–#894) seals all 11 organisational controls (CC1, CC2.2, CC3.3, CC5.1, CC5.3, CC6.4, CC9.1) into cryptographic epoch receipts. MEFS-CR provides the unified governance seal.",
  },
  {
    id: "cmmc-l2",
    name: "CMMC Level 2",
    body: "DoD CMMC-AB",
    status: "in_progress",
    score: 91,
    metric: "100 of 110 practices addressed — 14-domain breakdown",
    scope: "14 NIST domains · 110 practices · SP 800-171r3 backbone",
    gpChain: "FAM-OCC GP-#621–#628 · SpiderClaw (SC/SI/RA/CA) · SCNE-CR (SC 3.13.8/15) · PCM zones (SC 3.13.2) · GP-POL-001–010",
    href: "/cmmc",
    color: "blue",
    note: "Policy library (GP-POL-001–010) closed the organizational gap: AC lifted to 88% with CUI data-flow, SoD, session management, and remote-privileged-command policies. MA and PE reach 100% — maintenance procedure + CSP physical inheritance fully documented. SI at 94% with 3.14.3 and 3.14.5 now fully met via continuous SpiderClaw + SAST pipeline.",
    breakdown: CMMC_DOMAINS,
  },
  {
    id: "nist-csf",
    name: "NIST CSF 2.0",
    body: "NIST",
    status: "in_progress",
    score: 89,
    metric: "6-function weighted average — up from 87%",
    scope: "Govern · Identify · Protect · Detect · Respond · Recover",
    gpChain: "MELODY (Govern 89%) · SpiderClaw (Detect 96%) · ZeroClaw (Respond 85%) · MEBP-CR (Recover 82%) · GP-POL-009",
    href: "/cmmc",
    color: "cyan",
    note: "Govern lifted to 89% — policy library adds formal governance layer (CUI, access, session, media, personnel, IR policies). Respond at 85% with GP-POL-009 incident response plan + SCIR-CR + ZeroClaw auto-POAM. Recover at 82% with BCP policy and GP-POL-010 air-gap DR. Detect holds 96% with continuous SpiderClaw + SAST pipeline.",
    breakdown: [
      { fn: "Govern",   score: 89 },
      { fn: "Identify", score: 87 },
      { fn: "Protect",  score: 93 },
      { fn: "Detect",   score: 96 },
      { fn: "Respond",  score: 85 },
      { fn: "Recover",  score: 82 },
    ],
  },
  {
    id: "iso27001",
    name: "ISO 27001:2022",
    body: "ISO / IEC",
    status: "in_progress",
    score: 89,
    metric: "83 of 93 Annex A controls addressed",
    scope: "A.5 Org (37) · A.6 People (8) · A.7 Physical (14) · A.8 Technical (34)",
    gpChain: "MELODY MEFS-CR (A.5 org 91%) · SpiderClaw SCWV-CR (A.8 tech 91%) · MEHR-CR (A.6 people 89%) · GP-POL-001–010",
    href: "/soc2-readiness",
    color: "indigo",
    note: "A.6 People lifted to 89% — GP-POL-008 personnel security policy + MEHR-CR competence receipts cover A.6.1 (screening), A.6.5 (termination), A.6.3 (awareness). A.7 Physical at 75% via GP-POL-007 CSP inheritance policy. A.5 Org at 91% with MELODY fully sealed + policy governance layer.",
    breakdown: [
      { fn: "A.5 Org",    score: 91 },
      { fn: "A.6 People", score: 89 },
      { fn: "A.7 Phys",   score: 75 },
      { fn: "A.8 Tech",   score: 91 },
    ],
  },
  {
    id: "800-171",
    name: "NIST SP 800-171r3",
    body: "NIST",
    status: "in_progress",
    score: 91,
    metric: "100 of 110 practices addressed — 14-domain breakdown",
    scope: "14 control families · 110 practices · DoD contractor backbone",
    gpChain: "FAM-OCC GP-#621–#628 · Offline Verifier CLI · GP-POL-010 Air-Gap Policy · same domain evidence as CMMC L2",
    href: "/offline-compliance-chain",
    color: "sky",
    note: "Shares the 110-practice backbone with CMMC L2 — domain scores track identically at 91%. GP-POL-010 Air-Gap Deployment Security Policy formally governs offline operations: zero-network-egress requirement, Verifier CLI hash verification, CRTA chain integrity without external PKI, and proofs:check + proofs:smt on deployment host before any CUI-adjacent operation.",
    breakdown: CMMC_DOMAINS,
  },
  {
    id: "iec62443",
    name: "IEC 62443",
    body: "ISA / IEC",
    status: "in_progress",
    score: 82,
    metric: "SL2 target posture — up from 78% · DOE CESER FORTs aligned",
    scope: "OT / RTOS / ICS systems · AtomBeam PCM scope · CESER energy-delivery alignment",
    gpChain: "GP-RTOS harness · SpiderClaw OT (SCWV-CR) · ZeroClaw OT POAM · PCM zone model · CESER C2M2 cross-map",
    href: "/ot-compliance-l2",
    color: "amber",
    note: "PCM security architecture (SC 3.13.2 met) maps directly to IEC 62443-3-3 SR 3.1 security architecture requirements. Default-deny communications (SC 3.13.6 met) satisfies SR 5.2. Session authenticity (SC 3.13.15 met) satisfies SR 2.12. Advancing toward SL2 full compliance — DOE CESER FORTs aligned across IEC 62443, C2M2, and NIST CSF.",
  },
  {
    id: "fedramp",
    name: "FedRAMP Moderate",
    body: "GSA / FedRAMP PMO",
    status: "early",
    score: 54,
    metric: "~540 of ~1,000 controls mapped — up from 48%",
    scope: "NIST SP 800-53 Rev 5 Moderate baseline",
    gpChain: "SOC2 91% + CMMC L2 91% + NIST CSF 89% as stepping stones · Continuous ATO GP-#617–#620 · GP-POL-001–010",
    href: "/continuous-ato",
    color: "violet",
    note: "Policy library adds ~60 additional SP 800-53 controls: AT-2 (awareness training), PS-3 (personnel screening), PS-4/5 (personnel termination/transfer), PE-6 (physical monitoring), MP-4 (media storage), MP-6 (media sanitization), AC-11 (session lock), AC-12 (session termination), AC-17 (remote access). SC-8 + SC-28 held from prior round.",
  },
  {
    id: "nei-0809",
    name: "NEI 08-09 Rev 6",
    body: "Nuclear Energy Institute",
    status: "in_progress",
    score: 72,
    metric: "Nuclear cybersecurity posture — up from 67% · DOE CESER aligned",
    scope: "Nuclear facility cybersecurity · safety-system boundary · DOE CESER OT scope",
    gpChain: "GP-RTOS nuclear harness · ALARA dose chain · decomm evidence chain · PCM DSS boundary · CESER C2M2",
    href: "/nuclear-rtos",
    color: "rose",
    note: "SC domain upgrades (PQC transmission, boundary monitoring, key management) directly satisfy NEI 08-09 §4.2 defensive architecture requirements. Digital safety system (DSS) boundary model maps to NEI 08-09 §3 Level 3/4 boundary definition. DOE CESER FORTs posture feeds directly from this evidence chain.",
  },
  {
    id: "doe-c2m2",
    name: "DOE C2M2 v2.1",
    body: "DOE / CESER",
    status: "in_progress",
    score: 70,
    metric: "MIL2+ target across 10 domains — CESER FORTs aligned",
    scope: "ASSET · THREAT · RISK · ACCESS · SITUATION · RESPONSE · THIRD-PARTY · WORKFORCE · ARCHITECTURE · PROGRAM",
    gpChain: "SpiderClaw (THREAT MIL3) · ZeroClaw (RISK/RESPONSE MIL2+) · MELODY (PROGRAM MIL2+) · PCM zones (ARCH) · GP-POL-008 (WORKFORCE) · GP-POL-001 (ASSET)",
    href: "/ot-compliance-l2",
    color: "orange",
    note: "WORKFORCE lifted to 68% — GP-POL-008 personnel security policy + MEHR-CR competence receipts satisfy C2M2 WORKFORCE MIL2 (WM-2a screening, WM-2b termination). ASSET at 68% with GP-POL-001 CUI data-flow + RESPONSE at 80% with GP-POL-009 IR plan + SCIR-CR + ZeroClaw auto-POAM. ACCESS at 78% with session management policies. PROGRAM at 80% with full policy governance layer.",
    breakdown: [
      { fn: "ASSET",     score: 68 },
      { fn: "THREAT",    score: 88 },
      { fn: "RISK",      score: 82 },
      { fn: "ACCESS",    score: 78 },
      { fn: "SITUATION", score: 68 },
      { fn: "RESPONSE",  score: 80 },
      { fn: "3rd-PTY",   score: 52 },
      { fn: "WRKFORCE",  score: 68 },
      { fn: "ARCH",      score: 74 },
      { fn: "PROGRAM",   score: 80 },
    ],
  },
  {
    id: "nerc-cip",
    name: "NERC CIP",
    body: "NERC / FERC",
    status: "early",
    score: 45,
    metric: "~13 standards — BES cyber-system posture mapped · up from 38%",
    scope: "CIP-002–CIP-014 · Bulk Electric System cyber systems",
    gpChain: "IEC 62443 (78%) + NIST CSF (87%) as technical foundation · GP-RTOS BES boundary model",
    href: "/ot-compliance-l2",
    color: "yellow",
    note: "North American Electric Reliability Corporation Critical Infrastructure Protection standards — required for bulk electric system (BES) operators. Our IEC 62443 (78%) and NIST CSF (87%) technical posture provides strong coverage for CIP-005 (electronic security perimeter), CIP-007 (systems security management), CIP-010 (config management), and CIP-008 (incident response). Physical site controls (CIP-006, CIP-014) require facility-level assessment. NERC enrollment is the registration prerequisite.",
  },
];

const STATUS_LABEL: Record<Cert["status"], string> = {
  active: "Active",
  in_progress: "In Progress",
  early: "Early Stage",
};
const STATUS_CLS: Record<Cert["status"], string> = {
  active:      "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
  in_progress: "bg-amber-500/15 border-amber-500/30 text-amber-400",
  early:       "bg-violet-500/15 border-violet-500/30 text-violet-400",
};
const PROGRESS_CLS: Record<Cert["color"], string> = {
  emerald: "bg-emerald-500",
  blue:    "bg-blue-500",
  cyan:    "bg-cyan-500",
  indigo:  "bg-indigo-500",
  sky:     "bg-sky-500",
  amber:   "bg-amber-500",
  violet:  "bg-violet-500",
  rose:    "bg-rose-500",
  orange:  "bg-orange-500",
  yellow:  "bg-yellow-500",
};
const BORDER_CLS: Record<Cert["color"], string> = {
  emerald: "border-emerald-500/20",
  blue:    "border-blue-500/20",
  cyan:    "border-cyan-500/20",
  indigo:  "border-indigo-500/20",
  sky:     "border-sky-500/20",
  amber:   "border-amber-500/20",
  violet:  "border-violet-500/20",
  rose:    "border-rose-500/20",
  orange:  "border-orange-500/20",
  yellow:  "border-yellow-500/20",
};
const TEXT_CLS: Record<Cert["color"], string> = {
  emerald: "text-emerald-400",
  blue:    "text-blue-400",
  cyan:    "text-cyan-400",
  indigo:  "text-indigo-400",
  sky:     "text-sky-400",
  amber:   "text-amber-400",
  violet:  "text-violet-400",
  rose:    "text-rose-400",
  orange:  "text-orange-400",
  yellow:  "text-yellow-400",
};
const HOVER_BG_CLS: Record<Cert["color"], string> = {
  emerald: "hover:bg-emerald-500/5",
  blue:    "hover:bg-blue-500/5",
  cyan:    "hover:bg-cyan-500/5",
  indigo:  "hover:bg-indigo-500/5",
  sky:     "hover:bg-sky-500/5",
  amber:   "hover:bg-amber-500/5",
  violet:  "hover:bg-violet-500/5",
  rose:    "hover:bg-rose-500/5",
  orange:  "hover:bg-orange-500/5",
  yellow:  "hover:bg-yellow-500/5",
};

function ScoreBar({ score, color }: { score: number; color: Cert["color"] }) {
  return (
    <div className="h-1.5 bg-border/30 rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-700 ${PROGRESS_CLS[color]}`}
        style={{ width: `${score}%` }}
      />
    </div>
  );
}

function CertCard({ cert }: { cert: Cert }) {
  return (
    <div className={`rounded-xl border ${BORDER_CLS[cert.color]} bg-card/50 p-5 flex flex-col gap-3`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-foreground/90">{cert.name}</h3>
          <p className="text-[10px] font-mono text-foreground/40 uppercase tracking-wider mt-0.5">{cert.body}</p>
        </div>
        <span className={`text-[9px] font-mono border rounded px-1.5 py-0.5 whitespace-nowrap flex-shrink-0 ${STATUS_CLS[cert.status]}`}>
          {STATUS_LABEL[cert.status]}
        </span>
      </div>

      <div className="flex items-end gap-2">
        <span className={`text-3xl font-bold tabular-nums ${TEXT_CLS[cert.color]}`}>{cert.score}%</span>
        <p className="text-[10px] text-foreground/50 leading-tight mb-1 flex-1">{cert.metric}</p>
      </div>

      <ScoreBar score={cert.score} color={cert.color} />

      {cert.breakdown && (
        <div className={`grid gap-1 ${
          cert.breakdown.length >= 14 ? "grid-cols-7" :
          cert.breakdown.length >= 5  ? "grid-cols-3" :
          "grid-cols-2"
        }`}>
          {cert.breakdown.map(b => (
            <div key={b.fn} className={`bg-border/10 rounded ${cert.breakdown!.length >= 14 ? "p-1" : "p-1.5"}`}>
              <div className={`font-mono text-foreground/40 uppercase ${cert.breakdown!.length >= 14 ? "text-[7px]" : "text-[9px]"}`}>{b.fn}</div>
              <div className={`font-bold ${TEXT_CLS[cert.color]} ${cert.breakdown!.length >= 14 ? "text-[9px]" : "text-xs"}`}>{b.score}%</div>
            </div>
          ))}
        </div>
      )}

      <p className="text-[10px] text-foreground/55 leading-relaxed flex-1">{cert.note}</p>

      <div>
        <p className="text-[9px] font-mono text-foreground/30 mb-1">{cert.scope}</p>
        <p className="text-[9px] font-mono text-foreground/25">
          <span className="text-foreground/35">GP chain: </span>{cert.gpChain}
        </p>
      </div>

      <Link
        href={cert.href}
        className={`block w-full text-center text-xs font-mono py-2 rounded-lg border ${BORDER_CLS[cert.color]} ${TEXT_CLS[cert.color]} ${HOVER_BG_CLS[cert.color]} transition-colors mt-auto`}
      >
        Open Readiness Detail →
      </Link>
    </div>
  );
}

export default function ComplianceHub() {
  const activeCount    = CERTS.filter(c => c.status === "active").length;
  const inProgressCount = CERTS.filter(c => c.status === "in_progress").length;
  const avgScore       = Math.round(CERTS.reduce((s, c) => s + c.score, 0) / CERTS.length);

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Hero ── */}
      <section className="relative border-b border-border/40 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-6 pt-16 pb-12">
          <div className="flex flex-wrap gap-2 mb-4">
            <span className="text-xs font-mono bg-primary/10 border border-primary/20 text-primary px-2.5 py-1 rounded">FAM-S2</span>
            <span className="text-xs font-mono bg-foreground/5 border border-border/40 text-foreground/60 px-2.5 py-1 rounded">GP-#601–#604</span>
            <span className="text-xs font-mono bg-violet-500/10 border border-violet-500/20 text-violet-400 px-2.5 py-1 rounded">FAM-MELO</span>
            <span className="text-xs font-mono bg-foreground/5 border border-border/40 text-foreground/60 px-2.5 py-1 rounded">GP-#885–#894</span>
            <span className="text-xs font-mono bg-foreground/5 border border-border/40 text-foreground/60 px-2.5 py-1 rounded">FAM-OCC · GP-#621–#628</span>
            <span className="text-xs font-mono bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded">10 Frameworks</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-3">
            Compliance<br />
            <span className="text-primary">Posture Hub</span>
          </h1>
          <p className="text-lg text-foreground/70 max-w-3xl leading-relaxed mb-6">
            Multi-framework readiness dashboard — self-assessed posture across 10 certification frameworks from SOC 2 to CMMC to DOE C2M2.{" "}
            <span className="text-violet-400 font-semibold">MELODY</span> seals organisational controls into cryptographic epoch receipts.{" "}
            <span className="text-primary font-semibold">SpiderClaw</span> auto-monitors technical controls continuously.
            Every gap feeds ZeroClaw's POAM pipeline automatically.
          </p>
          <div className="flex flex-wrap gap-4">
            {[
              { icon: <ShieldCheck className="w-4 h-4" />, label: `${activeCount} Active Framework`,          note: "Continuous readiness maintained" },
              { icon: <Activity className="w-4 h-4" />,    label: `${inProgressCount} Frameworks In Progress`, note: "Active improvement in flight" },
              { icon: <Zap className="w-4 h-4" />,         label: `${avgScore}% Avg Posture Score`,            note: "Across all 10 frameworks" },
              { icon: <Music className="w-4 h-4" />,       label: "MELODY — org-layer governance",             note: "GP-#885–#894 · FAM-MELO" },
              { icon: <Bot className="w-4 h-4" />,         label: "SpiderClaw + ZeroClaw",                     note: "Auto-monitoring + POAM pipeline" },
            ].map(({ icon, label, note }) => (
              <div key={label} className="flex items-center gap-2.5 bg-card/50 border border-border/40 rounded-lg px-4 py-2.5">
                <span className="text-primary">{icon}</span>
                <div>
                  <div className="text-sm font-semibold text-foreground/90">{label}</div>
                  <div className="text-[10px] text-foreground/50">{note}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 py-10 space-y-10">

        {/* ── Cert cards grid ── */}
        <section>
          <h2 className="text-xs font-mono text-foreground/50 uppercase tracking-wider mb-4">① Framework Posture Scores — Self-Assessment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {CERTS.map(cert => <CertCard key={cert.id} cert={cert} />)}
          </div>
        </section>

        {/* ── Offline CMMC posture ── */}
        <section className="rounded-xl border border-blue-500/20 bg-blue-950/10 p-6 space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <Server className="w-5 h-5 text-blue-400 flex-shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-blue-300">Offline Install — CMMC Posture</h2>
              <p className="text-[10px] font-mono text-blue-400/60 uppercase tracking-wider">FAM-OCC · GP-#621–#628 · Offline Compliance Chain</p>
            </div>
            <span className="ml-auto text-xs font-mono border border-blue-500/30 bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded">~96 / 110 practices</span>
          </div>
          <p className="text-sm text-foreground/70 leading-relaxed max-w-3xl">
            Air-gapped and offline-installed instances of the AtomBeam PCM and GP chain tooling maintain CMMC posture through 8 CRTA-bound receipts (GP-#621–#628) that re-derive proofs without network access.
            The offline verifier CLI reconstructs the complete evidence package from local receipt data alone — satisfying NIST SP 800-171r3 evidence requirements for isolated deployments.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { code: "OCC-CM", gp: "#621", note: "Config management offline receipt" },
              { code: "OCC-AC", gp: "#622", note: "Access control posture seal" },
              { code: "OCC-AT", gp: "#623", note: "Awareness & training evidence" },
              { code: "OCC-IR", gp: "#624", note: "Incident response offline seal" },
              { code: "OCC-MA", gp: "#625", note: "Maintenance chain receipt" },
              { code: "OCC-MP", gp: "#626", note: "Media protection evidence" },
              { code: "OCC-PE", gp: "#627", note: "Personnel security seal" },
              { code: "OCC-RM", gp: "#628", note: "Risk management offline seal" },
            ].map(({ code, gp, note }) => (
              <div key={code} className="bg-blue-500/5 border border-blue-500/15 rounded-lg p-3">
                <span className="text-xs font-mono text-blue-400 font-bold">{code}</span>
                <span className="text-[9px] font-mono text-blue-400/50 ml-1.5">GP-{gp}</span>
                <p className="text-[10px] text-foreground/55 leading-tight mt-1">{note}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/offline-compliance-chain"
              className="text-xs font-mono border border-blue-500/30 text-blue-400 hover:bg-blue-500/10 px-4 py-2 rounded-lg transition-colors">
              Open Offline Compliance Chain →
            </Link>
            <Link href="/cmmc"
              className="text-xs font-mono border border-border/30 text-foreground/50 hover:text-foreground/80 px-4 py-2 rounded-lg transition-colors">
              Full CMMC L2 Readiness →
            </Link>
            <Link href="/cmmc-c3pao"
              className="text-xs font-mono border border-border/30 text-foreground/50 hover:text-foreground/80 px-4 py-2 rounded-lg transition-colors">
              C3PAO Evidence Pack →
            </Link>
          </div>
        </section>

        {/* ── Risk register CTA ── */}
        <section className="rounded-xl border border-amber-500/20 bg-amber-950/10 p-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-bold text-amber-300">AI & Platform Risk Register</h2>
              </div>
              <p className="text-xs text-foreground/60 max-w-xl leading-relaxed">
                25 pre-populated risks covering AI bias, hallucination, CMMC practice gaps, cryptographic key-material exposure, insider threat, supply chain compromise, configuration drift, and offline-install audit gaps.
                Inherent vs residual risk heatmap · full CRUD · ZeroClaw POAM integration.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {["ISO 42001", "NIST AI RMF", "EU AI Act Art. 9", "SOC 2 CC9", "CMMC CA.L2-3.12.1"].map(t => (
                  <span key={t} className="text-[9px] font-mono border border-border/30 text-foreground/40 px-1.5 py-0.5 rounded">{t}</span>
                ))}
              </div>
            </div>
            <Link href="/risk-register"
              className="text-xs font-mono border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 px-4 py-2 rounded-lg transition-colors whitespace-nowrap self-start">
              Open Risk Register →
            </Link>
          </div>
        </section>

        {/* ── Coverage summary ── */}
        <section className="rounded-xl border border-border/30 bg-card/30 p-6 space-y-4">
          <h2 className="text-xs font-mono text-foreground/50 uppercase tracking-wider">② GP Receipt Chain — Framework Coverage Map</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                chain: "SpiderClaw", icon: <Bot className="w-4 h-4 text-primary" />, color: "text-primary",
                receipts: ["SCWV-CR (config drift)", "ZTA-SR (identity)", "SC-ART-CR (asset registry)", "ZC-GAP-CR (gap scan)", "ZC-AUT-CR (audit export)"],
                covers: "SOC 2 CC3.4, CC5.2, CC6.1–CC6.8, CC7.2–CC7.5 · CMMC AC/CM/SI practices · IEC 62443 SL2 monitoring",
              },
              {
                chain: "MELODY", icon: <Music className="w-4 h-4 text-violet-400" />, color: "text-violet-400",
                receipts: ["MECS-CR (control env)", "MEPL-CR (policy ledger)", "MEAR-CR (accountability)", "MEOR-CR (org structure)", "MEFR-CR (fraud risk)", "MEBP-CR (BCP/DR)", "MECR-CR (comms)", "MEHR-CR (HR competence)", "MEDC-CR (discipline score)", "MEFS-CR (framework seal)"],
                covers: "SOC 2 CC1, CC2.2, CC3.3, CC5.1, CC5.3, CC6.4, CC9.1 · ISO 27001 A.5–A.6 · NIST CSF Govern",
              },
              {
                chain: "FAM-OCC (Offline)", icon: <Server className="w-4 h-4 text-blue-400" />, color: "text-blue-400",
                receipts: ["OCC-CM (config mgmt)", "OCC-AC (access ctrl)", "OCC-AT (training)", "OCC-IR (incident resp)", "OCC-MA (maintenance)", "OCC-MP (media prot)", "OCC-PE (personnel)", "OCC-RM (risk mgmt)"],
                covers: "CMMC L2 offline epochs · NIST SP 800-171r3 air-gap posture · offline verifier CLI re-derivation",
              },
            ].map(({ chain, icon, color, receipts, covers }) => (
              <div key={chain} className="space-y-2">
                <div className="flex items-center gap-2">
                  {icon}
                  <span className={`text-xs font-mono font-bold uppercase tracking-widest ${color}`}>{chain}</span>
                </div>
                <div className="space-y-1">
                  {receipts.map(r => (
                    <div key={r} className="flex items-start gap-1.5">
                      <span className="text-foreground/20 mt-0.5 flex-shrink-0">·</span>
                      <span className="text-[10px] font-mono text-foreground/55">{r}</span>
                    </div>
                  ))}
                </div>
                <p className="text-[9px] text-foreground/35 leading-relaxed">{covers}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Footer ── */}
        <footer className="border-t border-border/30 pt-6">
          <p className="text-xs font-mono text-foreground/35 leading-relaxed max-w-4xl">
            <strong className="text-foreground/50">Scope and limitations.</strong>{" "}
            All posture scores reflect Guardian Posse's self-assessment against published framework criteria — not third-party audits, certifications, or accreditation decisions.
            SOC 2 is a service mark of the AICPA. CMMC is a DoD program; CMMC Level 2 certification requires a C3PAO third-party assessment. FedRAMP authorization requires JAB or Agency ATO.
            IEC 62443 and NEI 08-09 conformity assessments require accredited auditors. These self-assessment scores are a compliance-management tool, not a substitute for formal audit opinions.
            Guardian Posse, LLC · FAM-S2 · FAM-MELO · FAM-OCC · GP-#601–#628 · GP-#885–#894.
          </p>
        </footer>
      </div>
    </div>
  );
}
