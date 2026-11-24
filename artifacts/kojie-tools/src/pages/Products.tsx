import SiteMeta from "@/components/SiteMeta";
import { CATEGORIES } from "@/lib/navCategories";

// Keep catalogue copy tied to the navigation inventory.  The inventory is the
// source of truth for the number of calculator routes (and avoids another
// stale hand-maintained total on this page).
const CALCULATOR_COUNT = new Set(
  CATEGORIES.flatMap((category) => category.tools.map((tool) => tool.path)),
).size;

// ── Platform catalogue ─────────────────────────────────────────────────────────
// These are the Guardian Posse end-user platforms (web apps / portals).
// All run on the same cryptographically-audited GP core.
export const GP_PLATFORMS = [
  {
    id: "gp-pi-fleet-cyber-visibility",
    name: "GP Pi Fleet & Cybersecurity Visibility",
    subtitle: "Owner-scoped signed Pi observations",
    tag: "Signed receipts · Reported roles · Evidence boundaries",
    desc: "See owner-scoped signed Pi receipts, reported host/client roles and freshness alongside workspace-enrolled fleet controls. Cloud receipts do not discover nearby LAN devices, prove physical hardware or determine cybersecurity compliance. SpiderClaw and PCM governance are separate available integrations.",
    accent: "#69b9ae",
    accentDim: "rgba(105,185,174,0.10)",
    accentBorder: "rgba(105,185,174,0.25)",
    icon: "◉",
    status: "enterprise" as const,
    stats: [{ label: "Evidence", value: "Owner-scoped" }, { label: "Roles", value: "Host / client reported" }, { label: "LAN scan", value: "Local Mac Hub only" }],
    href: "/sovereign-wl-composer/pi-fleet",
    linkType: "internal" as const,
    badge: "VISIBILITY",
  },
  {
    id: "sovereign-wl-composer",
    name: "Sovereign WL Composer",
    subtitle: "Branded workspace & governed visibility",
    tag: "White label · Pi/security visibility · Customer-owned governance",
    desc: "Configure a customer-branded workspace with visibility into reported Pi and security posture, while customers retain governance of their users and keys. Product access is separately licensed and governed; possessing a key alone does not grant full product access. Governed compression is available as a separately licensed capability, not enabled by default. Composer visibility does not verify live enforcement.",
    accent: "#d4a843",
    accentDim: "rgba(212,168,67,0.10)",
    accentBorder: "rgba(212,168,67,0.25)",
    icon: "◇",
    status: "enterprise" as const,
    stats: [{ label: "Brand", value: "Workspace-specific" }, { label: "Pi/security", value: "Reported visibility" }, { label: "Users & keys", value: "Customer-governed" }, { label: "Compression", value: "Separate license · opt-in" }],
    href: "/sovereign-wl-composer",
    linkType: "internal" as const,
    badge: "WORKSPACE",
  },
  {
    id: "kojie-tools",
    name: "Kojie Tools",
    subtitle: "Engineering Calculators",
    tag: `Open Platform · ${CALCULATOR_COUNT}+ Tools`,
    desc: `${CALCULATOR_COUNT}+ engineering calculators in a commercially licensed bundle — Nuclear D&D, Cybersecurity, Automation, Civil, Structural, Biomed and more. Contact us for current licensing and pricing.`,
    accent: "#d4a843",
    accentDim: "rgba(212,168,67,0.10)",
    accentBorder: "rgba(212,168,67,0.25)",
    icon: "⚡",
    status: "commercial" as const,
    stats: [{ label: "Calculators", value: `${CALCULATOR_COUNT}+` }, { label: "Catalog Categories", value: `${CATEGORIES.length}` }, { label: "AI Agents", value: "4" }],
    href: "/kojie-tools/",
    linkType: "internal" as const,
    badge: "FREE",
  },
  {
    id: "guardian-qs",
    name: "Guardian QS",
    subtitle: "Nuclear D&D Project Management",
    tag: "MARSSIM · PCM^RTOS · CMMC",
    desc: "MARSSIM-native survey management, AI vision consensus, FSS reports, RTOS governance, PCM receipt chains, and quantum-safe cybersecurity compliance scoring. The full regulatory stack in one platform.",
    accent: "#00c8a0",
    accentDim: "rgba(0,200,160,0.10)",
    accentBorder: "rgba(0,200,160,0.25)",
    icon: "◆",
    status: "enterprise" as const,
    stats: [{ label: "PCM Inventions", value: "1245+" }, { label: "Reg Families", value: "40+" }, { label: "CMMC", value: "L1–L2" }],
    href: "/guardian-qs/",
    linkType: "internal" as const,
    badge: "ENTERPRISE",
  },
  {
    id: "guardian-crm",
    name: "Guardian CRM",
    subtitle: "Admin CRM + Sovereign Project Vault",
    tag: "CRM · Projects · PQC Comms · CM Records · GP Platform Sync",
    desc: "The world's first cryptographically-audited CRM — now a full sovereign operations platform. Contacts, deals, and pre-meeting intelligence with Hunter.io enrichment. Secure Comms Hub (ML-KEM-768 PQC). CMII-aligned CM Standards. Doc Intelligence Bridge (5 engines). Platform Alignment Bridge to gpcybersecurity.com. Sovereign Project Vault with pentest, distributed architecture, white-label patch delivery, and Zapier compliance orchestration per project.",
    accent: "#f59e0b",
    accentDim: "rgba(245,158,11,0.10)",
    accentBorder: "rgba(245,158,11,0.25)",
    icon: "Ω",
    status: "enterprise" as const,
    stats: [{ label: "GP Inventions", value: "GP-#1743+" }, { label: "PQC", value: "ML-KEM-768" }, { label: "Modules", value: "20+" }],
    href: "/guardian-crm/",
    linkType: "internal" as const,
    badge: "COMMAND CENTER",
  },
  {
    id: "kojie-talent-scout",
    name: "Kojie Talent Scout",
    subtitle: "AI Recruiting Platform",
    tag: "Job Board · Lead Finder · Pipeline",
    desc: "AI-powered candidate sourcing, job board, and pipeline management. Apollo + Hunter integration for verified contact discovery. Discipline-matched talent at defense, nuclear, and OT contractor rates.",
    accent: "#FFB800",
    accentDim: "rgba(255,184,0,0.10)",
    accentBorder: "rgba(255,184,0,0.25)",
    icon: "◎",
    status: "installable" as const,
    stats: [{ label: "Job Board", value: "Public" }, { label: "AI Match", value: "Live" }, { label: "Pipeline", value: "CRM-linked" }],
    href: "/talent-scout/",
    linkType: "internal" as const,
    badge: "LIVE",
  },
  {
    id: "verified-legal-ai",
    name: "Verified Legal AI",
    subtitle: "Cryptographic Legal Verification",
    tag: "Legal AI · Audit Chain · Verifier",
    desc: "Multi-agent legal document analysis with cryptographic receipt chains. Every legal output carries an ABA + NIST + EU AI Act evidence bundle. Offline verifier included — courts and regulators can re-derive any answer independently.",
    accent: "#a78bfa",
    accentDim: "rgba(167,139,250,0.10)",
    accentBorder: "rgba(167,139,250,0.25)",
    icon: "§",
    status: "enterprise" as const,
    stats: [{ label: "Verifier", value: "Offline" }, { label: "ABA Bundle", value: "Every Run" }, { label: "Receipts", value: "SHA-256" }],
    href: "/verified-legal-ai/",
    linkType: "internal" as const,
    badge: "VERIFIED",
  },
  {
    id: "pcm-rtos-grid",
    name: "PCM^RTOS Grid",
    subtitle: "Codec Sovereignty Platform",
    tag: "Guardian Posse · Nucleus · RTOS",
    desc: "Guardian Posse's full AI governance platform — Nucleus compression, PCM receipt-chained RTOS governance, and the Nucleus codec pipeline. Hardware-rooted AI governance for satellite, defense, and embedded systems.",
    accent: "#38bdf8",
    accentDim: "rgba(56,189,248,0.10)",
    accentBorder: "rgba(56,189,248,0.25)",
    icon: "∆",
    status: "enterprise" as const,
    stats: [{ label: "Compression", value: "Nucleus" }, { label: "RTOS", value: "PCM-Bound" }, { label: "Patents", value: "Minted" }],
    href: "/guardianposse-grid/",
    linkType: "internal" as const,
    badge: "PLATFORM",
  },
  {
    id: "otcomply",
    name: "OTComply",
    subtitle: "OT Document Governance",
    tag: "OT Compliance · Nucleus Codec",
    desc: "Operational Technology compliance document repository — Nucleus Codec compression, PCM receipts, and VPS pass-through to gpcybersecurity.com audit posture. NERC CIP, IEC 62443, NIST CSF document governance at OT scale.",
    accent: "#f97316",
    accentDim: "rgba(249,115,22,0.10)",
    accentBorder: "rgba(249,115,22,0.25)",
    icon: "⊛",
    status: "enterprise" as const,
    stats: [{ label: "NERC CIP", value: "Mapped" }, { label: "IEC 62443", value: "Mapped" }, { label: "Codec", value: "Nucleus" }],
    href: "https://otcomply.com",
    linkType: "external" as const,
    badge: "PARTNER",
  },
  {
    id: "ai-governance-evidence",
    name: "AI Governance Evidence",
    subtitle: "Cryptographic AI Evidence Portal",
    tag: "AI Governance · CRTA · Audit · Compliance",
    desc: "Standalone AI governance evidence portal with four certified primitives: CRTA receipt chain, Model Integrity Attestation (MIA), Input/Output Audit Record (IAR), and Access Control Log (ACL). Every AI decision chain-rooted and auditable by regulators without system access.",
    accent: "#818cf8",
    accentDim: "rgba(129,140,248,0.10)",
    accentBorder: "rgba(129,140,248,0.25)",
    icon: "⬡",
    status: "enterprise" as const,
    stats: [{ label: "Primitives", value: "4 · CRTA/MIA/IAR/ACL" }, { label: "Audit", value: "Re-derivable" }, { label: "Standards", value: "EU AI Act · NIST" }],
    href: "/ai-governance-evidence/",
    linkType: "internal" as const,
    badge: "NEW",
  },
] as const;

