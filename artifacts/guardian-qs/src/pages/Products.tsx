import { useState, useEffect } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import LiveRuntimeEvidence from "@/components/LiveRuntimeEvidence";
import {
  Shield, Cpu, Lock, Radio, Zap, Package,
  ChevronRight, ExternalLink, CheckCircle2, ArrowRight,
  Layers, Network, Code2, BookOpen, Server, Binary, GitMerge, Globe,
  Calculator, Users, Activity,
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
type CategoryGroup = "commercial" | "enterprise" | "proposed";

interface Spec { label: string; value: string }

export interface Product {
  id: string;
  group: CategoryGroup;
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
  readiness?: {
    state: "Production baseline" | "Operational evaluation";
    operational: string;
    productionGate: string;
  };
}

export const PRODUCTS: Product[] = [
  /* ── COMMERCIAL PRODUCTS ──────────────────────────────── */
  {
    id: "guardian-qs",
    group: "commercial",
    category: "PLATFORM · SAAS",
    accent: CYAN,
    icon: Layers,
    name: "Guardian QS",
    version: "Platform v3",
    tagline: "Nuclear D&D Project Management — AI-Governed",
    oneLiner:
      "Nuclear decommissioning project controls, calculation workflows, and evidence packaging with cited-source review and explicit human approval.",
    specs: [
      { label: "Standards", value: "MARSSIM · NUREG-1575 · 10 CFR 20.1402" },
      { label: "Governance", value: "Evidence-bound review · explicit human approval" },
      { label: "Evidence", value: "SHA-256 Merkle bundle on every report" },
      { label: "Posture", value: "CMMC and FedRAMP evidence mappings · not certification" },
      { label: "Deployment", value: "SaaS · On-Prem · Air-Gap" },
    ],
    bullets: [
      "MARSSIM-native: survey units, DCGLs, FSS reports — clause-by-clause from NUREG-1575",
      "AI-assisted review remains advisory; human approval controls regulated outputs",
      "PCM^RTOS governance chain seals every project action cryptographically",
      "Full project controls: EVM, S-curves, schedule variance, RFIs, submittals",
      "SpiderClaw Standalone is available as a separately licensed Linux service with public evaluation media",
      "Deliverables include SHA-256 file inventories; VeriGate runtime receipt provenance is not claimed",
      "Radiation dose tracking, ALARA dashboard, waste characterization, NDA builder",
    ],
    badge: "VOSB · NRC Aligned",
    ctaLabel: "Open Platform",
    ctaHref: "/dashboard",
    patents: "PCM-I through PCM-MMMCCXXXIV · GP patent chain",
  },
  {
    id: "verigate",
    group: "commercial",
    category: "EVIDENCE · CRYPTOGRAPHIC CHAIN",
    accent: BLUE,
    icon: Lock,
    name: "VeriGate",
    readiness: {
      state: "Operational evaluation",
      operational: "Core checksum and CRTA checks, device-authenticated receipt ingestion, PostgreSQL persistence, duplicate rejection, and acknowledgement binding are exercised by the runtime qualification suite. External relay acceptance is mocked in that suite, not a live delivery claim.",
      productionGate: "The standalone Linux kit remains synthetic R&D and does not provide production API/auth. Customer operation separately requires enrolled devices, configured authority, and retained live receiver acceptance. A local PASS is not production acceptance.",
    },
    version: "Edge Evaluation Runtime 0.1.0",
    tagline: "Deterministic Synthetic Payload Evaluation",
    oneLiner:
      "Run five deterministic checks over synthetic governed payload envelopes in a signed standalone Linux kit, with exact verified, caveated, and rejected acceptance outcomes.",
    specs: [
      { label: "Evaluation pricing", value: "$0 kit · $39,900/year one environment · $149,000/year five environments" },
      { label: "Checks", value: "Codebook · schema · range · drift · self-checksum" },
      { label: "Outcomes", value: "Clean verified · drift caveated · corrupted/injected rejected" },
      { label: "Runtime", value: "Signed standalone Linux x86_64/aarch64 · Node.js 20+" },
      { label: "Not provided", value: "Media sealing · production API/auth · real decoder · certification" },
    ],
    bullets: [
      "Deterministic local verifier emits verified, caveated, or rejected evaluation receipts",
      "Non-keyed SHA-256 receipt digest provides tamper evidence, not authentication",
      "Detached Ed25519 publisher signature authenticates release bytes, not runtime receipts",
      "Exact manifest, SPDX 2.3 SBOM, fixed synthetic fixtures, and acceptance replay included",
      "Controlled paid tiers are evaluation and integration programs, not production certification",
    ],
    badge: "INSTALLABLE · SYNTHETIC R&D",
    ctaLabel: "Explore VeriGate",
    ctaHref: "/guardianposse-grid/verigate",
    patents: "VeriGate core chain · GP-#282–#464 · CRTA + Merkle family",
  },
  {
    id: "kojie-suite",
    group: "commercial",
    category: "NUCLEAR ENGINEERING · SAAS",
    accent: GOLD,
    icon: Calculator,
    name: "Kojie Nuclear Calculator Suite",
    version: "Commercial v1",
    tagline: "Verified Calculations for Serious Regulated Buyers",
    oneLiner: "Public basic calculations combined with paid verified reports, export, saved work, and offline delivery options for nuclear professionals.",
    specs: [
      { label: "Pricing", value: "$49/month or $499/year" },
      { label: "Reports", value: "Verified PDF reports with cryptographic seals" },
      { label: "Delivery", value: "SaaS · Offline Delivery" },
      { label: "Features", value: "Export, saved work, verifiable audit trails" },
    ],
    bullets: [
      "Access all public basic calculations without limits",
      "Generate cryptographically verified PDF reports for regulators",
      "Save and organize project calculations across your team",
      "Export data directly to Guardian QS or CSV for external analysis",
      "Offline delivery options available for air-gapped environments",
    ],
    badge: "Commercial",
    ctaLabel: "View Suite",
    ctaHref: "/kojie-tools/",
  },
  {
    id: "gp-rtos",
    group: "commercial",
    category: "EMBEDDED · REAL-TIME OS",
    accent: VIOLET,
    icon: Cpu,
    name: "GP_RTOS POSIX Proof Runtime",
    version: "Linux Proof Package v1.0.0",
    tagline: "Installable Governance Proof Runtime",
    oneLiner:
      "An installable Linux POSIX proof package for evaluating deterministic task governance, receipt generation, and formal-property artifacts before any native RTOS or appliance deployment.",
    specs: [
      { label: "Current target", value: "Linux x86_64/aarch64 · POSIX proof runtime" },
      { label: "Pricing", value: "$0 evaluation · $24,900/host/year · $99,000/5 hosts/year" },
      { label: "Package", value: "Customer install kit · SHA-256 · exact manifest · SPDX SBOM" },
      { label: "Formal materials", value: "Source specifications included; not checked by this package" },
      { label: "Lifecycle", value: "Verify · activate · status · rollback · uninstall" },
      { label: "Not established", value: "Native RTOS target execution · certification · field WCET" },
    ],
    bullets: [
      "Downloads as a customer install kit with checksum, installer, and acceptance runbook",
      "Exercises deterministic task and epoch-seal governance properties with receipt output",
      "Includes source-level formal materials without upgrading their separately stated proof status",
      "Native FreeRTOS, VxWorks, QNX, SafeRTOS, and target-hardware claims remain proposed",
      "The package is evaluation evidence, not an RTOS safety certification or field benchmark",
    ],
    badge: "Installable · Linux POSIX Proof",
    ctaLabel: "Review Proof Runtime",
    ctaHref: "/guardianposse-grid/gp-rtos",
    patents: "FAM-QPCM · GP-#1141–#1150 · PCM-DCCVII–DCCXVI",
  },
  {
    id: "pen-testing-pi",
    group: "commercial",
    category: "SECURITY · HARDWARE",
    accent: EMERALD,
    icon: Shield,
    name: "Pen Testing Pi — Pi 2",
    version: "Hardware v2",
    tagline: "Authorized Scope-Bound Testing Appliance",
    oneLiner: "A dedicated hardware appliance designed for scope-bound penetration testing in regulated OT and ICS environments.",
    specs: [
      { label: "Pricing", value: "From $7,500 + $990/month or $9,900/year" },
      { label: "Node", value: "Dedicated Pi 2 assessment appliance" },
      { label: "Enrollment", value: "Single-use HMAC ceremony · IP-bound session" },
      { label: "Bundle", value: "Authenticated transfer · SHA-256 verification" },
      { label: "Evidence", value: "PT2 lifecycle receipts · PTEX-CR assessment record" },
    ],
    bullets: [
      "Separate from Sovereign Pi (Pi 1) monitoring and governance duties",
      "Approved scope boundary and tool versions are bound into assessment evidence",
      "Administrator-controlled enrollment precedes protected Pi 2 operations",
      "Rollback and final sealing preserve an auditable installation lifecycle",
      "Does not claim automatic findings, universal identity, or compliance certification",
    ],
    badge: "Commercial · Field Node",
    ctaLabel: "View Appliance",
    ctaHref: "/guardianposse-grid/pen-testing-pi",
  },

  /* ── ENTERPRISE PLATFORMS ─────────────────────────────── */
  {
    id: "ai-governance",
    group: "enterprise",
    category: "GOVERNANCE · PLATFORM",
    accent: INDIGO,
    icon: GitMerge,
    name: "AI Governance Evidence",
    version: "Enterprise v1",
    tagline: "Cryptographic Proof for AI Decisions",
    oneLiner: "Ensure every AI action in your enterprise is bound by a multi-agent consensus and recorded in an immutable evidence chain.",
    specs: [
      { label: "Consensus", value: "4-agent verification gate" },
      { label: "Storage", value: "Immutable cryptographic ledger" },
      { label: "Audit", value: "Re-derivable offline evidence bundles" },
      { label: "Integration", value: "REST API · GraphQL" }
    ],
    bullets: [
      "Requires consensus among multiple LLM providers before executing critical actions",
      "Cryptographically seals inputs, outputs, and model parameters",
      "Generates offline-verifiable proof bundles for regulatory auditors",
      "Prevents single-model hallucination or silent failures",
      "Maps directly to NIST AI RMF and EU AI Act requirements"
    ],
    badge: "Enterprise",
    ctaLabel: "View Platform",
    ctaHref: "/ai-governance-evidence/",
  },
  {
    id: "guardian-crm",
    group: "enterprise",
    category: "CRM · BUSINESS DEVELOPMENT",
    accent: BLUE,
    icon: Users,
    name: "Guardian CRM",
    version: "Enterprise v2",
    tagline: "Provable Business Development",
    oneLiner: "A high-security CRM designed for federal contractors and regulated entities, tracking opportunities with cryptographically sealed interaction logs.",
    specs: [
      { label: "Security", value: "CMMC L2 aligned infrastructure" },
      { label: "Tracking", value: "Sealed communication histories" },
      { label: "Pipelines", value: "Custom federal contracting workflows" },
    ],
    bullets: [
      "Manage sensitive government opportunities securely",
      "Track all BD communications with immutable timestamps",
      "Built-in conflict of interest and OCI detection",
      "Export compliant pipeline reports for board and federal review",
    ],
    badge: "Enterprise",
    ctaLabel: "View CRM",
    ctaHref: "/guardian-crm/",
  },
  {
    id: "forward-plan",
    group: "enterprise",
    category: "PROJECT CONTROLS · AI",
    accent: TEAL,
    icon: Activity,
    name: "Forward Plan Engine",
    version: "Intelligence v1",
    tagline: "Project Controls Intelligence",
    oneLiner: "Predictive scheduling and EVM analysis that uses multi-agent AI to identify critical path risks before they manifest.",
    specs: [
      { label: "Analysis", value: "Monte Carlo + AI heuristics" },
      { label: "Data", value: "P6 and MS Project compatible" },
      { label: "Output", value: "Verified risk mitigation strategies" },
    ],
    bullets: [
      "Ingest massive schedules and instantly identify logic flaws",
      "Run AI-driven Monte Carlo simulations for schedule confidence",
      "Generate EVM narrative reports verified by Guardian's governance layer",
      "Aligns with EIA-748 standard for Earned Value Management",
    ],
    badge: "Enterprise",
    ctaLabel: "View Engine",
    ctaHref: "/forward-plan-engine/",
  },
  {
    id: "pcm4-nucleus-edge",
    group: "enterprise",
    category: "LOSSLESS DATA · GOVERNED CODEBOOK",
    accent: VIOLET,
    icon: Cpu,
    name: "PCM4 Nucleus Edge",
    readiness: {
      state: "Production baseline",
      operational: "NC2 is the production lossless baseline. Codebook v2 construction, exact-artifact encode/decode, signed admission, acceptance, and revocation paths are available for controlled evaluation.",
      productionGate: "Codebook Full is not production-qualified by this catalogue. The lifecycle authority now uses serialized PostgreSQL transactions, but installed target acceptance and independent reviews remain separate gates. Independent workload attestation, explicit promotion, and target acceptance remain required.",
    },
    version: "Enterprise Core v1",
    tagline: "Production Lossless Core with Controlled Codebook Promotion",
    oneLiner:
      "A production lossless NC2 data profile with a fail-closed, signed lifecycle for promoting workload-specific Nucleus Codebook Full v2 artifacts.",
    specs: [
      { label: "Production profile", value: "NC2 lossless baseline" },
      { label: "Codebook admission", value: "Strict v2 artifact · detached Ed25519 signature · pinned trust root" },
      { label: "Promotion gate", value: "Byte-exact workload acceptance · independent attestation · named Super-Admin" },
      { label: "Key custody", value: "Separate offline authorities · public trust roots only in the application" },
      { label: "Boundary", value: "Codebooks are not encryption keys, certification, or guaranteed compression savings" },
    ],
    bullets: [
      "Keeps the production NC2 lossless path independent from Codebook evaluation and promotion",
      "Binds decode to the exact Codebook artifact digest used during encode",
      "Retains workload hashes, byte counts, exactness verdicts, and signed acceptance evidence",
      "Separates runner, reviewer, lifecycle, and final promotion authorities",
      "Revoking acceptance evidence automatically removes the affected Codebook from production status",
    ],
    badge: "Enterprise Core · Controlled Promotion",
    ctaLabel: "Open PCM4 Control Plane",
    ctaHref: "/pcm4-stack",
  },
  {
    id: "sovereign-wl",
    group: "enterprise",
    category: "WHITE LABEL · COMPOSER",
    accent: CYAN,
    icon: Globe,
    name: "Governance WhiteLabel",
    version: "Composer v1",
    tagline: "A Branded Workspace with Governed Product Visibility",
    oneLiner:
      "Configure a customer-branded workspace with visibility into reported Pi and security posture, customer-owned user and key governance, and governed compression as an available separately licensed capability.",
    specs: [
      { label: "Workspace", value: "Branding and selected product visibility" },
      { label: "Governance", value: "Customer-owned users and keys" },
      { label: "Pi & security", value: "Visibility · not verified live enforcement" },
      { label: "Compression", value: "Governed compression available by separate license; not enabled by default" },
      { label: "Product access", value: "Separately licensed and governed; a key alone grants no full-product access" },
    ],
    bullets: [
      "Present an approved brand and workspace-specific product configuration",
      "Review reported Pi and security posture; visibility does not establish hardware state or enforce controls",
      "Keep user and key governance under customer ownership and administration",
      "Governed compression may be licensed and selected separately; it is not automatically enabled or bundled",
      "Composer configuration does not itself grant product licenses or full access from possession of a key",
    ],
    badge: "White Label · Scoped Licensing",
    ctaLabel: "Customer workspaces",
    ctaHref: "/sovereign-wl-composer/launch",
  },

  /* ── LICENSED CALCULATOR BUNDLE ──────────────────────── */
  {
    id: "kojie-free",
    group: "commercial",
    category: "ENGINEERING · TOOLS",
    accent: GOLD,
    icon: BookOpen,
    name: "Kojie Calculator Bundle",
    version: "Commercial License",
    tagline: "Licensed Engineering Calculator Bundle",
    oneLiner: "A paid bundle of nuclear, electrical, structural and other engineering calculators. Contact us for current licensing and pricing.",
    specs: [
      { label: "Access", value: "Paid commercial license" },
      { label: "Scope", value: "Live inventory and totals maintained by Kojie Tools" },
      { label: "Standards", value: "178 indexed standards" },
    ],
    bullets: [
      "Nuclear D&D (DCGL, MARSSIM WRS, ALARA)",
      "Electrical (arc flash IEEE 1584, NEC), piping (ASME B31.3)",
      "Commercial licensing for calculator access",
      "Instant results with clear formula transparency",
    ],
    badge: "Paid License",
    ctaLabel: "Explore Calculator Bundle",
    ctaHref: "/kojie-tools/",
  },

  /* ── PROPOSED OR PILOT OFFERS ─────────────────────────── */
  {
    id: "verigate-squared",
    group: "proposed",
    category: "DUAL GATE · LIVE STREAM ANALYSIS",
    accent: FUCHSIA,
    icon: GitMerge,
    name: "VeriGate²",
    version: "Dual Gate v1 · GP-#1272–#1279",
    tagline: "Two Gates. One Handshake. No Ambiguity.",
    oneLiner:
      "The only dual-gate mathematical verdict system for live data streams. Every payload — sensor feeds, C2 telemetry, financial records, any JSON or CSV — stamped VERIFIED², CAVEATED, or REJECTED before any downstream system acts on it.",
    specs: [
      { label: "Gate A",       value: "7-layer structural integrity chain" },
      { label: "Gate B",       value: "6-layer semantic coherence analysis" },
      { label: "Binding",      value: "SHA-256(A∶B∶payload∶epoch∶idx)" },
      { label: "Verdicts",     value: "VERIFIED² · CAVEATED · CONTESTED · REJECTED" },
    ],
    bullets: [
      "Cryptographic handshake binds both gate outputs",
      "Five verdicts with deterministic logic",
      "Per-record audit receipt exportable as JSON",
    ],
    badge: "Pilot",
    ctaLabel: "Run Dual Gate Analysis",
    ctaHref: "/verigate-squared",
    patents: "FAM-VG2 · USPTO Pending",
  },
  {
    id: "spiderclaw",
    group: "commercial",
    category: "EVIDENCE COLLECTION · LINUX SERVICE",
    accent: EMERALD,
    icon: Radio,
    name: "SpiderClaw Standalone",
    version: "Linux v1.0.0",
    tagline: "Governed Evidence Collection on Customer-Owned Infrastructure",
    oneLiner:
      "A downloadable Linux service package that verifies its exact release bytes, installs an immutable version, and reports readiness only after live local API, Ollama, and model probes pass.",
    specs: [
      { label: "Pricing", value: "$4,900/year supported node · evaluation media $0" },
      { label: "Targets", value: "Linux x86_64 · Linux aarch64 · systemd" },
      { label: "Integrity", value: "Archive SHA-256 · exact manifest · SPDX 2.3 SBOM" },
      { label: "Readiness", value: "Local API + loopback Ollama + configured model" },
      { label: "Receipt", value: "JSON installation record · checksum-bound · unsigned" },
    ],
    bullets: [
      "Safe extraction and immutable versioned release activation",
      "Systemd lifecycle with verify-install, rollback, and uninstall operations",
      "STAGED/NOT_READY remains explicit when live dependencies are absent",
      "Package excludes PostgreSQL data, Ollama, model weights, and operator configuration",
      "Observed metadata and mappings are evidence signals, not compliance determinations",
    ],
    badge: "Installable · Linux",
    ctaLabel: "View Product & Installer",
    ctaHref: "/guardianposse-grid/spiderclaw-standalone",
    patents: "FAM-GOA · GP-#1085–#1124",
  },
  {
    id: "spiderclaw-v2",
    group: "proposed",
    category: "SOVEREIGNTY · CROSS-PLATFORM",
    accent: CYAN,
    icon: Globe,
    name: "SpiderClaw V2",
    version: "Cross-Platform Sovereignty Suite",
    tagline: "Every Platform. One Cryptographic Handshake.",
    oneLiner:
      "SpiderClaw V2 is the cross-platform sovereignty layer that unifies every Guardian Posse artifact into a single sealed sovereignty chain.",
    specs: [
      { label: "Inventions",    value: "9 · SC2PX/ER/FX/OF/VG/AG/TG/QP/SC2SD-CR" },
      { label: "Receipt chain", value: "SC2PX-CR through SC2SD-CR · Merkle root sealed" },
    ],
    bullets: [
      "Deterministic sovereignty epoch reset protocol",
      "Ordered fallback chain executes when any platform node is unreachable",
      "Air-gap persisted sovereignty receipt — works entirely without network",
    ],
    badge: "Pilot",
    ctaLabel: "View SpiderClaw V2",
    ctaHref: "/spiderclaw-v2",
    patents: "FAM-SC2 · GP-#1255–#1263",
  },
  {
    id: "nucleus-encoder",
    group: "enterprise",
    category: "SDK · COMPRESSION · ENCODER",
    accent: GOLD,
    icon: Binary,
    name: "Nucleus Encoder SDK",
    version: "NC2-LZ77 v2 · NC2F v1",
    tagline: "Compress data; measure actual delivered savings",
    oneLiner:
      "GP’s NC2 file encoder runs real, consent-bound jobs in an authorized Nucleus Only workspace. Separately attributed FFmpeg video modes preserve decoded samples or measure lossy quality.",
    readiness: {
      state: "Operational evaluation",
      operational: "Data lossless, FFV1 video lossless and libx264 video lossy jobs have an implemented queue, persistence, cancellation and authorized downloads. Video is a third-party pipeline, not GP’s Nucleus codec.",
      productionGate: "Dependencies and successful jobs do not establish production acceptance. Verify the exact release signature, installed target and approved workload independently. Mac/Windows video is unavailable; no silent cloud fallback or automatic Codebook promotion.",
    },
    specs: [
      { label: "Input", value: "Non-empty files up to 8 MiB" },
      { label: "Video", value: "Bounded Linux FFmpeg profile · FFV1 / libx264" },
      { label: "Custody", value: "Hosted private storage or installed local custody" },
    ],
    bullets: [
      "NC2 restores original bytes; video lossless verifies canonical samples, not original containers",
      "Net savings include required delivered decoder bytes; expansion is reported honestly",
      "Nucleus entitlement, active operator membership and current launch approval are required",
      "Compression is not encryption; PCM policy disposition is not an automatic compliance verdict",
    ],
    badge: "OPERATIONAL · TARGET GATED",
    ctaLabel: "Explore modes & open workspace",
    ctaHref: "/nucleus",
    patents: "FAM-NCCS · GP-#1135–#1140",
  },
  {
    id: "nucleus-decoder",
    group: "enterprise",
    category: "SDK · DECOMPRESSION · DECODER",
    accent: TEAL,
    icon: Server,
    name: "Nucleus Decoder SDK",
    version: "NC2F v1 · Portable Node 20+ decoder",
    tagline: "Restore the original data and verify every byte",
    oneLiner:
      "Download restored data or the matching portable decoder from an authorized NC2 job. Verify original-byte equality independently from PCM policy and target-release acceptance.",
    readiness: {
      state: "Operational evaluation",
      operational: "The file worker performs strict NC2 restoration before retaining a result. Authorized operators can download restored bytes and a digest-bound standalone decoder.",
      productionGate: "Node 20+ is required for the portable decoder. Verify exact release signatures and independent installed-target qualification before production use. File receipts are server-retained checksums, not signatures.",
    },
    specs: [
      { label: "Data", value: "Original-byte SHA-256 verification" },
      { label: "Video", value: "Already-installed compatible Matroska player" },
    ],
    bullets: [
      "No Codebook is required for NC2 file restoration",
      "Delivered decoder overhead is included in net savings, not hidden",
      "Video results never claim reconstruction of original container bytes",
      "Owner-scoped downloads expire after retention; checksum receipts remain",
    ],
    badge: "OPERATIONAL · TARGET GATED",
    ctaLabel: "Explore restoration & open workspace",
    ctaHref: "/nucleus",
    patents: "FAM-NCCS · GP-#1135–#1140",
  },
  {
    id: "nucleus-codebook",
    group: "enterprise",
    category: "SDK · CODEBOOK · GOVERNANCE",
    accent: INDIGO,
    icon: BookOpen,
    name: "Nucleus Codebook SDK",
    version: "Verified Codebook v2",
    tagline: "Governed Compression Dictionary — Exact Artifact Binding",
    oneLiner:
      "Builds a deterministic v2 compression dictionary from a synthetic baseline or an explicitly approved local corpus, with verified provenance and exact-artifact-bound encode/decode.",
    readiness: {
      state: "Operational evaluation",
      operational: "The implemented SDK builds and validates v2 artifacts and exercises byte-exact Full codec roundtrips. Artifact integrity digests are checksums, not publisher signatures or NCLA-CR receipts.",
      productionGate: "Use NC2 for the production baseline. Codebook Full requires independently signed workload acceptance and explicit promotion; the serialized PostgreSQL lifecycle authority, installed-target acceptance and independent reviews remain separate gates. No automatic activation or promotion.",
    },
    specs: [
      { label: "Builder", value: "pnpm --filter @guardian-posse/nucleus-sdk run build:codebook" },
      { label: "Artifact", value: "Strict v2 JSON · deterministic provenance · SHA-256 integrity digest" },
      { label: "Admission", value: "Detached Ed25519 signature · pinned trust root · named operator" },
      { label: "Acceptance", value: "Exact-byte workloads · independent reviewer attestation" },
    ],
    bullets: [
      "Uses a synthetic baseline or approved-local-corpus provenance; no unapproved customer training",
      "Requires the exact Codebook artifact digest used by encode when decoding",
      "Detects malformed or altered artifacts and rejects invalid Full codec packets",
      "Keeps construction, signature, evaluation activation, acceptance, and production promotion separate",
    ],
    badge: "OPERATIONAL · CONTROLLED EVALUATION",
    ctaLabel: "Read Codebook integrity evaluation",
    ctaHref: "/sovereign-wl-composer/nucleus-verigate",
    patents: "FAM-NCCS · GP-#1135–#1140",
  },
  {
    id: "pcm-chain",
    group: "proposed",
    category: "GOVERNANCE · PATENT CHAIN",
    accent: ROSE,
    icon: Shield,
    name: "PCM^RTOS Chain",
    version: "3,000+ patent receipts",
    tagline: "Cryptographic Governance Chain — Every Action Sealed",
    oneLiner:
      "The backbone governance chain that seals every action across the platform — project records, AI consensus events, and regulatory evidence — into a cryptographically linked receipt sequence.",
    specs: [
      { label: "Receipts", value: "PCM-I through PCM-MMMCCXXXIV+" },
      { label: "Seal algorithm", value: "SHA-256 Merkle root · CRTA chain tip binding" },
    ],
    bullets: [
      "Every product action is sealed in the PCM chain",
      "CRTA receipts iteratively bind each event to the previous chain tip",
      "Offline-verifiable state can be re-derived from the public receipt log",
    ],
    badge: "Pilot",
    ctaLabel: "View Chain Builder",
    ctaHref: "/chain-builder",
    patents: "PCM-I through PCM-MMMCCXXXIV",
  },
  {
    id: "otcomply-sdk",
    group: "proposed",
    category: "SDK · OT · REGULATORY API",
    accent: TEAL,
    icon: Network,
    name: "OTComply SDK Bridge",
    version: "Bridge v1",
    tagline: "Real-Time Regulatory Status API for OT / ICS",
    oneLiner:
      "Exposes a real-time regulatory status API across all connected OT, ICS, and nuclear sites — mapping NERC CIP, IEC 62443, CMMC, and 10 CFR 73.54 control state.",
    specs: [
      { label: "Standards", value: "NERC CIP · IEC 62443 · CMMC L2" },
      { label: "API surface", value: "REST + SSE · JSON regulatory status" },
    ],
    bullets: [
      "Real-time regulatory status API across OT, ICS, and nuclear sites",
      "Every API response sealed with a PCM chain receipt",
      "Integrates with SpiderClaw for continuous drift detection",
    ],
    badge: "Proposed",
    ctaLabel: "View Compliance Hub",
    ctaHref: "/guardianposse-grid/compliance-hub",
    patents: "FAM-C2X · GP-#1045–#1054",
  },
  {
    id: "mint-networking",
    group: "proposed",
    category: "NETWORKING · OT · ICS",
    accent: TEAL,
    icon: Network,
    name: "MINT Networking",
    version: "FAM-MNT · GP-#1219–#1226",
    tagline: "Layer 3 Governance — Source Capability and Pilot Evaluation",
    oneLiner:
      "Source-available Layer 3 policy, telemetry and receipt workflows. Packet enforcement requires an explicitly installed gateway or supported network-device integration and live qualification.",
    specs: [
      { label: "Standards",    value: "ISA/IEC 62443 · NIST SP 800-82 alignment targets, not certification" },
      { label: "Deployment",   value: "Mac Hub review/control plane; separately reviewed Linux gateway or network-device integration" },
      { label: "Delivery status", value: "Proposed / pilot — not production-qualified" },
    ],
    bullets: [
      "Linux forwarding and firewall installer source; gateway placement and exact-target approval required",
      "Mac mini Hub can support retained observations and review; local model operation requires separate verification",
      "Router attachment alone proves neither VLAN isolation, IDMZ enforcement nor all-traffic visibility",
    ],
    badge: "Pilot",
    ctaLabel: "View MINT Networking",
    ctaHref: "/mint-networking",
    patents: "FAM-MNT · GP-#1219–#1226",
  },
  {
    id: "pq-messenger",
    group: "proposed",
    category: "COMMS · POST-QUANTUM",
    accent: INDIGO,
    icon: Zap,
    name: "Sovereign Messenger",
    version: "PQ Comms v1 · FAM-SMC",
    tagline: "Post-Quantum Encrypted Communications",
    oneLiner:
      "Delivers ML-KEM-768 + ML-DSA-65 post-quantum encrypted communications with chain-sealed evidence at every layer — thread creation, relay custody, air-gap crossings.",
    specs: [
      { label: "Encryption", value: "ML-KEM-768 + ML-DSA-65 (NIST FIPS 203/204)" },
      { label: "Standards", value: "NSA CNSA 2.0 · NRC 10 CFR 73.54 · CMMC L2" },
    ],
    bullets: [
      "ML-KEM-768 + ML-DSA-65 post-quantum encryption on all message threads",
      "VeriGate Thread Seal: every thread creation rooted in a CRTA receipt",
      "Zero-Knowledge Relay: relay server carries ciphertext it cannot decrypt",
    ],
    badge: "Proposed",
    ctaLabel: "View PQ Messenger",
    ctaHref: "/guardianposse-grid/pq-messenger",
    patents: "FAM-SMC · GP-#1161–#1170",
  },
];

/* ── category grouping ──────────────────────── */
const CATEGORIES = [
  { key: "commercial", label: "Commercial Products" },
  { key: "enterprise", label: "Enterprise Platforms" },
  { key: "proposed",   label: "Proposed or Pilot Offers" },
];

/* Default discoverable focus: AI Governance and AI Cybersecurity workflows with working paths.
   The full licensed inventory remains available in the explicit "Full inventory" view. */
export const FOCUS_PRODUCT_IDS = [
  "ai-governance", "guardian-qs", "spiderclaw", "verigate", "pen-testing-pi", "sovereign-wl", "kojie-free",
];

/* ── ProductCard ─────────────────────────────────────────── */
export default function Products() {
  const [selected, setSelected] = useState<Product | null>(null);
  const [view, setView] = useState<"focus" | "all">("focus");
  const shouldReduceMotion = useReducedMotion();
  const animationDuration = shouldReduceMotion ? 0 : 0.25;

  useEffect(() => {
    if (!selected && PRODUCTS.length > 0) {
      setSelected(PRODUCTS[0]);
    }
  }, [selected]);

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
            All products are commercially licensed, including the calculator bundle. Select an offering to review its delivery posture, technical boundaries and working product path. Contact us for current pricing; proposed offers remain separately identified.
          </p>
          <p className="text-muted-foreground text-xs max-w-2xl leading-relaxed mt-3">
            Production readiness is profile- and deployment-specific, not a blanket portfolio badge.
            Nucleus NC2 is the production baseline; Codebook Full and the standalone VeriGate kit retain
            their explicit evaluation gates. Software qualification does not establish live customer acceptance.
          </p>
          <p className="mt-4 text-sm">
            <a href="/nucleus" data-testid="catalogue-nucleus-offer" className="font-semibold text-primary underline underline-offset-4">
              Nucleus compression: modes, custody and authorized launch <ArrowRight className="inline h-4 w-4" />
            </a>
          </p>
        </header>

        {/* Status/Scope Summary Band */}
        <div className="mb-6 flex flex-wrap items-center gap-2" role="group" aria-label="Catalogue view" data-testid="catalogue-view-toggle">
          <button
            type="button"
            onClick={() => setView("focus")}
            aria-pressed={view === "focus"}
            data-testid="button-view-focus"
            className={cn("rounded border px-3 py-1.5 text-xs font-mono font-bold", view === "focus" ? "border-primary/60 bg-primary/10 text-primary" : "border-border text-muted-foreground")}
          >
            AI Governance & AI Cybersecurity
          </button>
          <button
            type="button"
            onClick={() => setView("all")}
            aria-pressed={view === "all"}
            data-testid="button-view-all"
            className={cn("rounded border px-3 py-1.5 text-xs font-mono font-bold", view === "all" ? "border-primary/60 bg-primary/10 text-primary" : "border-border text-muted-foreground")}
          >
            Full inventory (secondary)
          </button>
          <span className="text-[11px] text-muted-foreground">
            {view === "focus" ? "Working governance and security workflows. Not every product is production-qualified; see each readiness note." : "Complete licensed inventory including pilot and proposed offers."}
          </span>
        </div>

        <section className="mb-8 rounded-xl border border-cyan-500/30 bg-cyan-500/[0.035] p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-cyan-500/20 pb-4">
            <div>
              <div className="mb-1 text-[10px] font-mono uppercase tracking-[0.2em] text-cyan-300">Governance WhiteLabel</div>
              <h2 className="text-lg font-semibold text-white">A branded workspace, scoped to licensed products</h2>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-400">
                Governance WhiteLabel (formerly Sovereign WL Composer) provides a branded workspace with reported Pi and security visibility and customer-owned user/key governance. It is separate from CMMC White Label, the approved-tester cloud document product. Product access remains separately licensed and governed; possession of a key alone does not grant full product access. Governed compression is an available separately licensed capability, not automatically enabled. Workspace visibility does not claim live enforcement.
              </p>
            </div>
            <div className="flex gap-2">
              <a href="/sovereign-wl-composer/launch" className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-mono font-bold tracking-wider text-emerald-300 transition-colors motion-reduce:transition-none hover:bg-emerald-500/20 hover:border-emerald-500/60">
                Customer workspaces <ArrowRight className="h-3 w-3" />
              </a>
              <a href="/services" className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-mono font-bold tracking-wider text-cyan-300 transition-colors motion-reduce:transition-none hover:bg-cyan-500/20 hover:border-cyan-500/60">
                Services & Pricing <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Products List */}
          <div className="lg:col-span-2 space-y-12">
            {CATEGORIES.map(cat => {
              const groupProducts = PRODUCTS.filter(p => p.group === cat.key && (view === "all" || FOCUS_PRODUCT_IDS.includes(p.id)));
              if (groupProducts.length === 0) return null;

              return (
                <section key={cat.key}>
                  <h2 className="text-xs font-sans font-bold text-muted-foreground uppercase tracking-widest mb-4 flex items-center gap-3">
                    {cat.label}
                    <div className="h-px bg-border flex-1 opacity-50"></div>
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <AnimatePresence mode="popLayout">
                      {groupProducts.map(p => {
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
                  </div>
                </section>
              );
            })}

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
                        {selected.readiness && (
                          <section aria-label="Deployment readiness" className="rounded-lg border border-border bg-background p-4 text-xs space-y-3">
                            <h3 className="font-semibold text-foreground">Deployment readiness: {selected.readiness.state}</h3>
                            <p className="text-muted-foreground leading-relaxed"><strong className="text-foreground">Operational scope: </strong>{selected.readiness.operational}</p>
                            <p className="text-muted-foreground leading-relaxed"><strong className="text-foreground">Production gate: </strong>{selected.readiness.productionGate}</p>
                            <p className="font-mono break-all text-muted-foreground">Reproduce software qualification: bash scripts/qualification/catalog-runtime-checks.sh</p>
                          </section>
                        )}
                        {(selected.id === "pcm4-nucleus-edge" || selected.id === "nucleus-codebook" || selected.id === "verigate") && (
                          <LiveRuntimeEvidence productId={selected.id} />
                        )}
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
                            className="rounded-lg px-3 py-2.5 text-[11px] font-mono border flex items-center gap-1.5"
                            style={{ background: selected.accent + "0a", borderColor: selected.accent + "20", color: selected.accent }}
                          >
                            <span className="opacity-70">◆</span> {selected.patents}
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
