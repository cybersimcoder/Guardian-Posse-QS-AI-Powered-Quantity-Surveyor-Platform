import { Fragment } from "react";

export default function FourModelsOneTruth() {
  const bg = "#080b0d";
  const card = "#0f1316";
  const cardDeep = "#0a0d10";
  const border = "rgba(255,255,255,0.07)";
  const borderHi = "rgba(255,255,255,0.16)";
  const muted = "rgba(255,255,255,0.42)";
  const mutedHi = "rgba(255,255,255,0.62)";
  const fg = "#eef2f6";
  const primary = "#00c8a0";
  const primaryDim = "rgba(0,200,160,0.10)";
  const primaryBorder = "rgba(0,200,160,0.25)";
  const gold = "#d4a843";

  const models = [
    { name: "GPT-4o",      vendor: "OpenAI",    answer: 4988, cite: "NUREG-1757 §4.4.1",  color: "#10a37f" },
    { name: "Claude 3.7",  vendor: "Anthropic", answer: 5012, cite: "10 CFR 20.1402",     color: "#cc785c" },
    { name: "Gemini 2.5",  vendor: "Google",    answer: 4995, cite: "NUREG-1575 §6.7.1",  color: "#4285f4" },
    { name: "Grok-2",      vendor: "xAI",       answer: 5005, cite: "10 CFR 20.1402",     color: "#e8e8e8" },
  ];

  return (
    <div style={{ width: "100%", minHeight: "100vh", background: bg, fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative", overflow: "hidden" }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

      {/* Top accent bar */}
      <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />

      {/* Ambient glow */}
      <div style={{ position: "absolute", top: 80, left: "50%", transform: "translateX(-50%)", width: 900, height: 500, background: "radial-gradient(ellipse, rgba(0,200,160,0.08) 0%, transparent 65%)", pointerEvents: "none" }} />

      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "44px 36px 56px", position: "relative" }}>

        {/* Brand lockup */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 36 }}>
          <div style={{ width: 36, height: 36, borderRadius: 8, background: primaryDim, border: `1px solid ${primaryBorder}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, fontSize: 16 }}>⚛</div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: fg, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.08em" }}>VERIFIED AI SYSTEMS</div>
            <div style={{ fontSize: 9, color: gold, fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace", marginTop: 2 }}>by Guardian Posse, LLC · Russellville, AR 72802</div>
          </div>
        </div>

        {/* Hero */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 14px", borderRadius: 999, background: primaryDim, border: `1px solid ${primaryBorder}`, fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: primary, letterSpacing: "0.14em", marginBottom: 22, fontWeight: 700 }}>
            ◆ THE THESIS · v1.0
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(48px, 7vw, 78px)", fontWeight: 700, lineHeight: 0.98, margin: "0 0 18px", letterSpacing: "-0.015em" }}>
            Four Models.<br />
            <span style={{ color: primary }}>One Truth.</span>
          </h1>
          <p style={{ fontSize: 17, color: mutedHi, lineHeight: 1.55, margin: 0, maxWidth: 720, fontWeight: 400 }}>
            We run every regulated calculation through four frontier models — independently — then verify their consensus mathematically.
            You get the answer they <em style={{ color: fg, fontStyle: "italic", fontFamily: "'Cormorant Garamond', serif", fontSize: 18 }}>all</em> agree on. Signed. Receipts attached. No hallucinations.
          </p>
        </div>

        {/* Convergence visual */}
        <div style={{ marginTop: 40, marginBottom: 32, padding: "32px 28px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 18, position: "relative" }}>

          {/* 4 model cards in a row converging into consensus */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 22 }}>
            {models.map(m => (
              <div key={m.name} style={{ padding: "14px 12px", background: card, border: `1px solid ${border}`, borderRadius: 12, position: "relative" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", background: m.color }} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: fg, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.04em" }}>{m.name}</span>
                </div>
                <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 10 }}>{m.vendor}</div>
                <div style={{ fontSize: 22, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: primary, lineHeight: 1, marginBottom: 4 }}>{m.answer.toLocaleString()}</div>
                <div style={{ fontSize: 9, color: mutedHi, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.35 }}>{m.cite}</div>
              </div>
            ))}
          </div>

          {/* Converging arrows row */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 14 }}>
            {models.map((m, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "center", color: muted, fontSize: 18, fontFamily: "'JetBrains Mono', monospace" }}>↓</div>
            ))}
          </div>

          {/* Consensus block */}
          <div style={{ padding: "22px 24px", background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
            <div>
              <div style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", fontWeight: 700, marginBottom: 6 }}>Verified Consensus</div>
              <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 36, fontWeight: 700, color: fg, lineHeight: 1 }}>
                5,000 <span style={{ color: muted, fontSize: 22 }}>± 10.6 dpm/100cm²</span>
              </div>
              <div style={{ fontSize: 10, color: mutedHi, fontFamily: "'JetBrains Mono', monospace", marginTop: 8, letterSpacing: "0.04em" }}>
                CV = 0.212% · κ = 1.00 · quorum 4/4 · all citations ⊆ EC-DCGL-C14
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 4 }}>sha256</div>
              <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: gold, letterSpacing: "0.02em" }}>7a2d…44b1</div>
              <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", marginTop: 4 }}>parent: b1c8…e09f</div>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 8, padding: "4px 10px", borderRadius: 999, background: "rgba(0,200,160,0.18)", border: `1px solid ${primary}` }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: primary }} />
                <span style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.1em" }}>VERIFIED</span>
              </div>
            </div>
          </div>
        </div>

        {/* Three-product strip */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
          <div style={{ height: 1, flex: 1, background: border }} />
          <p style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.22em", margin: 0 }}>The same engine · three audiences</p>
          <div style={{ height: 1, flex: 1, background: border }} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 28 }}>
          {[
            { name: "GUARDIAN QS",   tag: "Nuclear D&D", desc: "MARSSIM survey management, 4-agent vision consensus, NRC-ready FSS reports.", cta: "Try the platform →", color: primary },
            { name: "KOJIE TOOLS",   tag: "Open Calculators", desc: "189+ free engineering calculators across 22 disciplines, peer-reviewed by 4 agents.", cta: "Browse 189+ tools →", color: gold },
            { name: "AUTOSPEC",      tag: "Industrial Automation", desc: "Brand-agnostic VFD/IEEE-519/process safety calculators with verified AI engineering review.", cta: "Open AutoSpec →", color: "#f97316" },
          ].map(p => (
            <div key={p.name} style={{ padding: "18px 18px", background: card, border: `1px solid ${border}`, borderRadius: 12, display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 168 }}>
              <div>
                <div style={{ fontSize: 9, color: p.color, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", fontWeight: 700, marginBottom: 4 }}>{p.tag}</div>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg, marginBottom: 8, letterSpacing: "0.01em" }}>{p.name}</div>
                <p style={{ fontSize: 12, color: mutedHi, lineHeight: 1.55, margin: 0 }}>{p.desc}</p>
              </div>
              <div style={{ marginTop: 14, fontSize: 11, color: p.color, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.04em" }}>{p.cta}</div>
            </div>
          ))}
        </div>

        {/* Stat strip */}
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 16, padding: "18px 22px", background: card, border: `1px solid ${border}`, borderRadius: 12, marginBottom: 22 }}>
          {[
            { v: "4", label: "Frontier models" },
            { v: "4", label: "Regulatory citations" },
            { v: "1", label: "Verified verdict" },
            { v: "sha256", label: "Crypto-signed audit chain" },
            { v: "0", label: "Silent fallbacks" },
          ].map((s, i, arr) => (
            <Fragment key={s.label}>
              <div style={{ textAlign: "center", flex: 1, minWidth: 110 }}>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 700, color: primary, lineHeight: 1, marginBottom: 4 }}>{s.v}</div>
                <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.1em", textTransform: "uppercase" }}>{s.label}</div>
              </div>
              {i < arr.length - 1 && <div style={{ width: 1, background: border }} />}
            </Fragment>
          ))}
        </div>

        {/* Footer authority line */}
        <div style={{ paddingTop: 20, borderTop: `1px solid ${border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <p style={{ fontSize: 10, color: "rgba(255,255,255,0.32)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.06em" }}>
            VERIFIED AI SYSTEMS · Powered by Guardian Posse · Russellville, AR 72802
          </p>
          <p style={{ fontSize: 10, color: borderHi, fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.04em" }}>
            10 CFR 20.1402 · NUREG-1757 · NUREG-1575 · NQA-1 Req.3
          </p>
        </div>
      </div>
    </div>
  );
}
