import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, ArrowRight, CheckCircle2, ExternalLink,
  ShieldCheck, Cpu, Network, Layers, Zap, Building2,
  Star, Lock, Globe, Radio, WifiOff, Atom, Shield, Download,
} from "lucide-react";
// NOTE: Do NOT import useClerk/useUser from @clerk/react directly in page
// components — those hooks throw on the Pi (no ClerkProvider). Use useAuth()
// from @/lib/authContext instead, which is always safe.
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";

const teal    = "#00c8a0";
const gold    = "#d4a843";
const violet  = "#a78bfa";
const blue    = "#60a5fa";
const indigo  = "#818cf8";
const amber   = "#f59e0b";
const crimson = "#ef4444";
const emerald = "#34d399";
const bg     = "#04080e";
const card   = "#0a0f18";
const cardDp = "#070b14";
const border = "rgba(255,255,255,0.14)";
const muted  = "rgba(255,255,255,0.82)";
const text   = "#ffffff";

type ServiceId =
  | "platform"
  | "pilot"
  | "professional"
  | "spiderclaw"
  | "verigate"
  | "bfs"
  | "sovereign-comms"
  | "nucleus-codec"
  | "drone-isr"
  | "critical-infra"
  | "doe-readiness"
  | "marssim-site"
  | "project-controls"
  | "nuclear-ops"
  | "ai-biz-ops";

interface Service {
  id: ServiceId;
  tag: string;
  icon: React.ElementType;
  accentColor: string;
  headline: string;
  subline: string;
  price: string;
  priceSub: string;
  betaPricing?: boolean;
  evidenceDomain?: string; // links to /api/evidence-packages/:domain
  pillars: string[];
  ctaLabel: string;
  ctaHref: string;
  ctaExternal?: boolean;
  detail: {
    intro: string;
    bullets: string[];
    note?: string;
  };
}

