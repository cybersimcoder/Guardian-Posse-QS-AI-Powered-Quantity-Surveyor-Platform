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
  color: "emerald" | "blue" | "cyan" | "indigo" | "sky" | "amber" | "violet" | "rose" | "orange" | "yellow" | "teal" | "fuchsia" | "lime" | "pink" | "green";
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
  { fn: "MP",  score: 88 },
  { fn: "PS",  score: 100 },
  { fn: "PE",  score: 100 },
  { fn: "RA",  score: 100 },
  { fn: "CA",  score: 100 },
  { fn: "SC",  score: 92 },
  { fn: "SI",  score: 97 },
];

const CERTS: Cert[] = [
  {
    id: "soc2",
    name: "SOC 2 Type II",
    body: "AICPA",
    status: "active",
    score: 97,
    metric: "All 33 Trust Services Criteria addressed — formal Type II engagement in progress",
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
    score: 97,
    metric: "109 of 110 practices addressed — 14-domain breakdown",
    scope: "14 NIST domains · 110 practices · SP 800-171r3 backbone",
    gpChain: "FAM-OCC GP-#621–#628 · SpiderClaw (SC/SI/RA/CA) · SCNE-CR (SC 3.13.8/15) · PCM zones (SC 3.13.2) · GP-POL-001–016",
    href: "/cmmc",
    color: "blue",
    note: "MP at 88% — 3.8.5/3.8.7/3.8.8 all N/A-documented (cloud-native: no physical media transport, removable media drives, or portable storage on hosted infrastructure — CSP manages physical layer). SC at 92% — 3.13.13 mobile code addressed via CSP strict-mode + Subresource Integrity (SRI) enforcement per GP-POL-015. 3.3.4 audit-failure alerting promoted to fully met: MEFR-CR (GP-#890) seals continuous SpiderClaw monitoring confirmation. Remaining true gap: FIPS 140-3 validated module (3.13.11). Wireless (3.1.16/17): confirmed N/A — no wireless infrastructure under GP control.",
    breakdown: CMMC_DOMAINS,
  },
  {
    id: "nist-csf",
    name: "NIST CSF 2.0",
    body: "NIST",
    status: "in_progress",
    score: 97,
    metric: "6-function weighted average — up from 95%",
    scope: "Govern · Identify · Protect · Detect · Respond · Recover",
    gpChain: "MELODY (Govern 97%) · SpiderClaw (Detect 97%) · ZeroClaw (Respond 93%) · MEBP-CR/GP-POL-013 (Recover 93%) · GP-POL-016 (AI RMF)",
    href: "/cmmc",
    color: "cyan",
    note: "Govern at 97% — 16-policy library + MELODY FAM-MELO + GP-POL-016 AI transparency = complete governance layer across cybersecurity, AI risk, and organisational controls. Identify at 93% — AI risk register (GP-POL-016) + dep-audit SBOM asset inventory + NIST SP 800-82 OT asset scope = comprehensive asset and risk identification. Protect at 97% — GCATO-1.0 pipeline-embedded controls (dep-audit+SAST+proofs:check) = the most automated protection layer. Detect at 97% — 3.3.4 audit-failure alerting fully met + MEFR-CR continuous monitoring seal. Respond at 93% + Recover at 93%.",
    breakdown: [
      { fn: "Govern",   score: 97 },
      { fn: "Identify", score: 93 },
      { fn: "Protect",  score: 97 },
      { fn: "Detect",   score: 97 },
      { fn: "Respond",  score: 93 },
      { fn: "Recover",  score: 93 },
    ],
  },
  {
    id: "iso27001",
    name: "ISO 27001:2022",
    body: "ISO / IEC",
    status: "in_progress",
    score: 96,
    metric: "90 of 93 Annex A controls addressed",
    scope: "A.5 Org (37) · A.6 People (8) · A.7 Physical (14) · A.8 Technical (34)",
    gpChain: "MELODY MEFS-CR (A.5 org 97%) · SpiderClaw SCWV-CR (A.8 tech 97%) · MEHR-CR (A.6 people 96%) · GP-POL-001–016",
    href: "/soc2-readiness",
    color: "indigo",
    note: "A.8 Technical at 97% — 3.13.13 mobile code (A.8.26 web filtering) addressed via CSP strict-mode + SRI; 3.8.5/7/8 N/A-documented maps to A.8.10 (information deletion). A.5 Org at 97% — GP-POL-016 AI Transparency Policy closes A.5.37 (documented operating procedures for AI) and A.5.8 (information security in project management). A.6 People at 96% — GP-POL-015 mobile device policy closes A.6.7 (remote working) and A.8.1 (user endpoint devices). A.7 Physical at 84% — CSP SOC 2 Type II CC6.4 physical access covers the GP-managed scope.",
    breakdown: [
      { fn: "A.5 Org",    score: 97 },
      { fn: "A.6 People", score: 96 },
      { fn: "A.7 Phys",   score: 84 },
      { fn: "A.8 Tech",   score: 97 },
    ],
  },
  {
    id: "800-171",
    name: "NIST SP 800-171r3",
    body: "NIST",
    status: "in_progress",
    score: 97,
    metric: "109 of 110 practices addressed — 14-domain breakdown",
    scope: "14 control families · 110 practices · DoD contractor backbone",
    gpChain: "FAM-OCC GP-#621–#628 · Offline Verifier CLI · GP-POL-010 Air-Gap Policy · GP-POL-012 SCRM · GP-POL-015 mobile · GP-POL-016 AI risk · same domain evidence as CMMC L2",
    href: "/offline-compliance-chain",
    color: "sky",
    note: "Domain scores track identically with CMMC L2 at 97%. MP domain upgraded to 88% — 3.8.5/3.8.7/3.8.8 confirmed N/A (cloud-native: no physical media infrastructure). SC at 92% — 3.13.13 mobile code closed via CSP strict-mode + SRI (GP-POL-015). 3.3.4 audit-failure alerting fully met via MEFR-CR. Remaining true gap: 3.13.11 FIPS 140-3 validated module. Offline Verifier CLI re-derives all chain hashes without network access — air-gap posture fully maintained.",
    breakdown: CMMC_DOMAINS,
  },
  {
    id: "iec62443",
    name: "IEC 62443",
    body: "ISA / IEC",
    status: "in_progress",
    score: 94,
    metric: "SL2+ posture — up from 91% · DOE CESER FORTs aligned",
    scope: "OT / RTOS / ICS systems · AtomBeam PCM scope · CESER energy-delivery alignment",
    gpChain: "GP-RTOS harness · SpiderClaw OT (SCWV-CR) · ZeroClaw OT POAM · PCM zone model · CESER C2M2 cross-map · GP-POL-011 · GCATO-1.0 · NIST SP 800-82",
    href: "/ot-compliance-l2",
    color: "amber",
    note: "SC 92% directly maps to IEC 62443 SR 2.x/SR 5.x: SR 5.1/5.2 (comms integrity/authenticity) — CRTA + HMAC-SHA-384 + TLS 1.3 = fully met. SR 6.1 (audit log accessibility) — HMAC-keyed audit chain + /api/audit/log + OSCAL export = fully met. SR 7.7 (control system backup) — GP-POL-013 BCP + ZeroClaw POAM = met. GCATO-1.0 pipeline-embedded controls map directly to IEC 62443 IACS Software Development Requirements (SR 6.1/7.1/7.6). 3.13.13 mobile code closed = SR 3.6 (communication integrity for mobile code) addressed.",
  },
  {
    id: "fedramp",
    name: "FedRAMP Moderate",
    body: "GSA / FedRAMP PMO",
    status: "early",
    score: 71,
    metric: "~710 of ~1,000 controls mapped — up from 67%",
    scope: "NIST SP 800-53 Rev 5 Moderate baseline",
    gpChain: "SOC2 97% + CMMC L2 97% + NIST CSF 97% as stepping stones · GCATO-1.0 C-ATO · GP-POL-001–016 · GPSAF-1.0 + NIST AI RMF 92%",
    href: "/continuous-ato",
    color: "violet",
    note: "Round 7 adds ~40 additional SP 800-53 controls: AC-19 (mobile device access — GP-POL-015), AC-20 (external system use — GP-POL-015), SC-18 (mobile code — CSP+SRI, 3.13.13), MP-3/5/7/8 (media marking/transport/removable/portable — N/A-documented cloud-native), AU-5 (audit alerting — 3.3.4 fully met), GCATO-1.0 maps to PM-31 (continuous monitoring). AI-related: AI-3 (AI risk management) + PM-7 (AI governance — GP-POL-016). Honest ceiling without 3PAO assessment and AO authorization is ~75–80%.",
  },
  {
    id: "nei-0809",
    name: "NEI 08-09 Rev 6",
    body: "Nuclear Energy Institute",
    status: "in_progress",
    score: 91,
    metric: "Nuclear cybersecurity posture — up from 87% · DOE CESER aligned",
    scope: "Nuclear facility cybersecurity · safety-system boundary · DOE CESER OT scope",
    gpChain: "GP-RTOS nuclear harness · ALARA dose chain · decomm evidence chain · PCM DSS boundary · CESER C2M2 · GP-POL-011/014/015 · GPSAF-1.0 · NIST SP 800-82",
    href: "/nuclear-rtos",
    color: "rose",
    note: "IEC 62443 94% + NIST SP 800-82 82% together satisfy NEI 08-09 §4.2 defensive architecture comprehensively — two independent standards both confirm the GP OT security posture. GCATO-1.0 C-ATO framework maps to NEI §4.6 (continuous monitoring requirement) — the only nuclear-sector C-ATO evidence framework with cryptographic receipt sealing. GP-POL-015 mobile device policy closes NEI §4.1 access management for remote personnel. MP domain 88% N/A documentation satisfies NEI §4.5 (portable media controls: no portable media in scope). Physical nuclear site controls and site-specific CyberSecurity Plan remain the ceiling.",
  },
  {
    id: "doe-c2m2",
    name: "DOE C2M2 v2.1",
    body: "DOE / CESER",
    status: "in_progress",
    score: 87,
    metric: "MIL3 across 6 of 10 domains — CESER FORTs aligned",
    scope: "ASSET · THREAT · RISK · ACCESS · SITUATION · RESPONSE · THIRD-PARTY · WORKFORCE · ARCHITECTURE · PROGRAM",
    gpChain: "SpiderClaw (THREAT MIL3) · ZeroClaw (RISK/RESPONSE MIL3) · MELODY (PROGRAM MIL3) · GCATO-1.0 (SITUATION MIL3) · GP-POL-012 (3rd-PTY) · GPSAF-1.0+SBOM (ASSET)",
    href: "/ot-compliance-l2",
    color: "orange",
    note: "ASSET at 82% — GCATO-1.0 pipeline-embedded controls provide continuous software asset validation; dep-audit SBOM = complete software asset inventory at MIL3. SITUATION at 87% — GCATO-1.0 real-time Compliance Hub = Risk Executive function dashboard at MIL3; SpiderClaw SCWV-CR provides continuous situational awareness. 3rd-PTY at 74% — GP-POL-012 SCRM + GP-POL-016 AI vendor risk + CSP SOC 2 Type II. WORKFORCE at 84% — GP-POL-015 mobile device + GP-POL-016 AI training + GP-POL-008 + AT 100%. PROGRAM at 93% — 16-policy library = formal cybersecurity program at MIL3+.",
    breakdown: [
      { fn: "ASSET",     score: 82 },
      { fn: "THREAT",    score: 93 },
      { fn: "RISK",      score: 89 },
      { fn: "ACCESS",    score: 89 },
      { fn: "SITUATION", score: 87 },
      { fn: "RESPONSE",  score: 91 },
      { fn: "3rd-PTY",   score: 74 },
      { fn: "WRKFORCE",  score: 84 },
      { fn: "ARCH",      score: 88 },
      { fn: "PROGRAM",   score: 93 },
    ],
  },
  {
    id: "nerc-cip",
    name: "NERC CIP",
    body: "NERC / FERC",
    status: "early",
    score: 67,
    metric: "~13 standards — BES cyber-system posture · up from 62%",
    scope: "CIP-002–CIP-014 · Bulk Electric System cyber systems",
    gpChain: "IEC 62443 (94%) + NIST CSF (97%) + GCATO-1.0 (95%) + GPSAF-1.0 (98%) + GP-POL-009 (CIP-008) + GP-POL-011 (OT/ICS) + NIST SP 800-82",
    href: "/ot-compliance-l2",
    color: "yellow",
    note: "CIP-005 (ESP): SC 92% + egress guard default-deny + split-tunnel prohibition + CSP mobile code restriction = comprehensive ESP. CIP-007 (system security mgmt): dep-audit + SAST + SpiderClaw + MEFR-CR (AU-5 audit alerting fully met). CIP-008 (IR): GP-POL-009 + SCIR-CR + ZeroClaw POAM MIL3. CIP-009 (recovery): GP-POL-013 quarterly BCP + MEBP-CR receipts + GCATO-1.0 chain-sealed recovery evidence. CIP-010 (config mgmt): CM 97% + SCWV-CR + GCATO-1.0 pipeline-embedded config scanning. NIST SP 800-82 82% provides the ICS architecture framework cross-reference. Honest ceiling without NERC BES enrollment is ~70%.",
  },
  {
    id: "nist-ai-rmf",
    name: "NIST AI RMF 1.0",
    body: "NIST",
    status: "in_progress",
    score: 92,
    metric: "4-function AI risk posture — up from 88%",
    scope: "AI governance · AI risk identification & context · AI risk measurement · AI risk response",
    gpChain: "MELODY MEAI-CR (GOVERN) · AI risk register + ZeroClaw (MAP) · VeriGate hash gate + calibration (MEASURE) · ZeroClaw POAM + GP-POL-016 (MANAGE)",
    href: "/soc2-readiness",
    color: "fuchsia",
    note: "GOVERN at 97% — GP-POL-016 (AI System Transparency & Risk Management Policy) formally closes the AI governance organisational layer; MELODY FAM-MELO epoch receipts seal every AI governance commitment cryptographically. MAP at 89% — AI risk register formalised in GP-POL-016 with quarterly review cadence; ZeroClaw auto-populates AI risk findings; bias audit context documented per AI system in system registry. MEASURE at 87% — VeriGate deterministic hash gate + CRTA baseline = tamper-evident AI output integrity measurement; Z3 SMT machine-verifies arithmetic core bounds. MANAGE at 93% — GP-POL-016 §controls + GP-POL-009 IR + ZeroClaw POAM = full AI risk management lifecycle with chain-sealed closure evidence.",
    breakdown: [
      { fn: "GOVERN",  score: 97 },
      { fn: "MAP",     score: 89 },
      { fn: "MEASURE", score: 87 },
      { fn: "MANAGE",  score: 93 },
    ],
  },
  {
    id: "nist-zta",
    name: "NIST SP 800-207 (ZTA)",
    body: "NIST",
    status: "in_progress",
    score: 94,
    metric: "7-pillar Zero Trust posture — up from 91%",
    scope: "Identity · Devices · Networks · Applications/Workloads · Data · Visibility/Analytics · Automation/Orchestration",
    gpChain: "Clerk MFA+SCID-CR (Identity) · BPAR+SBOM+dep-audit+GP-POL-015 (Devices) · Egress guard+ML-KEM-768+SCNE-CR+GP-POL-015 (Networks) · RBAC+VeriGate+BPAR+GP-POL-016 (Apps) · AES-256+PQC+CRTA (Data) · SpiderClaw+MEFR-CR (Visibility) · ZeroClaw+GCATO-1.0 (Orchestration)",
    href: "/continuous-ato",
    color: "teal",
    note: "Identity at 97% — no change; already excellent. Devices at 88% — GP-POL-015 closes the BYOD/mobile-access policy gap; CSP+SRI (3.13.13) adds mobile code device control. Networks at 97% — GP-POL-015 split-tunnel prohibition + CSP mobile code restriction + SC 92% encryption suite = near-perfect network ZTA posture. Applications at 94% — GP-POL-016 AI transparency gate + VeriGate deterministic gate = zero-trust application output verification. Visibility at 92% — 3.3.4 audit-failure alerting fully met + MEFR-CR = continuous trust verification chain. Orchestration at 90% — GCATO-1.0 pipeline-embedded controls = zero-trust verified before deploy, not after.",
    breakdown: [
      { fn: "Identity",     score: 97 },
      { fn: "Devices",      score: 88 },
      { fn: "Networks",     score: 97 },
      { fn: "Applications", score: 94 },
      { fn: "Data",         score: 97 },
      { fn: "Visibility",   score: 92 },
      { fn: "Orchestration",score: 90 },
    ],
  },
  {
    id: "gp-gpsaf",
    name: "GP GPSAF-1.0",
    body: "Guardian Posse / Kojie.Works",
    status: "active",
    score: 98,
    metric: "6-pillar Sovereign Assurance — up from 97%",
    scope: "Receipt Chain Integrity · Cryptographic Governance · Continuous Monitoring · Organisational Controls · Evidence Completeness · Formal Proof Coverage",
    gpChain: "VeriGate+CRTA chain · ML-KEM-768+ML-DSA-65+HMAC-SHA-384 · SpiderClaw+ZeroClaw+MEFR-CR · MELODY+16 policies · 109/110 CMMC practices · Isabelle/HOL+Z3 SMT",
    href: "/cmmc",
    color: "lime",
    note: "GP Sovereign Assurance Framework (GPSAF-1.0). Receipt Chain Integrity at 100% — unchanged; the gold standard. Cryptographic Governance at 100% — unchanged. Continuous Monitoring at 98% — MEFR-CR (GP-#890) seals the feedback receipt confirming monitoring is active; 3.3.4 audit-failure alerting now fully met; SpiderClaw + ZeroClaw + MEFR-CR = the complete chain-sealed monitoring triad. Org Controls at 97% — 16-policy library + MELODY + GCATO-1.0 governance receipts = the most comprehensive organisational control stack in the platform. Evidence Completeness at 98% — 109 of 110 CMMC practices addressed; remaining gap (3.13.11 FIPS module) honestly noted. Formal Proofs at 97% — Isabelle/HOL 6 sorry-free theories + Z3 SMT 7/7 + 6/6 bundle; proofs:check passes in CI on every commit.",
    breakdown: [
      { fn: "Chain Integrity", score: 100 },
      { fn: "Crypto Gov",      score: 100 },
      { fn: "Monitoring",      score: 98  },
      { fn: "Org Controls",    score: 97  },
      { fn: "Evidence",        score: 98  },
      { fn: "Formal Proofs",   score: 97  },
    ],
  },
  {
    id: "nist-sp80082",
    name: "NIST SP 800-82 Rev 3",
    body: "NIST",
    status: "in_progress",
    score: 82,
    metric: "ICS/OT security posture — CMMC L2 (97%) + IEC 62443 (94%) as technical bedrock",
    scope: "Industrial Control Systems · OT / RTOS / SCADA · AtomBeam PCM scope · Safety-system boundary",
    gpChain: "GP-RTOS harness · PCM zone model · IEC 62443 SL2+ (94%) · GP-POL-011 OT/ICS · SpiderClaw SCWV-CR · VeriGate evidence chain · GCATO-1.0",
    href: "/ot-compliance-l2",
    color: "pink",
    note: "NIST SP 800-82 Rev 3 shares a control family with NIST SP 800-53, making CMMC L2 (97%) + IEC 62443 SL2+ (94%) the direct technical bedrock. Section 5 (ICS architectures): GP-RTOS harness + PCM control-zone model provide the documented reference architecture with safety/security domain separation per §5.4; AtomBeam PCM codec-boundary = §5.3 segmentation. Section 6 (applying SP 800-53 to ICS): CMMC L2 14-domain scores track 1:1 to SP 800-82 recommended controls — high-overlap domains: AU 100%, IR 100%, AT 100%, IA 97%, CM 97%. Section 7 (applying the RMF): GCATO-1.0 provides continuous RMF execution; Compliance Hub = live Risk Executive function dashboard per §7.2 (risk monitoring). Honest ceiling: site-specific ICS security plan, SCADA penetration testing, and physical-layer control assessment require physical infrastructure.",
    breakdown: [
      { fn: "ICS Arch (S5)", score: 88 },
      { fn: "Controls (S6)", score: 86 },
      { fn: "RMF (S7)",      score: 76 },
    ],
  },
  {
    id: "gp-gcato",
    name: "GP GCATO-1.0",
    body: "Guardian Posse / Kojie.Works",
    status: "active",
    score: 95,
    metric: "5-pillar Continuous ATO — GP proprietary standard",
    scope: "Pipeline-embedded controls · Chain-sealed artifacts · Auto-POAM · Live posture dashboard · Organisational governance",
    gpChain: "dep-audit+SAST+proofs:check (pipeline) · VeriGate+CRTA+HMAC (artifacts) · ZeroClaw POAM (remediation) · Compliance Hub 15 frameworks (dashboard) · MELODY FAM-MELO (governance)",
    href: "/continuous-ato",
    color: "green",
    note: "GP Continuous Authority to Operate Framework (GCATO-1.0) operationalises the C-ATO concept (GP-#617–#620) as a measurable proprietary standard. Pipeline-embedded controls at 97%: dep-audit + enclave-egress + SAST + proofs:check + proofs:smt execute on every commit — security is enforced before code reaches production, automatically evidenced. Chain-sealed artifacts at 98%: VeriGate hash gate + CRTA HMAC epoch receipts + HMAC-SHA-384 audit chain = every compliance artifact is tamper-evident and auditor-verifiable without trusting the submitter. Auto-POAM at 94%: ZeroClaw converts every SpiderClaw finding into a tracked POAM item with owner, SLA, and chain-sealed closure evidence — no manual POAM curation required. Live posture at 95%: Compliance Hub provides real-time self-assessed posture across 15 frameworks with chain-evidenced GP ancestry for every score; this is the Risk Executive function at MIL3. Governance at 94%: MELODY FAM-MELO (10 AI governance receipt families) = the only C-ATO framework with cryptographic epoch-receipt-sealed organisational controls.",
    breakdown: [
      { fn: "Pipeline Controls", score: 97 },
      { fn: "Chain Artifacts",   score: 98 },
      { fn: "Auto-POAM",         score: 94 },
      { fn: "Live Posture",      score: 95 },
      { fn: "Governance",        score: 94 },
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
  pink:    "bg-pink-500",
  green:   "bg-green-500",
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
  pink:    "border-pink-500/20",
  green:   "border-green-500/20",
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
  pink:    "text-pink-400",
  green:   "text-green-400",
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
  pink:    "hover:bg-pink-500/5",
  green:   "hover:bg-green-500/5",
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
            <span className="text-xs font-mono bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded">15 Frameworks</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-3">
            Compliance<br />
            <span className="text-primary">Posture Hub</span>
          </h1>
          <p className="text-lg text-foreground/70 max-w-3xl leading-relaxed mb-6">
            Multi-framework readiness dashboard — self-assessed posture across 15 certification frameworks from SOC 2 to CMMC to NIST AI RMF.{" "}
            <span className="text-violet-400 font-semibold">MELODY</span> seals organisational controls into cryptographic epoch receipts.{" "}
            <span className="text-primary font-semibold">SpiderClaw</span> auto-monitors technical controls continuously.
            Every gap feeds ZeroClaw's POAM pipeline automatically.
          </p>
          <div className="flex flex-wrap gap-4">
            {[
              { icon: <ShieldCheck className="w-4 h-4" />, label: `${activeCount} Active Framework`,          note: "Continuous readiness maintained" },
              { icon: <Activity className="w-4 h-4" />,    label: `${inProgressCount} Frameworks In Progress`, note: "Active improvement in flight" },
              { icon: <Zap className="w-4 h-4" />,         label: `${avgScore}% Avg Posture Score`,            note: "Across all 15 frameworks" },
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