// ── Technology Products & SDKs ─────────────────────────────────────────────────
// GP technology stack and catalogue offers — shipped, installable, enterprise,
// or proposed as marked below. Nucleus is Guardian Posse's compression engine.
export const GP_TECH_PRODUCTS = [
  {
    id: "verigate",
    name: "VeriGate™",
    subtitle: "Edge Evaluation Runtime 0.1.0",
    tag: "Synthetic R&D · Deterministic Checks · Linux",
    desc: "Signed standalone Linux evaluation runtime for five deterministic checks over synthetic governed payloads. It does not provide media sealing, a production API/auth service, real decoder telemetry, receipt provenance, certification, or automatic compliance.",
    accent: "#60a5fa",
    accentDim: "rgba(96,165,250,0.10)",
    accentBorder: "rgba(96,165,250,0.25)",
    icon: "🔒",
    status: "installable" as const,
    stats: [{ label: "Pricing", value: "$0 kit · $39,900/year" }, { label: "Program", value: "$149,000/year · 5 environments" }, { label: "Outcomes", value: "Verified · Caveated · Rejected" }],
    href: "/guardianposse-grid/verigate",
    linkType: "internal" as const,
    badge: "INSTALLABLE · SYNTHETIC R&D",
  },
  {
    id: "gp-rtos",
    name: "GP-RTOS POSIX Proof Runtime",
    subtitle: "Linux POSIX Proof Runtime v1.0.0 · PCM^RTOS",
    tag: "Linux · POSIX · Proof Runtime",
    desc: "A signed Linux/POSIX proof runtime for exercising and inspecting GP governance behavior in a bounded host environment. It does not claim target-certified execution on FreeRTOS, VxWorks, QNX, SafeRTOS, or bare-metal hardware; target integrations require separate validation. Included formal sources retain their separately stated proof status and are not checked by this package.",
    accent: "#a78bfa",
    accentDim: "rgba(167,139,250,0.10)",
    accentBorder: "rgba(167,139,250,0.25)",
    icon: "⬡",
    status: "installable" as const,
    stats: [{ label: "Pricing", value: "$0 evaluation · $24,900/host/year" }, { label: "Program", value: "$99,000/5 hosts/year" }, { label: "Runtime", value: "Linux POSIX" }, { label: "Targets", value: "Not certified" }],
    href: "/guardianposse-grid/gp-rtos",
    linkType: "internal" as const,
    badge: "INSTALLABLE · LINUX POSIX",
  },
  {
    id: "spiderclaw",
    name: "SpiderClaw Standalone",
    subtitle: "Installable Linux Service · v1.0.0",
    tag: "Evidence Collection · Linux Service",
    desc: "Installable Linux v1.0.0 service package for governed evidence collection on customer-owned infrastructure. Production-ready only within the published Linux x86_64/aarch64 systemd package scope; observed metadata and mappings are evidence signals, not compliance determinations.",
    accent: "#34d399",
    accentDim: "rgba(52,211,153,0.10)",
    accentBorder: "rgba(52,211,153,0.25)",
    icon: "◈",
    status: "installable" as const,
    stats: [{ label: "Pricing", value: "$4,900/year supported node · evaluation media $0" }, { label: "Version", value: "Linux v1.0.0" }, { label: "Targets", value: "x86_64 · aarch64" }, { label: "Service", value: "systemd" }],
    href: "/guardianposse-grid/spiderclaw-standalone",
    linkType: "internal" as const,
    badge: "INSTALLABLE · LINUX",
  },
  {
    id: "pen-testing-pi",
    name: "Pen Testing Pi — Pi 2",
    subtitle: "Authorized Scope-Bound Testing Appliance",
    tag: "Security · Hardware · Assessment Node",
    desc: "A dedicated Pi 2 hardware appliance for scope-bound penetration testing in regulated OT and ICS environments. It is separate from Sovereign Pi monitoring and governance duties and does not claim automatic findings or compliance certification.",
    accent: "#34d399",
    accentDim: "rgba(52,211,153,0.10)",
    accentBorder: "rgba(52,211,153,0.25)",
    icon: "◉",
    status: "commercial" as const,
    stats: [{ label: "Pricing", value: "From $7,500 + $990/month or $9,900/year" }, { label: "Node", value: "Dedicated Pi 2" }, { label: "Enrollment", value: "Single-use HMAC" }],
    href: "/guardianposse-grid/pen-testing-pi",
    linkType: "internal" as const,
    badge: "COMMERCIAL · PI 2",
  },
  {
    id: "kojie-suite",
    name: "Kojie Nuclear Calculator Suite",
    subtitle: "Nuclear Engineering · SaaS",
    tag: "Verified Calculations · Reports · Offline Delivery",
    desc: "Commercial access to the Kojie calculation suite with verified reports, export, saved work, and offline delivery options for nuclear professionals. Public basic calculations remain available separately.",
    accent: "#d4a843",
    accentDim: "rgba(212,168,67,0.10)",
    accentBorder: "rgba(212,168,67,0.25)",
    icon: "Σ",
    status: "commercial" as const,
    stats: [{ label: "Pricing", value: "$49/month or $499/year" }, { label: "Reports", value: "Verified PDF" }, { label: "Delivery", value: "SaaS · Offline" }],
    href: "/kojie-tools/",
    linkType: "internal" as const,
    badge: "COMMERCIAL",
  },
  {
    id: "nucleus-encoder",
    name: "Nucleus Encoder SDK",
    subtitle: "NC2 data compression · Operational file workspace",
    tag: "NC2F v1 · Measured delivery · Explicit custody",
    desc: "GP’s NC2 encoder is available through the authorized Nucleus Only workspace for files up to 8 MiB. Real jobs verify original-byte restoration and account for decoder overhead, savings or expansion. Separate FFmpeg FFV1 and libx264 video workflows are not Nucleus encoding. Runtime availability is not signed-release or installed-target qualification. Compression is not encryption.",
    accent: "#f59e0b",
    accentDim: "rgba(245,158,11,0.10)",
    accentBorder: "rgba(245,158,11,0.25)",
    icon: "▲",
    status: "enterprise" as const,
    stats: [{ label: "Data", value: "Byte-exact NC2" }, { label: "Custody", value: "Hosted / installed" }, { label: "Acceptance", value: "Target-specific" }],
    href: "/nucleus",
    linkType: "internal" as const,
    badge: "OPERATIONAL · TARGET GATED",
  },
  {
    id: "nucleus-decoder",
    name: "Nucleus Decoder SDK",
    subtitle: "NC2 original-byte restoration",
    tag: "Portable decoder · SHA-256 checks · Node 20+",
    desc: "Download restored data or the exact matching portable NC2F decoder from your authorized file job. Verify all original file bytes, excluding file-system attributes. Decoder bytes count toward delivery cost. Receipts are retained checksums, not signatures. Video uses an already-installed compatible Matroska player; it does not reconstruct the original container.",
    accent: "#2dd4bf",
    accentDim: "rgba(45,212,191,0.10)",
    accentBorder: "rgba(45,212,191,0.25)",
    icon: "▼",
    status: "enterprise" as const,
    stats: [{ label: "Decoder", value: "Node 20+" }, { label: "Verify", value: "Original bytes" }, { label: "Receipt", value: "Checksum only" }],
    href: "/nucleus",
    linkType: "internal" as const,
    badge: "OPERATIONAL · TARGET GATED",
  },
  {
    id: "nucleus-codebook",
    name: "Nucleus Codebook SDK",
    subtitle: "Governed Compression Dictionary",
    tag: "Signed artifact · Evaluation · Independent promotion",
    desc: "Full Codebook evaluation is separate from NC2 file jobs. Exact artifact signatures, pinned trust, approved workload and receiver verification are required. Independent acceptance attestation and explicit production promotion remain blocking gates; activation alone is not production approval. No automatic promotion or encryption claim.",
    accent: "#818cf8",
    accentDim: "rgba(129,140,248,0.10)",
    accentBorder: "rgba(129,140,248,0.25)",
    icon: "◇",
    status: "enterprise" as const,
    stats: [{ label: "Artifact", value: "Exact digest" }, { label: "Trust", value: "Pinned Ed25519" }, { label: "Promotion", value: "Independent acceptance" }],
    href: "/sovereign-wl-composer/nucleus-verigate",
    linkType: "internal" as const,
    badge: "EVALUATION · PROMOTION GATED",
  },
  {
    id: "pcm-chain",
    name: "PCM^RTOS Chain",
    subtitle: "Cryptographic Governance Chain",
    tag: "Governance · Patent Chain · Receipts",
    desc: "The backbone governance chain that seals every action across the Guardian Posse platform — project records, AI consensus events, RTOS dispatches, codec transitions, and regulatory evidence — into a linked receipt sequence no single party can forge.",
    accent: "#f87171",
    accentDim: "rgba(248,113,113,0.10)",
    accentBorder: "rgba(248,113,113,0.25)",
    icon: "Σ",
    status: "proposed" as const,
    stats: [{ label: "Receipts", value: "PCM-I → MMMCCXXXIV+" }, { label: "Families", value: "90+" }, { label: "Filed", value: "600+ inventions" }],
    href: "/guardian-qs/chain-builder",
    linkType: "internal" as const,
    badge: "FILED",
  },
  {
    id: "otcomply-sdk",
    name: "OTComply SDK Bridge",
    subtitle: "Real-Time Regulatory Status API",
    tag: "SDK · OT · ICS · NERC CIP · IEC 62443",
    desc: "Exposes a real-time regulatory status API across all connected OT, ICS, and nuclear sites — mapping NERC CIP, IEC 62443, CMMC, and 10 CFR 73.54 control state into a single governed query surface. Every response sealed with a PCM chain receipt.",
    accent: "#2dd4bf",
    accentDim: "rgba(45,212,191,0.10)",
    accentBorder: "rgba(45,212,191,0.25)",
    icon: "⊕",
    status: "proposed" as const,
    stats: [{ label: "Standards", value: "NERC CIP · IEC 62443 · CMMC" }, { label: "API", value: "REST + SSE" }, { label: "Sites", value: "Multi-site" }],
    href: "/guardian-qs/compliance-hub",
    linkType: "internal" as const,
    badge: "API",
  },
  {
    id: "sovereign-messenger",
    name: "Sovereign Messenger",
    subtitle: "Post-Quantum Encrypted Comms",
    tag: "Comms · ML-KEM-768 · Air-Gap · CMMC L2",
    desc: "ML-KEM-768 + ML-DSA-65 post-quantum encrypted communications with chain-sealed evidence at every layer. Zero-knowledge relay — the server carries ciphertext it cannot decrypt. Air-gap bridge for offline crossings. 3 managed tiers.",
    accent: "#818cf8",
    accentDim: "rgba(129,140,248,0.10)",
    accentBorder: "rgba(129,140,248,0.25)",
    icon: "⬡",
    status: "proposed" as const,
    stats: [{ label: "Encryption", value: "ML-KEM-768 + ML-DSA-65" }, { label: "Relay", value: "Zero-Knowledge" }, { label: "Standards", value: "NIST FIPS 203/204" }],
    href: "/guardian-qs/sovereign-messenger-service",
    linkType: "internal" as const,
    badge: "PQC",
  },
  {
    id: "mint-networking",
    name: "MINT™ Networking",
    subtitle: "IT/OT Layer 3 Switch Governance · FAM-MNT",
    tag: "OT · ISA/IEC 62443 · NERC CIP · CMMC L2",
    desc: "Layer 3 switch governance for manufacturing and OT networks. Sits adjacent to your L3 switch via SNMP v3 / SSH / RESTCONF — no proprietary agent, no firmware change, no forklift upgrade. Issues a GP receipt for every sovereign network event: config state, VLAN routing, OT/IT boundary crossings, segment changes, port access, and firmware. GP relay built in. No VPN. 15-minute install on a Raspberry Pi 4.",
    accent: "#14b8a6",
    accentDim: "rgba(20,184,166,0.10)",
    accentBorder: "rgba(20,184,166,0.25)",
    icon: "⊙",
    status: "proposed" as const,
    stats: [{ label: "Install", value: "~15 min · Pi 4" }, { label: "Standards", value: "IEC 62443 · NERC CIP" }, { label: "Inventions", value: "8 · GP-#1219–#1226" }],
    href: "/guardian-qs/mint-networking",
    linkType: "internal" as const,
    badge: "NEW",
  },
  {
    id: "secure-comms-hub",
    name: "Secure Comms Hub",
    subtitle: "ML-KEM-768 PQ Channel Composer · FAM-SCH",
    tag: "PQC · ML-KEM-768 · GP Relay · Zapier · MCP",
    desc: "Post-quantum secure channel composer for mission-critical communications. Animates the full ML-KEM-768 key-encapsulation handshake, binds every communiqué to the GP relay chain, and bridges to Zapier, MCP, and Slack sovereignty layers. SCSH-CR (GP-#1743), SCKB-CR contact key binding (GP-#1744), SCGR-CR relay bridge (GP-#1745).",
    accent: "#22d3ee",
    accentDim: "rgba(34,211,238,0.10)",
    accentBorder: "rgba(34,211,238,0.25)",
    icon: "⬡",
    status: "enterprise" as const,
    stats: [{ label: "Encryption", value: "ML-KEM-768" }, { label: "Standard", value: "FIPS 203" }, { label: "GP#", value: "GP-#1743–1745" }],
    href: "/guardian-crm/secure-comms",
    linkType: "internal" as const,
    badge: "PQC · NEW",
  },
  {
    id: "doc-intelligence-bridge",
    name: "Doc Intelligence Bridge",
    subtitle: "5-Engine CM Document Triage · DICB-CR",
    tag: "DocDetective · CM Records · Work Orders · Change Orders",
    desc: "Five GP-proprietary document intelligence engines surfaced inside the CRM for CM records triage. Paste any CM document — Work Order, Change Order, SOP, invoice, contract — and DocDetective classifies it, extracts structured metadata, flags anomalies, and routes it to the correct CRM register. Full corpus analysis (60K–600K documents) escalates to Guardian QS. DICB-CR GP-#1746.",
    accent: "#38bdf8",
    accentDim: "rgba(56,189,248,0.10)",
    accentBorder: "rgba(56,189,248,0.25)",
    icon: "⊕",
    status: "enterprise" as const,
    stats: [{ label: "Engines", value: "5 · INV-DI-001–005" }, { label: "CM Routes", value: "Auto-triage" }, { label: "GP#", value: "GP-#1746" }],
    href: "/guardian-crm/doc-intelligence",
    linkType: "internal" as const,
    badge: "NEW",
  },
  {
    id: "cmii-cm-standards",
    name: "CMII Software CM Standards",
    subtitle: "GP-CM-PLAN-001 · CMII-Aligned Configuration Management",
    tag: "CMII · ICM · CM Plan · ECO · Baselines · Records",
    desc: "CMII/ICM-aligned Software Configuration Management Plan. GP-CM-PLAN-001 covers CI taxonomy (CI-SW/CA/INF/DOC), four baseline types (FBL/ABL/PBL/OBL), ECO change-control gate, Configuration Status Accounting, 8-gate software release process, FCA/PCA audit types, and a full records retention schedule (7–10 years by type). CMII-CR GP-#1747.",
    accent: "#a78bfa",
    accentDim: "rgba(167,139,250,0.10)",
    accentBorder: "rgba(167,139,250,0.25)",
    icon: "◈",
    status: "enterprise" as const,
    stats: [{ label: "Doc ID", value: "GP-CM-PLAN-001" }, { label: "Baselines", value: "FBL/ABL/PBL/OBL" }, { label: "GP#", value: "GP-#1747" }],
    href: "/guardian-crm/cm-standards",
    linkType: "internal" as const,
    badge: "CMII",
  },
  {
    id: "platform-alignment-bridge",
    name: "Platform Sovereignty Alignment Bridge",
    subtitle: "Live Relay Sync · CRM ↔ gpcybersecurity.com",
    tag: "SpiderClaw Relay · HMAC · CM Governance · CybDoc Push",
    desc: "Bidirectional live relay sync between Guardian CRM (kojie.works) and gpcybersecurity.com — polling five relay endpoints (manifest, CM governance, OT intelligence, PCM^RTOS telemetry, portfolio), cross-validating proof surfaces and CM baselines, and enabling governed document delivery via the CybDoc push channel. PSAB-CR GP-#1748.",
    accent: "#f59e0b",
    accentDim: "rgba(245,158,11,0.10)",
    accentBorder: "rgba(245,158,11,0.25)",
    icon: "◉",
    status: "enterprise" as const,
    stats: [{ label: "Relay Endpoints", value: "5 live" }, { label: "Auth", value: "HMAC-SHA256" }, { label: "GP#", value: "GP-#1748" }],
    href: "/guardian-crm/platform-alignment",
    linkType: "internal" as const,
    badge: "RELAY · NEW",
  },
  {
    id: "darn-project-vault",
    name: "Distributed Architecture Resilience Network",
    subtitle: "Sovereign Project Vault · DARN-CR · FAM-DAB",
    tag: "Distributed Mesh · PQC Tunnel · VPN · Snowflake · Zapier",
    desc: "Sovereign project container system. Each project gets a 5-tab command center: Distributed Architecture (VPN bridge, ML-KEM-768 PQC overlay, Snowflake connector, multi-node SpiderClaw relay mesh), Pentest (gpcybersecurity.com integration → DocDetective feed), White-Label Patch Manager (fleet delivery + WLPM-CR receipts), Governance Chain (SpiderClaw posture + 6 Zapier triggers), and Doc Intelligence (project-scoped). GP-#1749–1753.",
    accent: "#34d399",
    accentDim: "rgba(52,211,153,0.10)",
    accentBorder: "rgba(52,211,153,0.25)",
    icon: "∇",
    status: "enterprise" as const,
    stats: [{ label: "GP Inventions", value: "GP-#1749–1753" }, { label: "Architecture", value: "PQC Mesh Tunnel" }, { label: "Zapier Triggers", value: "6 built-in" }],
    href: "/guardian-crm/projects",
    linkType: "internal" as const,
    badge: "NEW FAMILY",
  },
] as const;

