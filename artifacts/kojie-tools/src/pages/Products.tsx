import SiteMeta from "@/components/SiteMeta";

// ── Product catalogue — add new products here ──────────────────────────────
// status: "live" | "beta" | "coming-soon"
// linkType: "internal" | "external"
export const GP_PRODUCTS = [
  {
    id: "kojie-tools",
    name: "Kojie Tools",
    subtitle: "Engineering Calculators",
    tag: "Open Platform",
    desc: "267+ free engineering calculators across 22 disciplines — Nuclear D&D, Cybersecurity, Automation, Civil, Structural, Biomed and more. Every answer math-gated by 4-model consensus and sha256-receipted.",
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
    subtitle: "Quantum-Stack Compliance",
    tag: "Nuclear D&D · PCM^RTOS",
    desc: "MARSSIM-native survey management, AI vision consensus, FSS reports, RTOS governance, PCM receipt chains, and quantum-safe cybersecurity compliance scoring. The full regulatory stack in one platform.",
    accent: "#00c8a0",
    accentDim: "rgba(0,200,160,0.10)",
    accentBorder: "rgba(0,200,160,0.25)",
    icon: "◆",
    status: "live" as const,
    stats: [{ label: "PCM Inventions", value: "1245+" }, { label: "Reg Families", value: "40+" }, { label: "CMMC", value: "L1–L3" }],
    href: "/guardian-qs/",
    linkType: "internal" as const,
    badge: "ENTERPRISE",
  },
  {
    id: "guardian-crm",
    name: "Guardian CRM",
    subtitle: "Provable Business Development",
    tag: "CRM · Ω Scoring · CMMC Binding",
    desc: "The world's first cryptographically-audited CRM. Every contact, deal, and activity is sha256-chained and GOV^RND co-signed. Ω scores bind CMMC posture to opportunity probability — so your pipeline is provably clean.",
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
    id: "atombeam-grid",
    name: "PCM^RTOS Grid",
    subtitle: "Codec Sovereignty Platform",
    tag: "AtomBeam · NeurPac · RTOS",
    desc: "Guardian Posse × AtomBeam collaboration. NeurPac neuromorphic compression, PCM receipt-chained RTOS governance, and the Nucleus codec pipeline. Hardware-rooted AI governance for satellite, defense, and embedded systems.",
    accent: "#38bdf8",
    accentDim: "rgba(56,189,248,0.10)",
    accentBorder: "rgba(56,189,248,0.25)",
    icon: "∆",
    status: "live" as const,
    stats: [{ label: "Compression", value: "NeurPac" }, { label: "RTOS", value: "PCM-Bound" }, { label: "Patents", value: "Minted" }],
    href: "/atombeam-grid/",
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

type Product = (typeof GP_PRODUCTS)[number];

const STATUS_COLORS: Record<string, string> = {
  live: "#00c8a0",
  beta: "#f59e0b",
  "coming-soon": "#6b7280",
};

export default function Products() {
  const bg = "#080b0d";
  const card = "#0f1316";
  const cardDeep = "#0a0d10";
  const border = "rgba(255,255,255,0.07)";
  const fg = "#eef2f6";
  const primary = "#00c8a0";
  const primaryDim = "rgba(0,200,160,0.10)";
  const primaryBorder = "rgba(0,200,160,0.25)";
  const gold = "#d4a843";
  const muted = "rgba(255,255,255,0.55)";

  const handleClick = (p: Product) => {
    if (p.linkType === "external") {
      window.open(p.href, "_blank", "noreferrer");
    } else {
      window.location.href = p.href;
    }
  };

  return (
    <>
      <SiteMeta
        title="Guardian Posse Products — Verified AI, Compliance & Engineering Platforms"
        description="Every Guardian Posse product ships the same cryptographically-audited AI engine. Kojie Tools, Guardian QS, Guardian CRM, Talent Scout, Verified Legal AI, PCM^RTOS Grid, and OTComply."
        keywords="Guardian Posse products, Kojie Tools, Guardian QS, Guardian CRM, Talent Scout, Verified Legal AI, AtomBeam, PCM RTOS, OTComply, engineering calculators"
        path="/products"
      />

      <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative", overflow: "hidden" }}>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

        {/* Accent bar */}
        <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />

        {/* Background glows */}
        <div style={{ position: "absolute", top: 60, right: -120, width: 700, height: 500, background: "radial-gradient(ellipse, rgba(212,168,67,0.06) 0%, transparent 65%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", top: 400, left: -160, width: 600, height: 420, background: "radial-gradient(ellipse, rgba(0,200,160,0.05) 0%, transparent 65%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", bottom: 200, right: 0, width: 500, height: 400, background: "radial-gradient(ellipse, rgba(167,139,250,0.04) 0%, transparent 65%)", pointerEvents: "none" }} />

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
              ◆ PRODUCT CATALOGUE · {GP_PRODUCTS.length} PLATFORMS
            </div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(38px, 6vw, 64px)", fontWeight: 700, lineHeight: 1.0, margin: "0 auto 18px", letterSpacing: "-0.015em", maxWidth: 860 }}>
              One engine.<br />
              <span style={{ color: gold }}>Seven products.</span>
            </h1>
            <p style={{ fontSize: 17, color: "rgba(255,255,255,0.75)", lineHeight: 1.6, margin: "0 auto", maxWidth: 680 }}>
              Every platform below runs the same cryptographically-audited AI core — math-gated by 4-model consensus, sha256-chained, and audit-ready by construction. Pick the product for your discipline.
            </p>
          </div>

          {/* Engine badge row */}
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginBottom: 52 }}>
            {[
              { label: "4-Model Consensus", icon: "△" },
              { label: "SHA-256 Receipt Chain", icon: "◆" },
              { label: "Math-Gated Output", icon: "Σ" },
              { label: "GOV^RND Co-Sig", icon: "◈" },
              { label: "GP Patent Stack", icon: "⊛" },
            ].map(b => (
              <div key={b.label} style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 14px", borderRadius: 8, background: card, border: `1px solid ${border}`, fontSize: 12, fontFamily: "'JetBrains Mono', monospace", color: "rgba(255,255,255,0.60)", letterSpacing: "0.06em" }}>
                <span style={{ color: primary }}>{b.icon}</span>
                {b.label}
              </div>
            ))}
          </div>

          {/* Products grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 360px), 1fr))", gap: 18 }}>
            {GP_PRODUCTS.map((p) => (
              <ProductCard key={p.id} product={p} onClick={() => handleClick(p)} card={card} cardDeep={cardDeep} border={border} fg={fg} muted={muted} />
            ))}
          </div>

          {/* CTA footer */}
          <div style={{ marginTop: 64, padding: "36px 32px", background: card, border: `1px solid ${primaryBorder}`, borderLeft: `3px solid ${primary}`, borderRadius: 16, textAlign: "center" }}>
            <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(22px, 3vw, 32px)", fontWeight: 700, color: fg, marginBottom: 10 }}>
              Not sure which platform fits?
            </div>
            <p style={{ fontSize: 15, color: "rgba(255,255,255,0.65)", marginBottom: 22, lineHeight: 1.55, maxWidth: 560, margin: "0 auto 22px" }}>
              Every GP product can be combined. Kojie Tools calculators feed Guardian QS compliance posture. Guardian CRM binds CMMC scoring to your pipeline. Talent Scout surfaces the team to staff it all.
            </p>
            <a href="https://kojie.works" target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "11px 24px", borderRadius: 10, background: primary, color: "#080b0d", fontWeight: 700, fontSize: 14, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.06em", textDecoration: "none" }}>
              Get the Full Platform → kojie.works
            </a>
          </div>

        </div>
      </div>
    </>
  );
}

function ProductCard({
  product: p,
  onClick,
  card,
  cardDeep,
  border,
  fg,
  muted,
}: {
  product: Product;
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
        (e.currentTarget as HTMLButtonElement).style.boxShadow = `0 8px 32px ${p.accentDim}`;
        (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-2px)";
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLButtonElement).style.borderColor = border;
        (e.currentTarget as HTMLButtonElement).style.boxShadow = "none";
        (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)";
      }}
    >
      {/* Badge */}
      <div style={{ position: "absolute", top: 14, right: 14, padding: "2px 8px", borderRadius: 4, background: `${p.accentDim}`, border: `1px solid ${p.accentBorder}`, fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: p.accent, fontWeight: 700, letterSpacing: "0.14em" }}>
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
          <div key={s.label} style={{ padding: "5px 10px", borderRadius: 7, background: cardDeep, border: `1px solid rgba(255,255,255,0.06)`, textAlign: "center" }}>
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
