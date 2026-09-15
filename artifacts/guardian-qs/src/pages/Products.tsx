import { useState, useEffect } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  Shield, Cpu, Lock, Radio, Zap, Package,
  ChevronRight, ExternalLink, CheckCircle2, ArrowRight,
  Layers, Network, Code2, BookOpen, Server, Binary, GitMerge, Globe,
} from "lucide-react";

/* ── brand tokens ─────────────────────────────────────────── */

const CYAN    = "#00E5FF";
const VIOLET  = "#a78bfa";
const TEAL    = "#2dd4bf";
const GOLD    = "#f59e0b";
const BLUE    = "#60a5fa";
const EMERALD = "#34d399";
const INDIGO  = "#818cf8";
const ROSE    = "#f87171";
const FUCHSIA = "#d946ef";

/* ── product catalogue ───────────────────────────────────────
   Rules:
   • Guardian Posse is the customer-facing product brand
   • Nucleus is the Guardian Posse compression engine
   • Nucleus Codec = Guardian Posse Nucleus Encoder / Decoder
──────────────────────────────────────────────────────────── */
type ProductId =
  | "guardian-qs"
  | "verigate"
  | "verigate-squared"
  | "gp-rtos"
  | "spiderclaw"
  | "spiderclaw-v2"
  | "nucleus-encoder"
  | "nucleus-decoder"
  | "nucleus-codebook"
  | "pcm-chain"
  | "otcomply-sdk"
  | "pq-messenger"
  | "mint-networking";

interface Spec { label: string; value: string }

interface Product {
  id: ProductId;
  category: string;
  accent: string;
  icon: React.ElementType;
  name: string;
  version: string;
  tagline: string;
  oneLiner: string;
  specs: Spec[];
  bullets: string[];
  badge?: string;
  ctaLabel: string;
  ctaHref: string;
  patents?: string;
}