// ── Services Offered ───────────────────────────────────────────────────────────
// Professional services GP delivers on top of the products above.
export const GP_SERVICES = [
  {
    id: "cmmc-gap-assessment",
    name: "CMMC Gap Assessment",
    subtitle: "gpcybersecurity.com · Professional Service",
    tag: "CMMC 2.0 · L1 + L2 · Gap Analysis · Remediation Plan",
    desc: "Professional CMMC 2.0 gap assessment delivered by Guardian Posse cybersecurity engineers. Over 70% of defense contractors have hidden gaps — we find and remediate them before your C3PAO assessment. Results feed directly into the Guardian CRM contact posture field and the SpiderClaw compliance chain.",
    accent: "#00c8a0",
    accentDim: "rgba(0,200,160,0.10)",
    accentBorder: "rgba(0,200,160,0.25)",
    icon: "◆",
    status: "live" as const,
    stats: [{ label: "Framework", value: "CMMC 2.0 L1/L2" }, { label: "Output", value: "Gap report + POA&M" }, { label: "Delivery", value: "gpcybersecurity.com" }],
    href: "https://gpcybersecurity.com/cmmc-compliance-gap-assessment",
    linkType: "external" as const,
    badge: "SERVICE",
  },
  {
    id: "pentest-engagement",
    name: "Pentest Engagement Service",
    subtitle: "PTSC-CR · PTFN-CR · PTRM-CR Receipt Chain",
    tag: "PTES · OWASP Top 10 · NIST SP 800-115 · CIS 17/18",
    desc: "Structured penetration test engagement with cryptographic receipt chains at every stage. Scope record (PTSC-CR), finding record (PTFN-CR), and remediation record (PTRM-CR) are all HMAC-signed and immutable after issuance. Findings feed automatically into the project DocDetective pipeline (PCDI-CR GP-#1751). Covers API, web, network, OT, and full-scope engagements.",
    accent: "#f87171",
    accentDim: "rgba(248,113,113,0.10)",
    accentBorder: "rgba(248,113,113,0.25)",
    icon: "⊗",
    status: "live" as const,
    stats: [{ label: "Methodology", value: "PTES · OWASP · NIST 800-115" }, { label: "Receipts", value: "PTSC/PTFN/PTRM-CR" }, { label: "Feed", value: "DocDetective auto-ingest" }],
    href: "https://gpcybersecurity.com",
    linkType: "external" as const,
    badge: "SERVICE",
  },
  {
    id: "white-label-program",
    name: "White-Label Deployment Program",
    subtitle: "Scoped customer-branded workspace",
    tag: "White Label · Selected licensed products · Customer governance",
    desc: "A scoped white-label engagement can configure an approved branded workspace for products separately included in the agreement. Product licenses and access remain independently governed; a key alone does not grant full product access. Customers retain user and key governance. Reported Pi/security posture is visibility, not proof of live enforcement. Governed compression may be licensed separately and is not automatically enabled.",
    accent: "#d4a843",
    accentDim: "rgba(212,168,67,0.10)",
    accentBorder: "rgba(212,168,67,0.25)",
    icon: "Λ",
    status: "live" as const,
    stats: [{ label: "Brand", value: "Scoped workspace" }, { label: "Governance", value: "Customer-owned users / keys" }, { label: "Products", value: "Selected · separately licensed" }],
    href: "/sovereign-wl-composer",
    linkType: "internal" as const,
    badge: "PARTNER",
  },
  {
    id: "cm-standards-consulting",
    name: "Configuration Management Consulting",
    subtitle: "CMII-Aligned CM Plan Implementation",
    tag: "CMII · ICM · GP-CM-PLAN-001 · ECO · Baselines · Audit",
    desc: "End-to-end CMII-aligned Configuration Management plan implementation for defense, nuclear, and OT contractors. Covers CI taxonomy setup, baseline establishment (FBL/ABL/PBL/OBL), ECO change-control process, Configuration Status Accounting, records retention (7–10 years per GP retention schedule), and FCA/PCA audit preparation. Delivered against GP-CM-PLAN-001 v1.0.",
    accent: "#a78bfa",
    accentDim: "rgba(167,139,250,0.10)",
    accentBorder: "rgba(167,139,250,0.25)",
    icon: "◇",
    status: "live" as const,
    stats: [{ label: "Standard", value: "CMII / ICM" }, { label: "Plan", value: "GP-CM-PLAN-001" }, { label: "Audit Ready", value: "FCA + PCA" }],
    href: "/guardian-crm/cm-standards",
    linkType: "internal" as const,
    badge: "SERVICE",
  },
  {
    id: "distributed-architecture-build",
    name: "Distributed Architecture Design & Build",
    subtitle: "VPN · PQC Mesh · Snowflake · Zapier Orchestration",
    tag: "DARN-CR · ML-KEM-768 · Distributed Mesh · Sovereign Relay",
    desc: "Full distributed architecture design and build service. We design the network topology (VPN bridge, PQC mesh overlay using ML-KEM-768, Snowflake data connector, SpiderClaw multi-node relay), provision the infrastructure, configure Zapier compliance orchestration triggers, and deliver DARN-CR receipts for every layer. Exceeds traditional VPN in sovereignty, auditability, and quantum resistance.",
    accent: "#38bdf8",
    accentDim: "rgba(56,189,248,0.10)",
    accentBorder: "rgba(56,189,248,0.25)",
    icon: "⊞",
    status: "live" as const,
    stats: [{ label: "Architecture", value: "PQC Mesh / Hybrid" }, { label: "Encryption", value: "ML-KEM-768 all hops" }, { label: "Receipts", value: "DARN-CR · PQMT-CR" }],
    href: "/guardian-crm/projects",
    linkType: "internal" as const,
    badge: "SERVICE",
  },
  {
    id: "managed-compliance-monitoring",
    name: "Managed Compliance Monitoring",
    subtitle: "SpiderClaw + GP Relay · Continuous Posture",
    tag: "SpiderClaw · CMMC · NIST 800-171 · 24/7 Monitoring",
    desc: "24/7 managed compliance monitoring powered by SpiderClaw (offline CMMC continuous monitor) and SpiderClaw V2 (cross-platform sovereignty layer). We run the monitor inside your network, feed drift alerts through the GP relay, route critical findings via Zapier to your team, and deliver monthly hash-inventoried compliance posture reports. Covers CMMC L1/L2, NIST 800-171, NERC CIP, and IEC 62443.",
    accent: "#34d399",
    accentDim: "rgba(52,211,153,0.10)",
    accentBorder: "rgba(52,211,153,0.25)",
    icon: "◑",
    status: "live" as const,
    stats: [{ label: "Monitor", value: "SpiderClaw V1 + V2" }, { label: "Standards", value: "CMMC · NIST · NERC" }, { label: "Reports", value: "SHA-256 file inventory" }],
    href: "https://gpcybersecurity.com",
    linkType: "external" as const,
    badge: "MANAGED",
  },
  {
    id: "regulatory-approval-support",
    name: "Regulatory Approval Support",
    subtitle: "ATO · FedRAMP · NRC · CMMC C3PAO Prep",
    tag: "ATO · FedRAMP Moderate · NRC · CMMC Assessment Prep",
    desc: "End-to-end regulatory approval support for defense, nuclear, and critical infrastructure contractors. We assemble scoped ATO evidence packages with OSCAL and SHA-256 file inventories, coordinate CMMC C3PAO preparation, support FedRAMP Moderate authorization, and navigate NRC 10 CFR 73.54 and DOE M 470.4-4A requirements. Regulatory acceptance remains with the applicable authority.",
    accent: "#f59e0b",
    accentDim: "rgba(245,158,11,0.10)",
    accentBorder: "rgba(245,158,11,0.25)",
    icon: "Σ",
    status: "live" as const,
    stats: [{ label: "Frameworks", value: "ATO · FedRAMP · NRC · CMMC" }, { label: "Evidence", value: "Scoped OSCAL packages" }, { label: "Integrity", value: "SHA-256 file inventory" }],
    href: "https://gpcybersecurity.com",
    linkType: "external" as const,
    badge: "SERVICE",
  },
] as const;

