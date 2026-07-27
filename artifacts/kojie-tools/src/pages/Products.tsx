import SiteMeta from "@/components/SiteMeta";

// ── Platform catalogue ─────────────────────────────────────────────────────────
// These are the Guardian Posse end-user platforms (web apps / portals).
// All run on the same cryptographically-audited GP core.
export const GP_PLATFORMS = [
  {
    id: "kojie-tools",
    name: "Kojie Tools",
    subtitle: "Engineering Calculators",
    tag: "Open Platform · 267+ Tools",
    desc: "267+ free engineering calculators across 22 disciplines — Nuclear D&D, Cybersecurity, Automation, Civil, Structural, Biomed and more. Every answer math-gated by 4-model consensus and SHA-256 receipted.",
    accent: "#d4a843",
    accentDim: "rgba(212,168,67,0.10)",
    accentBorder: "rgba(212,168,67,0.25)",
    icon: "⚡",
    status: "live" as const,
    stats: [{ label: "Calculators", value: "267+" }, { label: "Disciplines", value: "22" }, { label: "AI Agents", value: "4" }],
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
    status: "live" as const,
    stats: [{ label: "PCM Inventions", value: "1245+" }, { label: "Reg Families", value: "40+" }, { label: "CMMC", value: "L1–L2" }],
    href: "/guardian-qs/",
    linkType: "internal" as const,
    badge: "ENTERPRISE",
  },
  {
    id: "guardian-crm",
    name: "Guardian CRM",
    subtitle: "Provable Business Development",
    tag: "CRM · Ω Scoring · CMMC Binding",
    desc: "The world's first cryptographically-audited CRM. Every contact, deal, and activity is SHA-256 chained and GOV^RND co-signed. Ω scores bind CMMC posture to opportunity probability — so your pipeline is provably clean.",
    accent: "#f59e0b",
    accentDim: "rgba(245,158,11,0.10)",
    accentBorder: "rgba(245,158,11,0.25)",
    icon: "Ω",
    status: "live" as const,
    stats: [{ label: "Audit Chain", value: "SHA-256" }, { label: "GOV^RND", value: "Co-Sig" }, { label: "GP Patents", value: "10" }],
    href: "/guardian-crm/",
    linkType: "internal" as const,
    badge: "NEW",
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
    status: "live" as const,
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
    status: "live" as const,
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
    status: "live" as const,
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
    status: "live" as const,
    stats: [{ label: "NERC CIP", value: "Mapped" }, { label: "IEC 62443", value: "Mapped" }, { label: "Codec", value: "Nucleus" }],
    href: "https://otcomply.com",
    linkType: "external" as const,
    badge: "PARTNER",
  },
] as const;