const SERVICES: Service[] = [
  {
    id: "platform",
    tag: "PLATFORM · SAAS",
    icon: Layers,
    accentColor: teal,
    headline: "Guardian QS Platform",
    subline: "Nuclear D&D project management — verified by four independent AI agents.",
    price: "Contact BFS",
    priceSub: "pricing confirmed soon",
    pillars: ["MARSSIM surveys", "FSS reports", "4× AI consensus", "PCM chain"],
    evidenceDomain: "cmmc-l2",
    ctaLabel: "Contact BFS →",
    ctaHref: "/?upgrade=1",
    detail: {
      intro: "A full nuclear decommissioning project management platform built clause-by-clause from MARSSIM, NUREG-1575, and 10 CFR 20.1402. Every regulated number is computed from the cited standard — not inferred by an LLM.",
      bullets: [
        "MARSSIM-native survey management: survey units, DCGLs, FSS reports",
        "4× independent AI agent consensus (CV ≤ 1%, Fleiss' κ ≥ 0.75) — hallucinations caught in quorum",
        "SHA-256 Merkle-rooted evidence bundle ships with every report",
        "PCM^RTOS governance chain seals every project action",
        "SpiderClaw offline CMMC compliance monitor — included",
        "VeriGate cryptographic media receipts — included",
        "Radiation dose tracking, ALARA dashboard, waste characterization",
        "Full project controls: schedule, cost, variations, submittals, RFIs",
        "Monthly plan · cancel anytime. Annual plan locks Q3 2026 pricing.",
      ],
      note: "Free demo mode available — full UI, no signup required. Use the Live Demo link on the home page.",
    },
  },
  {
    id: "pilot",
    tag: "WHITE-LABEL · ESSENTIALS",
    icon: Building2,
    accentColor: gold,
    headline: "White Label Essentials",
    subline: "Deploy the full Guardian Posse stack under your brand — up to 5 facilities, 12-month license.",
    price: "Contact BFS",
    priceSub: "annual license · unlimited users per site",
    pillars: ["5 facility deployments", "Full GP stack", "SpiderClaw + VeriGate", "Signed agreement 2 BD"],
    evidenceDomain: "platform-full",
    ctaLabel: "Engage White Label →",
    ctaHref: "/partners/whitelabel-program",
    detail: {
      intro: "White Label Essentials gives engineering firms, consultancies, and federal integrators the complete Guardian Posse governance stack — SpiderClaw, AIGoverner™ RTOS, VeriGate, PCM^RTOS chain — deployed under your brand across up to 5 nuclear, defense, or DOE facility engagements.",
      bullets: [
        "Up to 5 nuclear / defense / DOE / OT facility deployments",
        "12-month white-label license — full Guardian Posse stack",
        "SpiderClaw offline CMMC continuous monitor included",
        "VeriGate cryptographic evidence chain on every deliverable",
        "AIGoverner™ RTOS integration + OTComply SDK Bridge",
        "PCM^RTOS governance chain seals every project action under your brand",
        "Your brand on all reports, portals, and compliance evidence bundles",
        "Dedicated onboarding call + integration playbook",
        "Signed Partner Agreement within 2 business days",
        "Upgrade path to Enterprise at any time — license value credited",
      ],
      note: "White Label Essentials provides the full technology stack at a fixed annual license. Contact BFS for current pricing.",
    },
  },
  {
    id: "professional",
    tag: "WHITE-LABEL · ENTERPRISE",
    icon: Star,
    accentColor: violet,
    headline: "White Label Enterprise",
    subline: "Unlimited facilities, 24-month license, full OTComply SDK Bridge, PCM^RTOS chain, and priority delivery.",
    price: "Contact BFS",
    priceSub: "annual license · unlimited facilities",
    pillars: ["Unlimited deployments", "OTComply SDK Bridge", "PCM^RTOS chain", "4-hr priority support"],
    evidenceDomain: "platform-full",
    ctaLabel: "Engage Enterprise →",
    ctaHref: "/partners/whitelabel-program",
    detail: {
      intro: "White Label Enterprise is the premier tier — built for large integrators, federal prime contractors, and engineering firms that need unlimited site deployments, a 24-month license horizon, and the highest-priority support posture.",
      bullets: [
        "Unlimited nuclear / defense / OT / federal facility deployments",
        "24-month white-label license — complete Guardian Posse platform",
        "OTComply SDK Bridge: real-time regulatory status API for all sites",
        "PCM^RTOS governance chain: every action cryptographically sealed at every site",
        "AIGoverner™ RTOS + Nucleus Codec integration across your hardware portfolio",
        "VeriGate video and image evidence chains — all sites, all deliverables",
        "Priority support channel (target: 4-hour response on critical issues)",
        "Quarterly governance posture review with the Guardian Posse team",
        "Custom branding across all portals, reports, audit bundles, and PDFs",
        "DOE / NRC / CMMC / FedRAMP alignment documentation package included",
        "Signed Partner Agreement within 2 business days of engagement",
      ],
      note: "White Label Enterprise delivers the full stack at a fixed annual license with unlimited site coverage. Contact BFS for current pricing.",
    },
  },
  {
    id: "spiderclaw",
    tag: "COMPLIANCE · MONITORING",
    icon: ShieldCheck,
    accentColor: teal,
    headline: "SpiderClaw Compliance Monitor",
    subline: "Offline-first CMMC continuous compliance — auto-report, no cloud dependency.",
    price: "Included",
    priceSub: "with Guardian QS · enterprise pricing available",
    pillars: ["CMMC L1 auto-scan", "Offline-capable", "Auto-report PDF", "POAM tracking"],
    evidenceDomain: "cmmc-l2",
    ctaLabel: "Learn more →",
    ctaHref: "/spiderclaw-autoreport",
    detail: {
      intro: "SpiderClaw is the Guardian Posse offline compliance monitoring engine. It runs continuously on your local environment, maps observed controls to the CMMC L1 + L2 practice set, and generates auto-formatted POA&M and report artifacts — without a live cloud connection.",
      bullets: [
        "Continuous CMMC Level 1 and Level 2 control monitoring",
        "Fully offline-capable — runs inside air-gapped or NISP environments",
        "Auto-generates POA&M, compliance report, and evidence bundle",
        "Cryptographically signed reports via VeriGate chain",
        "Drift detection: flags configuration changes between scan cycles",
        "Included at no extra cost with any Guardian QS subscription",
        "Enterprise / multi-site licensing available via Partnership tiers",
      ],
      note: "SpiderClaw auto-report artifacts are accepted as supporting evidence for CMMC L2 assessments. They are not a substitute for a C3PAO assessment.",
    },
  },
  {
    id: "verigate",
    tag: "VERIFICATION · EVIDENCE",
    icon: Lock,
    accentColor: blue,
    headline: "VeriGate Evidence Chain",
    subline: "Cryptographic video, image, and document receipts — audit-ready from capture to submission.",
    price: "Included",
    priceSub: "with Guardian QS · API access on request",
    pillars: ["SHA-256 video chain", "pHash image gate", "CRTA receipts", "Offline verifier"],
    evidenceDomain: "fedramp-moderate",
    ctaLabel: "See verification demo →",
    ctaHref: "/intelligence",
    detail: {
      intro: "VeriGate seals media and document evidence at capture time using a layered cryptographic chain — SHA-256 content anchors, temporal pHash chains, and GOP-level Merkle trees — so any auditor can re-derive the proof without trusting your word.",
      bullets: [
        "Video: per-frame perceptual hash (pHash) chain + SHA-256 GOP Merkle root",
        "Image: content anchor → Merkle chunk geometry → audit receipt",
        "Documents: SHA-256 seal + CRTA (chain-rooted tamper-evident) tag",
        "CRTA receipts iteratively bind every frame or record to a chain tip",
        "Offline verifier: single-file HTML bundle — re-derives without network",
        "VeriGate integration into Guardian QS ships every report with sealed media evidence",
        "API access available for external systems — contact for integration specs",
      ],
      note: "VeriGate is the evidence layer that makes your audit trail re-derivable. It is not a deepfake detector — it proves chain-of-custody from a known-good capture point.",
    },
  },
  {
    id: "bfs",
    tag: "DEPLOYMENT · FEDERAL",
    icon: Globe,
    accentColor: teal,
    headline: "BFS AI Services",
    subline: "AI-governed deployment into DOE program offices and nuclear D&D sites — CMMC · FedRAMP · FISMA ready.",
    price: "Engage via BFS",
    priceSub: "brownfederalservices.com",
    pillars: ["DOE · NRC delivery", "CMMC L1 + L2", "FedRAMP · FISMA", "On-prem & air-gap", "MINT · Networking"],
    evidenceDomain: "ato-continuous",
    ctaLabel: "Visit Brown Federal Services →",
    ctaHref: "https://brownfederalservices.com",
    ctaExternal: true,
    detail: {
      intro: "Brown Federal Services (BFS AI Services) is the Guardian Posse deployment partner for federal program offices. BFS takes the Guardian Posse governance stack into DOE, NRC, and defense environments across a 4-phase structured AI services delivery model.",
      bullets: [
        "Phase 1 — Discovery & Readiness: site assessment, data mapping, CMMC gap analysis",
        "Phase 2 — Platform Deployment: Guardian QS, SpiderClaw, VeriGate on-prem install",
        "Phase 3 — AI Governance Integration: AIGoverner™ RTOS + OTComply SDK Bridge",
        "Phase 4 — Continuous Compliance: ongoing CMMC monitoring, evidence generation, posture reviews",
        "All deployments CMMC L1 + L2, FedRAMP-aligned, FISMA-ready from day one",
        "On-prem and air-gapped deployment models supported",
        "DOE and NRC program office delivery experience",
        "VeriGate-sealed compliance evidence in every deliverable",
      "MINT Network Sovereignty (FAM-MNT, GP-#1219–#1226): governed switch-layer chain receipts, port access seals, and firmware sovereignty — integrated in Phase 2 deployment",
      "PCM^FRIEND Chain: mathematically-protected governance gates bound to hardware + GOV^RND co-signature — your compliance posture is cryptographically yours alone, uncloneable from source code",
      ],
      note: "For federal deployment engagements, contact Brown Federal Services directly. Guardian Posse provides the technology stack; BFS provides the program delivery and federal contracting vehicle.",
    },
  },

  // ── NEW CAPABILITY TIER: DOE × BFS × GP Platform Expansion ─────────────────

  {
    id: "sovereign-comms",
    tag: "COMMS · AIR-GAP · CMMC L2",
    icon: Radio,
    accentColor: indigo,
    headline: "Sovereign Messenger Service",
    subline: "Brown Federal × GP managed comms — VeriGate-sealed threads, GP zero-knowledge relay, offline air-gap bridge.",
    price: "Managed service",
    priceSub: "3 tiers: Essential · Professional · Enterprise",
    pillars: ["ML-KEM-768 + ML-DSA-65", "VeriGate thread seal", "Air-gap bridge", "CMMC L2 receipts"],
    evidenceDomain: "fedramp-moderate",
    ctaLabel: "View Sovereign Messenger →",
    ctaHref: "/guardian-posse-grid/sovereign-messenger-service",
    detail: {
      intro: "Brown Federal Services deploys. Guardian Posse governs. The Sovereign Messenger Service delivers post-quantum encrypted communications with chain-sealed evidence at every layer — from thread creation through relay custody through air-gap crossing. FAM-SMC · GP-#1161–#1170.",
      bullets: [
        "ML-KEM-768 + ML-DSA-65 post-quantum encryption on all message threads",
        "VeriGate Thread Seal (SMVG-CR): every thread rooted in VeriGate CRTA receipt",
        "GP Zero-Knowledge Relay (SMRR-CR): server carries ciphertext it cannot decrypt",
        "Air-Gap Comms Bridge (SMAG-CR): offline crossings sealed without content exposure",
        "C2 Link Messenger Bridge (SMC2-CR): VeriGate C2 priority commands sealed under ML-DSA-65",
        "Compliance-Continuous receipts: CMMC L2 · FedRAMP Moderate · NERC CIP-005",
        "ML-KEM-768 Key Orchestration (SMKO-CR): FISA-compliant escrow, deletion chain",
        "Dual-authority SMSD-CR: Brown Federal + Guardian Posse co-signed sovereignty declaration",
        "3 managed tiers: Essential (CUI) · Professional (CMMC L2 + NERC CIP) · Enterprise (Air-Gap + Nuclear)",
        "Standards: NSA CNSA 2.0 · NIST FIPS 203/204 · NIST SP 800-53 SC-8/AU-10 · NRC 10 CFR 73.54",
      ],
      note: "The Sovereign Messenger Service is a managed offering. Brown Federal Services handles federal program delivery; Guardian Posse provides the cryptographic sovereignty layer.",
    },
  },

  {
    id: "nucleus-codec",
    tag: "CODEC · COMPRESSION · PQC",
    icon: Cpu,
    accentColor: violet,
    headline: "Nucleus Encoder / Decoder Service",
    subline: "Nucleus post-quantum compression for C2 links, nuclear sensor feeds, and DOE data pipelines.",
    price: "On-prem / managed",
    priceSub: "encoder:7340 · decoder:7341",
    pillars: ["Nucleus PQ codec", ">90% compaction", "C2 link ready", "Nuclear sensor feeds"],
    evidenceDomain: "fedramp-moderate",
    ctaLabel: "View Nucleus Platform →",
    ctaHref: "/guardian-posse-grid/nucleus-pq-evidence",
    detail: {
      intro: "Nucleus is Guardian Posse's post-quantum compression engine — 110 PCM testbed proofs. It runs as a local field server (encoder:7340 / decoder:7341) alongside any DOE data pipeline, C2 radio link, or nuclear sensor feed — compressing, sealing, and delivering data at rates traditional codecs cannot match under post-quantum constraints.",
      bullets: [
        "Nucleus codec: >90% compaction claim on representative nuclear sensor payloads",
        "Field-server architecture: encoder:7340 / decoder:7341 — air-gap deployable",
        "NCCS governance chain (FAM-NCCS · GP-#1135–#1140): start/stop/status chain receipts",
        "PCM^RTOS testbed: 110 integration proofs across Nucleus codec + rtosPCM runners",
        "C2 link integration: Nucleus frames map directly into SMC2-CR command priority channel",
        "Nuclear sensor feed compression: real-time encoding with per-frame CRTA audit receipt",
        "Codebook governance: build-codebook.sh → .nucleus/codebook.json · NCLA-CR sealed",
        "Deploy alongside Guardian QS, SpiderClaw, and VeriGate in a single on-prem stack",
        "Start/Stop controls gated behind requireSuperAdmin — NCCS governance chain sealed on every transition",
        "Guardian Posse owns relay, VeriGate, audit chain, and the full Nucleus governance stack",
      ],
      note: "Nucleus Encoder/Decoder is deployed by Guardian Posse alongside the full governance stack. Contact Guardian Posse for integration specs.",
    },
  },

  {
    id: "drone-isr",
    tag: "DRONE · ISR · AERIAL GOVERNANCE",
    icon: Zap,
    accentColor: amber,
    headline: "Drone / UAS & ISR Governance",
    subline: "AI-governed drone program management with VeriGate aerial receipts, ISR intelligence chain, and NIST / FAA / DoD compliance.",
    price: "Program engagement",
    priceSub: "via Guardian Posse or BFS",
    pillars: ["VeriGate aerial receipts", "ISR intel chain", "FAM-XD cross-domain", "GCERT-CR annual cert"],
    evidenceDomain: "cmmc-l2",
    ctaLabel: "View Drone Governance →",
    ctaHref: "/guardian-posse-grid/drone-isr-chain",
    detail: {
      intro: "Guardian Posse's drone and ISR governance layer applies the same receipt-chain discipline used in nuclear facilities to unmanned aerial platforms — from flight authorization sealing through payload receipt through mission debrief chain delivery. FAM-XD cross-domain root aggregates Drone, Maritime, ISR, and VR under a single GCERT-CR annual certificate.",
      bullets: [
        "VeriGate aerial frame receipt: per-frame pHash chain + SHA-256 GOP Merkle root on drone video",
        "ISR intelligence feed: chain-sealed threat-intel ingestion (TIA-CR · GP-#140)",
        "FAM-XD cross-domain root: Drone / Maritime / VR / ISR unified under one GCERT-CR",
        "Flight authorization sealing: mission parameters + zone authorizations sealed under ML-DSA-65",
        "Payload classification chain: payload metadata committed without content exposure",
        "C2 link bridge: drone command channel feeds into SMC2-CR for priority-sealed control",
        "CMMC L2 compliance: UAS program AU/SC/AC practice evidence via VeriGate receipts",
        "FAA Part 107 alignment: operational constraint sealing for beyond-visual-line-of-sight missions",
        "NIST SP 800-50 / DoD UAS Task Force alignment documentation on request",
        "GCERT-CR annual governance certificate: one receipt aggregates all four domain compliance proofs",
      ],
      note: "Drone and ISR governance is delivered as a program integration. VeriGate and C2 chain integration requires base Guardian QS or Professional Partnership tier.",
    },
  },

  {
    id: "critical-infra",
    tag: "NERC CIP · IEC 62443 · DATA CENTER",
    icon: Network,
    accentColor: crimson,
    headline: "Critical Infrastructure & Data Center",
    subline: "NERC CIP-005 continuous Electronic Security Perimeter monitoring, IEC 62443 OT governance, and DOE data center compliance.",
    price: "Site assessment",
    priceSub: "via Professional Partnership or BFS",
    pillars: ["NERC CIP-005 ESP", "IEC 62443 OT", "Data center DOE", "SpiderClaw offline scan"],
    evidenceDomain: "nerc-cip",
    ctaLabel: "View Compliance Hub →",
    ctaHref: "/compliance-hub",
    detail: {
      intro: "Guardian Posse's critical infrastructure layer extends nuclear governance into grid operations, ICS/OT networks, and DOE data center environments — sealing NERC CIP Electronic Security Perimeter events, mapping IEC 62443 zone/conduit controls, and delivering FedRAMP-aligned evidence for data center accreditation. All SpiderClaw continuous monitoring included.",
      bullets: [
        "NERC CIP-005 Electronic Security Perimeter: comms compliance sealed via SMCC-CR (FAM-SMC)",
        "NERC CIP-007/010/013: continuous patch-management, system-security, and supply-chain monitoring",
        "IEC 62443 Zone/Conduit governance: OT network segmentation receipts + drift detection",
        "DOE 10 CFR 73.54 data center alignment: digital asset inventories + program controls",
        "SpiderClaw offline continuous scan: air-gap capable — no cloud dependency",
        "VeriGate sealed audit evidence: every NERC CIP violation event sealed in CRTA chain",
        "OTComply SDK Bridge: real-time regulatory status API for grid / nuclear / OT programs",
        "Data center governance: FedRAMP Moderate SC/AU/PE family evidence package",
        "Critical digital asset (CDA) inventories: CMMC L2 + NRC RG 5.71 aligned",
        "Quarterly NERC CIP posture review: delivered as chain-sealed governance brief",
      ],
      note: "NERC CIP compliance requires program-specific engagement. Evidence packages are delivered by Guardian Posse and BFS; regulatory submissions remain the operator's responsibility.",
    },
  },

  {
    id: "doe-readiness",
    tag: "DOE · CMMC L2 · FISMA · FedRAMP",
    icon: Atom,
    accentColor: emerald,
    headline: "DOE Readiness Assessment Package",
    subline: "Full DOE regulation readiness — 10 CFR 73.54, CMMC L2, FedRAMP Moderate, FISMA — delivered by Brown Federal Services with Guardian Posse governance.",
    price: "Engage via BFS",
    priceSub: "4-phase delivery model",
    pillars: ["10 CFR 73.54", "CMMC L2 + FedRAMP", "FISMA alignment", "BFS delivery vehicle"],
    evidenceDomain: "ato-continuous",
    ctaLabel: "Visit Brown Federal Services →",
    ctaHref: "https://brownfederalservices.com",
    ctaExternal: true,
    detail: {
      intro: "The DOE Readiness Assessment Package is the Guardian Posse / BFS flagship federal engagement — a structured 4-phase readiness delivery that takes a DOE program office from compliance gap to continuous ATO evidence in one governed sequence. Every deliverable is sealed with VeriGate chain receipts. Every posture claim is independently re-derived.",
      bullets: [
        "Phase 1 — Discovery: DOE 10 CFR 73.54 gap analysis, critical digital asset inventory, CMMC gap map",
        "Phase 2 — Platform Deployment: Guardian QS, SpiderClaw, VeriGate, Nucleus Codec on-prem install",
        "Phase 3 — AI Governance Integration: PCM^RTOS chain + AIGoverner™ RTOS + OTComply SDK Bridge",
        "Phase 4 — Continuous ATO: SMCC-CR compliance receipts + CMMC L2 evidence + FedRAMP SC/AU package",
        "NRC 10 CFR 73.54 nuclear comms compliance via FAM-SMC + FAM-FS sovereign comms chain",
        "CMMC Level 2 — 110 practice coverage: AC/AU/CM/IA/IR/MA/MP/PE/PS/RA/SA/SC/SI families",
        "FedRAMP Moderate: SC family evidence via SMCC-CR + Nucleus + VeriGate chain",
        "FISMA alignment documentation package included",
        "On-prem and air-gapped deployment models: Nucleus Codec + Sovereign Messenger air-gap bridge",
        "Continuous ATO evidence: cATO package (CA-2/CA-6) delivered via ATOS-CR · GP-#1002",
        "Brown Federal Services provides federal contracting vehicle and program delivery",
      ],
      note: "DOE Readiness Assessments are delivered by Brown Federal Services. Guardian Posse provides the governance technology stack. Timeline and pricing are program-specific — engage BFS directly.",
    },
  },

  // ── NUCLEAR SITE SERVICES ─────────────────────────────────────────────────

  {
    id: "marssim-site",
    tag: "MARSSIM · MARSAME · FSS · NRC",
    icon: Atom,
    accentColor: emerald,
    headline: "MARSSIM / MARSAME Site Services",
    subline: "Full radiological site characterization, MARSAME equipment surveys, Final Status Survey planning, and DCGL computation — clause-by-clause from NUREG-1575 and NUREG-1575, Rev. 1.",
    price: "Contact BFS",
    priceSub: "per site assessment · BFS delivery available",
    pillars: ["FSS planning & execution", "DCGL calculation", "MARSAME equipment", "NRC license termination"],
    evidenceDomain: "nuclear-nrc",
    ctaLabel: "Open MARSSIM Tools →",
    ctaHref: "/projects",
    detail: {
      intro: "Guardian Posse's MARSSIM/MARSAME site services deliver end-to-end radiological survey management built clause-by-clause from NUREG-1575 (MARSSIM) and NUREG-1575 Rev. 1 (MARSAME). Every survey unit, DCGL, scan MDC, and FSS report is computed from the cited standard — not estimated by an LLM.",
      bullets: [
        "MARSSIM survey unit classification: Class 1/2/3 per NUREG-1575 §4.3",
        "DCGL computation: W-DCGL and EMC-DCGL derived from 10 CFR 20.1402 and site-specific parameters",
        "Final Status Survey (FSS) design, execution tracking, and NRC submission package",
        "MARSAME equipment survey planning: survey design for tools, vehicles, and material flows per NUREG-1575 Rev. 1",
        "Characterization survey management: scan surveys, systematic grid measurements, biased sampling",
        "Statistical analysis: WRS test, Sign test, non-parametric evaluation against DCGLs",
        "Waste characterization chain: isotope-specific dose factor computation from NUREG-1505",
        "ALARA documentation and dose tracking across all survey phases",
        "VeriGate-sealed field measurement evidence — every scan linked to a cryptographic receipt",
        "NRC license termination report package: FSS Report per NUREG-1757, Vol. 2",
        "ADAMS submission support: document indexing, metadata, and submission checklist",
        "Brown Federal Services on-site delivery available for DOE / NRC facilities",
      ],
      note: "Regulatory submissions remain the licensee's responsibility. Guardian Posse delivers the computation engine, evidence chain, and report package. NRC review timelines are independent of our delivery.",
    },
  },

  {
    id: "project-controls",
    tag: "PROJECT CONTROLS · EVM · REPORTING",
    icon: Shield,
    accentColor: blue,
    headline: "Project Controls Charts & Reports",
    subline: "Earned Value Management dashboards, S-curves, cost/schedule variance, resource histograms, and weekly status packages — purpose-built for nuclear D&D project controls engineers.",
    price: "Contact BFS",
    priceSub: "per month · included with Guardian QS Platform",
    pillars: ["EVM dashboards", "S-curve exports", "Variance analysis", "Weekly PDF packages"],
    evidenceDomain: "cmmc-l2",
    ctaLabel: "Open Project Controls →",
    ctaHref: "/projects",
    detail: {
      intro: "Guardian Posse's project controls reporting suite is built for the nuclear D&D project controls engineer who needs defensible numbers — not dashboard eye candy. Every metric is computed from your actual schedule and cost data; every chart is exportable as a PDF evidence artifact sealed with a VeriGate receipt.",
      bullets: [
        "Earned Value Management: BCWS / BCWP / ACWP / SPI / CPI / EAC computed per ANSI/EIA-748",
        "S-curve exports: planned vs. actual cost and schedule curves with milestone markers",
        "Schedule Variance (SV) and Cost Variance (CV) trending — week-over-week delta tracking",
        "Critical path and float analysis: DCMA 14-point schedule health check automated",
        "Resource loading histograms: labor by discipline, craft, and location across project phases",
        "Look-ahead reports: 3-week, 6-week, and 13-week rolling schedule windows",
        "Weekly status package: 1-page executive summary + detailed variance narrative + action register",
        "Monthly program dashboard: DOE Order 413.3B / PMC aligned cost and schedule reporting",
        "Change log and variation register: approved COs, pending VOs, and RFI status tracker",
        "VeriGate-sealed PDF exports: every report cryptographically stamped for audit trail",
        "MARSSIM survey progress integration: survey unit completion overlaid on cost S-curve",
        "Export to Primavera P6 / MS Project compatible format on request",
      ],
      note: "Project controls reporting is included with the Guardian QS Platform subscription. Standalone reporting engagements and custom dashboard builds are available as professional services. Contact BFS for pricing.",
    },
  },

  {
    id: "nuclear-ops",
    tag: "NUCLEAR OPS · SHIFT MGMT · WORK CONTROL",
    icon: Zap,
    accentColor: amber,
    headline: "Nuclear Operations Management",
    subline: "AI-assisted operations management — shift oversight, work control, equipment qualification, operational safety tracking, and regulatory document control for nuclear facilities.",
    price: "Contact BFS",
    priceSub: "per month · on-prem available",
    pillars: ["Shift management AI", "Work control tracking", "Equip. qualification", "10 CFR 50 App. B"],
    evidenceDomain: "nuclear-nrc",
    ctaLabel: "Talk to an Expert →",
    ctaHref: "/partners/whitelabel-program",
    detail: {
      intro: "Nuclear operations teams face a documentation burden no other industry matches — 10 CFR 50 Appendix B, NUREG-0800, NQA-1, and plant-specific procedures all demand independent record-keeping, verification, and retrieval. Guardian Posse's operations management layer applies AI governance to the daily work of running a nuclear facility without replacing the human accountability structures that make nuclear operations safe.",
      bullets: [
        "Shift turnover management: AI-assisted briefing summaries, action item tracking, outstanding issues log",
        "Work control AI: work order status, hold points, surveillance tracking, and completion verification",
        "Equipment qualification (EQ) tracking: EQ file cross-reference against the plant master equipment list",
        "Calibration and maintenance scheduling: instrument calibration due-date management with NRC 10 CFR 50.59 screening",
        "Operations AI assistant: plain-language query against plant procedures, tech specs, and surveillance instructions",
        "Safety system functional test (SSFT) scheduling and completion record management",
        "Corrective Action Program (CAP) integration: AI triage of condition reports against historical CRs",
        "Regulatory document control: 10 CFR 50 Appendix B / NQA-1 document hierarchy enforcement",
        "PCM^RTOS governance chain: every operations record cryptographically sealed",
        "VeriGate document receipts: procedure revisions and log entries sealed at commit time",
        "Air-gapped deployment: runs fully offline inside plant security perimeter",
        "Brown Federal Services on-site delivery and federal contracting vehicle available",
      ],
      note: "Guardian Posse provides the AI governance and documentation platform. Plant-specific procedure revisions, design changes, and safety evaluations require licensed qualified personnel per plant-specific processes. We do not replace your QA program — we govern the evidence layer around it.",
    },
  },

  {
    id: "ai-biz-ops",
    tag: "AI ONSITE · BUSINESS OPS · BFS BLENDED",
    icon: Building2,
    accentColor: indigo,
    headline: "AI Onsite — Business Operations",
    subline: "Brown Federal × GP blended AI deployment: on-site AI assistant, document management, meeting governance, and business process automation — deployed at your facility, under your control.",
    price: "Contact BFS",
    priceSub: "per deployment · BFS delivery vehicle available",
    pillars: ["On-site AI assistant", "Document management AI", "Meeting governance", "Business process AI"],
    evidenceDomain: "platform-full",
    ctaLabel: "Visit Brown Federal Services →",
    ctaHref: "https://brownfederalservices.com",
    ctaExternal: true,
    detail: {
      intro: "The AI Onsite — Business Operations service is a blended Guardian Posse + Brown Federal Services engagement. BFS handles the program delivery and federal contracting vehicle; Guardian Posse deploys the AI governance stack on your facility's infrastructure — fully on-prem, air-gap capable, and verifiable from day one.",
      bullets: [
        "On-site AI assistant: SpiderClaw + AIGoverner™ RTOS deployed on your hardware, no cloud dependency",
        "Document management AI: intelligent search, summarization, and version control over your document corpus",
        "Meeting governance: Sovereign Messenger Service meeting governance + AI meeting transcription + chain-sealed receipts",
        "Business process automation: workflow AI for procurement, contractor management, and correspondence tracking",
        "Nucleus Codec compression: compress and seal telemetry, sensor, and operational data at the edge",
        "CMMC L1/L2 continuous monitoring: SpiderClaw offline engine runs continuously, reports daily",
        "VeriGate evidence receipts: all business records, correspondence, and decisions sealed with cryptographic audit trail",
        "Shift handover AI: intelligent daily briefing summaries for operations and project management",
        "Executive dashboard: real-time project cost, schedule, compliance, and safety KPIs — on-prem",
        "Staff AI onboarding: RAG-powered document Q&A so new staff can query procedures instantly",
        "4-phase BFS delivery: Discovery → Deploy → Integrate → Continuous Operations",
        "Federal contracting vehicle available through Brown Federal Services",
      ],
      note: "AI Onsite — Business Operations is a blended service. Brown Federal Services provides the program delivery, facility integration, and federal contracting vehicle. Guardian Posse provides the AI governance technology stack. Pricing is program-specific — engage BFS or Guardian Posse for a scoping conversation.",
    },
  },
];