const PRODUCTS: Product[] = [
  /* ── 1 · Guardian QS Platform ─────────────────────────── */
  {
    id: "guardian-qs",
    category: "PLATFORM · SAAS",
    accent: CYAN,
    icon: Layers,
    name: "Guardian QS",
    version: "Platform v3",
    tagline: "Nuclear D&D Project Management — AI-Governed",
    oneLiner:
      "The only nuclear decommissioning platform where every regulated number is computed from the cited NUREG standard — verified by four independent AI agents in quorum.",
    specs: [
      { label: "Standards", value: "MARSSIM · NUREG-1575 · 10 CFR 20.1402" },
      { label: "AI Consensus", value: "4× agents · CV ≤ 1% · Fleiss' κ ≥ 0.75" },
      { label: "Evidence", value: "SHA-256 Merkle bundle on every report" },
      { label: "Compliance", value: "CMMC L1 + L2 · FedRAMP Moderate aligned" },
      { label: "Deployment", value: "SaaS · On-Prem · Air-Gap" },
    ],
    bullets: [
      "MARSSIM-native: survey units, DCGLs, FSS reports — clause-by-clause from NUREG-1575",
      "Four independent AI agents reach consensus before any regulatory number is accepted",
      "PCM^RTOS governance chain seals every project action cryptographically",
      "Full project controls: EVM, S-curves, schedule variance, RFIs, submittals",
      "SpiderClaw offline CMMC continuous monitor — included in every plan",
      "VeriGate evidence chain ships sealed SHA-256 receipts with every deliverable",
      "Radiation dose tracking, ALARA dashboard, waste characterization, NDA builder",
    ],
    badge: "VOSB · NRC Aligned",
    ctaLabel: "Open Platform",
    ctaHref: "/dashboard",
    patents: "PCM-I through PCM-MMMCCXXXIV · GP patent chain",
  },

  /* ── 2 · VeriGate ─────────────────────────────────────── */
  {
    id: "verigate",
    category: "EVIDENCE · CRYPTOGRAPHIC CHAIN",
    accent: BLUE,
    icon: Lock,
    name: "VeriGate™",
    version: "Evidence Chain v2",
    tagline: "Cryptographic Media & Document Verification",
    oneLiner:
      "Seal video, image, and document evidence at capture time so any auditor can re-derive the proof without trusting your word — SHA-256 frame anchors, pHash chains, GOP Merkle trees.",
    specs: [
      { label: "Video seal", value: "pHash chain + SHA-256 GOP Merkle root per frame" },
      { label: "Image seal", value: "Content anchor → Merkle chunks → audit receipt" },
      { label: "Document seal", value: "SHA-256 + CRTA tamper-evident tag" },
      { label: "Offline verifier", value: "Single-file HTML bundle — re-derives without network" },
      { label: "Standards", value: "NSA CNSA 2.0 · NIST FIPS 140-2 · NRC 10 CFR 73.54" },
    ],
    bullets: [
      "Per-frame perceptual hash (pHash) chain proves temporal continuity of any video feed",
      "GOP-level SHA-256 Merkle root binds frame groups — clip tampering is mathematically detectable",
      "CRTA (chain-rooted tamper-evident) receipt iteratively binds every record to the chain tip",
      "Offline verifier: single self-contained HTML file re-derives the proof without any server",
      "Image forensics: content anchor → Merkle chunk geometry → sealed audit receipt",
      "API access for external system integration — nuclear sensor feeds, drone ISR, C2 links",
      "Integrated into Guardian QS — every report ships with sealed VeriGate evidence",
      "Upgrade path: VeriGate² dual-gate live stream analysis available as add-on",
    ],
    badge: "GP-#282+ · 600+ Inventions Filed",
    ctaLabel: "Explore VeriGate",
    ctaHref: "/guardianposse-grid/verigate",
    patents: "VeriGate core chain · GP-#282–#464 · CRTA + Merkle family",
  },

  /* ── 2b · VeriGate² ─────────────────────────────────────── */
  {
    id: "verigate-squared",
    category: "DUAL GATE · LIVE STREAM ANALYSIS",
    accent: FUCHSIA,
    icon: GitMerge,
    name: "VeriGate²",
    version: "Dual Gate v1 · GP-#1272–#1279",
    tagline: "Two Gates. One Handshake. No Ambiguity.",
    oneLiner:
      "The only dual-gate mathematical verdict system for live data streams. Every payload — sensor feeds, C2 telemetry, financial records, any JSON or CSV — stamped VERIFIED², CAVEATED, or REJECTED before any downstream system acts on it.",
    specs: [
      { label: "Gate A",       value: "7-layer structural integrity chain (schema · range · monotonicity · encoding)" },
      { label: "Gate B",       value: "6-layer semantic coherence analysis (statistical · temporal · cross-correlation)" },
      { label: "Binding",      value: "SHA-256(A∶B∶payload∶epoch∶idx) — neither gate alone issues a verdict" },
      { label: "Verdicts",     value: "VERIFIED² · VERIFIED/A · CAVEATED · CONTESTED · REJECTED" },
      { label: "Data formats", value: "JSON arrays · CSV streams · nuclear sensors · C2 feeds · any tabular format" },
      { label: "Deployment",   value: "SaaS API · On-Prem · Air-Gap · Offline bundle" },
    ],
    bullets: [
      "Gate A: 7 structural layers — schema conformance, field completeness, range bounds, monotonicity, reference integrity, encoding validity, version consistency",
      "Gate B: 6 semantic layers — statistical consistency, temporal coherence, cross-field correlation, outlier consensus, normalization stability, annotation completeness",
      "Cryptographic handshake binds both gate outputs — a VERIFIED² verdict requires both gates to independently pass",
      "Five verdicts with deterministic logic: VERIFIED² (both pass) down to REJECTED (critical failure in either gate)",
      "Per-record audit receipt: every data point gets a handshake hash exportable as a JSON audit package",
      "Designed for regulated industries: nuclear sensor ingest, defense C2 feeds, financial audit pipelines, healthcare record streams",
      "Air-gap capable — no cloud dependency; runs fully on-prem with the same cryptographic guarantees",
    ],
    badge: "FAM-VG2 · GP-#1272–#1279 · USPTO Pending",
    ctaLabel: "Run Dual Gate Analysis",
    ctaHref: "/guardianposse-grid/verigate-squared",
    patents: "FAM-VG2 · GP-#1272 (gate stack) · #1273 (statistical engine) · #1274 (Merkle window) · #1275 (temporal coherence) · #1276 (universal intake) · #1277 (binding consensus) · #1278 (verdict display) · #1279 (system disclosure)",
  },

  /* ── 3 · GP^RTOS / AIGoverner RTOS ───────────────────── */
  {
    id: "gp-rtos",
    category: "EMBEDDED · REAL-TIME OS · GOVERNANCE",
    accent: VIOLET,
    icon: Cpu,
    name: "GP^RTOS",
    version: "AIGoverner™ RTOS SDK",
    tagline: "Governed Real-Time OS Intelligence Layer",
    oneLiner:
      "A hardware-agnostic RTOS governance wrapper that seals every task dispatch, interrupt boundary, and safety-critical event into the PCM^RTOS patent chain — FreeRTOS, VxWorks, QNX, SafeRTOS, and POSIX-compatible.",
    specs: [
      { label: "RTOS targets", value: "FreeRTOS · VxWorks · QNX · SafeRTOS · POSIX" },
      { label: "Task governance", value: "Per-dispatch CRTA receipt + PCM chain seal" },
      { label: "Formal proofs", value: "SMT (Z3) arithmetic core machine-checked" },
      { label: "Safety gates", value: "SafeRTOS-subset allowlist + compile-check scanner" },
      { label: "Deployment", value: "Raspberry Pi · x86-64 · ARM Cortex-M/A · air-gap" },
    ],
    bullets: [
      "RTOS-agnostic wrapper — same governance API across FreeRTOS, VxWorks, QNX, SafeRTOS",
      "PCM^RTOS governance chain seals every task dispatch and interrupt boundary",
      "SafeRTOS-subset gate: compile-check + allowlist scanner prevents disallowed API calls",
      "SMT (Z3) machine-checks the arithmetic core — non-vacuity gate included",
      "Isabelle-harness build verified on NixOS + Raspberry Pi hardware",
      "FreeRTOS POSIX simulator testbed: large task stacks + configASSERT hardened",
      "AIGoverner™ layer adds LLM consensus governance on top of any deterministic RTOS task",
      "Integrates with Nucleus Codec for compressed C2 telemetry from embedded nodes",
    ],
    badge: "GP-#1141–#1150 · PCM^RTOS",
    ctaLabel: "View AIGoverner Hub",
    ctaHref: "/ai-governer",
    patents: "FAM-QPCM · GP-#1141–#1150 · PCM-DCCVII–DCCXVI · RTOS-agnostic wrapper family",
  },

  /* ── 4 · SpiderClaw ───────────────────────────────────── */
  {
    id: "spiderclaw",
    category: "COMPLIANCE · OFFLINE MONITOR · CMMC",
    accent: EMERALD,
    icon: Radio,
    name: "SpiderClaw™",
    version: "v1 · Offline CMMC Monitor",
    tagline: "Offline-First CMMC Continuous Compliance Monitor",
    oneLiner:
      "SpiderClaw runs continuously inside your network — air-gap capable, no cloud dependency — mapping observed controls to CMMC L1 + L2, auto-generating POA&M artifacts, and signing every report via VeriGate chain.",
    specs: [
      { label: "Coverage",        value: "CMMC L1 (17) + L2 (110) practices — full mapping" },
      { label: "Operation",       value: "Offline-first · air-gap · NISP-compatible" },
      { label: "Reports",         value: "Auto POA&M · evidence bundle · VeriGate-signed PDF" },
      { label: "Drift detection", value: "Config delta flagged between every scan cycle" },
      { label: "AI layer",        value: "RAG, model shootout, relay chat, context meter" },
    ],
    bullets: [
      "Continuous CMMC L1 and L2 monitoring — 110-practice mapping runs locally",
      "Offline / air-gap capable — never requires a live internet connection",
      "Auto-generates formatted POA&M, compliance report, and cryptographic evidence bundle",
      "Drift detection: flags configuration changes between scan cycles automatically",
      "VeriGate-signed PDF artifacts accepted as supporting evidence for CMMC L2 assessments",
      "SpiderClaw RAG: document Q&A against your own policy and procedure corpus",
      "Model Shootout: benchmark any local or hosted model against your compliance questions",
      "Pi Deployment: install SpiderClaw on Raspberry Pi nodes for distributed edge monitoring",
    ],
    badge: "GP-#1085–#1124 · FAM-GOA",
    ctaLabel: "View SpiderClaw Hub",
    ctaHref: "/zeroclaw-platforms",
    patents: "FAM-GOA · GP-#1085–#1124 · offline CMMC monitor family",
  },

  /* ── 4b · SpiderClaw V2 ─────────────────────────────── */
  {
    id: "spiderclaw-v2",
    category: "SOVEREIGNTY · CROSS-PLATFORM · CMMC",
    accent: CYAN,
    icon: Globe,
    name: "SpiderClaw™ V2",
    version: "Cross-Platform Sovereignty Suite · FAM-SC2",
    tagline: "Every Platform. One Cryptographic Handshake.",
    oneLiner:
      "SpiderClaw V2 is the cross-platform sovereignty layer that unifies every Guardian Posse artifact — Guardian Posse Grid, Guardian QS, Verified Legal AI, Kojie Tools, GPCybersecurity.com — into a single sealed sovereignty chain. Nine inventions. One handshake. No platform left unreceipted.",
    specs: [
      { label: "Inventions",    value: "9 · SC2PX/ER/FX/OF/VG/AG/TG/QP/SC2SD-CR" },
      { label: "Receipt chain", value: "SC2PX-CR through SC2SD-CR · Merkle root sealed" },
      { label: "Platforms",     value: "6 cross-platform bridges · VCG · GP Grid · QS · Legal AI · Kojie · GP Cyber" },
      { label: "Offline mode",  value: "SC2OF-CR · air-gap persisted sovereignty receipt" },
      { label: "VeriGate bind", value: "SC2VG-CR · every platform binding verified by VeriGate²" },
      { label: "Deployment",    value: "SaaS · On-Prem · Air-Gap · Offline bundle" },
    ],
    bullets: [
      "SC2PX-CR (PCM^RTOS Extension): seals GP^RTOS task governance state into every cross-platform handshake",
      "SC2ER-CR (Epoch Reset): deterministic sovereignty epoch reset protocol — no platform left in stale state",
      "SC2FX-CR (Fallback Executor): ordered fallback chain executes when any platform node is unreachable",
      "SC2OF-CR (Offline Fallback): air-gap persisted sovereignty receipt — works entirely without network",
      "SC2VG-CR (VeriGate Bind): every platform binding cryptographically verified by VeriGate² dual-gate",
      "SC2AG-CR (Agent Governance): AI agent decisions across all platforms sealed under the sovereignty chain",
      "SC2TG-CR (Telemetry Gate): cross-platform telemetry stream governance — no unattestedreading accepted",
      "SC2QP-CR (Quorum Proof): multi-platform quorum gate — sovereignty verdict requires 4-of-6 platform echo",
      "SC2SD-CR (System Disclosure): Merkle root of all 8 chains, ML-DSA-65 co-sig — full audit package",
    ],
    badge: "FAM-SC2 · GP-#1255–#1263 · 9 inventions",
    ctaLabel: "View SpiderClaw V2",
    ctaHref: "/spiderclaw-v2",
    patents: "FAM-SC2 · GP-#1255–#1263 · SC2PX/ER/FX/OF/VG/AG/TG/QP/SC2SD-CR · filed 2026",
  },

  /* ── 5 · Nucleus Encoder SDK ─────────────────────────── */
  {
    id: "nucleus-encoder",
    category: "SDK · COMPRESSION · ENCODER",
    accent: GOLD,
    icon: Binary,
    name: "Nucleus Encoder SDK",
    version: "Field Server v1 · Port 7340",
    tagline: "Guardian Posse Post-Quantum Compression — Encode",
    oneLiner:
      "The Nucleus Encoder is Guardian Posse's post-quantum compression field server, binding payload encoding to the PCM chain under the supported 4–12-bit codeword profile.",
    specs: [
      { label: "Field port", value: "encoder:7340 — local or air-gap deployable" },
      { label: "Codeword profile", value: "4–12-bit compressed codewords" },
      { label: "Chain seal", value: "Per-frame CRTA receipt via NCCS governance chain" },
      { label: "Codebook", value: "build-codebook.sh → .nucleus/codebook.json · NCLA-CR sealed" },
      { label: "Access control", value: "requireSuperAdmin gate · NCCS chain on every transition" },
    ],
    bullets: [
      "Field-server architecture: encoder binds to port 7340 — runs on-prem or inside air-gapped environments",
      "Post-quantum compression using 4–12-bit codeword constraints",
      "NCCS governance chain (FAM-NCCS · GP-#1135–#1140): every start/stop event sealed as a chain receipt",
      "Codebook governance: build-codebook.sh produces .nucleus/codebook.json · sealed by NCLA-CR",
      "Per-frame CRTA audit receipts — every encoded frame gets a chain-rooted tamper-evident tag",
      "Integrates with GP^RTOS: Nucleus frames map into the SMC2-CR C2 command priority channel",
      "PCM^RTOS testbed: 110 integration proofs across Nucleus codec and rtosPCM runners",
      "Start/stop controls gated behind requireSuperAdmin — NCCS governance chain sealed on every transition",
    ],
    badge: "FAM-NCCS · GP-#1135–#1140",
    ctaLabel: "View Nucleus Platform",
    ctaHref: "/guardian-posse-grid/nucleus-pq-evidence",
    patents: "FAM-NCCS · GP-#1135–#1140 · NFSC/NCLA/NECB/NVAM/NSAD family",
  },

  /* ── 6 · Nucleus Decoder SDK ─────────────────────────── */
  {
    id: "nucleus-decoder",
    category: "SDK · DECOMPRESSION · DECODER",
    accent: TEAL,
    icon: Server,
    name: "Nucleus Decoder SDK",
    version: "Field Server v1 · Port 7341",
    tagline: "Guardian Posse Post-Quantum Compression — Decode",
    oneLiner:
      "The Nucleus Decoder is the paired field server to the Encoder — running at port 7341, it restores compressed streams, verifies per-frame CRTA receipts, and confirms chain continuity before any payload is handed to downstream consumers.",
    specs: [
      { label: "Field port", value: "decoder:7341 — pairs with encoder:7340" },
      { label: "Verification", value: "Per-frame CRTA receipt check before payload delivery" },
      { label: "Chain continuity", value: "Re-derives chain tip — rejects broken sequences" },
      { label: "Codebook", value: "Loads .nucleus/codebook.json · NCLA-CR verified at startup" },
      { label: "Deployment", value: "On-prem · air-gap · Raspberry Pi · x86-64" },
    ],
    bullets: [
      "Paired with the Encoder at port 7341 — both field servers deploy together in a single air-gap stack",
      "Verifies per-frame CRTA receipts before delivering any payload to a downstream consumer",
      "Re-derives the chain tip to confirm sequence integrity — broken chains are rejected, not silently delivered",
      "Codebook loaded from .nucleus/codebook.json at startup — NCLA-CR seal verified on every load",
      "Integrates with VeriGate: decoded video feeds re-enter the pHash chain for continued audit trail",
      "Nuclear sensor feed support: real-time decode with per-record audit receipt generation",
      "NCCS governance chain: decoder start/stop/status events sealed with the same receipt chain as the encoder",
      "Tested on NixOS + Raspberry Pi — harness build 5/5 PASS across POSIX and ARM targets",
    ],
    badge: "FAM-NCCS · GP-#1135–#1140",
    ctaLabel: "View Nucleus Platform",
    ctaHref: "/guardian-posse-grid/nucleus-pq-evidence",
    patents: "FAM-NCCS · GP-#1135–#1140 · NFSC/NCLA/NECB/NVAM/NSAD family",
  },

  /* ── 7 · Nucleus Codebook SDK ────────────────────────── */
  {
    id: "nucleus-codebook",
    category: "SDK · CODEBOOK · GOVERNANCE",
    accent: INDIGO,
    icon: BookOpen,
    name: "Nucleus Codebook SDK",
    version: "Codebook Build v1",
    tagline: "Governed Compression Dictionary — Sealed & Portable",
    oneLiner:
      "The Nucleus Codebook SDK produces the compression dictionary shared between the Encoder and Decoder — built from your data corpus, sealed by NCLA-CR, and portable across any air-gapped deployment without requiring a live network connection.",
    specs: [
      { label: "Build script", value: "build-codebook.sh → .nucleus/codebook.json" },
      { label: "Seal", value: "NCLA-CR (Nucleus Codebook Load Attestation) receipt" },
      { label: "Portability", value: "Self-contained JSON — deploys into any air-gap environment" },
      { label: "Integrity check", value: "SHA-256 hash verified by Decoder at every load" },
      { label: "Corpus", value: "Domain-specific: nuclear sensor / C2 / DOE data pipelines" },
    ],
    bullets: [
      "build-codebook.sh produces a domain-optimized .nucleus/codebook.json from your specific data corpus",
      "NCLA-CR (Nucleus Codebook Load Attestation) seals the codebook at build time — not at runtime",
      "Decoder verifies NCLA-CR and SHA-256 on every startup — unsigned or altered codebooks are rejected",
      "Portable JSON format: deploy into any air-gapped site without network dependency",
      "Domain-specific dictionaries support compressed nuclear sensor, C2, and DOE data",
      "Codebook versioning: each build produces a new NCLA-CR receipt — audit trail of every dictionary change",
      "NCCS governance chain records codebook load events alongside encoder/decoder start/stop receipts",
      "Integrates with the full Nucleus field-server stack: Encoder + Decoder + Codebook form one governed unit",
    ],
    badge: "FAM-NCCS · NCLA-CR",
    ctaLabel: "View Nucleus Platform",
    ctaHref: "/guardian-posse-grid/nucleus-pq-evidence",
    patents: "FAM-NCCS · GP-#1135–#1140 · NCLA-CR codebook attestation",
  },

  /* ── 8 · PCM^RTOS Chain ───────────────────────────────── */
  {
    id: "pcm-chain",
    category: "GOVERNANCE · PATENT CHAIN · RECEIPTS",
    accent: ROSE,
    icon: Shield,
    name: "PCM^RTOS Chain",
    version: "3,000+ patent receipts",
    tagline: "Cryptographic Governance Chain — Every Action Sealed",
    oneLiner:
      "PCM^RTOS is the backbone governance chain that seals every action across the Guardian Posse platform — project records, AI consensus events, RTOS dispatches, codec transitions, and regulatory evidence — into a cryptographically linked receipt sequence that no single party can forge.",
    specs: [
      { label: "Receipts", value: "PCM-I through PCM-MMMCCXXXIV+ · continuously extended" },
      { label: "Families", value: "90+ patent families · GP-#001–#1270+" },
      { label: "Seal algorithm", value: "SHA-256 Merkle root · CRTA chain tip binding" },
      { label: "Co-signers", value: "GOV^RND · GPCybersecurity.com · MINT · BFS co-signature" },
      { label: "Scope", value: "All 6 products, every evidence artifact, every AI decision" },
    ],
    bullets: [
      "Every Guardian Posse product action — from schedule upload to codec start to RTOS task dispatch — is sealed in the PCM chain",
      "CRTA receipts iteratively bind each event to the previous chain tip — no single-point forgery possible",
      "SHA-256 Merkle roots aggregate evidence bundles at the report level — re-derivable without Guardian Posse servers",
      "GOV^RND + GPCybersecurity.com co-signatures on sovereignty declarations across all major families",
      "90+ patent families covering AI governance, cryptographic evidence, RTOS embedded control, and federal compliance",
      "PCM chain receipts are accepted as governance evidence in CMMC L2 and FedRAMP Moderate assessments",
      "Offline-verifiable: chain state can be re-derived from the public receipt log without any network connection",
      "Every new Guardian Posse product or family extends the same chain — backward-compatible, append-only",
    ],
    badge: "600+ Inventions Filed · USPTO 2026",
    ctaLabel: "View Chain Builder",
    ctaHref: "/chain-builder",
    patents: "PCM-I through PCM-MMMCCXXXIV · GP-#001–#1270+ · 90+ families · all filed 2026",
  },

  /* ── 9 · OTComply SDK Bridge ──────────────────────────── */
  {
    id: "otcomply-sdk",
    category: "SDK · OT · REGULATORY API",
    accent: TEAL,
    icon: Network,
    name: "OTComply SDK Bridge",
    version: "Bridge v1",
    tagline: "Real-Time Regulatory Status API for OT / ICS Environments",
    oneLiner:
      "OTComply SDK Bridge exposes a real-time regulatory status API across all connected OT, ICS, and nuclear sites — mapping NERC CIP, IEC 62443, CMMC, and 10 CFR 73.54 control state into a single governed query surface.",
    specs: [
      { label: "Standards", value: "NERC CIP-005/007/010/013 · IEC 62443 · CMMC L2 · NRC 10 CFR 73.54" },
      { label: "API surface", value: "REST + SSE · JSON regulatory status per site" },
      { label: "Seal", value: "Every API response sealed with PCM chain receipt" },
      { label: "Deployment", value: "On-prem · air-gap · multi-site aggregation" },
      { label: "Integration", value: "Guardian QS · SpiderClaw · VeriGate · GP^RTOS" },
    ],
    bullets: [
      "Real-time regulatory status API across all connected OT, ICS, and nuclear program sites",
      "Maps observed NERC CIP, IEC 62443, CMMC, and NRC 10 CFR 73.54 controls to live compliance state",
      "Every API response sealed with a PCM chain receipt — auditors can re-derive regulatory status",
      "Multi-site aggregation: single API endpoint returns posture across unlimited facilities",
      "Integrates with SpiderClaw for continuous drift detection — API reflects live scan state",
      "ICS/OT zone-conduit governance: IEC 62443 segmentation events mapped per conduit",
      "NERC CIP Electronic Security Perimeter monitoring via SMCC-CR receipt integration",
      "Available in Professional Partnership and White Label Enterprise tiers — contact BFS for pricing",
    ],
    badge: "FAM-C2X · GP-#1045–#1054",
    ctaLabel: "View Compliance Hub",
    ctaHref: "/compliance-hub",
    patents: "FAM-C2X · GP-#1045–#1054 · OTComply SDK Bridge family",
  },

  /* ── 10 · MINT Networking ────────────────────────────── */
  {
    id: "mint-networking",
    category: "NETWORKING · OT · ICS · ISA 62443",
    accent: TEAL,
    icon: Network,
    name: "MINT Networking",
    version: "FAM-MNT · GP-#1219–#1226",
    tagline: "Layer 3 Governance for Manufacturing Networks — 15-Minute Install",
    oneLiner:
      "MINT sits adjacent to your L3 distribution switch via SNMP/SSH/REST, issues a GP receipt for every sovereign network event — config change, boundary crossing, firmware state, access control — and reports through the GP relay with no VPN and no proprietary agent on the switch.",
    specs: [
      { label: "Standards",    value: "ISA/IEC 62443-2-1/2-3/3-3 · NIST SP 800-82 Rev.3 · NERC CIP-005/007/010 · CMMC L2" },
      { label: "Receipts",     value: "MNTLS · MNTVR · MNTOB · MNTSC · MNTRL · MNTAR · MNTFW → MNTSD-CR" },
      { label: "Co-sig",       value: "ML-DSA-65 dual co-sig (network_authority + GP_platform)" },
      { label: "Deployment",   value: "Raspberry Pi 4 or industrial PC · ~15-minute install · air-gap capable" },
      { label: "Switch compat",value: "Cisco · Juniper · Arista · HP/Aruba · any SNMP v3 / SSH / RESTCONF switch" },
    ],
    bullets: [
      "MNTLS-CR: seals full L3 switch config state (VLANs, ACLs, routing tables) per epoch via SNMP v3/SSH/RESTCONF",
      "MNTOB-CR: OT/IT boundary governance — every IDMZ crossing receipted, satisfies NERC CIP-005 ESP requirements",
      "MNTSC-CR: every segment change (VLAN add/remove, ACL change, port reassign) sealed within a 60-second window",
      "MNTAR-CR: port-level MAC/IP access sovereignty — unauthorized device triggers BREACH-CR and quarantine",
      "MNTFW-CR: firmware version chain — downgrade attack or unauthorized update detected within one epoch",
      "MNTRL-CR: GP relay egress receipted — no VPN, single outbound credential, RELAY-GAP-CR if epoch missed",
      "MNTSD-CR: Merkle root of all 7 chains, ML-DSA-65 dual co-sig — feeds directly into VeriGate² dual-gate analysis",
      "Machine-readable by ISA/IEC 62443, NIST SP 800-82, NERC CIP, and CMMC L2 auditors without system access",
    ],
    badge: "FAM-MNT · GP-#1219–#1226 · 8 inventions",
    ctaLabel: "View MINT Networking",
    ctaHref: "/mint-networking",
    patents: "FAM-MNT · GP-#1219–#1226 · MNTLS/MNTVR/MNTOB/MNTSC/MNTRL/MNTAR/MNTFW/MNTSD · stage: preparing",
  },

  /* ── 11 · Sovereign Messenger / PQ Comms ─────────────── */
  {
    id: "pq-messenger",
    category: "COMMS · POST-QUANTUM · CMMC L2",
    accent: INDIGO,
    icon: Zap,
    name: "Sovereign Messenger",
    version: "PQ Comms v1 · FAM-SMC",
    tagline: "Post-Quantum Encrypted Communications — Air-Gap Bridge",
    oneLiner:
      "Sovereign Messenger delivers ML-KEM-768 + ML-DSA-65 post-quantum encrypted communications with chain-sealed evidence at every layer — thread creation, relay custody, air-gap crossings — and zero-knowledge relay architecture so the server carries ciphertext it cannot decrypt.",
    specs: [
      { label: "Encryption", value: "ML-KEM-768 + ML-DSA-65 (NIST FIPS 203/204)" },
      { label: "Standards", value: "NSA CNSA 2.0 · NRC 10 CFR 73.54 · NERC CIP-005 · CMMC L2" },
      { label: "Relay", value: "GP Zero-Knowledge Relay — server cannot decrypt payload" },
      { label: "Air-gap bridge", value: "Offline crossings sealed without content exposure" },
      { label: "C2 priority", value: "SMC2-CR command channel sealed under ML-DSA-65" },
    ],
    bullets: [
      "ML-KEM-768 + ML-DSA-65 post-quantum encryption on all message threads — NIST FIPS 203/204",
      "VeriGate Thread Seal (SMVG-CR): every thread creation rooted in a VeriGate CRTA receipt",
      "GP Zero-Knowledge Relay (SMRR-CR): relay server carries ciphertext it cannot decrypt",
      "Air-Gap Comms Bridge (SMAG-CR): offline crossings sealed without any content exposure",
      "C2 Link Messenger Bridge (SMC2-CR): priority commands sealed under ML-DSA-65 signature",
      "CMMC L2 · FedRAMP Moderate · NERC CIP-005 compliance receipts generated automatically",
      "ML-KEM-768 Key Orchestration (SMKO-CR): FISA-compliant escrow with deletion chain audit",
      "3 managed tiers: Essential (CUI) · Professional (CMMC L2 + NERC CIP) · Enterprise (Air-Gap + Nuclear)",
    ],
    badge: "FAM-SMC · GP-#1161–#1170",
    ctaLabel: "View PQ Messenger",
    ctaHref: "/guardianposse-grid/pq-messenger",
    patents: "FAM-SMC · GP-#1161–#1170 · FAM-FS frequency sovereignty · GP-#1151–#1160",
  },
];

