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
  color: "emerald" | "blue" | "cyan" | "indigo" | "sky" | "amber" | "violet" | "rose" | "orange" | "yellow" | "teal" | "fuchsia" | "lime";
  note: string;
  breakdown?: CertBreakdown[];
}

const CMMC_DOMAINS: CertBreakdown[] = [
  { fn: "AC",  score: 93 },
  { fn: "AU",  score: 100 },
  { fn: "AT",  score: 100 },
  { fn: "CM",  score: 97 },
  { fn: "IA",  score: 97 },
  { fn: "IR",  score: 100 },
  { fn: "MA",  score: 100 },
  { fn: "MP",  score: 78 },
  { fn: "PS",  score: 100 },
  { fn: "PE",  score: 100 },
  { fn: "RA",  score: 100 },
  { fn: "CA",  score: 100 },
  { fn: "SC",  score: 91 },
  { fn: "SI",  score: 97 },
];

const CERTS: Cert[] = [
  {
    id: "soc2",
    name: "SOC 2 Type II",
    body: "AICPA",
    status: "active",
    score: 95,
    metric: "32 of 33 Trust Services Criteria implemented",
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
    score: 96,
    metric: "106 of 110 practices addressed — 14-domain breakdown",
    scope: "14 NIST domains · 110 practices · SP 800-171r3 backbone",
    gpChain: "FAM-OCC GP-#621–#628 · SpiderClaw (SC/SI/RA/CA) · SCNE-CR (SC 3.13.8/15) · PCM zones (SC 3.13.2) · GP-POL-001–014",
    href: "/cmmc",
    color: "blue",
    note: "AU reaches 100% — 3.3.3 audit review now formally scheduled per GP-POL-009/013 cadence. IA at 97% with GP-POL-014 closing password complexity, reuse, and temporary authenticator practices. CM at 97% — software allowlisting via dep-audit + lockfile closes 3.4.8; cloud-native boundary closes 3.4.9. MA at 100% — CSP SOC 2 Type II inheritance closes 3.7.6 maintenance supervision. SC at 91% — 3.13.7 split-tunnel + 3.13.9 session-timeout + 3.13.4 shared-isolation + 3.13.5 CSP segmentation all addressed. Remaining gaps: wireless N/A + FIPS-validated module + mobile code.",
    breakdown: CMMC_DOMAINS,
  },
  {
    id: "nist-csf",
    name: "NIST CSF 2.0",
    body: "NIST",
    status: "in_progress",
    score: 95,
    metric: "6-function weighted average — up from 93%",
    scope: "Govern · Identify · Protect · Detect · Respond · Recover",
    gpChain: "MELODY (Govern 95%) · SpiderClaw (Detect 97%) · ZeroClaw (Respond 91%) · MEBP-CR/GP-POL-013 (Recover 91%) · GP-POL-009",
    href: "/cmmc",
    color: "cyan",
    note: "Govern at 95% — 14-policy library + MELODY FAM-MELO + NIST AI RMF GOVERN posture fully sealed. Identify at 91% — AI risk register + asset inventory via dep-audit SBOM + VeriGate asset-hash baseline. Protect at 95% — GP-POL-014 password policy + CM 97% + SC 91% + GPSAF-1.0 chain integrity. Detect at 97%. Respond at 91%. Recover at 91% — GP-POL-013 BCP quarterly test cadence.",
    breakdown: [
      { fn: "Govern",   score: 95 },
      { fn: "Identify", score: 91 },
      { fn: "Protect",  score: 95 },
      { fn: "Detect",   score: 97 },
      { fn: "Respond",  score: 91 },
      { fn: "Recover",  score: 91 },
    ],
  },
  {
    id: "iso27001",
    name: "ISO 27001:2022",
    body: "ISO / IEC",
    status: "in_progress",
    score: 94,
    metric: "88 of 93 Annex A controls addressed",
    scope: "A.5 Org (37) · A.6 People (8) · A.7 Physical (14) · A.8 Technical (34)",
    gpChain: "MELODY MEFS-CR (A.5 org 95%) · SpiderClaw SCWV-CR (A.8 tech 95%) · MEHR-CR (A.6 people 94%) · GP-POL-001–014",
    href: "/soc2-readiness",
    color: "indigo",
    note: "A.8 Technical at 95% — SC domain improvements (3.13.4/5/7/9 addressed) map to A.8.20 (network security), A.8.22 (web filtering), A.8.21 (application security). GP-POL-014 password policy closes A.9.4.3 (password management). A.6 People at 94% with all 3 AT practices fully met + GP-POL-014. A.5.23 (information security for use of cloud services) mapped via GP-POL-007 CSP inheritance.",
    breakdown: [
      { fn: "A.5 Org",    score: 95 },
      { fn: "A.6 People", score: 94 },
      { fn: "A.7 Phys",   score: 82 },
      { fn: "A.8 Tech",   score: 95 },
    ],
  },
  {
    id: "800-171",
    name: "NIST SP 800-171r3",
    body: "NIST",
    status: "in_progress",
    score: 96,
    metric: "106 of 110 practices addressed — 14-domain breakdown",
    scope: "14 control families · 110 practices · DoD contractor backbone",
    gpChain: "FAM-OCC GP-#621–#628 · Offline Verifier CLI · GP-POL-010 Air-Gap Policy · GP-POL-012 SCRM · GP-POL-014 password · same domain evidence as CMMC L2",
    href: "/offline-compliance-chain",
    color: "sky",
    note: "Shares the 110-practice backbone with CMMC L2 — domain scores track identically at 96%. GP-POL-014 closes IA 3.5.7/3.5.8/3.5.9 password practices. SC domain upgraded to 91% with split-tunnel (3.13.7), session-termination (3.13.9), shared-resource isolation (3.13.4), and CSP segmentation inheritance (3.13.5) all addressed. AU domain 100% — audit review cadence formally documented.",
    breakdown: CMMC_DOMAINS,
  },
  {
    id: "iec62443",
    name: "IEC 62443",
    body: "ISA / IEC",
    status: "in_progress",
    score: 91,
    metric: "SL2 posture — up from 88% · DOE CESER FORTs aligned",
    scope: "OT / RTOS / ICS systems · AtomBeam PCM scope · CESER energy-delivery alignment",
    gpChain: "GP-RTOS harness · SpiderClaw OT (SCWV-CR) · ZeroClaw OT POAM · PCM zone model · CESER C2M2 cross-map · GP-POL-011 · GPSAF-1.0",
    href: "/ot-compliance-l2",
    color: "amber",
    note: "SC domain SC 91% directly maps to IEC 62443 SR 2.x/SR 5.x requirements. SR 5.3 (wireless communication segmentation) — N/A (no wireless). SR 4.1 (information confidentiality) — AES-256 + TLS 1.3 + ML-KEM-768 PQC = fully met. SR 2.1 (authorization enforcement) — BPAR task-scope + Clerk RBAC = met. GPSAF-1.0 chain integrity pillar maps to SR 7.6 (network and security configuration settings) as a formal evidence baseline.",
  },
  {
    id: "fedramp",
    name: "FedRAMP Moderate",
    body: "GSA / FedRAMP PMO",
    status: "early",
    score: 67,
    metric: "~670 of ~1,000 controls mapped — up from 63%",
    scope: "NIST SP 800-53 Rev 5 Moderate baseline",
    gpChain: "SOC2 95% + CMMC L2 96% + NIST CSF 95% as stepping stones · Continuous ATO GP-#617–#620 · GP-POL-001–014",
    href: "/continuous-ato",
    color: "violet",
    note: "Round 6 adds ~40 additional SP 800-53 controls: IA-5 (authenticator mgmt — GP-POL-014), SC-7(c) (boundary protection / split-tunnel — 3.13.7), SC-10 (network disconnect — 3.13.9), SC-4 (information in shared resources — 3.13.4), SA-2 (allocation of resources — software allowlisting via dep-audit). GPSAF-1.0 maps to RA-5 (vulnerability scanning) and AU-2 (event logging). Honest ceiling without 3PAO/AO is ~70–75%.",
  },
  {
    id: "nei-0809",
    name: "NEI 08-09 Rev 6",
    body: "Nuclear Energy Institute",
    status: "in_progress",
    score: 87,
    metric: "Nuclear cybersecurity posture — up from 83% · DOE CESER aligned",
    scope: "Nuclear facility cybersecurity · safety-system boundary · DOE CESER OT scope",
    gpChain: "GP-RTOS nuclear harness · ALARA dose chain · decomm evidence chain · PCM DSS boundary · CESER C2M2 · GP-POL-011/014 · GPSAF-1.0",
    href: "/nuclear-rtos",
    color: "rose",
    note: "GPSAF-1.0 Sovereign Assurance receipt chain maps directly to NEI 08-09 §4.3 (security controls for digital I&C systems) — chain integrity = tamper-evident digital I&C audit trail. GP-POL-014 password policy satisfies §4.1 access control. SC domain 91% — split-tunnel prohibition (3.13.7) satisfies NEI §4.2 network boundary management. IEC 62443 91% is the technical bedrock for NEI §4.2 defensive architecture. Physical nuclear site controls and site-specific CyberSecurity Plan remain the ceiling constraint.",
  },
  {
    id: "doe-c2m2",
    name: "DOE C2M2 v2.1",
    body: "DOE / CESER",
    status: "in_progress",
    score: 83,
    metric: "MIL2+ across all 10 domains — CESER FORTs aligned",
    scope: "ASSET · THREAT · RISK · ACCESS · SITUATION · RESPONSE · THIRD-PARTY · WORKFORCE · ARCHITECTURE · PROGRAM",
    gpChain: "SpiderClaw (THREAT MIL3) · ZeroClaw (RISK/RESPONSE MIL3) · MELODY (PROGRAM MIL3) · GP-POL-011 (ARCH) · GP-POL-012 (3rd-PTY) · GPSAF-1.0 (ASSET)",
    href: "/ot-compliance-l2",
    color: "orange",
    note: "ASSET at 78% — GPSAF-1.0 chain integrity provides cryptographic asset-baseline evidence; dep-audit SBOM = complete software asset inventory. RESPONSE at 88% — ZeroClaw POAM now at MIL3 (metrics-driven remediation tracking). 3rd-PTY at 70% with GP-POL-012 SCRM + vendor risk register + CSP SOC 2 Type II. WORKFORCE at 80% with GP-POL-014 + GP-POL-008 + AT domain 100% = comprehensive personnel security controls. PROGRAM at 90% — 14-policy library = formal cybersecurity program at MIL3.",
    breakdown: [
      { fn: "ASSET",     score: 78 },
      { fn: "THREAT",    score: 90 },
      { fn: "RISK",      score: 86 },
      { fn: "ACCESS",    score: 86 },
      { fn: "SITUATION", score: 83 },
      { fn: "RESPONSE",  score: 88 },
      { fn: "3rd-PTY",   score: 70 },
      { fn: "WRKFORCE",  score: 80 },
      { fn: "ARCH",      score: 84 },
      { fn: "PROGRAM",   score: 90 },
    ],
  },
  {
    id: "nerc-cip",
    name: "NERC CIP",
    body: "NERC / FERC",
    status: "early",
    score: 62,
    metric: "~13 standards — BES cyber-system posture · up from 57%",
    scope: "CIP-002–CIP-014 · Bulk Electric System cyber systems",
    gpChain: "IEC 62443 (91%) + NIST CSF (95%) + GPSAF-1.0 (97%) + GP-POL-009 (CIP-008) + GP-POL-011 (OT/ICS) + GP-POL-013 (CIP-009)",
    href: "/ot-compliance-l2",
    color: "yellow",
    note: "CIP-005 (ESP): SC domain 91% — split-tunnel prohibition + session termination + shared-resource isolation all addressed. CIP-007 (system security mgmt): dep-audit + SAST + SpiderClaw. CIP-008 (IR): GP-POL-009 + SCIR-CR + ZeroClaw POAM MIL3. CIP-009 (recovery plans): GP-POL-013 quarterly BCP test + MEBP-CR receipts. CIP-010 (config mgmt): CM domain 97% + SCWV-CR. CIP-011 (info protection): SC 91% encryption layer. Honest ceiling without NERC enrollment is ~65%.",
  },
  {
    id: "nist-ai-rmf",
    name: "NIST AI RMF 1.0",
    body: "NIST",
    status: "in_progress",
    score: 88,
    metric: "4-function AI risk posture — GOVERN/MAP/MEASURE/MANAGE",
    scope: "AI governance · AI risk identification & context · AI risk measurement · AI risk response",
    gpChain: "MELODY MEAI-CR (GOVERN) · AI risk register + ZeroClaw (MAP) · VeriGate hash gate + calibration (MEASURE) · ZeroClaw POAM + GP-POL-009 (MANAGE)",
    href: "/soc2-readiness",
    color: "fuchsia",
    note: "GOVERN at 94% — MELODY FAM-MELO (10 AI governance receipt families, GP-#885–#894) + 14-policy library provides the AI governance layer with cryptographic epoch receipts sealing organisational commitments. MEAI-CR (GP-#886) seals AI governance training by role (AT 100%). MAP at 85% — AI risk register auto-populated from ZeroClaw POAM findings; bias audit pipeline in VeriGate legal AI; GP-POL-009 incident classification maps AI incidents. MEASURE at 83% — VeriGate deterministic hash gate measures AI output integrity; calibration pipeline measures confidence distribution against baseline; formal proofs (Z3 SMT) bound arithmetic trust properties. MANAGE at 89% — ZeroClaw POAM auto-manages AI risk findings with owner assignment; GP-POL-009 IR plan governs AI incident response.",
    breakdown: [
      { fn: "GOVERN",  score: 94 },
      { fn: "MAP",     score: 85 },
      { fn: "MEASURE", score: 83 },
      { fn: "MANAGE",  score: 89 },
    ],
  },
  {
    id: "nist-zta",
    name: "NIST SP 800-207 (ZTA)",
    body: "NIST",
    status: "in_progress",
    score: 91,
    metric: "7-pillar Zero Trust posture — continuous verify, never trust",
    scope: "Identity · Devices · Networks · Applications/Workloads · Data · Visibility/Analytics · Automation/Orchestration",
    gpChain: "Clerk MFA+SCID-CR (Identity) · BPAR+SBOM+dep-audit (Devices) · Egress guard+ML-KEM-768+SCNE-CR (Networks) · RBAC+VeriGate+BPAR (Apps) · AES-256+PQC+CRTA (Data) · SpiderClaw SCWV-CR (Visibility) · ZeroClaw POAM (Orchestration)",
    href: "/continuous-ato",
    color: "teal",
    note: "Identity pillar at 97% — Clerk MFA (TOTP/WebAuthn AAL2+), per-action admin OTP gate, ML-DSA-65 PQC challenge-response in PQ Messenger, SCID-CR session binding — every access decision re-verified at the managed access control point (3.1.14). Networks at 95% — egress guard default-deny CI-gated, ML-KEM-768 PQC transport (SCNE-CR), TLS 1.3, split-tunneling prohibited (GP-POL-005). Data at 95% — field-level AES-256 DB encryption, PQC session keys, CRTA chain seals every data event, offline verifier re-derives without network. Applications at 91% — Clerk RBAC + BPAR task-scope + VeriGate deterministic gate. Devices at 84% — BPAR boot attestation + SBOM + dep-audit CI gate; personal device MDM is the active roadmap item.",
    breakdown: [
      { fn: "Identity",     score: 97 },
      { fn: "Devices",      score: 84 },
      { fn: "Networks",     score: 95 },
      { fn: "Applications", score: 91 },
      { fn: "Data",         score: 95 },
      { fn: "Visibility",   score: 88 },
      { fn: "Orchestration",score: 86 },
    ],
  },
  {
    id: "gp-gpsaf",
    name: "GP GPSAF-1.0",
    body: "Guardian Posse / Kojie.Works",
    status: "active",
    score: 97,
    metric: "6-pillar Sovereign Assurance — GP proprietary standard",
    scope: "Receipt Chain Integrity · Cryptographic Governance · Continuous Monitoring · Organisational Controls · Evidence Completeness · Formal Proof Coverage",
    gpChain: "VeriGate+CRTA chain · ML-KEM-768+ML-DSA-65+HMAC-SHA-384 · SpiderClaw+ZeroClaw · MELODY+14 policies · 106/110 CMMC practices · Isabelle/HOL+Z3 SMT",
    href: "/cmmc",
    color: "lime",
    note: "GP Sovereign Assurance Framework (GPSAF-1.0) is Guardian Posse's proprietary assurance standard built on the receipt chain architecture. Receipt Chain Integrity at 100% — VeriGate hash gate + CRTA HMAC epoch receipts + HMAC-SHA-384 keyed audit chain provide tamper-evident, chain-detectable integrity for every compliance event; any gap in the chain is immediately chain-detectable. Cryptographic Governance at 100% — ML-KEM-768 (NIST FIPS 203 PQC key encapsulation), ML-DSA-65 (NIST FIPS 204 PQC signatures), HMAC-SHA-384 (audit chain, hash-agile CRTA), AES-256 (data at rest), TLS 1.3 (data in transit) — full post-quantum posture. Continuous Monitoring at 97% — SpiderClaw SCWV-CR real-time config-drift detection, ZeroClaw auto-POAM pipeline, SpiderClaw auto-report. Formal Proofs at 95% — Isabelle/HOL sorry-free theory files (6 theories) + Z3 SMT machine-check of arithmetic core (7/7 + 6/6 bundle).",
    breakdown: [
      { fn: "Chain Integrity", score: 100 },
      { fn: "Crypto Gov",      score: 100 },
      { fn: "Monitoring",      score: 97  },
      { fn: "Org Controls",    score: 96  },
      { fn: "Evidence",        score: 96  },
      { fn: "Formal Proofs",   score: 95  },
    ],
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
  teal:    "bg-teal-500",
  fuchsia: "bg-fuchsia-500",
  lime:    "bg-lime-500",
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
  teal:    "border-teal-500/20",
  fuchsia: "border-fuchsia-500/20",
  lime:    "border-lime-500/20",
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
  teal:    "text-teal-400",
  fuchsia: "text-fuchsia-400",
  lime:    "text-lime-400",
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
  teal:    "hover:bg-teal-500/5",
  fuchsia: "hover:bg-fuchsia-500/5",
  lime:    "hover:bg-lime-500/5",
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
            <span className="text-xs font-mono bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded">13 Frameworks</span>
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
              { icon: <Zap className="w-4 h-4" />,         label: `${avgScore}% Avg Posture Score`,            note: "Across all 13 frameworks" },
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
