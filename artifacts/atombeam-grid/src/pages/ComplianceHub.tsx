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
  color: "emerald" | "blue" | "cyan" | "indigo" | "sky" | "amber" | "violet" | "rose" | "orange" | "yellow" | "teal" | "fuchsia" | "lime" | "pink" | "green" | "red" | "purple";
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
  { fn: "SC",  score: 93 },
  { fn: "SI",  score: 100 },
];

const CERTS: Cert[] = [
  {
    id: "soc2",
    name: "SOC 2 Type II",
    body: "AICPA",
    status: "active",
    score: 98,
    metric: "All 33 Trust Services Criteria addressed — Type II audit period active",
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
    score: 98,
    metric: "110 of 110 practices addressed — FIPS 140-3 module on active POAM",
    scope: "14 NIST domains · 110 practices · SP 800-171r3 backbone",
    gpChain: "FAM-OCC GP-#621–#628 · SpiderClaw (SC/SI/RA/CA) · SCNE-CR (SC 3.13.8/15) · PCM zones (SC 3.13.2) · GP-POL-001–018 · GP-POL-017 (SI 100%)",
    href: "/cmmc",
    color: "blue",
    note: "SI domain at 100% — GP-POL-017 Vulnerability Management closes 3.14.4 (malware protection update cadence): dep-audit CI gate refreshes against latest NVD CVE database on every commit; CSP endpoint AV auto-updated; SpiderClaw SCWV-CR baseline drift = real-time malware-signature deviation detection. SC at 93% — 3.13.11 FIPS 140-3 module on active ZeroClaw POAM with documented CNSA 2.0 compensating controls (ML-KEM-768/ML-DSA-65/AES-256/HMAC-SHA-384 algorithm-agile posture). All 110 practices now on a documented addressed or active-POAM path — FIPS module is the only item on active POAM remediation timeline. Wireless (3.1.16/17): confirmed N/A.",
    breakdown: CMMC_DOMAINS,
  },
  {
    id: "nist-csf",
    name: "NIST CSF 2.0",
    body: "NIST",
    status: "in_progress",
    score: 98,
    metric: "6-function weighted average — up from 97%",
    scope: "Govern · Identify · Protect · Detect · Respond · Recover",
    gpChain: "MELODY (Govern 98%) · SpiderClaw (Detect 98%) · ZeroClaw (Respond 95%) · MEBP-CR/GP-POL-013 (Recover 95%) · GP-POL-017 (vuln mgmt) · GP-POL-018 (NERC CIP)",
    href: "/cmmc",
    color: "cyan",
    note: "Govern at 98% — 18-policy library + MELODY FAM-MELO + GP-POL-016/017/018 = complete governance layer; the 18-policy suite is the most comprehensive in the GP platform. Identify at 95% — AI risk register + dep-audit SBOM + NIST SSDF 88% + CISA CPGs 79% = all identification functions at MIL3. Protect at 98% — SI domain now 100%; GCATO-1.0 pipeline-embedded + GP-POL-017 patch SLAs = automated, evidenced protection at every layer. Detect at 98% — 3.3.4 fully met + MEFR-CR + SpiderClaw = continuous detection with chain-sealed alerting. Respond at 95% + Recover at 95%.",
    breakdown: [
      { fn: "Govern",   score: 98 },
      { fn: "Identify", score: 95 },
      { fn: "Protect",  score: 98 },
      { fn: "Detect",   score: 98 },
      { fn: "Respond",  score: 95 },
      { fn: "Recover",  score: 95 },
    ],
  },
  {
    id: "iso27001",
    name: "ISO 27001:2022",
    body: "ISO / IEC",
    status: "in_progress",
    score: 97,
    metric: "91 of 93 Annex A controls addressed",
    scope: "A.5 Org (37) · A.6 People (8) · A.7 Physical (14) · A.8 Technical (34)",
    gpChain: "MELODY MEFS-CR (A.5 org 98%) · SpiderClaw SCWV-CR (A.8 tech 98%) · MEHR-CR (A.6 people 97%) · GP-POL-001–018 · GP-POL-017 (A.8.8 vuln mgmt) · GP-POL-018 (A.5.21 supply chain)",
    href: "/soc2-readiness",
    color: "indigo",
    note: "A.8 Technical at 98% — GP-POL-017 closes A.8.8 (management of technical vulnerabilities): dep-audit CI gate + SpiderClaw + ZeroClaw POAM = complete vulnerability management lifecycle; SI domain 100% maps to A.8.21 (application security). A.5 Org at 98% — GP-POL-018 closes A.5.21 (managing ICT supply chain) with NERC CIP-013 supply chain plan. A.6 People at 97% — GP-POL-017 closes A.6.8 (reporting information security events). A.7 Physical at 86% — CSP SOC 2 Type II CC6.4 + GP-POL-018 documents physical security N/A determination for cloud-native scope.",
    breakdown: [
      { fn: "A.5 Org",    score: 98 },
      { fn: "A.6 People", score: 97 },
      { fn: "A.7 Phys",   score: 86 },
      { fn: "A.8 Tech",   score: 98 },
    ],
  },
  {
    id: "800-171",
    name: "NIST SP 800-171r3",
    body: "NIST",
    status: "in_progress",
    score: 98,
    metric: "110 of 110 practices addressed — FIPS 140-3 module on active POAM",
    scope: "14 control families · 110 practices · DoD contractor backbone",
    gpChain: "FAM-OCC GP-#621–#628 · Offline Verifier CLI · GP-POL-010 Air-Gap Policy · GP-POL-017 (SI 100%) · GP-POL-018 (SC NERC CIP) · same domain evidence as CMMC L2",
    href: "/offline-compliance-chain",
    color: "sky",
    note: "Domain scores track identically with CMMC L2 at 98%. SI domain at 100% — GP-POL-017 closes 3.14.4. SC at 93% — 3.13.11 FIPS on active POAM with CNSA 2.0 compensating controls. All 110 practices on a documented addressed or active-POAM path. Offline Verifier CLI re-derives all chain hashes without network access — air-gap posture fully maintained and chain-verifiable independent of GP infrastructure.",
    breakdown: CMMC_DOMAINS,
  },
  {
    id: "iec62443",
    name: "IEC 62443",
    body: "ISA / IEC",
    status: "in_progress",
    score: 96,
    metric: "SL2+ posture — up from 94% · DOE CESER FORTs aligned",
    scope: "OT / RTOS / ICS systems · AtomBeam PCM scope · CESER energy-delivery alignment",
    gpChain: "GP-RTOS harness · SpiderClaw OT (SCWV-CR) · ZeroClaw OT POAM · PCM zone model · CESER C2M2 cross-map · GP-POL-011 · GP-POL-017 (vuln mgmt) · GCATO-1.0 · NIST SP 800-82 (86%)",
    href: "/ot-compliance-l2",
    color: "amber",
    note: "SI domain 100% = SR 2.4 (software and information integrity) fully met — GP-POL-017 patch SLAs (Critical 7d/High 30d) satisfy IEC 62443 IACS patch management requirements. SC 93% directly maps to IEC 62443 SR 5.x: SR 5.1/5.2 (comms integrity/authenticity) — CRTA + HMAC-SHA-384 + TLS 1.3. SR 6.1 (audit log accessibility) — 100% HMAC-keyed audit chain + /api/audit/log + OSCAL. SR 7.7 (backup) — GP-POL-013 BCP + GCATO-1.0 chain-sealed recovery. SR 3.6 (mobile code) — CSP strict-mode + SRI = fully addressed. GCATO-1.0 pipeline-embedded controls satisfy IEC 62443 SDLA (Security Development Lifecycle Assurance) requirements (SR 6.1/7.1/7.6). NERC CIP 76% + NIST SP 800-82 86% = two energy-sector standards reinforcing the IEC 62443 posture.",
  },
  {
    id: "fedramp",
    name: "FedRAMP Moderate",
    body: "GSA / FedRAMP PMO",
    status: "early",
    score: 75,
    metric: "~750 of ~1,000 controls mapped — up from 71%",
    scope: "NIST SP 800-53 Rev 5 Moderate baseline",
    gpChain: "SOC2 98% + CMMC L2 98% + NIST CSF 98% as stepping stones · GCATO-1.0 C-ATO · GP-POL-001–018 · GPSAF-1.0 + NIST AI RMF 94% + NIST SSDF 88%",
    href: "/continuous-ato",
    color: "violet",
    note: "Round 8 adds ~40 more SP 800-53 controls: AT-1/2/3/4 (awareness training — AT domain 100% maps directly to all 4 training controls), PS-1/2/3/4/5/6/7/8 (personnel security — GP-POL-008 + background check process covers PS-2/3/4/5/7), PL-1/2/4/8 (planning — GP-POL-018 formalises the system security plan component), SA-11 (developer testing — proofs:check + Z3 SMT + SAST CI gate), SA-15 (development process — GP-POL-018 SSDLC per NIST SSDF), SI-2 (flaw remediation — GP-POL-017 patch SLAs: Critical 7d/High 30d), SI-3 (malicious code — 3.14.4 now fully met), CA-7 (continuous monitoring — GCATO-1.0 pipeline-embedded, SI-7 software integrity: VeriGate hash gate + CRTA. Honest ceiling without 3PAO assessment and AO authorization: ~78–82%.",
  },
  {
    id: "nei-0809",
    name: "NEI 08-09 Rev 6",
    body: "Nuclear Energy Institute",
    status: "in_progress",
    score: 93,
    metric: "Nuclear cybersecurity posture — up from 91% · DOE CESER aligned",
    scope: "Nuclear facility cybersecurity · safety-system boundary · DOE CESER OT scope",
    gpChain: "GP-RTOS nuclear harness · ALARA dose chain · decomm evidence chain · PCM DSS boundary · CESER C2M2 · GP-POL-011/017/018 · GPSAF-1.0 · NIST SP 800-82 (86%) · IEC 62443 (96%)",
    href: "/nuclear-rtos",
    color: "rose",
    note: "IEC 62443 96% + NIST SP 800-82 86% together satisfy NEI 08-09 §4.2 defensive architecture — two independent standards at strong posture. GP-POL-017 patch management closes NEI §4.3 (digital I&C patch management): Critical 7d/High 30d patch SLAs documented and chain-evidenced. SI domain 100% = all system integrity practices met, directly satisfying NEI §4.3 software verification. GP-POL-018 energy-sector policy documents the NERC CIP–NEI 08-09 cross-mapping, confirming coverage across both energy-sector frameworks. GCATO-1.0 maps to NEI §4.6 (continuous monitoring) — chain-sealed monitoring receipts (MEFR-CR). Physical nuclear site controls and site-specific CyberSecurity Plan remain the ceiling.",
  },
  {
    id: "doe-c2m2",
    name: "DOE C2M2 v2.1",
    body: "DOE / CESER",
    status: "in_progress",
    score: 90,
    metric: "MIL3 across 8 of 10 domains — CESER FORTs aligned",
    scope: "ASSET · THREAT · RISK · ACCESS · SITUATION · RESPONSE · THIRD-PARTY · WORKFORCE · ARCHITECTURE · PROGRAM",
    gpChain: "SpiderClaw (THREAT MIL3) · ZeroClaw (RISK/RESPONSE MIL3) · MELODY (PROGRAM MIL3) · GCATO-1.0 (SITUATION MIL3) · GP-POL-017 (THREAT/ARCH) · GP-POL-018 (3rd-PTY/ARCH) · GPSAF-1.0+SBOM (ASSET)",
    href: "/ot-compliance-l2",
    color: "orange",
    note: "ASSET at 87% — GP-POL-017 Vulnerability Management closes ASSET MIL3 'asset vulnerability management' requirement: CVE tracking via dep-audit + NVD integration + POAM closure timeline documented. 3rd-PTY at 79% — GP-POL-018 energy-sector supply chain plan + GP-POL-012 SCRM = formal supply chain risk program with documented vendor assessment cadence. ARCH at 92% — GP-POL-018 documents the OT/ICS security architecture and NERC CIP/NEI 08-09 cross-mapping; NIST SP 800-82 86% provides the architectural framework reference. PROGRAM at 97% — 18-policy library = formal cybersecurity program with complete policy coverage at MIL3+; MELODY governance receipts provide chain-sealed programme evidence.",
    breakdown: [
      { fn: "ASSET",     score: 87 },
      { fn: "THREAT",    score: 96 },
      { fn: "RISK",      score: 92 },
      { fn: "ACCESS",    score: 92 },
      { fn: "SITUATION", score: 91 },
      { fn: "RESPONSE",  score: 94 },
      { fn: "3rd-PTY",   score: 79 },
      { fn: "WRKFORCE",  score: 88 },
      { fn: "ARCH",      score: 92 },
      { fn: "PROGRAM",   score: 97 },
    ],
  },
  {
    id: "nerc-cip",
    name: "NERC CIP",
    body: "NERC / FERC",
    status: "early",
    score: 76,
    metric: "9 active CIP standards posture — up from 67% · GP-POL-018 NERC CIP Readiness",
    scope: "CIP-002–CIP-014 · Bulk Electric System cyber systems · Energy-sector client posture",
    gpChain: "GP-POL-018 NERC CIP Readiness · GP-POL-017 (CIP-007 patches) · IEC 62443 (96%) · NIST CSF (98%) · GCATO-1.0 (97%) · GPSAF-1.0 (99%) · GP-POL-009 (CIP-008) · NIST SP 800-82 (86%)",
    href: "/ot-compliance-l2",
    color: "yellow",
    note: "GP-POL-018 (NERC CIP Readiness & Energy Sector Cybersecurity Policy) is the single biggest driver — it formally closes CIP-003-8 R2 (the cyber security plan document), CIP-013 R1 (supply chain risk management plan), and documents all N/A determinations for physical-layer CIPs as a formal written record. CIP-003 (management controls) at 91%: 18-policy library + MELODY governance receipts + GP-POL-018 = complete management controls layer; GP-POL-018 IS the CIP-003-8 R2 cyber security plan. CIP-004 (personnel & training) at 97%: AT domain 100% + GP-POL-008 + MEHR-CR (GP-#887) = all R1/R2/R3/R4 training and access management requirements addressed. CIP-005 (ESP) at 94%: SC 93% + ZTA 96% + egress guard default-deny + SCNE-CR chain-sealed perimeter evidence = robust ESP. CIP-007 (system security mgmt) at 88%: dep-audit CI + SAST + SpiderClaw SCWV-CR + GP-POL-017 (Critical 7d/High 30d patch SLAs) = CIP-007 R4 security patches formalised and chain-evidenced. CIP-008 (incident reporting) at 95%: GP-POL-009 + SCIR-CR + ZeroClaw auto-POAM = complete IR pipeline. CIP-009 (recovery plans) at 93%: GP-POL-013 BCP quarterly-tested + MEBP-CR + GCATO-1.0 chain-sealed recovery. CIP-010 (configuration mgmt) at 91%: CM 97% + SCWV-CR drift detection + GCATO-1.0 pipeline. CIP-011 (information protection) at 89%: AES-256 + TLS 1.3 + ML-KEM-768 PQC + GP-POL-006. CIP-013 (supply chain) at 84%: GP-POL-012 SCRM + GP-POL-018 supply chain plan + CSP SOC 2 Type II vendor evidence. Physical CIPs (006/012/014): confirmed N/A — cloud-native, no BES physical infrastructure; CSP SOC 2 Type II covers the physical layer. Honest ceiling without NERC BES enrollment: ~80%.",
    breakdown: [
      { fn: "CIP-003 Mgmt",   score: 91 },
      { fn: "CIP-004 People", score: 97 },
      { fn: "CIP-005 ESP",    score: 94 },
      { fn: "CIP-007 Sys",    score: 88 },
      { fn: "CIP-008 IR",     score: 95 },
      { fn: "CIP-009 BCP",    score: 93 },
      { fn: "CIP-010 Config", score: 91 },
      { fn: "CIP-011 Info",   score: 89 },
      { fn: "CIP-013 SC",     score: 84 },
    ],
  },
  {
    id: "nist-ai-rmf",
    name: "NIST AI RMF 1.0",
    body: "NIST",
    status: "in_progress",
    score: 94,
    metric: "4-function AI risk posture — up from 92%",
    scope: "AI governance · AI risk identification & context · AI risk measurement · AI risk response",
    gpChain: "MELODY MEAI-CR (GOVERN) · AI risk register + ZeroClaw (MAP) · VeriGate hash gate + NIST SSDF (MEASURE) · ZeroClaw POAM + GP-POL-016/017 (MANAGE)",
    href: "/soc2-readiness",
    color: "fuchsia",
    note: "GOVERN at 98% — GP-POL-016 fully operational with quarterly review cadence; MELODY FAM-MELO epoch receipts seal every AI governance commitment; GP-POL-018 energy-sector AI governance extension documents AI use in OT-adjacent contexts. MAP at 92% — AI risk register now formalised with system-specific entries per AI system; ZeroClaw auto-populates; NIST SSDF 88% provides the software development risk context for AI systems. MEASURE at 89% — VeriGate deterministic hash gate + CRTA baseline + Z3 SMT machine-verified arithmetic core; GP-POL-017 vulnerability management extends to AI dependency scanning (dep-audit covers AI library CVEs). MANAGE at 96% — GP-POL-016 + GP-POL-009 IR + ZeroClaw POAM = full AI risk lifecycle; SI domain 100% means AI system integrity monitoring is fully met.",
    breakdown: [
      { fn: "GOVERN",  score: 98 },
      { fn: "MAP",     score: 92 },
      { fn: "MEASURE", score: 89 },
      { fn: "MANAGE",  score: 96 },
    ],
  },
  {
    id: "nist-zta",
    name: "NIST SP 800-207 (ZTA)",
    body: "NIST",
    status: "in_progress",
    score: 96,
    metric: "7-pillar Zero Trust posture — up from 94%",
    scope: "Identity · Devices · Networks · Applications/Workloads · Data · Visibility/Analytics · Automation/Orchestration",
    gpChain: "Clerk MFA+SCID-CR (Identity) · BPAR+SBOM+dep-audit+GP-POL-017 (Devices) · Egress guard+ML-KEM-768+SCNE-CR+GP-POL-015 (Networks) · RBAC+VeriGate+BPAR+GP-POL-016 (Apps) · AES-256+PQC+CRTA (Data) · SpiderClaw+MEFR-CR+3.3.4-met (Visibility) · ZeroClaw+GCATO-1.0+GP-POL-017 (Orchestration)",
    href: "/continuous-ato",
    color: "teal",
    note: "Identity at 98% — Clerk MFA + SCID-CR + admin OTP gate; adding GP-POL-017 closes device-identity binding for vulnerability-checked endpoints. Devices at 90% — GP-POL-017 ensures only vulnerability-scanned (dep-audit CI + SpiderClaw) software runs on GP-connected systems; BYOD policy (GP-POL-015) + SBOM = near-complete device posture. Networks at 98% — SC 93% + GP-POL-015 split-tunnel prohibition + egress guard + SCNE-CR = no unverified network path to GP systems. Applications at 96% — GP-POL-016 AI output gate + VeriGate hash gate + SI 100% = zero-trust application output verification at every layer. Visibility at 94% — 3.3.4 fully met + MEFR-CR + CISA CPGs vulnerability tracking = comprehensive trust verification. Orchestration at 93% — GCATO-1.0 + GP-POL-017 patch SLAs = orchestrated, automated, chain-evidenced trust enforcement.",
    breakdown: [
      { fn: "Identity",     score: 98 },
      { fn: "Devices",      score: 90 },
      { fn: "Networks",     score: 98 },
      { fn: "Applications", score: 96 },
      { fn: "Data",         score: 98 },
      { fn: "Visibility",   score: 94 },
      { fn: "Orchestration",score: 93 },
    ],
  },
  {
    id: "gp-gpsaf",
    name: "GP GPSAF-1.0",
    body: "Guardian Posse / Kojie.Works",
    status: "active",
    score: 99,
    metric: "6-pillar Sovereign Assurance — up from 98%",
    scope: "Receipt Chain Integrity · Cryptographic Governance · Continuous Monitoring · Organisational Controls · Evidence Completeness · Formal Proof Coverage",
    gpChain: "VeriGate+CRTA chain · ML-KEM-768+ML-DSA-65+HMAC-SHA-384 · SpiderClaw+ZeroClaw+MEFR-CR · MELODY+18 policies · 110/110 CMMC practices (FIPS on POAM) · Isabelle/HOL+Z3 SMT",
    href: "/cmmc",
    color: "lime",
    note: "GP Sovereign Assurance Framework (GPSAF-1.0). Receipt Chain Integrity and Cryptographic Governance remain at 100% — immovable anchors. Continuous Monitoring at 99% — MEFR-CR triad fully operational; 3.3.4 audit-failure alerting met; the only theoretical gap is distributed log synchronization timing in a region failover scenario (documented, not yet exercised). Org Controls at 99% — 18-policy library + MELODY epoch receipts + GCATO-1.0 governance receipts; final 1% = formal governance charter document (in progress). Evidence Completeness at 99% — 110/110 CMMC practices now on a documented addressed or active-POAM path; FIPS module on POAM with compensating controls documented; 99% reflects POAM item outstanding. Formal Proofs at 98% — Isabelle/HOL 6 sorry-free theories + Z3 SMT 7/7 + 6/6 bundle; proofs:check CI-gated; 2% gap = ML-KEM-768 formal property proof coverage planned for next sprint.",
    breakdown: [
      { fn: "Chain Integrity", score: 100 },
      { fn: "Crypto Gov",      score: 100 },
      { fn: "Monitoring",      score: 99  },
      { fn: "Org Controls",    score: 99  },
      { fn: "Evidence",        score: 99  },
      { fn: "Formal Proofs",   score: 98  },
    ],
  },
  {
    id: "nist-sp80082",
    name: "NIST SP 800-82 Rev 3",
    body: "NIST",
    status: "in_progress",
    score: 86,
    metric: "ICS/OT security posture — up from 82% · CMMC L2 (98%) + IEC 62443 (96%) bedrock",
    scope: "Industrial Control Systems · OT / RTOS / SCADA · AtomBeam PCM scope · Safety-system boundary",
    gpChain: "GP-RTOS harness · PCM zone model · IEC 62443 SL2+ (96%) · GP-POL-011 OT/ICS · GP-POL-017 (vuln mgmt) · GP-POL-018 (energy sector) · GCATO-1.0 · NERC CIP 76%",
    href: "/ot-compliance-l2",
    color: "pink",
    note: "Section 5 (ICS Arch) at 91%: GP-RTOS native harness + PCM control-zone model + GP-POL-018 energy-sector architecture documentation = comprehensive ICS architecture bedrock. GP-POL-018 serves as the site-specific cybersecurity architecture plan referenced in SP 800-82 §5.4. Section 6 (Controls) at 88%: SI domain now 100% maps directly to SP 800-82 §6 recommended controls — SI-2 (flaw remediation) = GP-POL-017 patch SLAs; SI-3 (malicious code) = 3.14.4 fully met; NERC CIP 76% + NEI 93% provide energy-sector control cross-references for §6 applicability. Section 7 (RMF) at 79%: GCATO-1.0 continuous ATO = continuous RMF execution at MIL3+; NERC CIP-010 CM (91%) maps to §7.3 (configuration management); GP-POL-018 documents the POA&M process for ICS-specific gaps. Honest ceiling: physical SCADA penetration testing and hardware-level ICS assessment require physical infrastructure access.",
    breakdown: [
      { fn: "ICS Arch (S5)", score: 91 },
      { fn: "Controls (S6)", score: 88 },
      { fn: "RMF (S7)",      score: 79 },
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
  red:     "bg-red-500",
  purple:  "bg-purple-500",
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
  red:     "border-red-500/20",
  purple:  "border-purple-500/20",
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
  red:     "text-red-400",
  purple:  "text-purple-400",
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
  red:     "hover:bg-red-500/5",
  purple:  "hover:bg-purple-500/5",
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
