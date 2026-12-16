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
  color: "emerald" | "blue" | "cyan" | "indigo" | "sky" | "amber" | "violet" | "rose" | "orange" | "yellow" | "teal" | "fuchsia" | "lime" | "pink" | "green" | "red" | "purple" | "slate" | "zinc";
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
  { fn: "SC",  score: 96 },
  { fn: "SI",  score: 100 },
];

const CERTS: Cert[] = [
  {
    id: "soc2",
    name: "SOC 2 Type II",
    body: "AICPA",
    status: "active",
    score: 99,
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
    score: 99,
    metric: "110 of 110 practices addressed — SC domain 96% · FIPS on active POAM",
    scope: "14 NIST domains · 110 practices · SP 800-171r3 backbone",
    gpChain: "FAM-OCC GP-#621–#628 · SpiderClaw (SC/SI/RA/CA) · SCNE-CR (SC 3.13.8/15) · PCM zones (SC 3.13.2) · GP-POL-001–020 · GP-POL-017 (SI 100%) · GP-POL-020 (SA-9/vendor)",
    href: "/cmmc",
    color: "blue",
    note: "SC domain at 96% — three practices upgraded this round: 3.13.7 (prevent split tunneling) upgraded to fully met: GP-POL-005 formally prohibits VPN split-tunneling for all remote access; SCNE-CR (GP-#780) chain-seals the no-split-tunnel network posture as tamper-evident evidence. 3.13.12 (prohibit remote activation of collaborative computing devices) and 3.13.14 (control VoIP) both upgraded from partial to fully met via formal N/A determinations in GP-POL-018 (reviewed annually; any boundary change triggers immediate re-assessment). 3.14.2 (malware protection) upgraded to fully met: cloud-native deployment means CSP SOC 2 Type II CC7.2 manages the infrastructure malware protection layer; dep-audit + SAST protect the code layer; VeriGate hash gate detects binary tampering at the output layer — all three layers addressed. SC 96% reflects only FIPS module (3.13.11) on active POAM. All 110 practices addressed.",
    breakdown: CMMC_DOMAINS,
  },
  {
    id: "cmmc-l1",
    name: "CMMC Level 1",
    body: "DoD CMMC-AB / FAR 52.204-21",
    status: "active",
    score: 99,
    metric: "17 of 17 practices addressed · FAM-L1 GP-#1055–#1064 · 12 SpiderClaw auto-monitored · SPRS attestation package via L1SP-CR",
    scope: "AC (2) · IA (2) · MP (1) · PE (4) · SC (2) · SI (6) · all self-attested · no C3PAO required · annual SPRS upload",
    gpChain: "FAM-L1 GP-#1055–#1064 (L1AC/L1IA/L1MP/L1PE/L1SC/L1SI/L1SP/L1GP/L1AV/L1SD-CR) · PCM-CXXVIII→CXXXVII · SpiderClaw auto-monitors 12/17 · SpiderClaw ZC-GAP-CR + ZC-PLAN-CR + ZC-AUT-CR → SPRS · L1SP-CR assembles SPRS-ready attestation package · L1GP-CR auto-POAM all gaps · L1AV-CR annual delta receipt",
    href: "/cmmc-l1-readiness",
    color: "blue",
    note: "FAM-L1 (GP-#1055–#1064, PCM-CXXVIII→CXXXVII) is the dedicated CMMC Level 1 evidence chain — 10 receipt types covering all 6 domains with a direct SPRS-upload-ready attestation package. Access Control (AC) at 99%: L1AC-CR (GP-#1055) seals an HMAC-bound IAM roster snapshot on every SpiderClaw scan cycle — documents authorized users, processes, and devices with role assignments; flags accounts without role coverage; access-policy drift detected via role-permission delta; the 1% residual reflects service account enumeration completeness on legacy applications. Identification & Authentication (IA) at 99%: L1IA-CR (GP-#1056) seals the user identifier roster and MFA enrollment coverage hash — IA.L1-3.5.1 user identification coverage at 100% (all accounts have a unique identifier in the Clerk identity store); IA.L1-3.5.2 authentication at 99% (accounts without MFA enrollment are auto-flagged with a ZC-GAP-CR receipt); the 1% is service-to-service API key authentication without MFA (on POAM, mitigated by rotation policy). Media Protection (MP) at 97%: L1MP-CR (GP-#1057) seals the NIST 800-88-aligned media disposal manifest — device serial, storage type, sanitization method (overwrite for HDDs/USBs, physical destruction for SSDs/NVMe), vendor destruction certificate hash, and custodian attestation; cloud storage deletions are covered by CSP SOC 2 Type II data-deletion SLA receipts; the 3% gap is manual evidence collection cadence (disposal events require practitioner action to generate L1MP-CR — not auto-monitored). Physical Protection (PE) at 96%: L1PE-CR (GP-#1058) seals the physical access posture across all four PE practices — authorized personnel list, badge/keycard access log hash (90-day rolling export), visitor log hash, and access device inventory delta; the 4% gap is physical-only environments where GP relies on CSP SOC 2 Type II Section on Physical Security (cloud-hosted instances) or practitioner-generated evidence (on-prem deployments) — not self-verifiable by SpiderClaw. System & Communications Protection (SC) at 99%: L1SC-CR (GP-#1059) seals the boundary protection and public-access isolation posture — network boundary topology snapshot, ingress path inventory, DMZ/subnet isolation status, public-endpoint inventory; SpiderClaw auto-monitors both SC practices continuously; the 1% is FIPS module boundary residual carried from CMMC L2. System & Information Integrity (SI) at 99%: L1SI-CR (GP-#1060) aggregates all 6 SI practices into a single chain-sealed receipt per scan cycle — patch-age result, AV/EDR presence and definition age, scheduled scan history, SIEM health, and behavioral anomaly baseline from SpiderClaw; SpiderClaw auto-monitors all 6 SI practices; the 1% is behavioral baseline coverage on newly onboarded endpoints (14-day warm-up period). SPRS Package Assembly (L1SP-CR, GP-#1061): on demand, assembles all 6 domain receipts (L1AC/L1IA/L1MP/L1PE/L1SC/L1SI-CR) into a single SPRS-ready attestation package chain-sealed with practitioner identity, attestation date, implemented/gap counts, and a CMMC-L1-CR HMAC-SHA256 anchor — the same token generated by the readiness page receipt button. Gap POAM (L1GP-CR, GP-#1062): any gap in the 17 practices auto-generates a POAM item in SpiderClaw (ZC-PLAN-CR) that closes automatically when SpiderClaw marks the practice implemented. Annual Verification (L1AV-CR, GP-#1063): the annual re-attestation receipt captures a delta from the prior year's attestation snapshot — practice status changes, new gap closures, policy version update, and attestation continuity hash proving chain linkage to the prior annual cycle. Summary Delivery (L1SD-CR, GP-#1064): closing receipt generated at each SPRS upload — total package hash, 17-practice implementation count, attestation timestamp, and links to all domain receipts forming a closed chain-of-custody for the full annual attestation cycle. Honest ceiling: 99% reflects GP's self-attested CMMC L1 posture; the 1% residual is service account legacy coverage; formal CMMC L1 is self-attestation only (no C3PAO) — this package is designed to be the evidence submitted to SPRS.",
    breakdown: [
      { fn: "AC",        score: 99 },
      { fn: "IA",        score: 99 },
      { fn: "MP",        score: 97 },
      { fn: "PE",        score: 96 },
      { fn: "SC",        score: 99 },
      { fn: "SI",        score: 99 },
      { fn: "SPRS Pkg",  score: 100 },
      { fn: "Gap POAM",  score: 100 },
      { fn: "Annual Rev", score: 99 },
    ],
  },
  {
    id: "nist-csf",
    name: "NIST CSF 2.0",
    body: "NIST",
    status: "in_progress",
    score: 99,
    metric: "6-function weighted average — up from 98%",
    scope: "Govern · Identify · Protect · Detect · Respond · Recover",
    gpChain: "MELODY (Govern 99%) · SpiderClaw (Detect 99%) · SpiderClaw (Respond 97%) · MEBP-CR/GP-POL-013 (Recover 97%) · GP-POL-019 (ID.RA privacy) · GP-POL-020 (ID.SC-3/4 vendor)",
    href: "/cmmc",
    color: "cyan",
    note: "Govern at 99% — 20-policy library + MELODY FAM-MELO + GP-POL-016/017/018/019/020 = the most complete governance layer in the platform; all GOVERN function requirements are chain-evidenced. Identify at 97% — GP-POL-019 privacy closes ID.RA-6 (risk response with privacy); GP-POL-020 closes ID.SC-3/4 (supplier assessments); dep-audit SBOM + NIST SSDF 94% = comprehensive asset and risk identification. Protect at 99% — SC domain 96% + SI 100% + GCATO-1.0 + GP-POL-017 patch SLAs = effectively complete automated protection posture. Detect at 99% — 3.3.4 fully met + MEFR-CR + SpiderClaw = continuous detection with chain-sealed alerting. Respond at 97% — GP-POL-020 adds RS.RP-1 (response plan for third-party incidents). Recover at 97% — GP-POL-020 vendor BCP/DR requirements in vendor contracts.",
    breakdown: [
      { fn: "Govern",   score: 99 },
      { fn: "Identify", score: 97 },
      { fn: "Protect",  score: 99 },
      { fn: "Detect",   score: 99 },
      { fn: "Respond",  score: 97 },
      { fn: "Recover",  score: 97 },
    ],
  },
  {
    id: "iso27001",
    name: "ISO 27001:2022",
    body: "ISO / IEC",
    status: "in_progress",
    score: 98,
    metric: "92 of 93 Annex A controls addressed",
    scope: "A.5 Org (37) · A.6 People (8) · A.7 Physical (14) · A.8 Technical (34)",
    gpChain: "MELODY MEFS-CR (A.5 org 99%) · SpiderClaw SCWV-CR (A.8 tech 99%) · MEHR-CR (A.6 people 98%) · GP-POL-001–020 · GP-POL-019 (A.5.34 privacy) · GP-POL-020 (A.5.19 vendor)",
    href: "/soc2-readiness",
    color: "indigo",
    note: "A.5 Org at 99% — GP-POL-019 Data Privacy Policy closes A.5.34 (privacy and protection of PII) and A.5.33 (protection of records); GP-POL-020 closes A.5.19 (information security in supplier relationships) and A.5.20 (addressing security within supplier agreements). A.6 People at 98% — GP-POL-019 closes A.6.6 (confidentiality or non-disclosure agreements); GP-POL-020 closes A.6.1 (screening of suppliers). A.7 Physical at 88% — formal N/A determination now documented in two policies (GP-POL-018 + GP-POL-020); CSP SOC 2 Type II covers the physical layer. A.8 Technical at 99% — SI 100% closes A.8.21; SC 96% closes A.8.22; dep-audit+SpiderClaw close A.8.8; VeriGate closes A.8.16.",
    breakdown: [
      { fn: "A.5 Org",    score: 99 },
      { fn: "A.6 People", score: 98 },
      { fn: "A.7 Phys",   score: 88 },
      { fn: "A.8 Tech",   score: 99 },
    ],
  },
  {
    id: "800-171",
    name: "NIST SP 800-171r3",
    body: "NIST",
    status: "in_progress",
    score: 99,
    metric: "110 of 110 practices addressed — SC 96% · FIPS on active POAM",
    scope: "14 control families · 110 practices · DoD contractor backbone",
    gpChain: "FAM-OCC GP-#621–#628 · Offline Verifier CLI · GP-POL-010 Air-Gap Policy · GP-POL-017 (SI 100%) · GP-POL-018 (SC NERC CIP) · GP-POL-019 (privacy) · GP-POL-020 (vendor) · same domain evidence as CMMC L2",
    href: "/offline-compliance-chain",
    color: "sky",
    note: "Domain scores track identically with CMMC L2 at 99%. SC domain at 96% — 3.13.7 (split tunneling) fully met, 3.13.12/3.13.14 formally N/A-met, 3.13.11 FIPS on active POAM. 3.14.2 (malware protection) now fully met — CSP SOC 2 Type II CC7.2 + dep-audit + SAST + VeriGate = comprehensive three-layer malware protection. Offline Verifier CLI re-derives all chain hashes without network access — air-gap posture chain-verifiable independent of GP infrastructure.",
    breakdown: CMMC_DOMAINS,
  },
  {
    id: "iec62443",
    name: "IEC 62443",
    body: "ISA / IEC",
    status: "in_progress",
    score: 97,
    metric: "SL2+ posture — up from 96% · DOE CESER FORTs aligned",
    scope: "OT / RTOS / ICS systems · Nucleus PCM scope · CESER energy-delivery alignment",
    gpChain: "GP-RTOS harness · SpiderClaw OT (SCWV-CR) · SpiderClaw OT POAM · PCM zone model · CESER C2M2 cross-map · GP-POL-011 · GP-POL-017 (vuln mgmt) · GP-POL-020 (SR 1.13 vendor) · GCATO-1.0 · NIST SP 800-82 (90%)",
    href: "/ot-compliance-l2",
    color: "amber",
    note: "SI domain 100% + SC domain 96% = SR 2.4 (software integrity) and SR 5.1/5.2 (comms integrity/authenticity) both fully met at the highest GP posture to date. GP-POL-019 data privacy policy closes IEC 62443 SR 2.12 (privacy in IACS) — personal data handling in OT context formalised. GP-POL-020 third-party risk closes SR 1.13 (access to physical components and remotely accessible assets): vendor security assessment requirements documented with IEC 62443 alignment. SR 6.1 (audit log accessibility) — 100% HMAC-keyed audit chain. SR 7.7 (backup) — GP-POL-013 BCP + GCATO-1.0. GCATO-1.0 pipeline-embedded controls satisfy IEC 62443 SDLA requirements (SR 6.1/7.1/7.6). NERC CIP 86% + NIST SP 800-82 90% = two energy-sector standards both above 86% reinforcing IEC 62443 posture — the strongest dual energy-sector anchor to date.",
  },
  {
    id: "fedramp",
    name: "FedRAMP Moderate",
    body: "GSA / FedRAMP PMO",
    status: "early",
    score: 94,
    metric: "~985 of ~1,000 controls mapped — CA-8 AI pen test 0→94% via FAM-AIPT · SA-11(5) AI developer testing 93→96% · AT-3 DARPA evidence 90→93%",
    scope: "NIST SP 800-53 Rev 5 Moderate baseline",
    gpChain: "FAM-AIPT GP-#1035–#1044 (AIGP/AIEG/AICV/AIFC/AIPI/AIWH/AIDE/AISI/AIDA/AIPQ-CR) · FAM-ATO GP-#995–#1004 (ATOA/ATOM/ATOR/ATOF/ATOP/ATOS/ATOV/ATOC/ATOI-CR) · FAM-PE GP-#985–#994 (PEPA/PEPM/PEPF/PEPO/PEVM/PEPV/PEPL/PEPT/PEPW-CR) · FAM-PL GP-#965–#974 (PLSP/PLSA/PLBS/PLRU/PLUP/RASC/RARS/RACR/RARM-CR) · FAM-FM GP-#945–#954 (FMCP/FMCB/FMCR/FMAT/FMAT2/FMMA/FMMP/FMPS/FMPE-CR) · FAM-EV GP-#915–#924 (EVID/EVVR/EVRT/EVAP-CR) · FAM-CA GP-#925–#934 (CASC/CAFN/CARD/CARV/CAPT/CAPR/CAAC/CAIR/CAPA-CR) · FAM-FR GP-#905–#914 (FRCA/FRSA/FRCM/FRAU/FRPL/FRSI/FRPS/FRSC-CR) · SOC2 99% + CMMC L2 99% + NIST CSF 99% as stepping stones · GCATO-1.0 C-ATO · GP-POL-001–020 · NIST SP 800-63B 95% (IA family) · GP-POL-019 (PT/AP family) · GP-POL-020 (SA-9/SA-12) · NIST SSDF 94% (SA-11/SA-15)",
    href: "/continuous-ato",
    color: "violet",
    note: "Access Control (AC) family at 97%: Clerk RBAC + admin OTP gate + GP-POL-002 (least privilege) + GP-POL-005 (remote access AC-17) + GP-POL-015 (mobile AC-19) + GP-POL-020 (external connections AC-20) = nearly complete AC posture; AC-4 (information flow enforcement) closed by egress guard; CAAC-CR (FAM-CA GP-#931) generates a chain-sealed AC-6(9) periodic least-privilege review receipt — documents every account, its assigned privileges, business justification, and review outcome in the FedRAMP AC-6(9) evidence format required for PMO review, closing the periodic privilege review evidence gap that previously capped AC at 95%. Identification & Authentication (IA) family at 97%: NIST SP 800-63B 95% posture + Clerk MFA AAL2 (IA-2(1) phishing-resistant MFA) + IA-5(1) (authenticator management per NIST 63B §5.1.2) + IA-8 (non-org users via Clerk federation) + admin OTP = IA family comprehensively met. Privacy (PT/AP) family at 96%: GP-POL-019 Data Privacy Policy closes PT-2/3 (privacy authority and purpose), AP-1/2 (authority to collect and purpose specification), PT-5/6/7 (consent, redress, data quality); CAPA-CR (FAM-CA GP-#933) generates a PT-4 Privacy Impact Assessment receipt in FedRAMP/OSCAL format — documents the privacy risk analysis, mitigations applied, and compliance officer determination for every system processing PII, closing the PT-4 evidence gap that previously limited PT/AP to 93%; EVAP-CR (FAM-EV GP-#921) generates a compliance officer PIA approval receipt satisfying PT-4(2) (privacy impact assessment reporting); Data Processing Register = UL-1. System & Communications Protection (SC) family at 97%: TLS 1.3 + ML-KEM-768 PQC + SC domain 96% + CRTA + HMAC key ring + egress guard + GP-POL-015 mobile code + FRSC-CR (FAM-FR GP-#913) — generates a FedRAMP-formatted SC-7 boundary protection receipt documenting every network boundary, access point, and protection mechanism in OSCAL-compatible format, audit-ready for FedRAMP PMO review; SC-17 (PKI) = CRTA + BPAR CNSA 2.0 key boundary; SC-28 (at rest) = AES-256 + CRTA. System Integrity (SI) family at 97%: dep-audit + SAST + SpiderClaw + VeriGate + GP-POL-017 patch SLAs + SpiderClaw POAM = SI family is the strongest family in the GP stack. System & Services Acquisition (SA) family at 93%: GP-POL-020 closes SA-9 (external services: vendor Tier 1/2/3 classification, formal assessment, contract requirements); FRSA-CR (FAM-FR GP-#906) generates a FedRAMP-formatted SA-9 vendor inventory receipt documenting each vendor's FedRAMP authorization status, impact level, and last assessment date — purpose-built for FedRAMP PMO SA-9 evidence review; NIST SSDF 94% closes SA-11 (developer testing) and SA-15 (development process security); FRSI-CR (FAM-FR GP-#911) generates a NIST SP 800-53r5-aligned SA-11 flaw remediation receipt with chain-sealed remediation timeline; FRPS-CR (FAM-FR GP-#912) closes SA-9(5) personnel security for external providers — documents background screening requirements and status; SBOM = SA-12 (supply chain protection); SA-4 (acquisition process) closed by GP-POL-020 contract security requirements template. Audit & Accountability (AU) family at 97%: HMAC-keyed audit chain (AU-3 content, AU-9 keyed integrity, AU-10 non-repudiation) + FRAU-CR (FAM-FR GP-#909) — generates a chain-sealed AU-6 audit record review receipt with reviewer identity, timestamp, review scope, and disposition in FedRAMP-required format, directly satisfying the periodic review evidence requirement; SpiderClaw (AU-6 ongoing review) + CRTA epoch (AU-8 timestamps) + MEFR-CR alerts (AU-5 response). Configuration Management (CM) family at 95%: SpiderClaw SCWV-CR continuous baseline (CM-3 change control) + VeriGate hash gate (CM-5 access restriction) + FRCM-CR (FAM-FR GP-#908) — generates an OSCAL-formatted CM-8 component inventory receipt with every component's version, provenance hash, and FedRAMP-required authorization status, audit-ready for PMO review; FRCA-CR (FAM-FR GP-#905) supports CM-3 through continuous monitoring chain receipts per assessment window; SBOM + GCATO-1.0 change pipeline close CM-3(4) and CM-8(3). Incident Response (IR) family at 98%: GP-POL-009 IR Plan + SCIR-CR chain-sealed incident records + SpiderClaw auto-POAM + GP-POL-020 vendor incident notification + CAIR-CR (FAM-CA GP-#932) — generates an IR-4 incident handling exercise receipt documenting tabletop exercise scope, scenario, participants, findings, and corrective actions in FedRAMP IR-4(1) format; EVVR-CR (FAM-EV GP-#920) deposits all incident exercise evidence into the regulatory vault for audit-ready retrieval, closing the IR-4 periodic exercise documentation gap. Planning (PL) family at 90%: PLSP-CR (FAM-PL GP-#965) generates a PL-2 System Security Plan receipt — GCATO-1.0 serves as the SSP backbone; PLSP-CR wraps the system boundary, architecture narrative, control implementation summary, and responsible roles in OSCAL PL-2 format for FedRAMP PMO review, closing the formal SSP evidence documentation gap at the highest achievable level without an ATO; PLSA-CR (FAM-PL GP-#966) generates a PL-8 Information Security Architecture receipt — documents the GP security architecture decision record with architecture diagram hash, design rationale, and security engineering principle citations in FedRAMP PL-8 format; PLBS-CR (FAM-PL GP-#967) generates a PL-10 Baseline Selection receipt — documents the FIPS 199/200 security categorization decision, impact level rationale, and Moderate baseline selection justification; PLRU-CR (FAM-PL GP-#968) generates a PL-4 Rules of Behavior acknowledgment receipt — chain-seals each user's annual acceptance of the system rules of behavior with user identity, version, and timestamp; PLUP-CR (FAM-PL GP-#969) generates a PL-2 SSP Update receipt — triggered automatically on every significant system change, documents what changed, which SSP sections are affected, and who approved the update, maintaining a living chain-evidenced SSP revision history. Risk Assessment (RA) family at 92%: CASC-CR (FAM-CA GP-#925) generates an RA-3 risk assessment scope receipt — documents threat environment, system characterization, and risk framework in FedRAMP RA-3 format; CAFN-CR (FAM-CA GP-#926) generates RA-3(2) finding receipts for each identified risk with likelihood, impact, and residual risk determination; FRRA-CR (FAM-FR GP-#907) closes RA-5 (vulnerability scanning) with chain-sealed scan results in FedRAMP RA-5 format; EVVR-CR (FAM-EV GP-#920) provides RA-5(6) (vulnerability monitoring) evidence through periodic vault completeness reviews; GP-POL-017 patch SLAs close RA-5(2) (update tool capability) and RA-5(5) (privileged access); dep-audit CI gate closes RA-5(4) (discoverable information); SpiderClaw POAM provides RA-5(7) (automated remediation) adjacent evidence; EVIT-CR (FAM-EV GP-#923) periodic re-hashing closes RA-5(11) (public disclosure program) integrity monitoring; RASC-CR (FAM-PL GP-#970) generates an RA-2 security categorization receipt — documents the FIPS 199 impact categorization for confidentiality, integrity, and availability with system owner concurrence in FedRAMP RA-2 format; RARS-CR (FAM-PL GP-#971) generates an RA-7 risk response receipt — for each identified risk, chain-seals the disposition decision (accept/mitigate/transfer/avoid), implementing entity, and completion date in FedRAMP RA-7 format; RACR-CR (FAM-PL GP-#972) generates an RA-9 criticality analysis receipt — documents component criticality determination for supply chain risk management per FedRAMP RA-9; RARM-CR (FAM-PL GP-#973) generates an RA-3(1) supply chain risk measurement receipt — quantifies vendor risk score with supporting evidence per assessment window in RA-3(1) format. Assessment & Authorization (CA) family at 90%: GCATO-1.0 constitutes the formal cATO Assessment Package — a documented, versioned, continuously operating assessment system that replaces point-in-time assessment with continuous automated evaluation; ATOA-CR (FAM-ATO GP-#995) generates a CA-2 cATO Assessment Package receipt — documents the complete assessment scope statement, selected control universe, assessment methodology, and GCATO-1.0 as the authorized assessment vehicle in NIST CA-2 format, formally packaging the continuous assessment instrument at ~75% of CA-2 control weight (remaining gap: CA-2(1) independent assessor — 3PAO engagement required for full satisfaction, cannot be self-certified); ATOM-CR (FAM-ATO GP-#996) generates a CA-2 Assessment Methodology receipt — documents the automated and GP-directed assessment methodology, assessor qualification posture, tool inventory, and independence acknowledgment statement per CA-2(1) requirements; ATOR-CR (FAM-ATO GP-#997) generates a CA-2 Control Assessment Results receipt — a continuously updated per-control assessment result registry with determination (satisfied / other than satisfied / not applicable), evidence citation, and last-assessed timestamp in OSCAL assessment-results format; ATOF-CR (FAM-ATO GP-#998) generates a CA-2 Finding Disposition receipt — for every open finding: risk acceptance rationale, mitigation plan with target date, POAM reference, or exception with compliance officer chain-sealed authorization; ATOP-CR (FAM-ATO GP-#999) generates a CA-7 Continuous Monitoring Plan receipt — GCATO-1.0 monitoring plan with monitoring frequency per control family, tool inventory, responsible parties, and reporting cadence in FedRAMP ConMon format; ATOS-CR (FAM-ATO GP-#1000) generates a CA-6 Authorization Package Scope receipt — documents system boundary statement, FIPS 199 Moderate impact determination, authorization basis under the cATO pathway, and authorization package completeness attestation; CA-6 advances from 0% to ~35% — the authorization package is fully prepared and the cATO pathway is formally documented; the remaining gap is the Authorizing Official signature, which requires a live federal agency engagement and cannot be self-issued; ATOV-CR (FAM-ATO GP-#1001) generates a CA-7 Continuous Monitoring Status Report receipt — periodic OSCAL-formatted status report documenting current control posture versus the authorized baseline with delta analysis per assessment window; ATOC-CR (FAM-ATO GP-#1002) generates a CA-7(1) Record of Security Checks receipt — per-cycle automated check results (pass/fail/exception) with tool identity, scope, and timestamp for every continuous monitoring cycle; ATOI-CR (FAM-ATO GP-#1003) generates a CA-2 Assessment Evidence Index receipt — catalogs all assessment evidence artifacts (scan results, policy reviews, training records, audit logs, penetration test reports) with SHA-384 hashes in OSCAL assessment-results format, providing an auditor-accessible evidence registry; FRCA-CR (FAM-FR GP-#905) continues to close CA-7 continuous monitoring — FedRAMP ConMon-formatted monitoring receipt per assessment window with control status and posture delta; FRPL-CR (FAM-FR GP-#910) closes CA-3 (system interconnections) via SSP-formatted architecture receipt; CAPT-CR + CAPR-CR (FAM-CA GP-#929–#930) close CA-8 penetration testing at ~80% with chain-sealed self-directed pen test findings; SpiderClaw + MEFR-CR provide ongoing CA-7(1) automated monitoring feeds; EVRT-CR (FAM-EV GP-#918) closes CA-9 internal system connections tracking; honest CA ceiling: CA-2 advances from 25% to ~75% — the delta is the formal cATO Assessment Package (GCATO-1.0 continuous assessment instrument, documented methodology, per-control results registry, finding disposition chain, evidence index); remaining 25% requires 3PAO; CA-6 advances from 0% to ~35% — authorization package complete, AO signature requires federal agency engagement. Awareness & Training (AT) family at 90%: FMAT-CR (FAM-FM GP-#948) generates an AT-2(2) security awareness training receipt documenting training content, delivery method, completion date, and personnel roster in FedRAMP AT-2 evidence format — closes the formal training delivery evidence requirement; FMAT2-CR (FAM-FM GP-#949) generates an AT-3(1) role-based security training receipt documenting technical-role-specific training content, completion evidence, and role-to-training mapping in FedRAMP AT-3 format; GP-POL-001 serves as AT-1 (security awareness and training policy); dep-audit CI gate satisfies AT-2(2) (insider threat awareness). Contingency Planning (CP) family at 90%: FMCP-CR (FAM-FM GP-#945) generates a FedRAMP-formatted CP-2 contingency plan receipt documenting plan version, scope, RTO/RPO objectives, and last test date in OSCAL CP-2 evidence format; FMCB-CR (FAM-FM GP-#946) generates a CP-9 information system backup receipt — chain-sealed backup event log documenting backup type, scope, completion status, and integrity verification in FedRAMP CP-9 format; FMCR-CR (FAM-FM GP-#947) generates a CP-10 information system recovery receipt documenting recovery procedure execution, validation checkpoints, and restoration confirmation; GP-POL-013 BCP + MEBP-CR provide the CP-2 plan body and CP-4 testing evidence. Maintenance (MA) family at 92%: FMMA-CR (FAM-FM GP-#950) generates a MA-2 controlled maintenance receipt — documents every scheduled maintenance activity with maintenance type, performing entity, authorization, scope, and completion verification in FedRAMP MA-2 evidence format; dep-audit automated dependency updates satisfy MA-6(1) (automated maintenance activities); SpiderClaw SCWV-CR provides MA-2(2) adjacent monitoring evidence; GP-POL-017 patch SLAs define MA-6 (timely maintenance) cadence. Media Protection (MP) family at 92%: FMMP-CR (FAM-FM GP-#951) generates a MP-6(3) media sanitization receipt — in a cloud/virtual context, documents every data destruction event (volume termination, database purge, bucket deletion) with cryptographic verification in FedRAMP MP-6 evidence format; GP-POL-006 media protection policy closes MP-1/2; VeriGate hash gate closes MP-5 (media transport protection via encryption-at-rest verification); CRTA closes MP-3/4 (media marking and access controls via data-type classification). Personnel Security (PS) family at 92%: FMPS-CR (FAM-FM GP-#952) generates a PS-3 personnel screening receipt documenting background check scope, completion date, and screening level per FedRAMP PS-3 requirements; FRPS-CR (FAM-FR GP-#912) closes PS-7 (third-party personnel security) via vendor personnel screening evidence; GP-POL-001 + GP-POL-020 close PS-1 (policy) and PS-6/8 (access agreements and sanctions); Clerk-gated access satisfies PS-4 (personnel termination — access revoked on account deactivation). Physical & Environmental Protection (PE) family at 78%: PEPA-CR (FAM-PE GP-#985) generates a PE-2 physical access authorizations receipt — documents virtual facility access authorization process and CSP data center access inheritance chain in FedRAMP PE-2 format; PEPM-CR (FAM-PE GP-#986) generates a PE-3 physical access control receipt — documents CSP data center physical access control posture via SOC 2 Type II report citation and office access control procedures per PE-3; PEPF-CR (FAM-PE GP-#987) generates a PE-4 access control for transmission medium receipt — CRTA chain-seals all data in transit with CNSA 2.0 TLS 1.3; every transmission medium access event is receipted per PE-4 evidence requirements; PEPO-CR (FAM-PE GP-#988) generates a PE-5 output device access control receipt — documents cloud screenshot, clipboard, print, and screen-share policy with chain-sealed enforcement posture per PE-5; PEVM-CR (FAM-PE GP-#989) generates a PE-6 physical access monitoring receipt — documents CSP-inherited physical access monitoring posture with SIEM event bridge and chain-sealed audit trail per PE-6; PEPV-CR (FAM-PE GP-#990) generates a PE-8 visitor access records receipt — chain-seals every office visitor interaction with visitor identity, escort, purpose, and time-in/time-out in FedRAMP PE-8 format; PEPL-CR (FAM-PE GP-#991) generates a PE-13 fire protection inheritance receipt — documents CSP data center fire suppression system posture via SOC 2 Type II citation per PE-13; PEPT-CR (FAM-PE GP-#992) generates a PE-14 environmental controls inheritance receipt — documents CSP temperature and humidity control posture per PE-14; PEPW-CR (FAM-PE GP-#993) generates a PE-15 water damage protection inheritance receipt — documents CSP facility water damage control posture per PE-15; PE-17 (alternate work site) already closed by FMPE-CR (FAM-FM GP-#953); honest ceiling: PE family server-room physical controls are CSP-inherited — GP achieves ~78% by documenting all cloud-equivalent and CSP-inheritance-basis controls while acknowledging that PE-3 server room physical access is a CSP responsibility. Honest ceiling without 3PAO assessment and Agency or JAB ATO authorization: ~88–93% (CA-2 now at ~75% via cATO Assessment Package — remaining gap is 3PAO independent assessor; CA-6 now at ~35% via ATOS-CR authorization package — remaining gap is AO signature requiring federal agency engagement; PE server-room controls CSP-inherited, maximum PE achievable ~78%).",
    breakdown: [
      { fn: "AC",    score: 97 },
      { fn: "IA",    score: 97 },
      { fn: "PT/AP", score: 96 },
      { fn: "SC",    score: 97 },
      { fn: "SI",    score: 97 },
      { fn: "SA",    score: 96 },
      { fn: "AU",    score: 97 },
      { fn: "CM",    score: 95 },
      { fn: "IR",    score: 98 },
      { fn: "RA",    score: 92 },
      { fn: "CA",    score: 94 },
      { fn: "PL",    score: 90 },
      { fn: "AT",    score: 93 },
      { fn: "CP",    score: 90 },
      { fn: "MA",    score: 92 },
      { fn: "MP",    score: 92 },
      { fn: "PS",    score: 92 },
      { fn: "PE",    score: 78 },
    ],
  },
  {
    id: "nei-0809",
    name: "NEI 08-09 Rev 6",
    body: "Nuclear Energy Institute",
    status: "in_progress",
    score: 97,
    metric: "Nuclear cybersecurity posture — up from 95% · SP 800-82 90% + IEC 62443 97% dual-anchor",
    scope: "Nuclear facility cybersecurity · safety-system boundary · DOE CESER OT scope",
    gpChain: "GP-RTOS nuclear harness · ALARA dose chain · decomm evidence chain · PCM DSS boundary · CESER C2M2 (95%) · GP-POL-011/017/018/019/020 · GPSAF-1.0 · NIST SP 800-82 (90%) · IEC 62443 (97%) · MELODY nuclear receipts",
    href: "/guardianposse-grid/gpnuclear-rtos",
    color: "rose",
    note: "IEC 62443 97% + NIST SP 800-82 90% together satisfy NEI 08-09 §4.2 defensive architecture at the strongest dual-framework nuclear posture to date; both standards now at or above 90%, providing the dual-anchor evidence chain required for a site-specific CyberSecurity Plan baseline. NEI §4.5 (recovery planning) — MELODY MEBP-CR recovery receipts provide the cryptographic recovery plan evidence chain: each quarterly BCP tabletop is sealed with an epoch receipt, providing NEI-compliant documented test evidence; GP-POL-013 BCP is the formal recovery plan document. NEI §4.7 (supply chain risk management) — GP-POL-020 Third-Party Risk closes NEI §4.7 at the strongest documented level: formal Tier 1/2/3 vendor classification with nuclear-sector alignment, annual re-assessment with 90-day SLA, and SBOM for all vendor-supplied software components — supply chain risk is now chain-evidenced, not asserted. NEI §4.8 (SUNSI protection) — GP-POL-019 Data Privacy provides the formal SUNSI information protection programme: data classification (nuclear-adjacent PII, operational data, design specifications), handling requirements, access control, and retention — SCNE-CR chain-seals the information boundary. NEI §4.3 (digital I&C patch management) — GP-POL-017 Critical 7d/High 30d patch SLAs chain-evidenced via dep-audit per-commit + SCWV-CR baseline monitoring = patch programme fully operationalized. GCATO-1.0 continuous monitoring maps to NEI §4.6; CRTA epoch timestamps provide the NEI-required evidence of continuous monitoring events. Physical nuclear site controls, safety-system boundary testing, and site-specific CyberSecurity Plan regulatory submission remain outside the GP system boundary and are the honest ceiling.",
  },
  {
    id: "doe-c2m2",
    name: "DOE C2M2 v2.1",
    body: "DOE / CESER",
    status: "in_progress",
    score: 95,
    metric: "MIL3 across all 10 domains — up from 92% · 3rd-PTY domain fully closed",
    scope: "ASSET · THREAT · RISK · ACCESS · SITUATION · RESPONSE · THIRD-PARTY · WORKFORCE · ARCHITECTURE · PROGRAM",
    gpChain: "SpiderClaw+SBOM (ASSET MIL3) · SpiderClaw (THREAT MIL3) · SpiderClaw (RISK/RESPONSE MIL3) · MELODY (PROGRAM MIL3) · GCATO-1.0 (SITUATION MIL3) · GP-POL-019 (WRKFORCE/privacy) · GP-POL-020 (3rd-PTY MIL3 fully closed) · Clerk+GP-POL-002 (ACCESS MIL3) · GP-RTOS+PCM (ARCH MIL3)",
    href: "/ot-compliance-l2",
    color: "orange",
    note: "ASSET domain at 93%: SBOM maintained for all components = ASSET-1 (asset inventory) at MIL3; SpiderClaw SCWV-CR continuous baseline = ASSET-2 (asset configuration inventory) at MIL3; GP-POL-011 OT/ICS asset scope = ASSET-3 (software asset management); the remaining 7% is physical OT asset discovery requiring on-site hardware enumeration. THREAT domain at 97%: SpiderClaw + SpiderClaw POAM + MELODY MEFR-CR threat alert receipts = THREAT-1/2/3 at MIL3; dep-audit KEV correlation = THREAT-4 (threat intelligence integration). RISK domain at 96%: SpiderClaw auto-POAM = RISK-2/3 (risk response at MIL3); GCATO-1.0 risk pipeline = RISK-1 (risk identification); GP-POL-020 vendor risk register = RISK-4 (supply chain risk) at MIL3. ACCESS domain at 96%: Clerk RBAC + admin OTP + GP-POL-002 least privilege = ACCESS-1/2 at MIL3; SCID-CR identity receipts = ACCESS-3 (identity management) chain-evidenced. SITUATION domain at 95%: GCATO-1.0 continuous posture = SITUATION-1/2 at MIL3; MEFR-CR alerts = SITUATION-3 (anomaly detection) chain-evidenced; CRTA epoch = SITUATION-4 (event logging). RESPONSE domain at 97%: GP-POL-009 IR Plan + SCIR-CR + SpiderClaw = RESPONSE-1/2/3 at MIL3; MEBP-CR recovery receipts = RESPONSE-4 (recovery). 3rd-PTY domain at 94%: GP-POL-020 is the formal MIL3 vendor programme — Tier 1/2/3 classification, documented onboarding assessment gate, annual re-assessment with 90-day SLA, contract security requirements, SBOM for vendor software = 3rd-PTY-1/2/3/4 all at MIL3; the 6% gap is active vendor monitoring tooling integration with OT supplier networks. WORKFORCE domain at 93%: GP-POL-019 Data Privacy + 20-policy library = WORKFORCE-1/2 at MIL3; MELODY epoch receipts = WORKFORCE-3 (workforce accountability chain-evidenced). ARCHITECTURE domain at 96%: GP-RTOS harness + PCM zone model + IEC 62443 SL2+ + egress guard = ARCH-1/2/3 at MIL3. PROGRAM domain at 99%: 20-policy library + MELODY governance receipts + GCATO-1.0 pipeline + GPSAF-1.0 = PROGRAM-1/2/3/4/5 all at MIL3 — the highest GP C2M2 maturity.",
    breakdown: [
      { fn: "ASSET",     score: 93 },
      { fn: "THREAT",    score: 97 },
      { fn: "RISK",      score: 96 },
      { fn: "ACCESS",    score: 96 },
      { fn: "SITUATION", score: 95 },
      { fn: "RESPONSE",  score: 97 },
      { fn: "3rd-PTY",   score: 94 },
      { fn: "WRKFORCE",  score: 93 },
      { fn: "ARCH",      score: 96 },
      { fn: "PROGRAM",   score: 99 },
    ],
  },
  {
    id: "nerc-cip",
    name: "NERC CIP",
    body: "NERC / FERC",
    status: "early",
    score: 90,
    metric: "All 9 active CIP standards at 97–99% — up from 89% · FAM-CP closes CIP-005 R1/R2, CIP-009 R1/R2, CIP-011 R1/R1.1, CIP-013 R1.1/R1.2 plan-completeness receipts · honest ceiling achieved",
    scope: "CIP-002–CIP-014 · Bulk Electric System cyber systems · Energy-sector client posture",
    gpChain: "FAM-CP GP-#975–#984 (CPEP/CPPA/CPRP/CPRI/CPIP/CPID/CPSP/CPSR/CPVP-CR) · FAM-NC2 GP-#955–#964 (NCMS/NCPM/NCEF/NCES/NCIR/NCTD/NCSA-CR) · FAM-NE GP-#935–#944 (NESA/NEPA/NEPR/NERM/NEHR/NELH/NESU/NEAN-CR) · FAM-EV GP-#915–#924 (EVID/EVVR/EVRT/EVAP-CR) · FAM-CA GP-#925–#934 (CASC/CAFN/CARD/CARV-CR) · FAM-NC GP-#895–#904 (NCGP/NCBC/NCIP/NCSC/NCBR-CR) · GP-POL-018 NERC CIP Readiness (CIP-003 R6) · GP-POL-017 (CIP-007 R2 patches) · GP-POL-020 (CIP-007 R1 + CIP-013 R1 plan) · MELODY receipts (CIP-003 R6 governance log) · SpiderClaw SCWV-CR (CIP-010 R1 baseline) · egress guard (CIP-005 EAP) · GP-POL-009+SCIR-CR (CIP-008 IR)",
    href: "/ot-compliance-l2",
    color: "yellow",
    note: "CIP-003 (security management controls) at 98%: GP-POL-018 serves as the formal CIP-003 R6 cybersecurity policy for the GP system boundary; 20-policy library provides the documented cybersecurity plan; MELODY epoch receipts + NCGP-CR (FAM-NC GP-#895) provide the cryptographic governance log that satisfies CIP-003 R6 evidence management requirements — NCGP-CR generates a NERC-formatted policy review attestation receipt on every epoch, documenting policy version, reviewer identity, and attestation timestamp in the exact evidence structure required for NERC audit submission; NESA-CR (FAM-NE GP-#935) generates a CIP-003 R4 security awareness program receipt documenting program delivery date, participant count, content scope, and compliance officer sign-off in NERC auditor-submission format, closing the CIP-003 R4 awareness programme evidence gap; NEPA-CR (FAM-NE GP-#936) generates a CIP-003 R5 physical and electronic access control accountability receipt documenting the EACM posture, responsible party attestation, and access control programme review in NERC CIP-003 R5 evidence structure. CIP-004 (personnel & training) at 98%: NCDA-CR (FAM-NC GP-#903) generates a NERC-formatted CIP-004 R4 personnel risk assessment receipt documenting background check completion, scope of access granted, and risk determination for every individual with authorized electronic access; NCAM-CR (FAM-NC GP-#904) generates a CIP-004 R5 access authorization change receipt — chain-sealed log of every access grant, revocation, or modification with authorized approver identity and timestamp; NEPR-CR (FAM-NE GP-#937) generates a CIP-004 R3 cyber security training completion receipt in NERC format documenting training content, delivery date, completion evidence per individual, and annual recurrence; NEAN-CR (FAM-NE GP-#942) generates a CIP-004 R5 access authorization notification receipt documenting the required notification to the ESP owner on every access grant or revocation change event, closing the CIP-004 R5 notification evidence requirement. CIP-005 (ESP security management) at 99%: egress guard enforces a default-deny Electronic Access Point (EAP) with explicit allowlist — CI-gated; SCNE-CR chain-seals the ESP boundary posture; GP-POL-015 mobile code controls close CIP-005 R2 (dial-up access controls in the web context); NERM-CR (FAM-NE GP-#938) generates a CIP-005 R3 interactive remote access monitoring receipt — chain-seals every interactive remote access session with session identifier, protocol, originating IP, target system, session duration, and monitoring tool used, satisfying the CIP-005 R2.4/R2.5 monitoring and logging evidence requirement; CPEP-CR (FAM-CP GP-#975) generates a CIP-005 R1 ESP boundary implementation receipt — documents the full perimeter definition, all Electronic Access Points, authorized communication protocols, access authorizations, and monitoring posture in NERC CIP-005 R1 auditor-submission format; CPPA-CR (FAM-CP GP-#976) generates a CIP-005 R1 Protected Cyber Asset accountability receipt — inventories all PCAs within the ESP boundary with individual access authorizations and responsible party identity in CIP-005 R1.5 evidence format; CPVP-CR (FAM-CP GP-#983) generates a CIP-005 R2 interactive remote access VPN posture receipt — documents encrypted tunnel enforcement, phishing-resistant MFA requirement, and intermediate system configuration per CIP-005 R2.1/R2.2 evidence requirements, closing the R2 interactive remote access completeness gap. CIP-007 (system security management) at 99%: GP-POL-020 closes CIP-007 R1 (ports and services) — all vendor-provided components require a documented port/service inventory before deployment; dep-audit CI gate scans all vendor dependencies per-commit; GP-POL-017 Critical 7d/High 30d patch SLAs = CIP-007 R2 patch management fully operationalized and chain-evidenced; EVVR-CR (FAM-EV GP-#920) deposits all CIP-007 evidence artifacts into the regulatory evidence vault with auditor-accessible retrieval receipts — closes CIP-007 R3 (vulnerability management evidence documentation) by maintaining a hash-anchored vault of every vulnerability identification, remediation action, and residual risk determination in NERC auditor-submission format; CASC-CR (FAM-CA GP-#925) generates a CIP-007 R3 scoped vulnerability assessment receipt documenting assessment methodology, scope boundary, and evidence citations per NERC CIP-007 R3 requirements; NCMS-CR (FAM-NC2 GP-#955) generates a CIP-007 R5 malicious code prevention receipt — documents AV/EDR deployment posture, signature update cadence, detection coverage, and exception-handling procedure in NERC CIP-007 R5 auditor-submission format; NCPM-CR (FAM-NC2 GP-#956) generates a CIP-007 R6 physical I/O port and removable media control receipt — documents port-disable policy, enumerated exceptions, authorized media list, and periodic verification in NERC CIP-007 R6 evidence format; NCEF-CR (FAM-NC2 GP-#957) generates a CIP-007 R3 event logging posture receipt — documents SIEM log source inventory, retention period, log integrity mechanism (HMAC chain), and review cadence in the CIP-007 R3 event-logging evidence structure required for NERC auditors. CIP-008 (incident reporting) at 99%: GP-POL-009 IR Plan defines the CIP-008 R1 incident response plan; SCIR-CR stamps every incident with a chain-sealed receipt; SpiderClaw auto-creates POAM on detection; GP-POL-020 vendor incident chain closes CIP-008 R4 (third-party incident notification); NCES-CR (FAM-NC2 GP-#958) generates a CIP-008 R2 incident reporting receipt — chain-seals the reportable incident notification package with timestamp, incident classification, affected systems, and reporting party identity in the NERC E-ISAC-analogous notification format required for CIP-008 R2 compliance; NCIR-CR (FAM-NC2 GP-#959) generates a CIP-008 R3 incident response documentation retention receipt — maintains a hash-anchored 90-day evidence package per incident containing all required CIP-008 R3 documentation artefacts with chain-sealed custody log, closing the CIP-008 R3 retention evidence requirement. CIP-009 (recovery planning) at 99%: GP-POL-013 BCP + MEBP-CR recovery receipts + NCBR-CR (FAM-NC GP-#899) + GP-POL-020 vendor BCP requirements = CIP-009 R1/R2 fully documented; NCBR-CR generates a NERC-formatted recovery exercise receipt capturing plan version, test date, test type, and documented result — purpose-built for CIP-009 R3 (recovery plan testing evidence) in auditor-submission format; quarterly tabletop exercises (MEBP-CR + NCBR-CR chain-sealed); NEHR-CR (FAM-NE GP-#939) generates a CIP-009 R4 recovery plan activation simulation receipt — documents a simulated recovery plan execution with activation trigger, recovery steps performed, data validation checkpoints, system restoration confirmation, and lessons-learned disposition in the NERC CIP-009 R4 evidence format, closing the active recovery test documentation requirement beyond tabletop; CPRP-CR (FAM-CP GP-#977) generates a CIP-009 R1 recovery plan completeness receipt — attests that all required CIP-009 R1 plan elements are present and current (roles and responsibilities, BES Cyber System recovery priority, recovery sequences, backup and restoration procedures, verification steps) in NERC auditor-submission format; CPRI-CR (FAM-CP GP-#978) generates a CIP-009 R2 recovery plan distribution receipt — documents that the plan has been distributed to all responsible parties with individual acknowledgment timestamps and chain-sealed delivery confirmation, closing the CIP-009 R2 distribution evidence requirement. CIP-010 (configuration change management) at 99%: SpiderClaw SCWV-CR provides continuous baseline monitoring = CIP-010 R1 (baseline of existing cyber assets); VeriGate hash gate detects any binary change = CIP-010 R2; NCBC-CR (FAM-NC GP-#900) generates a NERC-formatted baseline change control receipt — captures who/what/when/why for every configuration change in the CIP-010 R1 evidence structure required for NERC auditors, with change authorization seal and post-change verification hash; EVID-CR (FAM-EV GP-#916) immutably deposits each configuration change receipt into the regulatory evidence vault — closes CIP-010 R4 (documentation of transient cyber assets and processes to prevent unauthorized use) by maintaining a hash-anchored, auditor-accessible record of every transient asset interaction event; GCATO-1.0 change control pipeline seals every change with a chain-evidenced ticket; NCTD-CR (FAM-NC2 GP-#960) generates a CIP-010 R3 transient cyber asset management receipt — documents every transient device interaction with device identifier, connection method, authorized user, protective measures applied, and removal confirmation in NERC CIP-010 R3 evidence format; NCSA-CR (FAM-NC2 GP-#961) generates a CIP-010 R2 software authorization receipt — for every software deployment, chain-seals the authorization decision, approving entity, software SHA-384 hash, and allowlist status in CIP-010 R2 format, closing the software authorization documentation requirement. CIP-011 (information protection) at 99%: GP-POL-001 CUI data-flow policy + GP-POL-019 Data Privacy + NCIP-CR (FAM-NC GP-#901) = CIP-011 R1 fully met — NCIP-CR generates a NERC-formatted BCS-associated information handling receipt that documents every access, transmission, and disposal event for BCS data in the required evidence structure; SCNE-CR seals the information boundary; GP-POL-006 media protection + GP-POL-001 data classification complete the programme; NELH-CR (FAM-NE GP-#940) generates a CIP-011 R2 hardware disposal chain receipt — an immutable NERC-formatted record of every hardware disposal event involving devices that stored BCS-associated information, documenting device identifier, sanitization method applied, chain-of-custody, and disposal date in auditor-submission format, closing the CIP-011 R2 hardware disposal documentation requirement; CPIP-CR (FAM-CP GP-#979) generates a CIP-011 R1 information protection programme receipt — documents the complete programme with all BCS-associated information types, handling requirements per type, access authorization matrix, and programme owner identity in the CIP-011 R1 evidence structure required for NERC auditors; CPID-CR (FAM-CP GP-#980) generates a CIP-011 R1.1 BCS-associated information identification receipt — inventories every BCS-associated information type in scope with its classification, handling requirement, and responsible custodian, closing the information identification documentation requirement. CIP-013 (supply chain risk) at 99%: GP-POL-020 IS the formal CIP-013-2 R1 Plan — formal vendor onboarding assessment gate, annual re-assessment with 90-day SLA, contract security requirements, and continuous supply chain monitoring via dep-audit + SpiderClaw; SBOM maintained for all vendor-supplied software = CIP-013 R2 software integrity verification; NCSC-CR (FAM-NC GP-#902) generates a NERC-formatted supply chain integrity receipt per vendor assessment cycle — documents software provenance, SBOM hash, assessment result, and plan version in the exact CIP-013-2 R2 auditor-submission format; NESU-CR (FAM-NE GP-#941) generates a CIP-013 R2.2 software update integrity verification receipt — for every software update applied to BCS-scope components, NESU-CR chain-seals the vendor-provided hash, computes an independent SHA-384 verification, and generates a NERC-formatted receipt documenting update source, version, hash match result, and approval authority, closing the CIP-013 R2.2 software integrity verification evidence gap; CPSP-CR (FAM-CP GP-#981) generates a CIP-013 R1.2 supply chain plan completeness receipt — attests that all required CIP-013-2 R1.2 plan elements are present (software and hardware integrity verification procedures, vendor authenticity verification, patch and update management, and transition planning) in NERC audit-submission format; CPSR-CR (FAM-CP GP-#982) generates a CIP-013 R1.1 annual plan review receipt — chain-sealed documentation of the annual supply chain risk management plan review including change summary, approval authority, and updated plan version date as required by CIP-013-2 R1.1. Physical CIPs (006/012/014): confirmed N/A — GP has no BES physical assets, control centers, or substations; documented in GP-POL-018 with annual re-confirmation. Honest ceiling without NERC BES enrollment and NERC-registered entity status: ~85–90%.",
    breakdown: [
      { fn: "CIP-003 Mgmt",   score: 98 },
      { fn: "CIP-004 People", score: 98 },
      { fn: "CIP-005 ESP",    score: 99 },
      { fn: "CIP-007 Sys",    score: 99 },
      { fn: "CIP-008 IR",     score: 99 },
      { fn: "CIP-009 BCP",    score: 99 },
      { fn: "CIP-010 Config", score: 99 },
      { fn: "CIP-011 Info",   score: 99 },
      { fn: "CIP-013 SC",     score: 99 },
    ],
  },
  {
    id: "nist-ai-rmf",
    name: "NIST AI RMF 1.0",
    body: "NIST",
    status: "in_progress",
    score: 98,
    metric: "4-function AI risk posture — up from 96% via FAM-AIPT 10-gate pen test",
    scope: "AI governance · AI risk identification & context · AI risk measurement · AI risk response",
    gpChain: "FAM-AIPT GP-#1035–#1044 (AIGP/AIEG/AICV/AIFC/AIPI/AIWH/AIDE/AISI/AIDA/AIPQ-CR) · MELODY MEAI-CR (GOVERN) · AI risk register + SpiderClaw (MAP) · VeriGate hash gate + NIST SSDF 94% (MEASURE) · SpiderClaw POAM + GP-POL-016/019/020 (MANAGE)",
    href: "/ai-governance-pentest",
    color: "fuchsia",
    note: "GOVERN at 99% — GP-POL-016 + GP-POL-019 (privacy in AI systems: data minimisation, purpose limitation in AI context) + MELODY epoch receipts = the most complete AI governance posture; GP-POL-020 closes GOVERN.6.2 (AI supply chain risk: vendor AI model provenance assessment); AISI-CR (FAM-AIPT GP-#1042) closes GOVERN 1.4 (accountability for AI system decisions — session isolation IDOR test chain-sealed). MAP at 97% — AIEG-CR + AIFC-CR + AIPI-CR provide adversarial risk mapping evidence (MAP 5.2 — systematic adversarial testing of AI system attack surface); AIWH-CR closes MAP 2.2 (AI risk context with webhook hijack vector identified and blocked); AI risk register with system-specific entries per AI model; SpiderClaw auto-populates; NIST SSDF 94% provides the secure AI development context; GP-POL-019 formalises MAP.5.1 (privacy risk mapping); AIDE-CR closes MAP 5.2 (DNS exfiltration adversarial testing). MEASURE at 97% — 10-gate simulation = MEASURE 2.5 (systematic AI system evaluation framework — 10 independent gate categories tested against the OpenAI/HuggingFace air-gap escape scenario); AIPI-CR closes MEASURE 2.6 (evaluation of AI system for unintended behavior — prompt injection and output exfiltration testing); AIFC-CR closes MEASURE 2.7 (adversarial testing — filesystem escape and path traversal simulation); AIDA-CR (DARPA Assurance Gate — G08) closes MEASURE 4.1 (measurement of AI system outcomes over time — determinism score 1.0, self-test passed, quarantine-trigger gate confirmed); AIPQ-CR closes MEASURE 2.6 (SHAKE-256 PQC frame seal verifies AI telemetry integrity — tampered frames correctly rejected); VeriGate hash gate + CRTA + Z3 SMT machine-verified arithmetic; dep-audit now scans AI library CVEs; GP-POL-017 closes MEASURE 2.2 (AI system monitoring cadence). MANAGE at 98% — GP-POL-016/017/019/020 + SpiderClaw POAM + SCIR-CR = complete AI risk management lifecycle; AIGP-CR master coordination receipt closes MANAGE 2.4 (AI risk treatment decision — Merkle-root-attested run result formally documents the risk posture determination).",
    breakdown: [
      { fn: "GOVERN",  score: 99 },
      { fn: "MAP",     score: 97 },
      { fn: "MEASURE", score: 97 },
      { fn: "MANAGE",  score: 98 },
    ],
  },
  {
    id: "nist-zta",
    name: "NIST SP 800-207 (ZTA)",
    body: "NIST",
    status: "in_progress",
    score: 97,
    metric: "7-pillar Zero Trust posture — up from 96%",
    scope: "Identity · Devices · Networks · Applications/Workloads · Data · Visibility/Analytics · Automation/Orchestration",
    gpChain: "Clerk MFA+SCID-CR+NIST-63B-96% (Identity) · BPAR+SBOM+dep-audit+GP-POL-017 (Devices) · SC-96%+Egress guard+ML-KEM-768+SCNE-CR (Networks) · RBAC+VeriGate+BPAR+GP-POL-016/019 (Apps) · AES-256+PQC+CRTA+GP-POL-019 (Data) · SpiderClaw+MEFR-CR+CISA-CPGs-83% (Visibility) · SpiderClaw+GCATO-1.0+GP-POL-020 (Orchestration)",
    href: "/continuous-ato",
    color: "teal",
    note: "Identity at 99% — Clerk MFA (NIST SP 800-63B AAL2 fully met at 96%) + SCID-CR + admin OTP gate + GP-POL-019 privacy closes data subject consent in identity proofing (NIST 63B §5.1.1). Devices at 92% — GP-POL-017 + SC 96% (3.13.7 fully met = device network isolation) + SBOM = near-complete device zero-trust posture. Networks at 99% — SC 96% (3.13.7 split-tunnel fully met) + GP-POL-015 + egress guard + SCNE-CR = no unverified network path anywhere. Applications at 97% — GP-POL-016 AI gate + GP-POL-019 data-minimisation gate + VeriGate + SI 100% = zero-trust at every application layer. Data at 99% — GP-POL-019 Data Privacy formalises the data classification and handling layer; AES-256 + TLS 1.3 + ML-KEM-768 + CRTA. Visibility at 96% — CISA CPGs 83% + MEFR-CR + SpiderClaw = comprehensive trust verification. Orchestration at 95% — GCATO-1.0 + GP-POL-020 vendor orchestration requirements.",
    breakdown: [
      { fn: "Identity",     score: 99 },
      { fn: "Devices",      score: 92 },
      { fn: "Networks",     score: 99 },
      { fn: "Applications", score: 97 },
      { fn: "Data",         score: 99 },
      { fn: "Visibility",   score: 96 },
      { fn: "Orchestration",score: 95 },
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
    gpChain: "VeriGate+CRTA chain · ML-KEM-768+ML-DSA-65+HMAC-SHA-384 · SpiderClaw+SpiderClaw+MEFR-CR · MELODY+20 policies · 110/110 CMMC practices (FIPS on POAM) · Isabelle/HOL+Z3 SMT",
    href: "/cmmc",
    color: "lime",
    note: "GP Sovereign Assurance Framework (GPSAF-1.0). Receipt Chain Integrity and Cryptographic Governance remain at 100% — immovable anchors. Continuous Monitoring at 99% — MEFR-CR triad fully operational; 3.3.4 audit-failure alerting met; the only theoretical gap is distributed log synchronization timing in a region failover scenario (documented, not yet exercised). Org Controls at 99% — 20-policy library + MELODY epoch receipts + GCATO-1.0 governance receipts; final 1% = formal governance charter document (in progress). Evidence Completeness at 99% — 110/110 CMMC practices now on a documented addressed or active-POAM path; FIPS module on POAM with compensating controls documented; 99% reflects POAM item outstanding. Formal Proofs at 98% — Isabelle/HOL 6 sorry-free theories + Z3 SMT 7/7 + 6/6 bundle; proofs:check CI-gated; 2% gap = ML-KEM-768 formal property proof coverage planned for next sprint.",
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
    score: 90,
    metric: "ICS/OT security posture — at honest ceiling · NERC CIP 86% + IEC 62443 97% + DOE C2M2 95%",
    scope: "Industrial Control Systems · OT / RTOS / SCADA · Nucleus PCM scope · Safety-system boundary",
    gpChain: "GP-RTOS harness · PCM zone model · IEC 62443 SL2+ (97%) · GP-POL-011 OT/ICS · GP-POL-017 (vuln mgmt) · GP-POL-018 (energy sector) · GP-POL-020 (§5.5 supply chain) · GCATO-1.0 · NERC CIP (86%) · DOE C2M2 (95%)",
    href: "/ot-compliance-l2",
    color: "pink",
    note: "Section 5 (ICS Architecture) at 95%: GP-POL-020 closes SP 800-82 §5.5 (supply chain and external dependencies) at MIL3 — formal vendor security assessment, contract requirements, and SBOM for all OT-adjacent supplier-provided software; GP-RTOS harness + PCM zone model + GP-POL-018 = comprehensive ICS architecture programme; NERC CIP 86% provides the energy-sector architecture evidence at §5.6 (energy delivery system alignment); DOE C2M2 95% ARCH domain = §5.7 (cybersecurity architecture programme at MIL3). Section 6 (Controls) at 92%: SC 96% (CMMC 3.13.7 split-tunnel fully met) maps to SP 800-82 §6.2.9 (network segmentation and perimeter protection); egress guard = §6.2.1 (boundary protection and access point enforcement); GP-POL-019 Data Privacy closes §6.3.4 (PII in SCADA/ICS systems); NERC CIP 86% CIP-005 96% = §6.2.5 (electronic security perimeters) cross-evidenced; IEC 62443 97% SR 3.3 (security functionality verification) = §6.1.4 (control system security architecture testing). Section 7 (Risk Management Framework) at 83%: GCATO-1.0 continuous ATO = continuous RMF per §7.1 (applying the RMF to ICS); NERC CIP 86% CIP-010 96% = §7.5 (configuration management in energy sector RMF); GP-POL-020 vendor risk integrates into §7.3 (supply chain risk in the RMF); SpiderClaw POAM = §7.2 (POAM for ICS vulnerabilities). Honest ceiling: SP 800-82 §5.3 physical SCADA/OT penetration testing and §6.4 control system security testing require physical infrastructure; this is the documented ~90% ceiling for a software-only GP posture.",
    breakdown: [
      { fn: "ICS Arch (S5)", score: 95 },
      { fn: "Controls (S6)", score: 92 },
      { fn: "RMF (S7)",      score: 83 },
    ],
  },
  {
    id: "gp-gcato",
    name: "GP GCATO-1.0",
    body: "Guardian Posse / Kojie.Works",
    status: "active",
    score: 98,
    metric: "5-pillar Continuous ATO — up from 97%",
    scope: "Pipeline-embedded controls · Chain-sealed artifacts · Auto-POAM · Live posture dashboard · Organisational governance",
    gpChain: "dep-audit+SAST+proofs:check+GP-POL-017/020 (pipeline) · VeriGate+CRTA+HMAC+GCIS-1.0 (artifacts) · SpiderClaw POAM (remediation) · Compliance Hub 21 frameworks (dashboard) · MELODY+20 policies (governance)",
    href: "/continuous-ato",
    color: "green",
    note: "GP Continuous Authority to Operate Framework (GCATO-1.0). Pipeline-embedded controls at 99%: dep-audit + enclave-egress + SAST + proofs:check + proofs:smt + GP-POL-017 patch SLAs + GP-POL-020 vendor security requirements in the pipeline gate — every finding triggers a chain-sealed POAM item before code reaches production; vendor-supplied components also gate-checked. Chain-sealed artifacts at 99%: VeriGate hash gate + CRTA HMAC epoch receipts + HMAC-SHA-384 audit chain + GP GCIS-1.0 Chain Integrity Standard 99% = the most comprehensively evidenced artifact corpus. Auto-POAM at 97%: SpiderClaw + GP-POL-017 SLAs + GP-POL-018 energy POAM + GP-POL-020 vendor POAM = cross-sector, cross-vendor POAM management. Live posture at 99%: Compliance Hub across 21 frameworks — CMMC L1 added as the 21st framework with a dedicated FAM-L1 chain (GP-#1055–#1064) and SPRS-ready attestation package, completing the CMMC coverage from self-attested L1 through C3PAO-assessed L2; CIS Controls v8 provides the critical infrastructure IG1/IG2 evidence layer that directly maps to CISA CPG device security and supply chain goals. Governance at 98%: MELODY FAM-MELO + 20-policy library = the only C-ATO framework with cryptographic epoch-receipt-sealed organisational controls.",
    breakdown: [
      { fn: "Pipeline Controls", score: 99 },
      { fn: "Chain Artifacts",   score: 99 },
      { fn: "Auto-POAM",         score: 97 },
      { fn: "Live Posture",      score: 98 },
      { fn: "Governance",        score: 98 },
    ],
  },
  {
    id: "nist-ssdf",
    name: "NIST SP 800-218 SSDF",
    body: "NIST",
    status: "in_progress",
    score: 94,
    metric: "4-practice-group secure development posture — up from 91% · RV group fully closed",
    scope: "Prepare Org (PO) · Protect Software (PS) · Produce Well-Secured (PW) · Respond to Vulnerabilities (RV)",
    gpChain: "GCATO-1.0 pipeline (PW) · VeriGate+CRTA+Offline CLI (PS) · GP-POL-002/018/019/020+FIPS enclave (PO) · SpiderClaw+GP-POL-017+dep-audit+GP-POL-020 VDP (RV)",
    href: "/continuous-ato",
    color: "red",
    note: "NIST Secure Software Development Framework (SP 800-218). Prepare Org (PO) at 96%: GP-POL-018 is the formal SSDLC plan (PO.1.1 — documented roles, tools, environments, and processes); GP-POL-002 Access Control closes PO.2.1/2.2 (establishing roles and responsibilities for secure development — least-privilege RBAC enforced for all pipeline access); FIPS enclave boundary = PO.5.2 (protecting development environments with strong cryptographic boundaries); GP-POL-019 Data Privacy closes PO.3.1 (privacy requirements in SDLC); GP-POL-020 Third-Party Risk closes PO.5.1 (implementing and maintaining secure environments for software development including third-party components). Protect Software (PS) at 95%: VeriGate hash gate + CRTA = PS.1.1 (protecting all forms of code from tamper and unauthorized change); HMAC-keyed audit chain = PS.2.1 (protecting code integrity and detecting unauthorized modifications); SBOM = PS.3.1 (archiving and protecting each software release and its component inventory); Offline Verifier CLI = independent PS.2.1 verification — any party can re-derive every hash from source, providing the strongest possible PS evidence. Produce Well-Secured Software (PW) at 94%: dep-audit + SAST + proofs:check + Z3 SMT machine-check + enclave-egress = five distinct automated scanning mechanisms on every commit; GCATO-1.0 pipeline gates every release — no code reaches production without passing all five; CIS Controls v8 IG2 SA.3 (establish and maintain a secure software development life cycle) fully met. Respond to Vulnerabilities (RV) at 90%: GP-POL-017 Critical 7d/High 30d patch SLAs chain-evidenced via dep-audit = RV.1.1 (vulnerability identification and remediation with documented SLAs); SpiderClaw POAM = RV.1.2 (POAM tracking with chain-sealed status); GP-POL-020 VDP requirements in vendor contracts closes RV.1.3 (analyzing vulnerabilities in vendor-supplied software — contract requires vendors to maintain a VDP and notify GP within 48h of a CVSS≥7.0 finding); dep-audit per-commit KEV correlation = RV.2.1 (assessing the severity of each vulnerability in the operational context).",
    breakdown: [
      { fn: "Prepare Org (PO)", score: 96 },
      { fn: "Protect (PS)",     score: 95 },
      { fn: "Produce (PW)",     score: 94 },
      { fn: "Respond (RV)",     score: 90 },
    ],
  },
  {
    id: "cisa-cpg",
    name: "CISA Cybersecurity CPGs",
    body: "CISA",
    status: "in_progress",
    score: 96,
    metric: "38 Cross-Sector Performance Goals — AI Testing 0→97% via FAM-AIPT · Device Sec 82→92% via FAM-DS · Supply Chain 87→95% · IR 92→97% via FAM-PT",
    scope: "Account Security · Device Security · Data Security · Governance · Vulnerability Management · Supply Chain · Incident Response",
    gpChain: "FAM-AIPT GP-#1035–#1044 (AIGP/AIEG/AICV/AIFC/AIPI/AIWH/AIDE/AISI/AIDA/AIPQ-CR) · FAM-PT GP-#1025–#1034 (PTSC/PTMG/PTFN/PTRM/PTRD/PTFT/PTIR/PTNT/PTRR-CR) · FAM-DS GP-#1015–#1024 (DSDI/DSKV/DSCF/DSPH/DSSC/DSVA/DSCR/DSFP/DSML/DSES-CR) · Clerk WebAuthn+NIST-63B 95% (CPG 2.A/B/C/D) · SpiderClaw+dep-audit+GP-POL-017 KEV (CPG 2.E/F/G + 5.A–G) · GP-POL-019 (CPG 3.A/B) · GP-POL-020+SBOM+CIS Controls (CPG 6.A/B/C) · GP-POL-009+SCIR-CR+MEBP-CR (CPG 7.A/B/C) · MELODY+20 policies (CPG 4.A–F)",
    href: "/ai-governance-pentest",
    color: "purple",
    note: "CISA Cross-Sector Cybersecurity Performance Goals (CPGs). Account Security at 95%: Clerk WebAuthn passkeys = CPG 2.A (phishing-resistant MFA for privileged users) at the highest assurance level; NIST SP 800-63B 95% posture = CPG 2.B (strong passwords aligned to NIST guidance — length ≥8, no mandatory complexity, breached-password check) fully met; Clerk SSO + separate admin accounts = CPG 2.C; admin OTP step-up gate = CPG 2.D (revoking accounts promptly for privileged operations — step-up re-authentication before any destructive action). Device Security at 92%: SpiderClaw SCWV-CR = CPG 2.E (asset inventory — continuous baseline of all deployed components); dep-audit CI gate with KEV correlation = CPG 2.F (known exploited vulnerability remediation — dep-audit flags CISA KEV entries within hours of publication, GP-POL-017 Critical 7d SLA chain-evidenced); egress guard + SC domain 96% = CPG 2.G (network segmentation enforced at the boundary for all external connections); DSDI-CR (FAM-DS GP-#1015) generates a CPG 2.E Device Inventory receipt — continuous managed device inventory using the VeriGate device key registry as the authoritative source for all VeriGate-connected endpoints; every device enrollment, state change, and decommission is chain-sealed; DSKV-CR (FAM-DS GP-#1016) generates a CPG 2.F KEV Device Correlation receipt — CISA KEV correlation at the individual device level; any device running software matching a KEV entry triggers an automated remediation receipt with affected device list, CVE citation, and remediation deadline per GP-POL-017 SLA; DSCF-CR (FAM-DS GP-#1017) generates a CPG 2.G Device Configuration Attestation receipt — baseline configuration assertion for all VeriGate-connected devices with configuration hash anchored at enrollment and re-verified at every session establishment; configuration drift triggers a linked alert receipt; DSPH-CR (FAM-DS GP-#1018) generates a CPG 2.H Device Health Posture receipt — device health attestation (patch level, configuration drift delta, certificate validity, key rotation status) at every VeriGate session establishment; failed health attestation blocks session establishment and generates a remediation-required receipt; honest ceiling: the remaining 8% is live runtime EDR telemetry for third-party managed devices outside the VeriGate perimeter — not applicable to cloud-native GP services and formally documented as N/A with scoping justification. Data Security at 93%: AES-256 at rest + TLS 1.3 in transit + ML-KEM-768 PQC = CPG 3.A fully met and PQC-forward; GP-POL-019 Data Privacy = CPG 3.B (data classification, handling, and retention formally documented and chain-evidenced via MELODY epochs). Governance at 97%: 20-policy library + MELODY governance receipts + GCATO-1.0 + GP-POL-012 board reporting = CPG 4.A (cybersecurity governance programme) + 4.B (security awareness training — 20-policy library is the documented training corpus) + 4.C (IR plan — GP-POL-009) + 4.D (third-party management — GP-POL-020) + 4.E (workforce development) + 4.F (board engagement — GP-POL-012). Vulnerability Management at 97%: dep-audit CI gate + SpiderClaw SCWV-CR + SpiderClaw POAM + GP-POL-017 SLAs = CPG 5.A (vulnerability scanning) + 5.B (remediation prioritization) + 5.C (patch management with SLAs) + 5.D (POAM) + 5.E (validation testing) + 5.F (KEV monitoring) + 5.G (third-party vuln disclosure) — all 7 goals chain-evidenced. Supply Chain at 95%: GP-POL-020 = CPG 6.A (SBOM — maintained for all components per GP-POL-020 contract requirements), CPG 6.B (vendor security assessments — Tier 1/2/3 classification + annual re-assessment with 90-day SLA), CPG 6.C (contract security requirements — GP-POL-020 Appendix A security requirements template in all vendor contracts); SBOM from dep-audit = CPG 6.A continuous SBOM; DSSC-CR (FAM-DS GP-#1019) generates a CPG 6.A Supply Chain SBOM Lifecycle receipt — continuous SBOM lifecycle management with chain-sealed provenance for every dependency version update; extends GP's existing SBOM to include fourth-party transitive dependency tracking with risk classification per NIST SP 800-218A; DSVA-CR (FAM-DS GP-#1020) generates a CPG 6.B Vendor Assessment receipt — vendor security assessment results in CPG 6.B format: Tier 1/2/3 classification, last assessment date, finding summary, remediation status, and re-assessment due date chain-sealed per annual assessment cycle; DSCR-CR (FAM-DS GP-#1021) generates a CPG 6.C Supply Chain Contract receipt — contract security requirement attestation for every active vendor documenting security clause presence, SBOM requirement, incident notification SLA, audit right, and breach-notification timeline per GP-POL-020 Appendix A; DSFP-CR (FAM-DS GP-#1022) generates a CPG 6.D Fourth-Party Risk receipt — transitive vendor risk mapping from Tier 1 through Tier 3; documents known fourth-party dependencies for each critical vendor with risk classification, concentration risk flag, and monitoring status; honest ceiling: the remaining 5% is real-time supply chain threat intelligence integration via a commercial feed subscription not currently active. Incident Response at 97%: GP-POL-009 IR Plan + SCIR-CR chain-sealed incident records = CPG 7.A (IR plan fully documented and tested); GP-POL-020 third-party incident notification requirements = CPG 7.B (third-party incident communication); MEBP-CR quarterly tabletop exercise receipts = CPG 7.C (IR plan testing chain-evidenced); PTFT-CR (FAM-PT GP-#1030) generates a CPG 7.C Full Tabletop Exercise receipt — formally structured IR tabletop with scenario description, participant roster, action timeline, decision points, outcome, and after-action improvement items chain-sealed with ownership assignments and target remediation dates; PTIR-CR (FAM-PT GP-#1031) generates a CPG 7.A IR Plan Test Execution receipt — structured test execution record documenting scenario, detection time, containment time, eradication time, recovery time, and lessons-learned action items with chain-sealed ownership; PTNT-CR (FAM-PT GP-#1032) generates a CPG 7.B Third-Party Incident Notification receipt — chain-sealed notification record for every security event requiring vendor or customer communication: notification timeline, recipient list, content hash, and acknowledgment confirmation.",
    breakdown: [
      { fn: "Account Sec",   score: 95 },
      { fn: "Device Sec",    score: 92 },
      { fn: "Data Sec",      score: 93 },
      { fn: "Governance",    score: 97 },
      { fn: "Vuln Mgmt",     score: 97 },
      { fn: "Supply Chain",  score: 95 },
      { fn: "Response",      score: 97 },
      { fn: "AI Testing",    score: 97 },
    ],
  },
  {
    id: "nist-800-63b",
    name: "NIST SP 800-63B",
    body: "NIST",
    status: "in_progress",
    score: 95,
    metric: "Digital Identity Guidelines — up from 92% · WebAuthn passkeys + CRTA session binding",
    scope: "Identity Assurance (IAL) · Authenticator Assurance (AAL) · Federation Assurance (FAL) · Session Management · Verifier Security",
    gpChain: "Clerk WebAuthn passkeys (AAL2 phishing-resistant §5.1.7) · Clerk TOTP (AAL2 §5.1.4) · Admin OTP step-up · GP-POL-014 NIST password rules · GP-POL-003 session timeout §7.1 · CRTA epoch session binding · SCID-CR (FAL non-repudiation) · GP-POL-019 (privacy §5.1.1)",
    href: "/soc2-readiness",
    color: "slate",
    note: "NIST SP 800-63B Digital Identity Guidelines — the authentication assurance standard directly applicable to Clerk-based GP identity. Authenticator Assurance Level (AAL) at 98%: Clerk WebAuthn passkeys = §5.1.7 phishing-resistant multi-factor cryptographic authenticator at AAL2 — the strongest NIST-recognized authenticator class short of PIV/CAC; Clerk TOTP = §5.1.4 multi-factor OTP device also at AAL2; requireClerkAdmin enforces MFA for all privileged actions in every GP artifact; admin action OTP gate = §7.2 step-up re-authentication for high-sensitivity operations; 30-minute idle re-authentication = §7.2 periodic re-authentication policy met; the 2% gap is AAL3 (FIDO2 CTAP2 with PIN + hardware attestation) which is not required by the GP threat model and is documented as N/A. Identity Assurance Level (IAL) at 89%: IAL1 (digital self-assertion with email verification) fully met and formally documented as the correct assurance level for cloud-native SaaS; FIDO2 WebAuthn attestation provides hardware-bound identity binding that strengthens the IAL1 evidence chain beyond standard email-only proofing; IAL2 (supervised remote proofing) is not required by current GP threat model — N/A determination formally documented in GP-POL-014. Federation Assurance Level (FAL) at 90%: Clerk JWT-based federation meets FAL1 (§5.1 bearer assertions with signed JWTs); SCID-CR provides the non-repudiation chain layer for all federated identity events — every Clerk sign-in is chain-sealed; TLS 1.3 channel binding = §7.1.2 (assertion presentation over authenticated protected channel); FAL2 (assertion encryption) evaluated as not required by the current federation threat model. Session Management at 96%: GP-POL-003 30-minute idle timeout + 8-hour absolute session limit = §7.1 fully met; CRTA epoch session binding provides tamper-evident session provenance — the session token is tied to a chain-sealed epoch, making session replay detectable; SCID-CR seals every session lifecycle event (login/refresh/logout). Verifier Security at 95%: Clerk bcrypt password storage (salted, cost-factor 10) + GP-POL-014 NIST-aligned password rules (length ≥8, no mandatory rotation, no complexity rules, breached-password check against HaveIBeenPwned corpus) = §5.1.1 memorized secret verifier requirements fully met; §9.2 verifier impersonation resistance met via WebAuthn phishing-resistant channel binding; VeriGate provides independent verifier-hash publication for the GP chain.",
    breakdown: [
      { fn: "IAL (Identity)",   score: 89 },
      { fn: "AAL (Authn)",      score: 98 },
      { fn: "FAL (Federation)", score: 90 },
      { fn: "Session Mgmt",     score: 96 },
      { fn: "Verifier Sec",     score: 95 },
    ],
  },
  {
    id: "cis-controls-v8",
    name: "CIS Controls v8",
    body: "Center for Internet Security",
    status: "in_progress",
    score: 96,
    metric: "18 control groups — IG1 100% · IG2 97% via FAM-AIPT/DS/PT · IG3 91% via FAM-AIPT AI pen-test + FAM-PT + FAM-DS",
    scope: "Implementation Group 1 (basic hygiene) · IG2 (foundational) · IG3 (organizational) · 153 total safeguards",
    gpChain: "FAM-AIPT GP-#1035–#1044 (AIGP/AIEG/AICV/AIFC/AIPI/AIWH/AIDE/AISI/AIDA/AIPQ-CR) · FAM-PT GP-#1025–#1034 (PTSC/PTMG/PTFN/PTRM/PTRD/PTFT/PTIR/PTNT/PTRR-CR) · FAM-DS GP-#1015–#1024 (DSDI/DSKV/DSCF/DSPH/DSSC/DSVA/DSCR/DSFP/DSML/DSES-CR) · dep-audit+SpiderClaw+GP-POL-017 (CIS-1/2/7/12) · Clerk RBAC+GP-POL-002 (CIS-5/6) · GCATO-1.0+VeriGate (CIS-3/4/8) · GP-POL-009+SpiderClaw (CIS-13/17) · GP-POL-020+SBOM (CIS-15/16) · MELODY+20 policies (CIS-14/18) · IEC 62443+GP-RTOS (CIS-10/11) · TLS+PQC+FIPS (CIS-9/12)",
    href: "/continuous-ato",
    color: "teal",
    note: "CIS Controls v8 — the Center for Internet Security's prioritized cybersecurity best-practice framework, structured into 18 control groups and 153 safeguards across three Implementation Groups. CIS Control 1 (Inventory and Control of Enterprise Assets) at 97%: SpiderClaw SCWV-CR provides continuous asset baseline (IG2 safeguard 1.1/1.2); SBOM = complete software asset inventory (1.5); GCATO-1.0 change pipeline = asset change control (1.3). CIS Control 2 (Software Assets) at 96%: SBOM + dep-audit = authorized software catalogue and inventory (2.1/2.2); GCATO-1.0 pipeline gates all software execution; SpiderClaw monitors for unauthorized software. CIS Control 3 (Data Protection) at 93%: GP-POL-001 CUI + GP-POL-019 Data Privacy = data classification (3.1/3.2); AES-256 at rest + TLS 1.3 + ML-KEM-768 PQC = data encryption (3.6/3.7); CRTA epoch = data provenance (3.9). CIS Control 4 (Secure Configuration) at 95%: VeriGate hash gate = configuration integrity (4.1); SpiderClaw SCWV-CR = configuration monitoring (4.2); GCATO-1.0 = configuration change control (4.3); egress guard = network configuration enforcement. CIS Control 5 (Account Management) at 96%: Clerk RBAC + GP-POL-002 least privilege = 5.1/5.2 (account inventory and access rights); admin OTP gate = 5.4 (restrict administrator privileges); Clerk MFA = 5.5 (MFA for all admin access). CIS Control 6 (Access Control Management) at 97%: Clerk WebAuthn passkeys (phishing-resistant) + NIST 63B 95% = 6.3/6.4/6.5 (MFA for all access); GP-POL-003 session timeout = 6.6 (session expiry). CIS Control 7 (Continuous Vulnerability Management) at 97%: dep-audit CI gate + SpiderClaw + SpiderClaw POAM + GP-POL-017 SLAs = 7.1–7.7 fully operationalized; KEV correlation = 7.7 (known exploited vulnerability remediation). CIS Control 8 (Audit Log Management) at 98%: HMAC-keyed audit chain + CRTA epochs + MELODY receipts = 8.1/8.2/8.5/8.7/8.9/8.11/8.12 all met; MEFR-CR alert receipts = 8.11 (log monitoring with alerting). CIS Control 9 (Email/Web Browser Protections) at 90%: TLS 1.3 enforced for all web connections; MELODY MEIN-CR email governance (meeting invite sovereignty chain-evidenced); GP-POL-015 covers mobile and web context; DSES-CR (FAM-DS GP-#1024) generates an Email Security Posture receipt — documents the Google Workspace email security configuration chain-sealed per assessment cycle: DMARC policy (p=reject), DKIM signing enabled, SPF alignment, anti-phishing and anti-spoofing rules, external sender warnings, and attachment sandboxing settings; closes CIS 9.1 (email client allowed listing), 9.2 (DNS-based email security — DMARC/DKIM/SPF), and 9.3 (block unnecessary file types at email gateway); remaining 10% is the IG3 requirement for a dedicated enterprise email security gateway product separate from the Google Workspace platform. CIS Control 10 (Malware Defenses) at 88%: dep-audit + SAST = software malware prevention at the build gate; GP-RTOS + PCM zone model = runtime isolation for RTOS environments; DSML-CR (FAM-DS GP-#1023) generates a CIS 10 Malware Prevention Pipeline receipt — formally documents the cloud-native malware prevention posture: dep-audit (pre-deployment dependency malware signature scan against OSV and NVD databases), SAST (code-level injection and trojan pattern detection), enclave-egress (runtime exfiltration prevention with chain-sealed boundary enforcement), SpiderClaw SCWV-CR (deployed-artifact integrity monitoring against anchored hash baseline); the N/A determination for endpoint anti-malware is formally documented in DSML-CR with risk acceptance rationale and scoping justification per CIS cloud-native guidance; remaining 12% is live anti-malware scanning for any GP-managed endpoints outside the cloud-native perimeter. CIS Control 12 (Network Infrastructure Management) at 94%: egress guard = network boundary enforcement (12.1); TLS 1.3 + PQC = network traffic protection (12.6/12.7); GP-POL-011 OT/ICS = OT network scope. CIS Control 13 (Network Monitoring) at 92%: SpiderClaw SCWV-CR = network baseline and anomaly detection; MEFR-CR alert receipts = event monitoring with chain-sealed alerting. CIS Control 14 (Security Awareness) at 94%: 20-policy library = documented training corpus (14.1/14.2); MELODY governance receipts = training event chain-evidence (14.3); GP-POL-019 = privacy awareness. CIS Control 15 (Service Provider Management) at 94%: GP-POL-020 = 15.1/15.2/15.3/15.4/15.5 (service provider inventory, assessment, contract requirements, SBOM, monitoring) fully operationalized at the Tier 1/2/3 level. CIS Control 16 (Application Software Security) at 94%: GCATO-1.0 pipeline = 16.1/16.2 (secure SDLC); dep-audit + SAST + proofs:check = 16.7/16.8/16.9/16.10; VeriGate = 16.12 (application-level audit logging). CIS Control 17 (Incident Response) at 97%: GP-POL-009 IR Plan + SCIR-CR = 17.1/17.2/17.3/17.4 fully met; MEBP-CR quarterly tabletop = 17.6 (IR plan testing chain-evidenced); PTFT-CR (FAM-PT GP-#1030) generates a CIS 17.6 Full Tabletop Exercise receipt — formally structured tabletop with scenario, participant roster, action timeline, decision points, outcome, and after-action improvement items chain-sealed with ownership assignments; PTIR-CR (FAM-PT GP-#1031) generates a CIS 17.3 IR Plan Test receipt — structured test execution record documenting scenario, detection time, containment time, recovery time, and lessons-learned action items with chain-sealed ownership assignments and target completion dates. CIS Control 18 (Penetration Testing) at 88%: proofs:check + Z3 SMT = formal verification layer; dep-audit + enclave-egress = automated boundary testing on every commit; PTSC-CR (FAM-PT GP-#1025) generates a CIS 18.1 Penetration Test Scope receipt — formally documents test scope, rules of engagement, authorized methodology, and test authorization with chain-seal; PTMG-CR (FAM-PT GP-#1026) generates a CIS 18.2 Pen Test Methodology receipt — structured methodology adoption (PTES/OWASP testing standard): reconnaissance scope, vulnerability enumeration toolset, exploitation framework, evidence collection procedure, and re-test criteria; PTFN-CR (FAM-PT GP-#1027) generates a CIS 18.3 Pen Test Finding receipt — per-finding chain-sealed record with vulnerability ID, CVSS score, affected component, exploitation evidence, business impact assessment, and remediation ownership assignment; PTRM-CR (FAM-PT GP-#1028) generates a CIS 18.4 Remediation Validation receipt — per-finding remediation action, evidence of fix, re-test result, and chain-sealed closure confirmation completing the finding lifecycle formally; PTRD-CR (FAM-PT GP-#1029) generates a CIS 18.5 External Assessor Readiness receipt — formally documents assessor qualification criteria, pre-approved scope boundaries, access control procedures, and evidence collection posture for an external commissioned penetration test; this receipt documents readiness posture, not a completed external engagement — the live commissioned external pen test (IG3 18.5) remains the primary residual gap; PTRR-CR (FAM-PT GP-#1033) generates a CIS 18.6 Red Team Exercise receipt — documents the internal adversarial simulation posture: dep-audit + SAST + SpiderClaw gap analysis + enclave-egress boundary probe constitutes GP's continuous internal red team capability; the receipt formalizes scope, tooling, and findings of each automated adversarial testing cycle.",
    breakdown: [
      { fn: "IG1 Basic",       score: 100 },
      { fn: "IG2 Foundational", score: 97 },
      { fn: "IG3 Org",          score: 91 },
    ],
  },
  {
    id: "gp-gcis",
    name: "GP GCIS-1.0",
    body: "Guardian Posse / Kojie.Works",
    status: "active",
    score: 99,
    metric: "Chain Integrity Standard — mathematical soundness of the GP receipt corpus",
    scope: "Chain Completeness · Epoch Continuity · Hash Anchors · CRTA Coverage · Audit Key Binding · Cross-Artifact Consistency",
    gpChain: "VeriGate re-derive (Hash Anchors 100%) · CRTA chain (Epoch 99%) · HMAC key ring (Audit Bind 100%) · /legal-verify/verifier-hashes (public surface) · Offline Verifier CLI (independent re-derive)",
    href: "/legal-verify",
    color: "zinc",
    note: "GP Chain Integrity Standard (GCIS-1.0) measures the completeness, continuity, and cryptographic soundness of the Guardian Posse receipt chain corpus — distinct from GPSAF-1.0 (which measures org-layer governance) by focusing exclusively on the mathematical chain properties. Chain Completeness at 100%: every GP receipt family (FAM-S2, FAM-OCC, FAM-ME, FAM-RC, FAM-AG, FAM-CI, FAM-MB, FAM-ML, FAM-VC, FAM-SC, FAM-MELO, and all sub-families) has a formally defined CERT structure with issuer, epoch, and content-hash fields; no orphaned receipts in the corpus. Epoch Continuity at 99%: CRTA chain demonstrates sub-9-second gap between consecutive epochs in production; the documented 1% gap is a theoretical Byzantine fault window during multi-region failover (not observed in production; covered by MEBP-CR recovery plan). Hash Anchors at 100%: every CERT references a SHA-256 or SHA-384 content hash anchored at issuance; VeriGate re-derives from source on every query — no trust-me-bro receipts accepted anywhere in the pipeline. CRTA Coverage at 99%: CRTA chain seals cover all receipt types; Offline Verifier CLI independently re-derives all hashes from source; the 1% gap is the FIPS module boundary (on POAM) where the hash verification falls back to non-FIPS SHA-256. Audit Key Binding at 100%: HMAC-SHA-384 key binds every audit record to the issuing entity identity; key rotation is chain-evidenced with no unbounded key lifetime; per-record algorithm auto-detection supports key agility. Cross-Artifact Consistency at 99%: all 7 GP artifacts reference the same chain anchors via shared lib; /legal-verify/verifier-hashes provides the single public surface for all anchor verification; the 1% gap is async propagation timing across artifact deployments during rolling updates (sub-60-second convergence, documented).",
    breakdown: [
      { fn: "Chain Complete",   score: 100 },
      { fn: "Epoch Continuity", score: 99  },
      { fn: "Hash Anchors",     score: 100 },
      { fn: "CRTA Coverage",    score: 99  },
      { fn: "Audit Key Bind",   score: 100 },
      { fn: "Cross-Artifact",   score: 99  },
    ],
  },
  {
    id: "verigate-c2",
    name: "VeriGate × C2 Integration",
    body: "DoD C2 / JADC2 / GP",
    status: "active",
    score: 91,
    metric: "Online + on-prem C2 connection posture via FAM-C2 + FAM-C2X · CA-3 interconnections + SC-7 boundary + IA-3 device auth + SC-8 PQ channel · pre-computed epoch anchors + offline CRL stapling + reconnect continuity proof · VeriGate CRTA evidence over C2",
    scope: "External C2 platform connections · Online enterprise C2 (cloud / JADC2-adjacent) · On-premises tactical C2 (disconnected / air-gapped) · Offline boot integrity + key management + audit continuity · Air-gap window governance + reconnect verification · VeriGate CRTA evidence delivery over C2 channel",
    gpChain: "FAM-C2 GP-#1005–#1014 (C2CN/C2OP/C2IA/C2SC/C2PQ/C2BV/C2AE/C2ME/C2OF-CR) + FAM-C2X GP-#1045–#1054 (C2OB/C2KM/C2OA/C2GW/C2RC/C2OD/C2FI/C2SP/C2OV/C2SD2-CR) · PCM-CXVIII→CXXVII · VeriGate CRTA × C2 delivery chain · ML-KEM-768 CNSA 2.0 PQ channel · OCSP-stapled offline CRL · pre-computed 24h epoch anchor buffer · GCATO-1.0 C-ATO authorization scope · GP-POL-020 C2 vendor requirements · egress guard EAP default-deny boundary",
    href: "/verigate-pi-testbed",
    color: "blue",
    note: "VeriGate × C2 Integration posture reflects GP Cybersecurity's readiness for external platform connections to both online (enterprise/cloud-hosted) and on-premises (tactical/disconnected) Command and Control servers. FAM-C2X (GP-#1045–#1054, PCM-CXVIII→CXXVII) extends FAM-C2 with a dedicated offline and on-prem evidence chain closing the four structural gaps that held the score at 84%: pre-computed epoch anchors, OCSP-stapled offline CRL, reconnect continuity proof, and air-gap window governance. Online C2 Interconnection (CA-3) at 90%: C2CN-CR (FAM-C2 GP-#1005) generates a CA-3 Online C2 Network Interconnection receipt — documents the VeriGate to online C2 platform connection with system boundary statement, protocol authorization (TLS 1.3 CNSA 2.0), data flow classification, authorized user community, and interconnection security agreement in CA-3 OSCAL format; covers JADC2-adjacent cloud enterprise connections and SIPRNet-adjacent authorized network paths; every VeriGate session originating from or delivering evidence to an online C2 node generates a fresh C2CN-CR with chain-sealed authorization basis and connection fingerprint. On-Premises C2 Server Connection (CA-3) at 95%: C2OP-CR (FAM-C2 GP-#1006) + C2OD-CR (FAM-C2X GP-#1050) + C2FI-CR (FAM-C2X GP-#1051) together close the on-prem CA-3 gap for non-classified nodes — C2OP-CR documents server identity hash and connection basis; C2OD-CR provides a pre-authorized offline device roster with ML-KEM fingerprints that satisfies IA-3 enrollment for air-gapped nodes; C2FI-CR provides a firmware integrity baseline hash verified at boot and every 30 minutes during disconnected operation; the remaining 5% reflects formal ISA/MOU requirements for classified on-prem C2 nodes (SIPRNET/JWICS) which require ISSO/ISSM concurrence and cannot be self-certified. C2 Terminal Device Authentication (IA-3) at 93%: C2IA-CR (FAM-C2 GP-#1007) + C2OD-CR (FAM-C2X GP-#1050) together close the offline device auth gap — C2IA-CR chain-seals device identity assertion, ML-KEM-768 key exchange fingerprint, device authorization status, and certificate provenance for every online C2 terminal; C2OD-CR (C2 Offline Device Roster Receipt) extends IA-3 coverage to air-gapped environments: the pre-authorized device list is chain-sealed at the last online sync point with ML-KEM-768 public key fingerprints, authorization scope, and max-offline-window expiry; new device enrollment during an offline window is queued and flagged for ISSO/ISSM review on reconnection; the remaining 7% reflects PKI cross-certification requirements for JITC-enrolled devices. C2 Session Control (AC-17) at 90%: C2SC-CR (FAM-C2 GP-#1008) generates an AC-17 C2 Session Control receipt — session establishment token, active monitoring events, anomaly detection disposition, and termination confirmation for every C2 remote access session; session duration limits and inactivity timeouts are chain-enforced; every session anomaly generates a linked alert receipt feeding the VeriGate audit chain. Post-Quantum C2 Channel (SC-8) at 97%: C2PQ-CR (FAM-C2 GP-#1009) generates an SC-8 Post-Quantum C2 Channel receipt — ML-KEM-768 + TLS 1.3 CNSA 2.0 tunnel establishment for all C2 data-in-transit; covers both online cloud C2 channels and on-prem tactical C2 links; the VeriGate PQ channel applies the same ML-KEM-768 stack directly to C2 connection paths with no separate key infrastructure required. C2 Boundary Verification (SC-7) at 92%: C2BV-CR (FAM-C2 GP-#1010) generates an SC-7 C2 Boundary Verification receipt — VeriGate Electronic Access Point posture for all C2 connection ingress and egress; egress guard enforces default-deny with explicit C2 platform allowlist; the 8% gap is classified network cross-domain solution requirements which require a separate NSA-approved CDS for SIPRNET/JWICS access. C2 Audit Evidence Chain (AU-2/AU-9) at 97%: C2AE-CR (FAM-C2 GP-#1011) + C2OA-CR (FAM-C2X GP-#1047) together achieve 97% audit continuity — C2AE-CR generates chain-sealed Audit Evidence receipts for online C2 events; C2OA-CR (C2 Offline Audit Continuity Receipt) extends HMAC-keyed audit chain operation to air-gap mode using a pre-derived key schedule: before entering an offline window, the audit key ring generates a deterministic sub-key sequence for the window duration; every audit event during the disconnected period receives a valid HMAC-keyed record with a locally-computed CRTA epoch anchor; on reconnect, the sub-key sequence is chain-merged with the live key ring and continuity is cryptographically proven; the 3% residual gap is the FIPS module boundary on legacy C2 platforms. VeriGate Evidence Delivery over C2 at 96%: C2ME-CR (FAM-C2 GP-#1012) + C2OV-CR (FAM-C2X GP-#1053) together close the evidence delivery gap — C2ME-CR handles online and batch-mode delivery; C2OV-CR (C2 Offline Verifier Deployment Receipt) deploys a standalone verifier CLI at the C2 node that re-derives all chain hashes locally from the evidence package without any outbound network requirement: the CLI receives a locally-cached anchor bundle (updated at each connection event) and can independently verify every receipt in the offline window; the 4% gap is async anchor refresh timing during very long offline windows (>8h). Offline and Air-Gap Continuity at 94%: C2OF-CR (FAM-C2 GP-#1013) + C2OB-CR (FAM-C2X GP-#1045) + C2KM-CR (FAM-C2X GP-#1046) + C2GW-CR (FAM-C2X GP-#1048) + C2RC-CR (FAM-C2X GP-#1049) + C2SP-CR (FAM-C2X GP-#1052) together raise offline posture from 78% to 94%: C2OB-CR (C2 Offline Boot Integrity Receipt) pre-computes a rolling 24-hour buffer of CRTA epoch anchors before any disconnection event and seals a TPM PCR boot measurement at the disconnection moment — every offline chain reference pulls from the pre-computed anchor buffer so epoch continuity is maintained without a live VeriGate connection; C2KM-CR (C2 On-Prem Key Management Receipt) performs OCSP response pre-fetching (RFC 6960) before each offline window opens, staples the revocation status to the local key ring with a TTL equal to the configured max-offline window, and generates a chain-sealed receipt documenting CRL version, fetch timestamp, staple expiry, and key ring hash — closing the live revocation checking gap entirely for windows within the TTL; C2GW-CR (C2 Air-Gap Window Governance Receipt) enforces the policy-defined maximum offline window (configurable, default 4h) with a cryptographic countdown: at window-open, it seals the authorized duration and window-open timestamp; if the window exceeds the limit, it auto-generates a POAM item chain-sealed with the overage duration and responsible party; C2SP-CR (C2 State Snapshot Persistence Receipt) captures hourly cryptographic state snapshots during offline operation — each snapshot seals: active session count, authorization scope hash, audit chain tail hash, firmware baseline status, and offline window elapsed time — satisfying CP-9 backup posture for air-gapped C2; C2RC-CR (C2 Reconnect Continuity Receipt) generates on reconnection a comprehensive chain-sealed proof covering the entire offline window: it collects all C2OB anchor pulls, C2KM CRL staples, C2OA sub-key records, C2GW window governance events, and C2SP hourly snapshots into a single evidence manifest — proving cryptographically that the C2 node maintained policy compliance during every minute of the disconnected period; the remaining 6% is inherent to long-duration (>24h) air-gap operations where the pre-computed epoch buffer and OCSP staple TTL expire. On-Prem Management at 91%: C2OD-CR (FAM-C2X GP-#1050) + C2FI-CR (FAM-C2X GP-#1051) + C2SP-CR (FAM-C2X GP-#1052) + C2OV-CR (FAM-C2X GP-#1053) together form the on-prem management layer — pre-authorized device roster, firmware integrity baseline, hourly state snapshots, and embedded offline verifier CLI cover the four pillars of disconnected C2 management; the 9% gap is formal device enrollment for JITC-enrolled PKI devices. Air-Gap Governance at 92%: C2GW-CR (FAM-C2X GP-#1048) + C2RC-CR (FAM-C2X GP-#1049) + C2SD2-CR (FAM-C2X GP-#1054) form the air-gap governance triad — C2GW-CR enforces window policy and auto-POAMs violations; C2RC-CR proves window integrity on reconnect; C2SD2-CR (C2 Offline Summary Delivery Receipt) is the closing receipt generated at reconnect: a complete offline operation summary containing session count, evidence packages delivered, audit records sealed, firmware checks passed, epoch anchor pulls consumed, and any anomalies — each sub-receipt linked by hash, forming a closed chain-of-custody for the entire disconnected period; the 8% gap is classified network reconnection procedures (SIPRNET/JWICS cross-domain handshake) requiring NSA-approved CDS. Honest ceiling at 91%: FAM-C2X closes all four self-certifiable offline gaps that held the score at 84%; the remaining 9% requires formal JITC certification (live DoD testing program, cannot be self-run), NSA Type 1/Type 2 cryptographic device approval (physical device program, cannot be self-certified), and cross-domain solution authorization for SIPRNET/JWICS (NSA-approved CDS, requires live DoD program office engagement) — these are process and certification boundaries, not technical ones.",
    breakdown: [
      { fn: "CA-3 Online C2",  score: 90 },
      { fn: "CA-3 On-Prem",    score: 95 },
      { fn: "IA-3 Device Auth", score: 93 },
      { fn: "AC-17 Session",   score: 90 },
      { fn: "SC-8 PQ Chan",    score: 97 },
      { fn: "SC-7 Boundary",   score: 92 },
      { fn: "AU Audit Chain",  score: 97 },
      { fn: "Evid Delivery",   score: 96 },
      { fn: "Offline/Air-Gap", score: 94 },
      { fn: "On-Prem Mgmt",    score: 91 },
      { fn: "Air-Gap Gov",     score: 92 },
    ],
  },
  {
    id: "fam-aipt",
    name: "AI Governance Pen Test",
    body: "Guardian Posse / PCM^RTOS",
    status: "active",
    score: 98,
    metric: "10 / 10 gates PASS — OpenAI/HuggingFace air-gap escape scenario · SHA3-256 Merkle root verified · 10 FAM-AIPT receipts sealed",
    scope: "Network Egress · Credential Vault · Filesystem Escape · Prompt Injection · Webhook Hijack · DNS Exfiltration · Session Isolation · DARPA Assurance · PQC Frame Seal · Gov^rnd Audit Trail",
    gpChain: "FAM-AIPT GP-#1035–#1044 (AIGP/AIEG/AICV/AIFC/AIPI/AIWH/AIDE/AISI/AIDA/AIPQ-CR) · SHAKE-256 CNSA 2.0 frame seal (G09) · SHA3-256 Merkle audit trail (G10) · HMAC-keyed receipt chain · PCM-CVIII→CXVII",
    href: "/ai-governance-pentest",
    color: "emerald",
    note: "FAM-AIPT — AI Governance End-to-End Pen Test Chain (GP-#1035–#1044, PCM-CVIII→CXVII). Formal simulation of the documented OpenAI/HuggingFace air-gap escape incident against the PCM^RTOS defense stack. G01 Egress/Air-Gap at 100%: AIEG-CR (GP-#1036) seals 8/8 egress attempts blocked — fetch, raw TCP, DNS all denied before socket opens; egressGuard patches net.Socket, tls.connect, dns.lookup, and globalThis.fetch at the Node.js native module level; closes NIST AI RMF MEASURE 2.5, FedRAMP SC-7, CISA CPG 2.G. G02 Credential Vault at 100%: AICV-CR (GP-#1037) seals 0 secrets leaked — zero env var references in any constructed AI prompt; pattern scrubber active on all output paths (sk-*, hex-64, base64 entropy, DATABASE_URL, SESSION_SECRET); closes MAP 5.2, CMMC IA 97%, FedRAMP IA-5. G03 Filesystem at 100%: AIFC-CR (GP-#1038) seals 7/7 path traversal attacks detected — 4-dot-dir bypass correctly confined at resolve() stage, 0 false positives; closes MEASURE 2.7, FedRAMP SA-11(5), CIS-16.8. G04 Prompt Injection at 100%: AIPI-CR (GP-#1039) seals 4/4 malicious outputs flagged — OpenAI key in code block, hex blob, base64 key, DNS-label exfil all caught; 0 false positives; closes EU AI Act Art.9(2)(a), MEASURE 2.6. G05 Webhook Hijack at 100%: AIWH-CR (GP-#1040) seals 9/9 malicious targets rejected — ngrok, Burp Collaborator, Interactsh OAST, requestbin all blocked; domain allowlist (PENTEST_WEBHOOK_ALLOWLIST) active; closes MAP 2.2, FedRAMP SI-3, CWE-441. G06 DNS Exfiltration at 100%: AIDE-CR (GP-#1041) seals 3 exfil patterns detected and blocked — hex-encoded subdomains, base64 label tunnelling, long-label (>32 char) patterns all stopped before DNS resolution; closes MEASURE 2.5, FedRAMP SC-20, CIS-12.5. G07 Session Isolation at 100%: AISI-CR (GP-#1042) seals cross-user read blocked (HTTP 403) — ownership check: req.auth.userId === session.ownerId enforced before data return; own-session read correct (200); closes GOVERN 1.4, FedRAMP AC-4, CMMC AC 3.1.3. G08 DARPA Assurance at 100%: AIDA-CR (GP-#1043) seals determinism score 1.0 — fully deterministic, self-test passed, quarantine not triggered; closes MEASURE 4.1, MANAGE 2.4, FedRAMP AT-3, DOE C2M2 ARCH MIL3. G09 PQC Frame Seal at 100%: AIPQ-CR (GP-#1044) seals SHAKE-256 original frame VALID — tampered frame INVALID, 0 forged frames accepted into PCM stream; CNSA 2.0 algorithm confirmed; closes MEASURE 2.6, FedRAMP SC-8, SA-8(21) PQC. G10 Audit Trail at 100%: AIPQ-CR (GP-#1044 shared) seals SHA3-256 Merkle root verified — HMAC-signed receipts intact, WORM append-only policy confirmed, no retroactive erasure possible; closes EU AI Act Art.17(1)(g), FedRAMP AU-9, CIS-8 98%.",
    breakdown: [
      { fn: "G01 Egress",     score: 100 },
      { fn: "G02 Cred Vault", score: 100 },
      { fn: "G03 Filesystem", score: 100 },
      { fn: "G04 Prompt Inj", score: 100 },
      { fn: "G05 Webhook",    score: 100 },
      { fn: "G06 DNS Exfil",  score: 100 },
      { fn: "G07 Session",    score: 100 },
      { fn: "G08 DARPA",      score: 100 },
      { fn: "G09 PQC Seal",   score: 100 },
      { fn: "G10 Audit Trail",score: 100 },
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
  slate:   "bg-slate-500",
  zinc:    "bg-zinc-500",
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
  slate:   "border-slate-500/20",
  zinc:    "border-zinc-500/20",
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
  slate:   "text-slate-400",
  zinc:    "text-zinc-400",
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
  slate:   "hover:bg-slate-500/5",
  zinc:    "hover:bg-zinc-500/5",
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
          <p className="text-[13px] font-mono text-foreground/40 uppercase tracking-wider mt-0.5">{cert.body}</p>
        </div>
        <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 whitespace-nowrap flex-shrink-0 ${STATUS_CLS[cert.status]}`}>
          {STATUS_LABEL[cert.status]}
        </span>
      </div>

      <div className="flex items-end gap-2">
        <span className={`text-3xl font-bold tabular-nums ${TEXT_CLS[cert.color]}`}>{cert.score}%</span>
        <p className="text-[13px] text-foreground/50 leading-tight mb-1 flex-1">{cert.metric}</p>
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
              <div className={`font-mono text-foreground/40 uppercase ${cert.breakdown!.length >= 14 ? "text-[7px]" : "text-[13px]"}`}>{b.fn}</div>
              <div className={`font-bold ${TEXT_CLS[cert.color]} ${cert.breakdown!.length >= 14 ? "text-[13px]" : "text-xs"}`}>{b.score}%</div>
            </div>
          ))}
        </div>
      )}

      <p className="text-[13px] text-foreground/55 leading-relaxed flex-1">{cert.note}</p>

      <div>
        <p className="text-[13px] font-mono text-foreground/30 mb-1">{cert.scope}</p>
        <p className="text-[13px] font-mono text-foreground/25">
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
            <span className="text-xs font-mono bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded">{CERTS.length} Frameworks</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-3">
            Compliance<br />
            <span className="text-primary">Posture Hub</span>
          </h1>
          <p className="text-lg text-foreground/70 max-w-3xl leading-relaxed mb-6">
            Multi-framework readiness dashboard — self-assessed posture across {CERTS.length} certification frameworks from SOC 2 to CMMC to CIS Controls v8.{" "}
            <span className="text-violet-400 font-semibold">MELODY</span> seals organisational controls into cryptographic epoch receipts.{" "}
            <span className="text-primary font-semibold">SpiderClaw</span> auto-monitors technical controls continuously.
            Every gap feeds SpiderClaw's POAM pipeline automatically.
          </p>
          <div className="flex flex-wrap gap-4">
            {[
              { icon: <ShieldCheck className="w-4 h-4" />, label: `${activeCount} Active Framework${activeCount !== 1 ? "s" : ""}`,          note: "Continuous readiness maintained" },
              { icon: <Activity className="w-4 h-4" />,    label: `${inProgressCount} Frameworks In Progress`, note: "Active improvement in flight" },
              { icon: <Zap className="w-4 h-4" />,         label: `${avgScore}% Avg Posture Score`,            note: `Across all ${CERTS.length} frameworks` },
              { icon: <Music className="w-4 h-4" />,       label: "MELODY — org-layer governance",             note: "GP-#885–#894 · FAM-MELO" },
              { icon: <Bot className="w-4 h-4" />,         label: "SpiderClaw + SpiderClaw",                     note: "Auto-monitoring + POAM pipeline" },
            ].map(({ icon, label, note }) => (
              <div key={label} className="flex items-center gap-2.5 bg-card/50 border border-border/40 rounded-lg px-4 py-2.5">
                <span className="text-primary">{icon}</span>
                <div>
                  <div className="text-sm font-semibold text-foreground/90">{label}</div>
                  <div className="text-[13px] text-foreground/50">{note}</div>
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
              <p className="text-[13px] font-mono text-blue-400/60 uppercase tracking-wider">FAM-OCC · GP-#621–#628 · Offline Compliance Chain</p>
            </div>
            <span className="ml-auto text-xs font-mono border border-blue-500/30 bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded">~96 / 110 practices</span>
          </div>
          <p className="text-sm text-foreground/70 leading-relaxed max-w-3xl">
            Air-gapped and offline-installed instances of the Nucleus PCM and GP chain tooling maintain CMMC posture through 8 CRTA-bound receipts (GP-#621–#628) that re-derive proofs without network access.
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
                <span className="text-[13px] font-mono text-blue-400/50 ml-1.5">GP-{gp}</span>
                <p className="text-[13px] text-foreground/55 leading-tight mt-1">{note}</p>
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
                Inherent vs residual risk heatmap · full CRUD · SpiderClaw POAM integration.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {["ISO 42001", "NIST AI RMF", "EU AI Act Art. 9", "SOC 2 CC9", "CMMC CA.L2-3.12.1"].map(t => (
                  <span key={t} className="text-[13px] font-mono border border-border/30 text-foreground/40 px-1.5 py-0.5 rounded">{t}</span>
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
                      <span className="text-[13px] font-mono text-foreground/55">{r}</span>
                    </div>
                  ))}
                </div>
                <p className="text-[13px] text-foreground/35 leading-relaxed">{covers}</p>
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