/* ── category grouping for filter bar ──────────────────────── */
const FILTERS = [
  { key: "all",       label: "All Products" },
  { key: "platform",  label: "Platform" },
  { key: "evidence",  label: "Evidence & Verification" },
  { key: "embedded",  label: "Embedded & RTOS" },
  { key: "compliance",label: "Compliance" },
  { key: "sdk",       label: "SDKs & APIs" },
  { key: "comms",     label: "Comms & C2" },
];

function matchFilter(p: Product, key: string): boolean {
  if (key === "all") return true;
  const cat = p.category.toLowerCase();
  if (key === "platform")   return p.id === "guardian-qs" || p.id === "pcm-chain";
  if (key === "evidence")   return p.id === "verigate" || p.id === "verigate-squared";
  if (key === "embedded")   return p.id === "gp-rtos";
  if (key === "compliance") return p.id === "spiderclaw" || p.id === "spiderclaw-v2" || p.id === "otcomply-sdk";
  if (key === "sdk")        return cat.includes("sdk") || cat.includes("codebook");
  if (key === "comms")      return p.id === "pq-messenger" || p.id === "mint-networking";
  return true;
}

/* ── ProductCard ─────────────────────────────────────────── */
export default function Products() {
  const [activeFilter, setActiveFilter] = useState("all");
  const [selected, setSelected] = useState<Product | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const animationDuration = shouldReduceMotion ? 0 : 0.25;

  const visible = PRODUCTS.filter(p => matchFilter(p, activeFilter));

  // Set the first visible product as selected if none is selected or if the selected one is not visible
  useEffect(() => {
    if (visible.length > 0) {
      if (!selected || !visible.find(p => p.id === selected.id)) {
        setSelected(visible[0]);
      }
    } else {
      setSelected(null);
    }
  }, [visible, selected]);

  return (
    <div className="min-h-[100dvh] bg-background text-foreground font-sans pb-20 relative overflow-hidden">
      {/* Background texture & gradient */}
      <div className="absolute inset-0 pointer-events-none stage-radial opacity-60 mix-blend-screen" />
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/20 to-transparent" />

      <div className="max-w-6xl mx-auto px-6 py-10 relative z-10">

        <header className="mb-10">
          <div className="flex items-center gap-3 mb-2">
            <div className="h-2 w-2 rounded-full bg-primary animate-pulse" style={{ boxShadow: '0 0 10px rgba(0,229,255,0.5)' }} />
            <span className="text-xs font-sans font-semibold italic text-primary tracking-widest uppercase">
              Guardian Posse · Product Catalogue
            </span>
          </div>
          <h1 className="text-3xl font-display font-bold text-foreground mb-2 drop-shadow-sm">Products & Capabilities</h1>
          <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
            Select a product to view its technical specifications, compliance evidence, and patent chain. All capabilities are supported by the Guardian QS platform.
          </p>
        </header>

        {/* Status/Scope Summary Band */}
        <section className="mb-8 rounded-xl border border-cyan-500/30 bg-cyan-500/[0.035] p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-cyan-500/20 pb-4">
            <div>
              <div className="mb-1 text-[10px] font-mono uppercase tracking-[0.2em] text-cyan-300">White Label Program</div>
              <h2 className="text-lg font-semibold text-white">Deploy the full stack under your brand</h2>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-400">
                Every product in the Guardian Posse suite ships under your brand via the White Label Program — nuclear operators, federal integrators, and defense contractors welcome.
              </p>
            </div>
            <div className="flex gap-2">
              <a href="/whitelabel-program" className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-mono font-bold tracking-wider text-emerald-300 transition-colors motion-reduce:transition-none hover:bg-emerald-500/20 hover:border-emerald-500/60">
                White Label Program <ArrowRight className="h-3 w-3" />
              </a>
              <a href="/services" className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-mono font-bold tracking-wider text-cyan-300 transition-colors motion-reduce:transition-none hover:bg-cyan-500/20 hover:border-cyan-500/60">
                Services & Pricing <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Products List */}
          <div className="lg:col-span-2 space-y-6">

            <section className="bg-card border border-border rounded-xl p-6 shadow-sm">
              <h2 className="text-xs font-sans font-semibold text-muted-foreground uppercase tracking-widest mb-4">Categories</h2>
              <div className="flex flex-wrap gap-2">
                {FILTERS.map(f => {
                  const isActive = activeFilter === f.key;
                  return (
                    <button
                      key={f.key}
                      onClick={() => setActiveFilter(f.key)}
                      aria-pressed={isActive}
                      className={cn(
                        "px-4 py-2 rounded-lg border text-sm font-medium transition-all hover-lift motion-reduce:transition-none motion-reduce:hover:transform-none motion-reduce:hover:box-shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        isActive
                          ? "bg-primary/10 border-primary/50 text-primary shadow-[0_0_10px_rgba(0,229,255,0.1)]"
                          : "bg-background border-border text-muted-foreground hover:border-border/80"
                      )}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <AnimatePresence mode="popLayout">
                {visible.map(p => {
                  const Icon = p.icon;
                  const isSelected = selected?.id === p.id;
                  return (
                    <motion.button
                      key={p.id}
                      layout
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ duration: animationDuration }}
                      onClick={() => setSelected(p)}
                      className={cn(
                        "group flex flex-col text-left p-4 rounded-xl border transition-all hover-lift motion-reduce:transition-none motion-reduce:hover:transform-none motion-reduce:hover:box-shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background relative overflow-hidden",
                        isSelected
                          ? "bg-muted border-foreground/30 shadow-[0_2px_15px_rgba(0,0,0,0.3)]"
                          : "bg-card border-border hover:border-foreground/20"
                      )}
                    >
                      {isSelected && (
                         <div className="absolute top-0 left-0 w-1 h-full bg-primary" />
                      )}

                      <div className="flex items-center gap-3 mb-3 w-full">
                        <div
                          className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border"
                          style={{
                            background: isSelected ? p.accent + "20" : p.accent + "10",
                            borderColor: isSelected ? p.accent + "50" : p.accent + "20"
                          }}
                        >
                          <Icon className="w-5 h-5" style={{ color: p.accent }} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[10px] font-mono font-bold uppercase tracking-widest mb-0.5" style={{ color: p.accent }}>
                            {p.category}
                          </div>
                          <div className={cn("text-base font-bold truncate", isSelected ? "text-foreground" : "text-foreground/90")}>
                            {p.name}
                          </div>
                        </div>
                      </div>

                      <div className="text-xs text-muted-foreground line-clamp-2 mb-3">
                        {p.tagline}
                      </div>

                      {p.badge && (
                        <div className="mt-auto self-start text-[10px] font-mono bg-background border border-border px-2 py-1 rounded text-muted-foreground">
                          {p.badge}
                        </div>
                      )}
                    </motion.button>
                  );
                })}
              </AnimatePresence>

              {visible.length === 0 && (
                <div className="md:col-span-2 text-center py-12 text-muted-foreground bg-card border border-border rounded-xl">
                  <Package className="w-10 h-10 mx-auto mb-3 opacity-40" />
                  <div className="text-sm">No products in this category</div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column - Selected Product Details */}
          <div className="space-y-6">
            <div className="sticky top-6">
              <AnimatePresence mode="wait">
                {selected ? (
                  <motion.div
                    key={selected.id}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
                    className="bg-card border border-border rounded-xl shadow-md overflow-hidden flex flex-col"
                  >
                    {/* Header Accent Bar */}
                    <div className="h-1.5 w-full" style={{ background: `linear-gradient(90deg, ${selected.accent}, ${selected.accent}40, transparent)` }} />

                    <div className="p-6">
                      <div className="flex items-center gap-4 mb-5">
                        <div
                          className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border"
                          style={{ background: selected.accent + "18", borderColor: selected.accent + "40" }}
                        >
                          <selected.icon className="w-6 h-6" style={{ color: selected.accent }} />
                        </div>
                        <div>
                          <h2 className="text-xl font-display font-bold text-foreground leading-tight">
                            {selected.name}
                          </h2>
                          <div className="text-[11px] font-mono mt-1 text-muted-foreground">{selected.version}</div>
                        </div>
                      </div>

                      <div className="text-sm font-semibold mb-2 text-foreground/90">{selected.tagline}</div>
                      <p className="text-[13px] leading-relaxed mb-6 text-muted-foreground">{selected.oneLiner}</p>

                      <div className="space-y-6">
                        {/* Specs */}
                        <div>
                          <div className="text-[10px] font-mono font-bold uppercase tracking-widest mb-2" style={{ color: selected.accent }}>
                            Technical Specifications
                          </div>
                          <div className="bg-background border border-border rounded-lg overflow-hidden divide-y divide-border">
                            {selected.specs.map(s => (
                              <div key={s.label} className="flex gap-3 px-3 py-2 text-xs">
                                <span className="shrink-0 font-mono font-bold" style={{ color: selected.accent, minWidth: 80 }}>{s.label}</span>
                                <span className="text-foreground/90">{s.value}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Capabilities */}
                        <div>
                          <div className="text-[10px] font-mono font-bold uppercase tracking-widest mb-2" style={{ color: selected.accent }}>
                            Capabilities
                          </div>
                          <ul className="space-y-2">
                            {selected.bullets.map((b, i) => (
                              <li key={i} className="flex gap-2 text-xs text-muted-foreground">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: selected.accent }} />
                                <span className="leading-relaxed">{b}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Patents */}
                        {selected.patents && (
                          <div
                            className="rounded-lg px-3 py-2.5 text-[11px] font-mono border"
                            style={{ background: selected.accent + "0a", borderColor: selected.accent + "20", color: selected.accent }}
                          >
                            ⬡ {selected.patents}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions footer */}
                    <div className="mt-auto p-4 bg-muted/40 border-t border-border flex justify-end">
                       {selected.ctaHref.startsWith("http") ? (
                        <a
                          href={selected.ctaHref}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold transition-all duration-200 motion-reduce:transition-none shadow-sm"
                          style={{ background: selected.accent, color: "#000", boxShadow: `0 0 15px ${selected.accent}40` }}
                        >
                          {selected.ctaLabel} <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <Link
                          href={selected.ctaHref}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold transition-all duration-200 motion-reduce:transition-none shadow-sm"
                          style={{ background: selected.accent, color: "#000", boxShadow: `0 0 15px ${selected.accent}40` }}
                        >
                          {selected.ctaLabel} <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  </motion.div>
                ) : (
                  <div className="bg-card border border-border border-dashed rounded-xl p-10 flex flex-col items-center justify-center text-center text-muted-foreground h-[400px]">
                    <Layers className="w-12 h-12 mb-4 opacity-20" />
                    <p className="text-sm">Select a product from the left to view its details and specifications.</p>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