type Platform     = (typeof GP_PLATFORMS)[number];
type TechProduct  = (typeof GP_TECH_PRODUCTS)[number];
type Service      = (typeof GP_SERVICES)[number];
type AnyProduct   = Platform | TechProduct | Service;

const STATUS_COLORS: Record<string, string> = {
  live: "#00c8a0",
  beta: "#f59e0b",
  "coming-soon": "#6b7280",
  installable: "#34d399",
  commercial: "#60a5fa",
  enterprise: "#a78bfa",
  proposed: "#f59e0b",
};

export default function Products() {
  const bg        = "#080b0d";
  const card      = "#0f1316";
  const cardDeep  = "#0a0d10";
  const border    = "rgba(255,255,255,0.07)";
  const fg        = "#eef2f6";
  const primary   = "#00c8a0";
  const primaryDim    = "rgba(0,200,160,0.10)";
  const primaryBorder = "rgba(0,200,160,0.25)";
  const gold   = "#d4a843";
  const muted  = "rgba(255,255,255,0.55)";

  const handleClick = (p: AnyProduct) => {
    if (p.linkType === "external") {
      window.open(p.href, "_blank", "noreferrer");
    } else {
      window.location.href = p.href;
    }
  };

  const sharedCardProps = { card, cardDeep, border, fg, muted };

  return (
    <>
      <SiteMeta
        title="Guardian Posse Products & Services — Verified AI, Compliance & Engineering Platforms"
        description={`${GP_PLATFORMS.length} platforms, ${GP_TECH_PRODUCTS.length} technology products, ${GP_SERVICES.length} professional services. Guardian Posse: Kojie Tools, Guardian QS, Guardian CRM, Talent Scout, Verified Legal AI, PCM^RTOS Grid, AI Governance Evidence. Tech: VeriGate, GP-RTOS POSIX Proof Runtime, SpiderClaw Standalone, Pen Testing Pi, Kojie Nuclear Calculator Suite, MINT Networking, Nucleus SDKs, Secure Comms Hub, Doc Intelligence Bridge, DARN Project Vault, Platform Alignment Bridge. Services: CMMC Gap Assessment, Pentest, White-Label, CM Consulting, Distributed Architecture, Managed Monitoring, Regulatory ATO.`}
        keywords="Guardian Posse products services, Kojie Tools, Guardian QS, Guardian CRM, Talent Scout, Verified Legal AI, PCM RTOS, OTComply, VeriGate, GP RTOS, SpiderClaw, MINT Networking, Nucleus Encoder, Nucleus Decoder, Secure Comms Hub, Doc Intelligence Bridge, DARN, WLPM, PQMT, CMII, CMMC gap assessment, pentest engagement, white label program, regulatory ATO support, managed compliance monitoring"
        path="/products"
      />

      <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative", overflow: "hidden" }}>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

        {/* Accent bar */}
        <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />

        {/* Background glows */}
        <div style={{ position: "absolute", top: 60,   right: -120, width: 700, height: 500, background: "radial-gradient(ellipse, rgba(212,168,67,0.06) 0%, transparent 65%)",   pointerEvents: "none" }} />
        <div style={{ position: "absolute", top: 400,  left:  -160, width: 600, height: 420, background: "radial-gradient(ellipse, rgba(0,200,160,0.05) 0%, transparent 65%)",    pointerEvents: "none" }} />
        <div style={{ position: "absolute", bottom: 200, right: 0,  width: 500, height: 400, background: "radial-gradient(ellipse, rgba(167,139,250,0.04) 0%, transparent 65%)",  pointerEvents: "none" }} />

        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "44px 24px 80px", position: "relative" }}>

          {/* Masthead */}
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 32 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: primaryDim, border: `1px solid ${primaryBorder}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, fontSize: 20 }}>◆</div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 700, color: fg, fontFamily: "'Cormorant Garamond', serif", letterSpacing: "0.04em" }}>Guardian <span style={{ color: primary }}>Posse</span>™</div>
                <a href="https://gpcybersecurity.com" target="_blank" rel="noreferrer" style={{ fontSize: 12, color: gold, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace", display: "inline-block", textDecoration: "none" }}>gpcybersecurity.com ↗</a>
              </div>
            </div>
          </div>

          {/* Hero */}
          <div style={{ textAlign: "center", marginBottom: 48 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "6px 16px", borderRadius: 999, background: primaryDim, border: `1px solid ${primaryBorder}`, fontSize: 12, fontFamily: "'JetBrains Mono', monospace", color: primary, letterSpacing: "0.18em", fontWeight: 700, marginBottom: 24 }}>
              ◆ PRODUCT CATALOGUE · {GP_PLATFORMS.length} PLATFORMS · {GP_TECH_PRODUCTS.length} TECHNOLOGY PRODUCTS · {GP_SERVICES.length} SERVICES
            </div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(38px, 6vw, 64px)", fontWeight: 700, lineHeight: 1.0, margin: "0 auto 18px", letterSpacing: "-0.015em", maxWidth: 860 }}>
              One engine.<br />
              <span style={{ color: gold }}>{GP_PLATFORMS.length} platforms. {GP_TECH_PRODUCTS.length} products. {GP_SERVICES.length} services.</span>
            </h1>
            <p style={{ fontSize: 17, color: "rgba(255,255,255,0.75)", lineHeight: 1.6, margin: "0 auto", maxWidth: 680 }}>
              Every platform runs the same cryptographically-audited AI core — math-gated by 4-model consensus, SHA-256 chained, and audit-ready by construction. GP-#1753 inventions filed. The technology products, SDKs, and services below are what powers them and what we deliver.
            </p>
          </div>

          {/* Engine badge row */}
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginBottom: 56 }}>
            {[
              { label: "4-Model Consensus",      icon: "△" },
              { label: "SHA-256 Receipt Chain",  icon: "◆" },
              { label: "ML-KEM-768 PQC",         icon: "⬡" },
              { label: "GOV^RND Co-Sig",         icon: "◈" },
              { label: "GP-#1753 Inventions",    icon: "⊛" },
              { label: "CMII CM Standards",      icon: "◇" },
              { label: "SpiderClaw Relay",       icon: "◑" },
            ].map(b => (
              <div key={b.label} style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 14px", borderRadius: 8, background: card, border: `1px solid ${border}`, fontSize: 12, fontFamily: "'JetBrains Mono', monospace", color: "rgba(255,255,255,0.60)", letterSpacing: "0.06em" }}>
                <span style={{ color: primary }}>{b.icon}</span>
                {b.label}
              </div>
            ))}
          </div>

          {/* ── SECTION 1: Platforms ──────────────────────────────────────────── */}
          <SectionHeading
            icon="◆"
            title="Platforms"
            sub={`${GP_PLATFORMS.length} end-user platforms — web portals, compliance tools, and project management suites powered by the GP tech stack`}
            accent={primary}
            card={card}
            border={border}
            fg={fg}
            muted={muted}
          />

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 360px), 1fr))", gap: 18, marginBottom: 56 }}>
            {GP_PLATFORMS.map((p) => (
              <ProductCard key={p.id} product={p} onClick={() => handleClick(p)} {...sharedCardProps} />
            ))}
          </div>

          {/* ── SECTION 2: Technology Products & SDKs ────────────────────────── */}
          <SectionHeading
            icon="⬡"
            title="Technology Products & SDKs"
            sub={`${GP_TECH_PRODUCTS.length} technology products — the GP stack that powers every platform above: evidence chains, RTOS governance, codec SDKs, and post-quantum comms`}
            accent={gold}
            card={card}
            border={border}
            fg={fg}
            muted={muted}
          />

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 360px), 1fr))", gap: 18, marginBottom: 56 }}>
            {GP_TECH_PRODUCTS.map((p) => (
              <ProductCard key={p.id} product={p} onClick={() => handleClick(p)} {...sharedCardProps} />
            ))}
          </div>

          {/* ── SECTION 3: Services ───────────────────────────────────────────── */}
          <SectionHeading
            icon="◑"
            title="Services Offered"
            sub={`${GP_SERVICES.length} professional services — delivered by Guardian Posse engineers and delivered on top of the products above`}
            accent="#f87171"
            card={card}
            border={border}
            fg={fg}
            muted={muted}
          />

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 360px), 1fr))", gap: 18, marginBottom: 56 }}>
            {GP_SERVICES.map((p) => (
              <ProductCard key={p.id} product={p} onClick={() => handleClick(p)} {...sharedCardProps} />
            ))}
          </div>

          {/* CTA footer */}
          <div style={{ marginTop: 16, padding: "36px 32px", background: card, border: `1px solid ${primaryBorder}`, borderLeft: `3px solid ${primary}`, borderRadius: 16, textAlign: "center" }}>
            <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(22px, 3vw, 32px)", fontWeight: 700, color: fg, marginBottom: 10 }}>
              Explore the Sovereign WL Composer
            </div>
            <p style={{ fontSize: 15, color: "rgba(255,255,255,0.65)", marginBottom: 22, lineHeight: 1.55, maxWidth: 600, margin: "0 auto 22px" }}>
              Configure a branded workspace with reported Pi/security visibility and customer-owned user/key governance. Product access remains separately licensed and governed; possession of a key alone grants no full-product access. Governed compression is available by separate license and selection, not automatically enabled. Composer visibility does not establish live enforcement.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
              <a href="/sovereign-wl-composer" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "11px 24px", borderRadius: 10, background: primary, color: "#080b0d", fontWeight: 700, fontSize: 14, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.06em", textDecoration: "none" }}>
                Open Sovereign WL Composer →
              </a>
              <a href="/guardian-qs/services" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "11px 24px", borderRadius: 10, background: "transparent", color: primary, fontWeight: 700, fontSize: 14, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.06em", textDecoration: "none", border: `1px solid ${primaryBorder}` }}>
                Services & Pricing →
              </a>
            </div>
          </div>

        </div>
      </div>
    </>
  );
}

// ── Section heading ────────────────────────────────────────────────────────────
function SectionHeading({ icon, title, sub, accent, card, border, fg, muted }: {
  icon: string; title: string; sub: string;
  accent: string; card: string; border: string; fg: string; muted: string;
}) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 24, padding: "20px 24px", background: card, border: `1px solid ${border}`, borderLeft: `3px solid ${accent}`, borderRadius: 14 }}>
      <div style={{ width: 40, height: 40, borderRadius: 10, background: accent + "18", border: `1px solid ${accent}40`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, color: accent, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, flexShrink: 0 }}>
        {icon}
      </div>
      <div>
        <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 700, color: fg, lineHeight: 1.1, marginBottom: 4 }}>{title}</div>
        <div style={{ fontSize: 13, color: muted, lineHeight: 1.5 }}>{sub}</div>
      </div>
    </div>
  );
}

// ── Product Card ───────────────────────────────────────────────────────────────
function ProductCard({
  product: p,
  onClick,
  card,
  cardDeep,
  border,
  fg,
  muted,
}: {
  product: AnyProduct;
  onClick: () => void;
  card: string;
  cardDeep: string;
  border: string;
  fg: string;
  muted: string;
}) {
  const statusColor = STATUS_COLORS[p.status] ?? "#6b7280";

  return (
    <button
      onClick={onClick}
      style={{
        display: "block",
        width: "100%",
        textAlign: "left",
        padding: "24px 22px",
        background: card,
        border: `1px solid ${border}`,
        borderTop: `3px solid ${p.accent}`,
        borderRadius: 14,
        cursor: "pointer",
        transition: "border-color 0.18s, box-shadow 0.18s, transform 0.12s",
        position: "relative",
        outline: "none",
      }}
      onMouseEnter={e => {
        (e.currentTarget as HTMLButtonElement).style.borderColor = p.accentBorder;
        (e.currentTarget as HTMLButtonElement).style.boxShadow  = `0 8px 32px ${p.accentDim}`;
        (e.currentTarget as HTMLButtonElement).style.transform  = "translateY(-2px)";
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLButtonElement).style.borderColor = border;
        (e.currentTarget as HTMLButtonElement).style.boxShadow  = "none";
        (e.currentTarget as HTMLButtonElement).style.transform  = "translateY(0)";
      }}
    >
      {/* Badge */}
      <div style={{ position: "absolute", top: 14, right: 14, padding: "2px 8px", borderRadius: 4, background: p.accentDim, border: `1px solid ${p.accentBorder}`, fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: p.accent, fontWeight: 700, letterSpacing: "0.14em" }}>
        {p.badge}
      </div>

      {/* Icon + name */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
        <div style={{ width: 42, height: 42, borderRadius: 10, background: p.accentDim, border: `1px solid ${p.accentBorder}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, color: p.accent, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, flexShrink: 0 }}>
          {p.icon}
        </div>
        <div>
          <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg, lineHeight: 1.1 }}>{p.name}</div>
          <div style={{ fontSize: 11.5, color: p.accent, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.08em", fontWeight: 600, marginTop: 2 }}>{p.subtitle}</div>
        </div>
      </div>

      {/* Tag */}
      <div style={{ fontSize: 10.5, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 10, paddingLeft: 2 }}>
        {p.tag}
      </div>

      {/* Desc */}
      <p style={{ fontSize: 13, color: "rgba(255,255,255,0.72)", lineHeight: 1.6, margin: "0 0 16px", minHeight: 70 }}>
        {p.desc}
      </p>

      {/* Stats row */}
      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {p.stats.map(s => (
          <div key={s.label} style={{ padding: "5px 10px", borderRadius: 7, background: cardDeep, border: "1px solid rgba(255,255,255,0.06)", textAlign: "center" }}>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, color: p.accent }}>{s.value}</div>
            <div style={{ fontSize: 10, color: muted, letterSpacing: "0.08em", marginTop: 1 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* CTA */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ width: 6, height: 6, borderRadius: "50%", background: statusColor }} />
          <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: statusColor, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }}>{p.status}</span>
        </div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8, background: p.accentDim, border: `1px solid ${p.accentBorder}`, fontSize: 12, fontFamily: "'JetBrains Mono', monospace", color: p.accent, fontWeight: 700, letterSpacing: "0.06em" }}>
          {p.linkType === "external" ? "Visit ↗" : "Open →"}
        </div>
      </div>
    </button>
  );
}