function ServiceModal({
  service,
  onClose,
}: {
  service: Service;
  onClose: () => void;
}) {
  const Icon = service.icon;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <motion.div
      key="backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      style={{
        position: "fixed", inset: 0, zIndex: 9000,
        background: "rgba(4,6,8,0.85)", backdropFilter: "blur(6px)",
        display: "flex", alignItems: "flex-end", justifyContent: "center",
        padding: "0 0 0 0",
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        key="sheet"
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 38, mass: 0.85 }}
        style={{
          width: "100%", maxWidth: 760,
          background: cardDp,
          border: `1px solid ${border}`,
          borderTop: `2px solid ${service.accentColor}40`,
          borderRadius: "20px 20px 0 0",
          padding: "36px 36px 52px",
          maxHeight: "88vh",
          overflowY: "auto",
          position: "relative",
        }}
      >
        {/* close */}
        <button
          onClick={onClose}
          style={{
            position: "absolute", top: 18, right: 18,
            background: "rgba(255,255,255,0.06)", border: `1px solid ${border}`,
            borderRadius: 8, padding: 6, cursor: "pointer",
            color: muted, display: "flex", alignItems: "center",
          }}
        >
          <X size={16} />
        </button>

        {/* badge */}
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 6,
          padding: "3px 10px", borderRadius: 999,
          border: `1px solid ${service.accentColor}35`,
          background: `${service.accentColor}0d`,
          fontSize: 10, fontFamily: "ui-monospace, monospace",
          letterSpacing: "0.18em", color: service.accentColor,
          textTransform: "uppercase", marginBottom: 18,
        }}>
          {service.tag}
        </div>

        {/* heading */}
        <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 16 }}>
          <div style={{
            padding: 12, borderRadius: 12, flexShrink: 0,
            background: `${service.accentColor}12`,
            border: `1px solid ${service.accentColor}25`,
            color: service.accentColor,
          }}>
            <Icon size={22} />
          </div>
          <div>
            <h2 style={{
              fontFamily: "'Cormorant Garamond', serif",
              fontSize: 28, fontWeight: 600,
              margin: "0 0 4px", lineHeight: 1.15, color: text,
            }}>
              {service.headline}
            </h2>
            <p style={{ color: muted, fontSize: 14, lineHeight: 1.55, margin: 0 }}>
              {service.subline}
            </p>
          </div>
        </div>

        {/* price block */}
        <div style={{
          padding: "14px 18px", borderRadius: 10,
          background: `${service.accentColor}08`,
          border: `1px solid ${service.accentColor}20`,
          marginBottom: 24,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 4 }}>
            <span style={{
              fontFamily: "'Cormorant Garamond', serif",
              fontSize: 30, fontWeight: 700, color: service.accentColor,
              lineHeight: 1,
            }}>
              {service.price}
            </span>
            {service.betaPricing && (
              <span style={{
                fontSize: 10, fontWeight: 700, fontFamily: "ui-monospace, monospace",
                textTransform: "uppercase", letterSpacing: "0.14em",
                padding: "3px 9px", borderRadius: 5,
                background: "#f59e0b18", border: "1px solid #f59e0b45",
                color: "#f59e0b",
              }}>
                Beta Pricing
              </span>
            )}
            <span style={{ color: muted, fontSize: 13 }}>{service.priceSub}</span>
          </div>
          {service.betaPricing && (
            <div style={{
              fontSize: 11.5, color: "rgba(255,255,255,0.50)",
              fontFamily: "ui-monospace, monospace", marginTop: 2,
            }}>
              Pricing is being finalized. Contact us to request beta access and lock current rates.
            </div>
          )}
        </div>

        {/* intro */}
        <p style={{ color: "rgba(255,255,255,0.88)", fontSize: 14, lineHeight: 1.75, marginBottom: 20 }}>
          {service.detail.intro}
        </p>

        {/* bullets */}
        <ul style={{ listStyle: "none", padding: 0, margin: "0 0 20px", display: "flex", flexDirection: "column", gap: 10 }}>
          {service.detail.bullets.map((b, i) => (
            <motion.li
              key={i}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.08 + i * 0.04, duration: 0.25 }}
              style={{ display: "flex", gap: 10, alignItems: "flex-start" }}
            >
              <CheckCircle2 size={14} style={{ color: service.accentColor, marginTop: 3, flexShrink: 0 }} />
              <span style={{ color: "rgba(255,255,255,0.86)", fontSize: 13.5, lineHeight: 1.6 }}>{b}</span>
            </motion.li>
          ))}
        </ul>

        {/* honesty note */}
        {service.detail.note && (
          <div style={{
            padding: "12px 16px", borderRadius: 8,
            background: `${service.accentColor}0a`, border: `1px solid ${service.accentColor}25`,
            fontSize: 12.5, color: "rgba(255,255,255,0.72)", lineHeight: 1.65, marginBottom: 24,
            fontStyle: "italic",
          }}>
            {service.detail.note}
          </div>
        )}

        {/* CTAs row */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <a
            href={service.ctaHref}
            target={service.ctaExternal ? "_blank" : undefined}
            rel={service.ctaExternal ? "noopener noreferrer" : undefined}
            style={{
              display: "inline-flex", alignItems: "center", gap: 8,
              padding: "11px 22px", borderRadius: 10,
              background: `${service.accentColor}18`,
              border: `1px solid ${service.accentColor}40`,
              color: service.accentColor, fontWeight: 600, fontSize: 14,
              textDecoration: "none",
            }}
          >
            {service.ctaLabel}
            {service.ctaExternal ? <ExternalLink size={14} /> : <ArrowRight size={14} />}
          </a>

          {service.evidenceDomain && (
            <EvidenceDownloadChip
              domain={service.evidenceDomain}
              accentColor={service.accentColor}
            />
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

function EvidenceDownloadChip({ domain, accentColor }: { domain: string; accentColor: string }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState(false);

  async function handleDownload(e: React.MouseEvent) {
    e.stopPropagation();
    if (!isLoaded || !isSignedIn) {
      window.location.href = "/signin";
      return;
    }
    setErr(false);
    setLoading(true);
    try {
      // Use the session token exchanged by OnlineAuthProvider (null in offline/Pi mode)
      const token: string | null = localStorage.getItem("gp_token");
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`${getApiBase()}/api/evidence-packages/${domain}`, { headers });
      if (!res.ok) throw new Error(`${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `gp-evidence-${domain}-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setDone(true);
      setTimeout(() => setDone(false), 3000);
    } catch {
      setErr(true);
      setTimeout(() => setErr(false), 3000);
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleDownload}
      disabled={loading}
      title={`Download ${domain} evidence package`}
      style={{
        display: "inline-flex", alignItems: "center", gap: 6,
        padding: "11px 16px", borderRadius: 10,
        background: done ? "#34d39918" : err ? "#ef444418" : "rgba(255,255,255,0.05)",
        border: `1px solid ${done ? "#34d39940" : err ? "#ef444440" : "rgba(255,255,255,0.18)"}`,
        color: done ? "#34d399" : err ? "#ef4444" : "rgba(255,255,255,0.65)",
        fontSize: 12.5, fontWeight: 600, fontFamily: "ui-monospace, monospace",
        cursor: loading ? "wait" : "pointer",
        transition: "all 0.2s",
      }}
    >
      <Download size={12} style={loading ? { animation: "spin 1s linear infinite" } : undefined} />
      {done ? "Downloaded" : err ? "Try again" : loading ? "Generating…" : "Evidence Package"}
    </button>
  );
}

function ServiceCard({ service, index, onOpen }: { service: Service; index: number; onOpen: () => void }) {
  const Icon = service.icon;
  const [hovered, setHovered] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 32 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.06 + index * 0.09, type: "spring", stiffness: 280, damping: 28 }}
      whileHover={{ y: -4, transition: { type: "spring", stiffness: 400, damping: 30 } }}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      onClick={onOpen}
      style={{
        background: `linear-gradient(145deg, ${service.accentColor}12 0%, ${card} 55%, ${service.accentColor}07 100%)`,
        border: `1px solid ${hovered ? service.accentColor + "65" : service.accentColor + "35"}`,
        borderTop: `3px solid ${hovered ? service.accentColor + "90" : service.accentColor + "55"}`,
        borderRadius: 14, padding: "26px 24px 22px",
        cursor: "pointer", position: "relative", overflow: "hidden",
        transition: "border-color 0.2s, box-shadow 0.2s",
        boxShadow: hovered ? `0 0 28px ${service.accentColor}18` : "none",
      }}
    >
      {/* ambient glow — always faint, brighter on hover */}
      <div
        style={{
          position: "absolute", top: 0, left: 0, right: 0,
          height: 140,
          background: `radial-gradient(ellipse at 50% 0%, ${service.accentColor}${hovered ? "22" : "0e"} 0%, transparent 70%)`,
          pointerEvents: "none",
          transition: "background 0.3s",
        }}
      />

      {/* tag + icon */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, position: "relative" }}>
        <div style={{
          fontSize: 9.5, fontFamily: "ui-monospace, monospace", letterSpacing: "0.18em",
          color: service.accentColor, textTransform: "uppercase", fontWeight: 700,
        }}>
          {service.tag}
        </div>
        <div style={{
          padding: 9, borderRadius: 10,
          background: `${service.accentColor}22`,
          border: `1.5px solid ${service.accentColor}50`,
          color: service.accentColor,
        }}>
          <Icon size={16} />
        </div>
      </div>

      {/* headline */}
      <h3 style={{
        fontFamily: "'Cormorant Garamond', serif",
        fontSize: 22, fontWeight: 600,
        margin: "0 0 6px", lineHeight: 1.2, color: text,
        position: "relative",
      }}>
        {service.headline}
      </h3>
      <p style={{ color: muted, fontSize: 13, lineHeight: 1.55, margin: "0 0 18px", position: "relative" }}>
        {service.subline}
      </p>

      {/* price */}
      <div style={{ marginBottom: 18, position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{
            fontFamily: "'Cormorant Garamond', serif",
            fontSize: 26, fontWeight: 700, color: service.accentColor,
          }}>
            {service.price}
          </span>
          {service.betaPricing && (
            <span style={{
              fontSize: 9.5, fontWeight: 700, fontFamily: "ui-monospace, monospace",
              textTransform: "uppercase", letterSpacing: "0.14em",
              padding: "2px 7px", borderRadius: 5,
              background: "#f59e0b18", border: "1px solid #f59e0b45",
              color: "#f59e0b",
            }}>
              Beta
            </span>
          )}
        </div>
        <span style={{ fontSize: 12, color: "rgba(255,255,255,0.72)" }}>{service.priceSub}</span>
        {service.betaPricing && (
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.45)", marginTop: 3, fontFamily: "ui-monospace, monospace" }}>
            Pricing being finalized — request beta access
          </div>
        )}
      </div>

      {/* pillars */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 20, position: "relative" }}>
        {service.pillars.map(p => (
          <span key={p} style={{
            padding: "3px 9px", borderRadius: 6,
            border: `1px solid ${service.accentColor}40`,
            background: `${service.accentColor}14`,
            fontSize: 10.5, fontFamily: "ui-monospace, monospace",
            color: service.accentColor, letterSpacing: "0.04em", fontWeight: 600,
          }}>
            {p}
          </span>
        ))}
      </div>

      {/* detail link */}
      <motion.div
        animate={{ x: hovered ? 5 : 0 }}
        transition={{ type: "spring", stiffness: 400, damping: 28 }}
        style={{
          display: "inline-flex", alignItems: "center", gap: 5,
          fontSize: 12.5, color: service.accentColor, fontWeight: 700, position: "relative",
        }}
      >
        See details <ArrowRight size={13} />
      </motion.div>
    </motion.div>
  );
}