// ── Technology Products & SDKs ─────────────────────────────────────────────────
// The actual GP technology stack — shipped inside / alongside the platforms above.
// No "AtomBeam". No "NeurPac". It's all Guardian Posse / Nucleus.
export const GP_TECH_PRODUCTS = [
  {
    id: "verigate",
    name: "VeriGate™",
    subtitle: "Cryptographic Evidence Chain",
    tag: "Evidence · Video · Image · Documents",
    desc: "Seals video, image, and document evidence at capture time so any auditor can re-derive the proof without trusting your word. SHA-256 frame anchors, pHash chains, GOP Merkle trees, and CRTA receipts on every payload.",
    accent: "#60a5fa",
    accentDim: "rgba(96,165,250,0.10)",
    accentBorder: "rgba(96,165,250,0.25)",
    icon: "🔒",
    status: "live" as const,
    stats: [{ label: "Seal", value: "SHA-256 Merkle" }, { label: "Video", value: "pHash chain" }, { label: "Verifier", value: "Offline" }],
    href: "/guardianposse-grid/verigate",
    linkType: "internal" as const,
    badge: "CORE TECH",
  },
  {
    id: "gp-rtos",
    name: "GP^RTOS",
    subtitle: "PCM^RTOS Governance SDK · FAM-GR",
    tag: "Embedded · FreeRTOS · VxWorks · QNX · SafeRTOS",
    desc: "Hardware-agnostic RTOS governance wrapper. Seals every task dispatch, interrupt boundary, and safety-critical event into the PCM^RTOS patent chain. Free tier on FreeRTOS MIT. Certified upgrade path to SafeRTOS and VxWorks. Arithmetic core formally verified by SMT (Z3). Deploys on Pi, x86, and ARM bare-metal.",
    accent: "#a78bfa",
    accentDim: "rgba(167,139,250,0.10)",
    accentBorder: "rgba(167,139,250,0.25)",
    icon: "⬡",
    status: "live" as const,
    stats: [{ label: "RTOS", value: "FreeRTOS · QNX · VxWorks" }, { label: "Proofs", value: "SMT (Z3) verified" }, { label: "Deploy", value: "Pi · x86 · ARM" }],
    href: "/guardianposse-grid/gp-rtos",
    linkType: "internal" as const,
    badge: "EMBEDDED SDK",
  },
  {
    id: "spiderclaw",
    name: "SpiderClaw™",
    subtitle: "Offline CMMC Compliance Monitor",
    tag: "Compliance · Air-Gap · CMMC L1 + L2",
    desc: "Runs continuously inside your network — air-gap capable, no cloud dependency — mapping observed controls to CMMC L1 + L2, auto-generating POA&M artifacts, and signing every report via the VeriGate chain.",
    accent: "#34d399",
    accentDim: "rgba(52,211,153,0.10)",
    accentBorder: "rgba(52,211,153,0.25)",
    icon: "◈",
    status: "live" as const,
    stats: [{ label: "Coverage", value: "110 practices" }, { label: "Mode", value: "Offline · Air-Gap" }, { label: "Report", value: "Auto POA&M" }],
    href: "/guardianposse-grid/spiderclaw",
    linkType: "internal" as const,
    badge: "INCLUDED",
  },
  {
    id: "nucleus-encoder",
    name: "Nucleus Encoder SDK",
    subtitle: "Post-Quantum Compression · Port 7340",
    tag: "SDK · Compression · Field Server",
    desc: "Guardian Posse's post-quantum compression encoder. Binds payload encoding to the PCM chain at the hardware level, delivering >90% compaction on representative nuclear sensor streams. Runs at port 7340, air-gap deployable.",
    accent: "#f59e0b",
    accentDim: "rgba(245,158,11,0.10)",
    accentBorder: "rgba(245,158,11,0.25)",
    icon: "▲",
    status: "live" as const,
    stats: [{ label: "Port", value: "7340" }, { label: "Compaction", value: ">90%" }, { label: "Seal", value: "CRTA per frame" }],
    href: "/guardianposse-grid/nucleus-codec",
    linkType: "internal" as const,
    badge: "SDK",
  },
  {
    id: "nucleus-decoder",
    name: "Nucleus Decoder SDK",
    subtitle: "Post-Quantum Decompression · Port 7341",
    tag: "SDK · Decompression · Field Server",
    desc: "Paired field server to the Encoder. Runs at port 7341, verifies per-frame CRTA receipts, and re-derives chain continuity before delivering any payload to downstream consumers. Codebook NCLA-CR verified at every startup.",
    accent: "#2dd4bf",
    accentDim: "rgba(45,212,191,0.10)",
    accentBorder: "rgba(45,212,191,0.25)",
    icon: "▼",
    status: "live" as const,
    stats: [{ label: "Port", value: "7341" }, { label: "Verify", value: "CRTA per frame" }, { label: "Deploy", value: "Air-Gap" }],
    href: "/guardianposse-grid/nucleus-native-codec",
    linkType: "internal" as const,
    badge: "SDK",
  },
  {
    id: "nucleus-codebook",
    name: "Nucleus Codebook SDK",
    subtitle: "Governed Compression Dictionary",
    tag: "SDK · Codebook · NCLA-CR Sealed",
    desc: "Builds the domain-optimized compression dictionary shared between the Encoder and Decoder. build-codebook.sh → .nucleus/codebook.json, sealed by NCLA-CR at build time. Portable JSON — deploys into any air-gap site without network dependency.",
    accent: "#818cf8",
    accentDim: "rgba(129,140,248,0.10)",
    accentBorder: "rgba(129,140,248,0.25)",
    icon: "◇",
    status: "live" as const,
    stats: [{ label: "Output", value: ".nucleus/codebook.json" }, { label: "Seal", value: "NCLA-CR" }, { label: "Format", value: "Portable JSON" }],
    href: "/guardianposse-grid/nucleus-compression",
    linkType: "internal" as const,
    badge: "SDK",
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
    status: "live" as const,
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
    status: "live" as const,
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
    status: "live" as const,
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
    status: "live" as const,
    stats: [{ label: "Install", value: "~15 min · Pi 4" }, { label: "Standards", value: "IEC 62443 · NERC CIP" }, { label: "Inventions", value: "8 · GP-#1219–#1226" }],
    href: "/guardian-qs/mint-networking",
    linkType: "internal" as const,
    badge: "NEW",
  },
] as const;

