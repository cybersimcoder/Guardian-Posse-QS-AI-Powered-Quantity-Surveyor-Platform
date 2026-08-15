import { ArrowRight, ShieldCheck, Sigma, Link2 } from "lucide-react";

type Product = "kojie" | "autospec" | "guardian-qs";

export function AboutPage({
  activeProduct,
  navInternal,
  platformUrl,
}: {
  activeProduct: Product;
  navInternal?: (path: string) => void;
  platformUrl?: string;
}) {
  const bg = "#080b0d";
  const card = "#0f1316";
  const cardDeep = "#0a0d10";
  const border = "rgba(255,255,255,0.07)";
  const muted = "rgba(255,255,255,0.78)";
  const mutedHi = "rgba(255,255,255,0.78)";
  const fg = "#eef2f6";
  const primary = "#00c8a0";
  const primaryDim = "rgba(0,200,160,0.10)";
  const primaryBorder = "rgba(0,200,160,0.25)";
  const gold = "#d4a843";
  const violet = "#a78bfa";
  const blue = "#60a5fa";
  const orange = "#f97316";

  const products: { id: Product; name: string; tag: string; desc: string; accent: string; url: string }[] = [
    { id: "guardian-qs", name: "GUARDIAN QS",  tag: "Nuclear D&D",           desc: "MARSSIM-native survey management, AI vision consensus, FSS reports.",   accent: primary, url: "https://guardian-posse.com/" },
    { id: "kojie",       name: "KOJIE TOOLS",  tag: "Open Calculators",      desc: "263 free engineering calculators across 22 disciplines.",                accent: gold,    url: "https://kojie.works/kojie-tools/" },
    { id: "autospec",    name: "AUTOSPEC",     tag: "Industrial Automation", desc: "VFD, IEEE-519, NEMA WK², LOPA, IEC 61511, process safety.",              accent: orange,  url: "https://kojie.works/autospec/" },
  ];

  const thesis = [
    { ic: "△", title: "Multi-Agent",   color: violet, desc: "Four independent frontier models (GPT-5, Claude, Gemini, Grok) answer in parallel — no single point of failure, no single training bias." },
    { ic: "Σ", title: "Math-Gated",    color: blue,   desc: "Four statistical gates (CV, Modified Z, Fleiss' κ, quorum) must all pass before any number is published. Failures are surfaced UNVERIFIED, never silent." },
    { ic: "◆", title: "Hash-Chained",  color: gold,   desc: "Every output is the tip of a sha256 receipt chain — query, prompt, agent votes, consensus, signer. Six years from now, the answer can be re-derived." },
  ];

  const goInternal = (path: string) => { if (navInternal) navInternal(path); };

  const ladderRows: { regime: string; posture: string; color: string; clauses: string; note: string }[] = [
    { regime: "Nuclear D&D", posture: "Built", color: primary, clauses: "MARSSIM · NUREG-1575 · 10 CFR 20.1402 / 50.59 · ASME NQA-1", note: "Each regulated number is computed from the cited clause and unit-tested against the standard's own worked examples; the full Merkle-rooted evidence bundle is partially shipped." },
    { regime: "Industrial automation", posture: "Built", color: primary, clauses: "IEEE 519 · IEC 61511 · LOPA · NEMA", note: "Deterministic calculators coded directly from each standard; the agent layer never generates the regulated number." },
    { regime: "Verified legal AI", posture: "Built", color: primary, clauses: "ABA Model Rules · NIST AI RMF · EU AI Act", note: "Every run emits a per-run regulatory evidence bundle mapping the answer to each framework; citations are corpus-bound." },
    { regime: "Embedded / RTOS edge", posture: "Precondition met on host", color: blue, clauses: "DO-178C +330 / 331 · DO-326A / 356A · IEC 61508 / 62304", note: "A portable freestanding core and a re-derivable codec correctness/determinism gate are proven on the build host. On-target build, WCET/footprint, MC/DC coverage, and independent DER assessment are explicit gaps. DO-254 (hardware) is partner-owned." },
    { regime: "Supply-chain cyber maturity", posture: "Scoped · map published", color: gold, clauses: "CMMC 2.0 Level 2 · NIST SP 800-171", note: "The full 110-control mapping is published; internal policy drafts are not yet org-adopted and no independent C3PAO assessment has been performed." },
    { regime: "Formal methods", posture: "Proven · properties only", color: violet, clauses: "Isabelle/HOL — VeriGate trust · LegalVerify compliance", note: "Machine-checked, sorry-free proofs of the stated properties (monotonicity, severity-gating, no-outvote). A proven property is not a fielded-performance guarantee." },
  ];

  return (
    <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative", overflow: "hidden" }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

      <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />
      <div style={{ position: "absolute", top: 80, right: -120, width: 760, height: 480, background: "radial-gradient(ellipse, rgba(212,168,67,0.07) 0%, transparent 65%)", pointerEvents: "none" }} />
      <div style={{ position: "absolute", top: 360, left: -160, width: 600, height: 420, background: "radial-gradient(ellipse, rgba(0,200,160,0.06) 0%, transparent 65%)", pointerEvents: "none" }} />

      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "44px 24px 64px", position: "relative" }}>

        <style>{`@keyframes gp-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.85)}}`}</style>
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <img
            src="/guardian-posse-logo.png"
            alt="Guardian Posse"
            style={{ height: 88, width: 88, objectFit: "contain", marginBottom: 20, filter: "drop-shadow(0 0 22px rgba(0,200,160,0.35))" }}
          />
          <div style={{ marginBottom: 6, fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: "rgba(255,255,255,0.42)", letterSpacing: "0.22em", textTransform: "uppercase" }}>
            Guardian Posse, LLC · Russellville, AR
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 18px", borderRadius: 999, background: primaryDim, border: `1px solid ${primaryBorder}`, fontSize: 11.5, fontFamily: "'JetBrains Mono', monospace", color: primary, letterSpacing: "0.14em", fontWeight: 700, marginBottom: 24 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: primary, boxShadow: `0 0 8px ${primary}`, animation: "gp-pulse 1.6s ease-in-out infinite" }} />
            Who We Are · Est. 2024
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(44px, 7vw, 72px)", fontWeight: 700, lineHeight: 1.0, margin: "0 auto 16px", letterSpacing: "-0.02em", maxWidth: 940 }}>
            We catch hallucinations.<br />
            <em style={{ color: gold }}>Cryptographically.</em>
          </h1>
          <p style={{ fontSize: 17, color: mutedHi, lineHeight: 1.55, margin: "0 auto", maxWidth: 720 }}>
            One verified AI engine. Three products. Every answer math-gated by four independent AI models and stamped with a traceable receipt — so you can defend it in front of a regulator, an inspector, or a client. <span style={{ color: fg }}>Audit-ready by construction.</span>
          </p>
        </div>

        {/* Origin story — who we are and why we built this */}
        <div style={{ marginBottom: 36, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 16 }}>
          <div style={{ padding: "26px 28px", background: card, border: `1px solid ${border}`, borderTop: `2px solid ${primary}`, borderRadius: 16 }}>
            <div style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.20em", textTransform: "uppercase", fontWeight: 700, marginBottom: 12 }}>The Problem We Solve</div>
            <p style={{ fontSize: 14, color: mutedHi, lineHeight: 1.7, margin: 0 }}>
              In nuclear decommissioning, a wrong number means a failed license termination review. In process safety, it means a bypassed interlock. In legal compliance, it means you're on your own in front of a regulator. AI gives confident answers — but confidence isn't proof. We built Guardian Posse because the industries that can least afford a wrong answer were being handed tools that couldn't explain themselves.
            </p>
          </div>
          <div style={{ padding: "26px 28px", background: card, border: `1px solid ${border}`, borderTop: `2px solid ${gold}`, borderRadius: 16 }}>
            <div style={{ fontSize: 9, color: gold, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.20em", textTransform: "uppercase", fontWeight: 700, marginBottom: 12 }}>Who We Are</div>
            <p style={{ fontSize: 14, color: mutedHi, lineHeight: 1.7, margin: 0 }}>
              We're a small team from Russellville, Arkansas — nuclear decommissioning operators, military veterans, cybersecurity architects, and AI engineers. We have 28 filed inventions, active DoD security clearances, and decades of combined experience in the exact environments where getting the answer wrong has consequences. We built this platform for ourselves first, then opened it up.
            </p>
          </div>
        </div>

        <div style={{ marginBottom: 36, padding: "28px 32px", background: card, border: `1px solid ${primaryBorder}`, borderLeft: `3px solid ${primary}`, borderRadius: 16, textAlign: "center" }}>
          <p style={{ fontSize: "clamp(16px, 2.2vw, 20px)", color: fg, lineHeight: 1.55, margin: "0 auto 14px", maxWidth: 680, fontFamily: "'Cormorant Garamond', serif", fontStyle: "italic", fontWeight: 600 }}>
            "Show me an AI answer worth bringing to a regulator. Then we'll talk about productivity."
          </p>
          <div style={{ height: 1, background: border, maxWidth: 200, margin: "0 auto 14px" }} />
          <p style={{ fontSize: 15, color: primary, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.06em", margin: 0 }}>
            Guardian Posse is the Bridge between Ideas and Outcomes.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
          <div style={{ height: 1, flex: 1, background: border }} />
          <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>How we make AI answers defensible</p>
          <div style={{ height: 1, flex: 1, background: border }} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 14, marginBottom: 36 }}>
          {thesis.map(t => (
            <div key={t.title} style={{ padding: "22px 22px", background: card, border: `1px solid ${border}`, borderTop: `2px solid ${t.color}`, borderRadius: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <span style={{ fontFamily: "'JetBrains Mono', monospace", color: t.color, fontWeight: 700, fontSize: 18 }}>{t.ic}</span>
                <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, color: fg, fontWeight: 700 }}>{t.title}</span>
              </div>
              <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.55, margin: 0 }}>{t.desc}</p>
            </div>
          ))}
        </div>

        <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 16, padding: "24px 24px", marginBottom: 36 }}>
          <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 14, textAlign: "center" }}>
            What happens every time you get an answer
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 110px), 1fr))", gap: 8, marginBottom: 14 }}>
            {[
              { m: "GPT-5",  v: "4,988" },
              { m: "Claude",  v: "5,012" },
              { m: "Gemini",  v: "4,995" },
              { m: "Grok",    v: "5,005" },
            ].map(a => (
              <div key={a.m} style={{ padding: "10px 12px", background: card, border: `1px solid ${border}`, borderLeft: `2px solid ${violet}`, borderRadius: 8, textAlign: "center" }}>
                <div style={{ fontSize: 9, color: violet, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.12em", marginBottom: 3, fontWeight: 700 }}>{a.m}</div>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 18, fontWeight: 700, color: fg, lineHeight: 1 }}>{a.v}</div>
              </div>
            ))}
          </div>
          <div style={{ textAlign: "center", color: gold, fontFamily: "'JetBrains Mono', monospace", fontSize: 10, letterSpacing: "0.12em", marginBottom: 12 }}>↓ math gates · CV · κ · q · |M| ↓</div>
          <div style={{ padding: "16px 18px", background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: 10, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div>
              <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 700, color: fg, lineHeight: 1 }}>5,000 <span style={{ color: muted, fontSize: 16 }}>± 10.6</span></div>
              <div style={{ fontSize: 10, color: mutedHi, fontFamily: "'JetBrains Mono', monospace", marginTop: 5, letterSpacing: "0.04em" }}>CV 0.212% · κ 1.00 · q 4/4 · sha256 7a2d…44b1</div>
            </div>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 999, background: "rgba(0,200,160,0.20)", border: `1px solid ${primary}` }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: primary }} />
              <span style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.1em" }}>VERIFIED</span>
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
            <a href="https://kojie.works/kojie-tools/math-verification" target="_blank" rel="noreferrer" style={{ padding: "9px 16px", borderRadius: 10, background: "transparent", color: primary, fontWeight: 700, fontSize: 12, border: `1px solid ${primary}`, cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Sigma style={{ width: 12, height: 12 }} /> Inside the math layer <ArrowRight style={{ width: 12, height: 12 }} />
            </a>
            <a href="https://kojie.works/kojie-tools/audit-trail" target="_blank" rel="noreferrer" style={{ padding: "9px 16px", borderRadius: 10, background: "transparent", color: gold, fontWeight: 700, fontSize: 12, border: `1px solid ${gold}`, cursor: "pointer", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Link2 style={{ width: 12, height: 12 }} /> Inside the audit chain <ArrowRight style={{ width: 12, height: 12 }} />
            </a>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
          <div style={{ height: 1, flex: 1, background: border }} />
          <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>The verification layer that catches the mistakes</p>
          <div style={{ height: 1, flex: 1, background: border }} />
        </div>
        <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 16, padding: "24px 24px", marginBottom: 36 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 12 }}>
            {[
              { ic: "⚡", title: "Edge tier", color: blue, desc: "A fast, deterministic hot-path verdict on every value — sub-millisecond, no model call required to render it." },
              { ic: "△", title: "Deep-check core", color: violet, desc: "A deferred four-agent deep-check independently RE-DERIVES the verdict from the source payload. It fails closed on any mismatch and never trusts a receipt's self-reported result." },
              { ic: "◆", title: "Sealed receipt", color: gold, desc: "The verdict is sealed into a tamper-evident sha256 attestation receipt — query, agent votes, math gates, signer — re-derivable on demand." },
            ].map(s => (
              <div key={s.title} style={{ padding: "16px 18px", background: card, border: `1px solid ${border}`, borderTop: `2px solid ${s.color}`, borderRadius: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", color: s.color, fontWeight: 700, fontSize: 16 }}>{s.ic}</span>
                  <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, color: fg, fontWeight: 700 }}>{s.title}</span>
                </div>
                <p style={{ fontSize: 12.5, color: mutedHi, lineHeight: 1.55, margin: 0 }}>{s.desc}</p>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 14, padding: "12px 14px", background: card, border: `1px solid ${border}`, borderRadius: 10 }}>
            <p style={{ fontSize: 12, color: muted, lineHeight: 1.55, margin: 0 }}>
              <span style={{ color: gold, fontWeight: 700 }}>Cross-platform relay.</span> Verified receipts can be relayed to the Guardian Posse platform (gpcybersecurity.com) for cross-platform audit. The relay transports and ledgers evidence — it does not itself re-derive results — and stays in local-only (dormant) mode, transmitting nothing, until the cross-platform credential is configured.
            </p>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
          <div style={{ height: 1, flex: 1, background: border }} />
          <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>What we've built — one engine powering three products</p>
          <div style={{ height: 1, flex: 1, background: border }} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 14, marginBottom: 36 }}>
          {products.map(p => {
            const isActive = p.id === activeProduct;
            return (
              <a
                key={p.id}
                href={isActive ? undefined : p.url}
                target={isActive ? undefined : "_blank"}
                rel={isActive ? undefined : "noreferrer"}
                style={{
                  display: "block",
                  padding: "20px 22px",
                  background: isActive ? primaryDim : card,
                  border: `1px solid ${isActive ? p.accent : border}`,
                  borderRadius: 14,
                  textDecoration: "none",
                  color: "inherit",
                  cursor: isActive ? "default" : "pointer",
                  position: "relative",
                }}
              >
                {isActive && (
                  <span style={{ position: "absolute", top: 12, right: 12, fontSize: 8, fontFamily: "'JetBrains Mono', monospace", color: p.accent, letterSpacing: "0.18em", fontWeight: 700, padding: "3px 8px", border: `1px solid ${p.accent}`, borderRadius: 999 }}>YOU ARE HERE</span>
                )}
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                  <div style={{ width: 28, height: 28, borderRadius: 7, background: "rgba(0,200,160,0.08)", border: `1px solid ${primaryBorder}`, display: "flex", alignItems: "center", justifyContent: "center", color: p.accent, fontWeight: 700, fontSize: 13, fontFamily: "'JetBrains Mono', monospace" }}>⚛</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: fg, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.06em" }}>{p.name}<span style={{ color: p.accent }}>.</span></div>
                </div>
                <div style={{ fontSize: 8.5, color: gold, fontWeight: 700, letterSpacing: "0.22em", textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace", marginBottom: 8 }}>A Guardian Posse Product</div>
                <div style={{ fontSize: 11, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.04em", marginBottom: 8 }}>{p.tag}</div>
                <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.55, margin: 0 }}>{p.desc}</p>
                {!isActive && (
                  <div style={{ marginTop: 12, fontSize: 11, color: p.accent, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", display: "inline-flex", alignItems: "center", gap: 4 }}>
                    Visit → <ArrowRight style={{ width: 10, height: 10 }} />
                  </div>
                )}
              </a>
            );
          })}
        </div>

        {/* ── Standards we are reaching for ──────────────────────────── */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
          <div style={{ height: 1, flex: 1, background: border }} />
          <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>Where we stand against each standard — no spin</p>
          <div style={{ height: 1, flex: 1, background: border }} />
        </div>
        <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 16, padding: "24px 24px", marginBottom: 22 }}>
          <p style={{ fontSize: 14, color: mutedHi, lineHeight: 1.6, margin: "0 0 18px", maxWidth: 780 }}>
            The verification primitives are standard-agnostic — math gates, constraint shapes, provenance edges, a Merkle-rooted evidence bundle, a hash-chained audit trail, and machine-checked proofs. What changes across the platform's product lines — nuclear D&amp;D, industrial automation, verified legal AI, and the Guardian Posse embedded edge — is how far we have honestly earned each claim. We publish where we stand, not where we'd like to be.
          </p>
          <div style={{ display: "grid", gap: 10 }}>
            {ladderRows.map((r) => (
              <div key={r.regime} style={{ padding: "14px 16px", background: card, border: `1px solid ${border}`, borderLeft: `2px solid ${r.color}`, borderRadius: 10 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 6 }}>
                  <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 19, fontWeight: 700, color: fg }}>{r.regime}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px", borderRadius: 999, background: `${r.color}1f`, border: `1px solid ${r.color}`, fontSize: 9, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.1em", color: r.color, textTransform: "uppercase" }}>{r.posture}</span>
                </div>
                <div style={{ fontSize: 10.5, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.04em", marginBottom: 6 }}>{r.clauses}</div>
                <p style={{ fontSize: 12.5, color: mutedHi, lineHeight: 1.55, margin: 0 }}>{r.note}</p>
              </div>
            ))}
          </div>
          <p style={{ fontSize: 12, color: muted, lineHeight: 1.55, margin: "16px 0 0", fontStyle: "italic" }}>
            These postures may or may not require updates as operational data and independent assessment arrive. "Built" means it runs now; "precondition met on host" means the host-side proof is in hand but on-target execution and third-party certification are not; "proven" applies only to the stated mathematical properties, never to fielded performance.
          </p>
        </div>

        <div style={{ marginBottom: 10 }}>
          <span style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase" }}>Clauses engaged today</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, padding: "14px 18px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, marginBottom: 22 }}>
          {[
            "10 CFR 20.1402",
            "10 CFR 50.59",
            "ASME NQA-1",
            "EIA-649C",
            "MARSSIM",
            "NIST SP 800-92",
            "IEEE 519",
            "IEC 61511",
          ].map(s => (
            <span key={s} style={{ fontSize: 10, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.08em" }}>{s}</span>
          ))}
        </div>

        {(navInternal || platformUrl) && (
          <div style={{ background: card, border: `1px solid ${primaryBorder}`, borderRadius: 16, padding: "26px 28px", marginBottom: 28, textAlign: "center" }}>
            <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, borderRadius: 12, background: primaryDim, border: `1px solid ${primaryBorder}`, marginBottom: 14 }}>
              <ShieldCheck style={{ width: 22, height: 22, color: primary }} />
            </div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 700, margin: "0 0 8px", color: fg }}>
              See it run live.
            </h2>
            <p style={{ color: mutedHi, maxWidth: 580, margin: "0 auto 18px", fontSize: 14, lineHeight: 1.6 }}>
              Every regulated calculation in Kojie, Guardian QS, and AutoSpec runs through the same verified engine. Pick a tool — watch the four-agent verdict resolve and the receipt chain stamp in real time.
            </p>
            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
              {navInternal && activeProduct === "kojie" && (
                <button onClick={() => goInternal("/dcgl-calculator")} style={{ padding: "12px 22px", borderRadius: 12, background: primary, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
                  ⚛ Try the DCGL Calculator <ArrowRight style={{ width: 14, height: 14 }} />
                </button>
              )}
              {navInternal && activeProduct === "autospec" && (
                <button onClick={() => goInternal("/lopa")} style={{ padding: "12px 22px", borderRadius: 12, background: primary, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
                  ⚙ Try a LOPA Workshop <ArrowRight style={{ width: 14, height: 14 }} />
                </button>
              )}
              {navInternal && activeProduct === "guardian-qs" && (
                <button onClick={() => goInternal("/")} style={{ padding: "12px 22px", borderRadius: 12, background: primary, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
                  ⚛ Open the Dashboard <ArrowRight style={{ width: 14, height: 14 }} />
                </button>
              )}
              {platformUrl && (
                <a href={platformUrl} style={{ padding: "12px 22px", borderRadius: 12, background: "rgba(255,255,255,0.04)", border: `1px solid ${border}`, color: fg, fontWeight: 600, fontSize: 14, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 8 }}>
                  Guardian Posse Platform <ArrowRight style={{ width: 14, height: 14 }} />
                </a>
              )}
            </div>
          </div>
        )}

        <div style={{ paddingTop: 22, borderTop: `1px solid ${border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <p style={{ fontSize: 10, color: "rgba(255,255,255,0.7)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.06em" }}>
            VERIFIED AI SYSTEMS · Powered by Guardian Posse · Russellville, AR 72802
          </p>
          <p style={{ fontSize: 10, color: "rgba(255,255,255,0.7)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.04em" }}>
            We catch hallucinations. Cryptographically.
          </p>
        </div>
      </div>
    </div>
  );
}
