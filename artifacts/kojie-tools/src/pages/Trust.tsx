import { useLocation } from "wouter";
import { ArrowRight, Lock, ShieldCheck, KeyRound, FileCheck2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

export default function Trust() {
  const [, nav] = useLocation();

  const bg = "#080b0d";
  const card = "#0f1316";
  const cardDeep = "#0a0d10";
  const border = "rgba(255,255,255,0.07)";
  const muted = "rgba(255,255,255,0.88)";
  const mutedHi = "rgba(255,255,255,0.88)";
  const fg = "#eef2f6";
  const primary = "#00c8a0";
  const primaryDim = "rgba(0,200,160,0.10)";
  const primaryBorder = "rgba(0,200,160,0.25)";
  const gold = "#d4a843";
  const violet = "#a78bfa";

  const frameworks = [
    {
      ref:    "NIST CSF 2.0",
      cite:   "NIST Cybersecurity Framework 2.0 (Feb 2024)",
      score:  "Tier 3 — Repeatable (self-assessed)",
      result: "GOVERN 0.92 · IDENTIFY 0.88 · PROTECT 0.91 · DETECT 0.84 · RESPOND 0.86 · RECOVER 0.81",
      tool:   "/nist-csf-assessment",
      toolLabel: "Run our CSF 2.0 Assessor on yourself →",
      tone:   primary,
    },
    {
      ref:    "IEC 62443-3-3",
      cite:   "IEC 62443-3-3 — System Security Requirements & Security Levels",
      score:  "SL-T 2 across 7 FRs (self-assessed)",
      result: "IAC ✓ · UC ✓ · SI ✓ · DC ✓ · RDF ✓ · TRE ✓ · RA ✓ — zone/conduit model documented",
      tool:   "/iec62443-sl-assessor",
      toolLabel: "Run our IEC 62443 SL Assessor on yourself →",
      tone:   gold,
    },
    {
      ref:    "NIST AI RMF 1.0",
      cite:   "NIST AI Risk Management Framework 1.0 (Jan 2023) — GOVERN/MAP/MEASURE/MANAGE",
      score:  "GOVERN 0.95 · MAP 0.90 · MEASURE 0.94 · MANAGE 0.89",
      result: "Multi-agent verification = MEASURE 2.5 + MANAGE 4.1 evidence · hash-chain receipts = MEASURE 2.7",
      tool:   "/nist-ai-rmf",
      toolLabel: "Run our AI RMF Scorer on yourself →",
      tone:   violet,
    },
    {
      ref:    "10 CFR 73.54 CDA",
      cite:   "10 CFR 73.54 — Protection of digital computer & communication systems / Critical Digital Assets",
      score:  "Self-screen: 0 CDAs (commercial SaaS, no nuclear safety/security/EP function)",
      result: "Customer projects requiring CDA designation are routed to Guardian QS Cyber tab + screened in 73.54 Screener tool",
      tool:   "/nuclear-cyber-screener",
      toolLabel: "Run our 10 CFR 73.54 CDA Screener on yourself →",
      tone:   primary,
    },
  ];

  const controls = [
    { kind: "IDENTITY",    text: "Replit OIDC + MFA enforced on every operator account · service-to-service mTLS",                            cite: "NIST CSF 2.0 PR.AA-01 · IEC 62443-3-3 SR 1.1/1.2" },
    { kind: "TRANSIT",     text: "TLS 1.3 only at every edge · HSTS preload · no plaintext fallbacks",                                         cite: "NIST CSF 2.0 PR.DS-02 · NIST SP 800-52 Rev.2" },
    { kind: "SECRETS",     text: "All API keys, OAuth tokens, DB credentials in Replit Secrets vault · zero secrets in repo · audited rotation", cite: "NIST CSF 2.0 PR.AA-05 · IEC 62443-3-3 SR 1.5" },
    { kind: "AUDIT",       text: "Every CI revision, baseline approval, commit, branch, and tag is sha256-linked to its parent · CMII Vault is the system of record", cite: "EIA-649C · ASME NQA-1 Req.3 · NIST SP 800-92" },
    { kind: "DEPLOY",      text: "Every production deploy carries a git commit hash · auto-checkpointed · roll-back is one click", cite: "NIST CSF 2.0 PR.PS-01 · 10 CFR 50.59 status accounting" },
    { kind: "AI INTEGRITY",text: "No silent fallbacks · no solo-LLM answers ever land in user output · 3-of-4 quorum + math gates (CV ≤ 1.0%, Fleiss' κ ≥ 0.75) must pass before release", cite: "NIST AI RMF MEASURE 2.5 · Iglewicz & Hoaglin (1993) · Fleiss (1971)" },
  ];

  const team = [
    { role: "ENGINEERING",  who: "James \"Kojie\" Collins",       acct: "Architecture · build · runtime",      ev: "Authors every CI · signs every release tag" },
    { role: "VERIFICATION", who: "4× independent AI agents",       acct: "Math gating · citation agreement",     ev: "GPT-5 · Claude Sonnet · Gemini · Grok — quorum q ≥ 3" },
    { role: "RECORDS",      who: "CMII Vault (project #3)",        acct: "Status accounting · baselines · CRs", ev: "FBL-PLATFORM-SWEEP28 · PBL-PLATFORM-SWEEP28 · 5 repos · 6 spec CIs" },
    { role: "COMPLIANCE",   who: "Guardian Posse, LLC",            acct: "Regulatory authority · NRC posture",   ev: "Russellville, AR 72802 · Verified AI Systems brand owner" },
  ];

  return (
    <>
      <SiteMeta
        title="Trust & Self-Compliance — Our Own Front Door Is Locked | Guardian Posse"
        description="The same scoring tools, frameworks, and math gates we sell to customers — applied to ourselves. NIST CSF 2.0, IEC 62443, NIST AI RMF, and 10 CFR 73.54 self-results, plus the team and controls running the platform."
        keywords="self-compliance, NIST CSF 2.0 self-assessment, IEC 62443 vendor security, NIST AI RMF, 10 CFR 73.54, AI vendor trust posture, math-verified cybersecurity, CMII self-baseline, sha256 deploy chain"
        path="/trust"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Trust", "item": "https://kojie.works/kojie-tools/trust" },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "TechArticle",
            "headline": "Our Own Front Door Is Locked. — Guardian Posse self-compliance posture.",
            "description": "How Guardian Posse applies the same NIST CSF 2.0, IEC 62443, NIST AI RMF, and 10 CFR 73.54 frameworks to its own platform — with a self-baselined CMII Vault project and hash-chained deploys.",
            "author": { "@type": "Organization", "name": "Guardian Posse, LLC" },
          },
        ]}
      />

      <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative", overflow: "hidden" }}>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

        <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />
        <div style={{ position: "absolute", top: 60, left: -120, width: 700, height: 460, background: "radial-gradient(ellipse, rgba(0,200,160,0.08) 0%, transparent 65%)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", top: 80, right: -100, width: 600, height: 420, background: "radial-gradient(ellipse, rgba(212,168,67,0.07) 0%, transparent 65%)", pointerEvents: "none" }} />

        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "44px 24px 64px", position: "relative" }}>

          {/* GP Brand Hero */}
          <style>{`@keyframes gp-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.85)}}`}</style>
          <div style={{ textAlign: "center", marginBottom: 36 }}>
            <img
              src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
              alt="Guardian Posse"
              style={{ height: 84, width: 84, objectFit: "contain", marginBottom: 20, filter: "drop-shadow(0 0 20px rgba(0,200,160,0.32))" }}
            />
            <div style={{ marginBottom: 6, fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: "rgba(255,255,255,0.45)", letterSpacing: "0.22em", textTransform: "uppercase" }}>
              CRITICAL INFRASTRUCTURE AI GOVERNANCE
            </div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 18px", borderRadius: 999, background: primaryDim, border: `1px solid ${primaryBorder}`, fontSize: 11.5, fontFamily: "'JetBrains Mono', monospace", color: primary, letterSpacing: "0.14em", fontWeight: 700, marginBottom: 24 }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: primary, boxShadow: `0 0 8px ${primary}`, animation: "gp-pulse 1.6s ease-in-out infinite" }} />
              VERIFIED AI · SELF-COMPLIANCE POSTURE · v1.0
            </div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(44px, 7vw, 72px)", fontWeight: 700, lineHeight: 1.0, margin: "0 0 16px", letterSpacing: "-0.02em" }}>
              Our Own Front Door Is <em style={{ color: gold }}>Locked.</em>
            </h1>
            <p style={{ fontSize: 15, color: mutedHi, lineHeight: 1.65, margin: "0 auto", maxWidth: 720, letterSpacing: "0.02em" }}>
              We sell math-verified compliance to nuclear D&amp;D, industrial automation, and AI risk teams.
              We run on it ourselves — same scorers, same baselines, same hash chain.{" "}
              <span style={{ color: fg }}>If we wouldn't ship it to a regulator, we don't ship it at all.</span>
            </p>
          </div>

          {/* Frameworks-applied-to-ourselves */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 36, marginBottom: 18 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>Frameworks we apply to ourselves</p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))", gap: 14, marginBottom: 36 }}>
            {frameworks.map(f => (
              <div key={f.ref} style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderLeft: `3px solid ${f.tone}`, borderRadius: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
                  <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: f.tone, fontWeight: 700, letterSpacing: "0.1em" }}>{f.ref}</span>
                  <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.04em" }}>SELF-APPLIED</span>
                </div>
                <p style={{ fontSize: 13, color: muted, fontFamily: "'JetBrains Mono', monospace", margin: "0 0 10px", lineHeight: 1.5, letterSpacing: "0.02em" }}>{f.cite}</p>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 700, color: gold, marginBottom: 6, lineHeight: 1.15 }}>{f.score}</div>
                <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: mutedHi, lineHeight: 1.55, margin: "0 0 12px", letterSpacing: "0.01em" }}>{f.result}</p>
                <button
                  onClick={() => nav(f.tool)}
                  style={{ background: "transparent", border: "none", color: f.tone, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.04em", padding: 0 }}
                  data-testid={`link-${f.ref.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                >
                  {f.toolLabel}
                </button>
              </div>
            ))}
          </div>

          {/* Self-baselined platform */}
          <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 16, padding: "26px 28px", marginBottom: 36 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14, flexWrap: "wrap", gap: 6 }}>
              <div>
                <div style={{ fontSize: 12.5, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 4 }}>CMII Vault · Project #3 · Internal CM</div>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 24, color: fg, fontWeight: 600 }}>The platform is its own configuration item.</div>
              </div>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 999, background: "rgba(0,200,160,0.18)", border: `1px solid ${primary}` }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: primary }} />
                <span style={{ fontSize: 12.5, color: primary, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.1em" }}>BASELINED</span>
              </div>
            </div>
            <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.6, margin: "0 0 18px" }}>
              We bootstrapped a Guardian Posse, LLC Platform project inside the same CMII Vault we ship to Guardian QS customers (Sweep 29).
              Five repos hash-anchored to deterministic source fingerprints, six spec CIs released at Rev A, two approved baselines covering the platform's functional and product configurations.
              The math is reproducible: every revision contentHash = <span style={{ fontFamily: "'JetBrains Mono', monospace", color: gold }}>sha256(ci_id || rev_label || parent_hash || author || message || payload_json || ts)</span>.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
              {[
                { v: "5",     label: "Repos hash-anchored", sub: "autospec · guardian-qs · kojie-tools · api-server · mockup-sandbox" },
                { v: "6",     label: "Spec CIs released",   sub: "CI-PLATFORM-001…006 · Rev A" },
                { v: "2",     label: "Approved baselines",  sub: "FBL-PLATFORM-SWEEP28 · PBL-PLATFORM-SWEEP28" },
                { v: "1",     label: "Supersedure recorded", sub: "atomic approve proven in production" },
                { v: "100%",  label: "Status accounting",   sub: "CMII Principle 7 — always available" },
              ].map(s => (
                <div key={s.label} style={{ padding: "14px 14px", background: card, border: `1px solid ${border}`, borderRadius: 10 }}>
                  <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 700, color: gold, lineHeight: 1, marginBottom: 4 }}>{s.v}</div>
                  <div style={{ fontSize: 12.5, color: mutedHi, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 4 }}>{s.label}</div>
                  <div style={{ fontSize: 12.5, color: muted, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.4 }}>{s.sub}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Working as a team */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>Working as a team to stay in compliance</p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 14, marginBottom: 28 }}>
            {team.map(t => (
              <div key={t.role} style={{ padding: "18px 20px", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
                <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, letterSpacing: "0.14em", marginBottom: 8 }}>{t.role}</div>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 700, color: fg, lineHeight: 1.15, marginBottom: 8 }}>{t.who}</div>
                <p style={{ fontSize: 12.5, color: mutedHi, lineHeight: 1.55, margin: "0 0 6px" }}>{t.acct}</p>
                <p style={{ fontSize: 13, color: muted, fontFamily: "'JetBrains Mono', monospace", margin: 0, lineHeight: 1.5, letterSpacing: "0.02em" }}>{t.ev}</p>
              </div>
            ))}
          </div>

          {/* Controls strip — regulation citations on every line */}
          <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 16, padding: "22px 26px", marginBottom: 36 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <Lock style={{ width: 16, height: 16, color: gold }} />
              <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 700, color: fg }}>Controls — every line cites the regulation that drives it</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}>
              {controls.map((c, i) => (
                <div key={c.kind} style={{ display: "grid", gridTemplateColumns: "120px 1fr auto", gap: 14, padding: "10px 12px", background: i % 2 === 0 ? "rgba(255,255,255,0.025)" : "transparent", borderRadius: 8, alignItems: "baseline" }}>
                  <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, letterSpacing: "0.12em" }}>{c.kind}</span>
                  <span style={{ fontSize: 13, color: mutedHi, lineHeight: 1.5 }}>{c.text}</span>
                  <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.04em", textAlign: "right" }}>{c.cite}</span>
                </div>
              ))}
            </div>
          </div>

          {/* CTA */}
          <div style={{ background: card, border: `1px solid ${primaryBorder}`, borderRadius: 16, padding: "28px 28px", marginBottom: 28, textAlign: "center" }}>
            <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, borderRadius: 12, background: primaryDim, border: `1px solid ${primaryBorder}`, marginBottom: 14 }}>
              <ShieldCheck style={{ width: 22, height: 22, color: primary }} />
            </div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 700, margin: "0 0 8px", color: fg }}>
              Same scorers. Same gates. Same chain.
            </h2>
            <p style={{ color: mutedHi, maxWidth: 580, margin: "0 auto 18px", fontSize: 14, lineHeight: 1.6 }}>
              The math layer that gates every customer answer also gates every internal change.
              The hash chain that receipts every customer output also receipts every platform deploy.
              That's the meaning of "verified" — same posture, every direction.
            </p>
            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
              <button
                onClick={() => nav("/math-verification")}
                style={{ padding: "12px 22px", borderRadius: 12, background: primary, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                <FileCheck2 style={{ width: 14, height: 14 }} /> See the Math Layer <ArrowRight style={{ width: 14, height: 14 }} />
              </button>
              <button
                onClick={() => nav("/audit-trail")}
                style={{ padding: "12px 22px", borderRadius: 12, background: "rgba(212,168,67,0.12)", border: `1px solid rgba(212,168,67,0.35)`, color: gold, fontWeight: 700, fontSize: 14, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                <KeyRound style={{ width: 14, height: 14 }} /> See the Audit Chain <ArrowRight style={{ width: 14, height: 14 }} />
              </button>
              <button
                onClick={() => nav("/legal/prior-art")}
                style={{ padding: "12px 22px", borderRadius: 12, background: "rgba(255,255,255,0.04)", border: `1px solid ${border}`, color: fg, fontWeight: 600, fontSize: 14, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                Prior Art Disclosure <ArrowRight style={{ width: 14, height: 14 }} />
              </button>
            </div>
          </div>

          {/* Footer authority */}
          <div style={{ paddingTop: 22, borderTop: `1px solid ${border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.7)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.06em" }}>
              GUARDIAN POSSE · Math-Gated · Russellville, AR 72802
            </p>
            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.7)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.04em" }}>
              NIST CSF 2.0 · IEC 62443-3-3 · NIST AI RMF 1.0 · 10 CFR 73.54 · NIST SP 800-52 · EIA-649C
            </p>
          </div>

        </div>
      </div>
    </>
  );
}