type Platform     = (typeof GP_PLATFORMS)[number];
type TechProduct  = (typeof GP_TECH_PRODUCTS)[number];
type AnyProduct   = Platform | TechProduct;

const STATUS_COLORS: Record<string, string> = {
  live: "#00c8a0",
  beta: "#f59e0b",
  "coming-soon": "#6b7280",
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
        title="Guardian Posse Products — Verified AI, Compliance & Engineering Platforms"
        description="Every Guardian Posse product ships the same cryptographically-audited AI engine. Platforms: Kojie Tools, Guardian QS, Guardian CRM, Talent Scout, Verified Legal AI, PCM^RTOS Grid. Technology: VeriGate, GP^RTOS, SpiderClaw, MINT Networking, Nucleus Encoder/Decoder/Codebook SDKs, PCM^RTOS Chain, OTComply SDK Bridge, Sovereign Messenger."
        keywords="Guardian Posse products, Kojie Tools, Guardian QS, Guardian CRM, Talent Scout, Verified Legal AI, PCM RTOS, OTComply, VeriGate, GP RTOS, SpiderClaw, MINT Networking, IT OT governance, ISA IEC 62443, NERC CIP, Nucleus Encoder, Nucleus Decoder, Nucleus Codebook, OTComply SDK Bridge, Sovereign Messenger, engineering calculators"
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
              ◆ PRODUCT CATALOGUE · {GP_PLATFORMS.length} PLATFORMS · {GP_TECH_PRODUCTS.length} TECHNOLOGY PRODUCTS
            </div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(38px, 6vw, 64px)", fontWeight: 700, lineHeight: 1.0, margin: "0 auto 18px", letterSpacing: "-0.015em", maxWidth: 860 }}>
              One engine.<br />
              <span style={{ color: gold }}>Seven platforms. Ten products.</span>
            </h1>
            <p style={{ fontSize: 17, color: "rgba(255,255,255,0.75)", lineHeight: 1.6, margin: "0 auto", maxWidth: 680 }}>
              Every platform below runs the same cryptographically-audited AI core — math-gated by 4-model consensus, SHA-256 chained, and audit-ready by construction. The technology products below are what powers them.
            </p>
          </div>

          {/* Engine badge row */}
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginBottom: 56 }}>
            {[
              { label: "4-Model Consensus",     icon: "△" },
              { label: "SHA-256 Receipt Chain",  icon: "◆" },
              { label: "Math-Gated Output",      icon: "Σ" },
              { label: "GOV^RND Co-Sig",         icon: "◈" },
              { label: "600+ Inventions Filed",  icon: "⊛" },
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

          {/* CTA footer */}
          <div style={{ marginTop: 16, padding: "36px 32px", background: card, border: `1px solid ${primaryBorder}`, borderLeft: `3px solid ${primary}`, borderRadius: 16, textAlign: "center" }}>
            <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(22px, 3vw, 32px)", fontWeight: 700, color: fg, marginBottom: 10 }}>
              Ready to deploy the full GP stack?
            </div>
            <p style={{ fontSize: 15, color: "rgba(255,255,255,0.65)", marginBottom: 22, lineHeight: 1.55, maxWidth: 600, margin: "0 auto 22px" }}>
              Every GP platform and technology product can be combined. Guardian QS ships SpiderClaw, VeriGate, and Nucleus Codec together. The White Label Program deploys everything under your brand name — no GP logo visible to your clients.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
              <a href="/guardian-qs/partners/whitelabel-program" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "11px 24px", borderRadius: 10, background: primary, color: "#080b0d", fontWeight: 700, fontSize: 14, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.06em", textDecoration: "none" }}>
                White Label Program →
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