export default function Services() {
  const [open, setOpen] = useState<ServiceId | null>(null);

  useEffect(() => {
    const prev = document.title;
    document.title = "Services & Pricing — Guardian Posse";
    return () => { document.title = prev; };
  }, []);

  const activeService = open ? SERVICES.find(s => s.id === open) ?? null : null;

  return (
    <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: text }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

      {/* top rule — full spectrum */}
      <div style={{ height: 4, background: `linear-gradient(90deg, ${violet} 0%, ${teal} 35%, ${gold} 65%, ${indigo} 100%)` }} />

      {/* ambient glows — stronger and more colorful */}
      <div style={{ position: "absolute", top: 60, right: -80, width: 700, height: 480, background: `radial-gradient(ellipse, ${gold}14 0%, transparent 65%)`, pointerEvents: "none" }} />
      <div style={{ position: "absolute", top: 300, left: -100, width: 580, height: 400, background: `radial-gradient(ellipse, ${teal}12 0%, transparent 65%)`, pointerEvents: "none" }} />
      <div style={{ position: "absolute", top: 0, left: "30%", width: 600, height: 300, background: `radial-gradient(ellipse, ${violet}10 0%, transparent 65%)`, pointerEvents: "none" }} />

      {/* ── HERO ───────────────────────────────────────── */}
      <section style={{ padding: "72px 28px 52px", maxWidth: 1100, margin: "0 auto", position: "relative" }}>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 18,
            padding: "5px 14px", borderRadius: 999,
            border: `1px solid ${teal}50`, background: `${teal}14`,
            fontSize: 10.5, fontFamily: "ui-monospace, monospace",
            letterSpacing: "0.2em", color: teal, textTransform: "uppercase", fontWeight: 700,
          }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#ef4444", boxShadow: "0 0 8px #ef444480", display: "inline-block", flexShrink: 0 }} />
            Services &amp; Pricing · Live Today
          </div>

          {/* DOE PSA callout */}
          <div style={{
            display: "flex", alignItems: "flex-start", gap: 14, marginBottom: 32,
            padding: "16px 20px", borderRadius: 14,
            border: `1px solid ${teal}40`, background: `linear-gradient(135deg, ${teal}12 0%, ${gold}08 100%)`,
          }}>
            <div style={{ flexShrink: 0, marginTop: 2 }}>
              <ShieldCheck size={18} style={{ color: teal }} />
            </div>
            <p style={{ color: muted, fontSize: 13.5, lineHeight: 1.6, margin: 0 }}>
              <span style={{ color: teal, fontWeight: 700 }}>DOE × Brown Federal Services × Guardian Posse — 15 services live.</span>{" "}
              MARSSIM/MARSAME Site Services, Project Controls Reporting, Nuclear Operations Management, and AI Onsite Business Ops now added.
              PCM<sup>RTOS</sup> nuclear governance entering DOE program offices — and now on-site.
            </p>
          </div>

          <h1 style={{
            fontFamily: "'Cormorant Garamond', serif",
            fontSize: "clamp(38px, 5vw, 62px)", fontWeight: 700,
            margin: "0 0 18px", lineHeight: 1.05, maxWidth: 820,
          }}>
            What We Deliver.{" "}
            <span style={{ background: `linear-gradient(90deg, ${gold}, ${amber})`, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Right now.</span>
          </h1>

          <p style={{ color: muted, fontSize: 16, lineHeight: 1.7, maxWidth: 620, margin: "0 0 36px" }}>
            No vaporware. No slide-deck features. 15 services — live and ready to
            engage. Built clause-by-clause from the standards that govern nuclear, federal, DOE, and
            industrial work. Every claim independently re-derived.
          </p>

          {/* stats strip — each with its own signature color */}
          <div style={{ display: "flex", gap: 40, flexWrap: "wrap" }}>
            {[
              { n: "15",      label: "Services · live today",  c: teal   },
              { n: "1,347+", label: "GP inventions filed",     c: gold   },
              { n: "4×",     label: "AI agent consensus",      c: violet },
              { n: "110",    label: "CMMC practices mapped",   c: emerald},
            ].map(({ n, label, c }) => (
              <div key={label}>
                <div style={{ fontSize: 30, fontFamily: "'Cormorant Garamond', serif", fontWeight: 700, color: c, lineHeight: 1 }}>{n}</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.70)", marginTop: 4, fontFamily: "ui-monospace, monospace", letterSpacing: "0.06em" }}>{label}</div>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* ── SERVICE CARDS GRID ──────────────────────────── */}
      <section style={{ padding: "0 28px 80px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
          gap: 20,
        }}>
          {SERVICES.map((s, i) => (
            <ServiceCard
              key={s.id}
              service={s}
              index={i}
              onOpen={() => setOpen(s.id)}
            />
          ))}
        </div>
      </section>

      {/* ── COMPARE STRIP ──────────────────────────────── */}
      <section style={{ padding: "0 28px 80px", maxWidth: 1100, margin: "0 auto" }}>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7, duration: 0.5 }}
          style={{
            background: `linear-gradient(135deg, ${teal}10 0%, ${card} 45%, ${gold}08 100%)`,
            border: `1px solid ${teal}35`, borderRadius: 16,
            padding: "36px 32px",
          }}
        >
          <div style={{
            fontSize: 10, fontFamily: "ui-monospace, monospace",
            letterSpacing: "0.2em", color: gold, fontWeight: 700,
            textTransform: "uppercase", marginBottom: 18,
          }}>
            Quick compare — what's in each tier
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>
                  {[
                    { label: "",                     col: null     },
                    { label: "Platform",       col: teal     },
                    { label: "WL Essentials", col: gold     },
                    { label: "WL Enterprise", col: violet   },
                    { label: "Via BFS",               col: emerald  },
                  ].map(({ label, col }, i) => (
                    <th key={i} style={{
                      textAlign: i === 0 ? "left" : "center",
                      padding: "10px 12px",
                      color: i === 0 ? "rgba(255,255,255,0.65)" : col ?? text,
                      fontWeight: i === 0 ? 400 : 700,
                      fontFamily: i === 0 ? "inherit" : "'Cormorant Garamond', serif",
                      fontSize: i === 0 ? 12 : 16,
                      borderBottom: `1px solid ${teal}25`,
                    }}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["Guardian QS platform",         "✓", "✓ white-label", "✓ white-label", "✓"],
                  ["SpiderClaw monitor",            "✓", "✓", "✓", "✓"],
                  ["VeriGate evidence chain",       "✓", "✓", "✓", "✓"],
                  ["PCM^RTOS governance",           "✓", "✓", "✓", "✓"],
                  ["Facility deployments",          "1", "Up to 3", "Up to 15", "Custom"],
                  ["OTComply SDK Bridge",           "—", "—", "✓", "✓"],
                  ["AIGoverner™ RTOS",              "—", "✓ 6 mo", "✓ 12 mo", "✓"],
                  ["White-label branding",          "—", "✓", "✓", "BFS brand"],
                  ["Priority support",              "—", "—", "✓", "—"],
                  ["Federal contracting vehicle",   "—", "—", "—", "✓ via BFS"],
                ].map(([feature, ...cells], ri) => (
                  <tr key={ri} style={{ background: ri % 2 === 0 ? "rgba(255,255,255,0.015)" : "transparent" }}>
                    <td style={{ padding: "10px 12px", color: "rgba(255,255,255,0.85)", borderBottom: `1px solid ${border}`, fontSize: 13 }}>
                      {feature}
                    </td>
                    {cells.map((c, ci) => (
                      <td key={ci} style={{
                        padding: "10px 12px", textAlign: "center",
                        borderBottom: `1px solid ${border}`,
                        color: c === "—" ? "rgba(255,255,255,0.20)"
                          : c.startsWith("✓") ? (ci === 0 ? teal : ci === 1 ? gold : ci === 2 ? violet : emerald)
                          : text,
                        fontFamily: c === "—" ? "inherit" : "ui-monospace, monospace",
                        fontSize: 13, fontWeight: c === "—" ? 400 : 600,
                      }}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      </section>

      {/* ── BOTTOM CTA ─────────────────────────────────── */}
      <section style={{ padding: "0 28px 96px", maxWidth: 1100, margin: "0 auto" }}>
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9, duration: 0.5 }}
          style={{
            textAlign: "center",
            padding: "56px 32px",
            background: `linear-gradient(135deg, ${violet}12 0%, ${card} 40%, ${teal}10 100%)`,
            border: `1px solid ${violet}40`, borderRadius: 20,
            position: "relative", overflow: "hidden",
          }}
        >
          {/* ambient glow */}
          <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse 70% 60% at 50% 50%, ${violet}12 0%, transparent 70%)`, pointerEvents: "none" }} />

          <div style={{ position: "relative", zIndex: 1 }}>
            <div style={{ fontSize: 11, letterSpacing: "0.2em", color: gold, marginBottom: 14, fontFamily: "ui-monospace, monospace", textTransform: "uppercase", fontWeight: 700 }}>
              Not sure which tier fits?
            </div>
            <h2 style={{
              fontFamily: "'Cormorant Garamond', serif",
              fontSize: 40, fontWeight: 600, margin: "0 0 16px", lineHeight: 1.1, color: text,
            }}>
              Start with the{" "}
              <span style={{ background: `linear-gradient(90deg, ${teal}, ${violet})`, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>live demo.</span>
            </h2>
            <p style={{ color: muted, fontSize: 15, lineHeight: 1.7, maxWidth: 540, margin: "0 auto 32px" }}>
              Full Guardian QS platform — no signup, no credit card. Walk through
              verified MARSSIM surveys, the AI consensus layer, and the PCM^RTOS
              audit chain on real fixtures.
            </p>
            <div style={{ display: "inline-flex", gap: 14, flexWrap: "wrap", justifyContent: "center" }}>
              <a
                href="/?demo=1"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 8,
                  padding: "13px 26px", borderRadius: 12,
                  background: `linear-gradient(135deg, ${teal}, #00a882)`, color: "#04080e",
                  fontWeight: 700, fontSize: 14, textDecoration: "none",
                  boxShadow: `0 0 20px ${teal}35`,
                }}
              >
                <Zap size={15} /> Launch Live Demo
              </a>
              <a
                href="/?upgrade=1"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 8,
                  padding: "13px 26px", borderRadius: 12,
                  background: `${gold}18`, border: `1px solid ${gold}55`,
                  color: gold, fontWeight: 600, fontSize: 14, textDecoration: "none",
                }}
              >
                Contact BFS <ArrowRight size={14} />
              </a>
              <a
                href="/partners/whitelabel-program"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 8,
                  padding: "13px 26px", borderRadius: 12,
                  background: `${violet}14`, border: `1px solid ${violet}45`,
                  color: violet, fontWeight: 600, fontSize: 14, textDecoration: "none",
                }}
              >
                Partner program →
              </a>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ── MODAL ──────────────────────────────────────── */}
      <AnimatePresence>
        {activeService && (
          <ServiceModal service={activeService} onClose={() => setOpen(null)} />
        )}
      </AnimatePresence>

      <footer style={{
        borderTop: `1px solid ${border}`, padding: "20px 28px",
        textAlign: "center", color: muted, fontSize: 11,
        fontFamily: "ui-monospace, monospace", letterSpacing: "0.05em",
      }}>
        GUARDIAN POSSE · SERVICES &amp; PRICING
      </footer>
    </div>
  );
}
