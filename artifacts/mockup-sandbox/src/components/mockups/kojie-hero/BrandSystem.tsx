import { Fragment } from "react";

export default function BrandSystem() {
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
  const orange = "#f97316";
  const violet = "#a78bfa";
  const red = "#ef4444";

  const colorTokens = [
    { name: "primary",      var: "--vas-primary",      hex: "#00c8a0", role: "Brand teal · CTAs · verified states · headlines accents" },
    { name: "gold",         var: "--vas-gold",         hex: "#d4a843", role: "Brand gold · authority taglines · audit-trail surfaces · footers" },
    { name: "bg",           var: "--vas-bg",           hex: "#080b0d", role: "App background · dark default · #fafafa for light mode" },
    { name: "card",         var: "--vas-card",         hex: "#0f1316", role: "Surface panels · cards · table rows" },
    { name: "card-deep",    var: "--vas-card-deep",    hex: "#0a0d10", role: "Deeper surface · pre/code blocks · nested cards" },
    { name: "fg",           var: "--vas-fg",           hex: "#eef2f6", role: "Default text · headlines · numerical values" },
    { name: "muted",        var: "--vas-muted",        hex: "rgba(255,255,255,0.42)", role: "Secondary text · labels · captions · dividers" },
    { name: "border",       var: "--vas-border",       hex: "rgba(255,255,255,0.07)", role: "Hairlines · card borders · table dividers" },
    { name: "violet",       var: "--vas-violet",       hex: "#a78bfa", role: "Math layer · agent-vote blocks · secondary signals" },
    { name: "blue",         var: "--vas-blue",         hex: "#60a5fa", role: "Verified-output highlight · math-layer pipeline endpoints · informational chips" },
    { name: "orange",       var: "--vas-orange",       hex: "#f97316", role: "AutoSpec accent · safety/MARSSIM warnings · industrial automation" },
    { name: "red",          var: "--vas-red",          hex: "#ef4444", role: "Failure modes · UNVERIFIED states · destructive actions only" },
  ];

  const products = [
    { name: "GUARDIAN QS",  tag: "Nuclear D&D",          accent: primary,  desc: "MARSSIM survey management" },
    { name: "KOJIE TOOLS",  tag: "Open Calculators",     accent: gold,     desc: "189+ free engineering tools" },
    { name: "AUTOSPEC",     tag: "Industrial Automation", accent: orange,  desc: "VFD · IEEE-519 · process safety" },
  ];

  const sectionTitle = (n: string, t: string) => (
    <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginBottom: 16, marginTop: 36 }}>
      <span style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, letterSpacing: "0.16em" }}>§ {n}</span>
      <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 700, color: fg, margin: 0, letterSpacing: "-0.005em" }}>{t}</h2>
      <div style={{ flex: 1, height: 1, background: border }} />
    </div>
  );

  return (
    <div style={{ width: "100%", minHeight: "100vh", background: bg, fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative" }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

      <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />

      <div style={{ maxWidth: 1320, margin: "0 auto", padding: "48px 40px 64px" }}>

        {/* Title block */}
        <div style={{ marginBottom: 12 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 14px", borderRadius: 999, background: primaryDim, border: `1px solid ${primaryBorder}`, fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: primary, letterSpacing: "0.14em", fontWeight: 700, marginBottom: 18 }}>
            ◆ BRAND SYSTEM · v1.0 · MAY 2026
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(46px, 6.5vw, 72px)", fontWeight: 700, lineHeight: 0.98, margin: "0 0 14px", letterSpacing: "-0.015em" }}>
            Verified AI Systems<br />
            <span style={{ color: muted, fontStyle: "italic", fontSize: "0.7em" }}>brand &amp; design system</span>
          </h1>
          <p style={{ fontSize: 16, color: mutedHi, lineHeight: 1.55, margin: 0, maxWidth: 800 }}>
            One visual language across Guardian QS, Kojie Tools, AutoSpec, and every future product. Every component on this page is the source of truth — copy the tokens, not the screenshots.
          </p>
        </div>

        {/* §01 LOCKUP */}
        {sectionTitle("01", "Master lockup")}
        <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 18 }}>
          <div style={{ padding: "30px 32px", background: card, border: `1px solid ${border}`, borderRadius: 14 }}>
            <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 18 }}>Primary horizontal lockup</div>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: primaryDim, border: `1px solid ${primaryBorder}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, fontSize: 20 }}>⚛</div>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: fg, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.08em" }}>VERIFIED AI SYSTEMS</div>
                <div style={{ fontSize: 10, color: gold, fontWeight: 700, letterSpacing: "0.22em", textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace", marginTop: 3 }}>by Guardian Posse, LLC</div>
              </div>
            </div>
            <div style={{ marginTop: 22, paddingTop: 18, borderTop: `1px dashed ${border}`, fontSize: 11, color: muted, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.7 }}>
              icon: 44×44 · radius 10 · primaryDim fill · primaryBorder<br />
              wordmark: JetBrains Mono 700 · 16px · tracking 0.08em · #eef2f6<br />
              tagline: JetBrains Mono 700 · 10px · uppercase · tracking 0.22em · gold #d4a843
            </div>
          </div>
          <div style={{ padding: "30px 32px", background: card, border: `1px solid ${border}`, borderRadius: 14 }}>
            <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 18 }}>Per-product co-brand</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {products.map(p => (
                <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 10 }}>
                  <div style={{ width: 32, height: 32, borderRadius: 8, background: "rgba(0,200,160,0.08)", border: `1px solid ${primaryBorder}`, display: "flex", alignItems: "center", justifyContent: "center", color: p.accent, fontWeight: 700, fontSize: 14, fontFamily: "'JetBrains Mono', monospace" }}>⚛</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: fg, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.06em" }}>{p.name}<span style={{ color: p.accent }}>.</span></div>
                    <div style={{ fontSize: 8.5, color: gold, fontWeight: 700, letterSpacing: "0.22em", textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace", marginTop: 1 }}>A Verified AI Systems Product</div>
                  </div>
                  <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", textAlign: "right", letterSpacing: "0.06em" }}>{p.tag}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* §02 COLOR TOKENS */}
        {sectionTitle("02", "Color tokens")}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 12 }}>
          {colorTokens.map(c => (
            <div key={c.name} style={{ padding: "14px 16px", background: card, border: `1px solid ${border}`, borderRadius: 12, display: "flex", gap: 14, alignItems: "stretch" }}>
              <div style={{ width: 56, borderRadius: 8, background: c.hex, border: c.name === "bg" ? `1px solid ${borderHi}` : "none", flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: fg, fontFamily: "'JetBrains Mono', monospace" }}>{c.name}</span>
                  <span style={{ fontSize: 10, color: mutedHi, fontFamily: "'JetBrains Mono', monospace" }}>{c.hex}</span>
                </div>
                <div style={{ fontSize: 9, color: gold, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.06em", marginBottom: 6 }}>{c.var}</div>
                <p style={{ fontSize: 10.5, color: muted, lineHeight: 1.45, margin: 0 }}>{c.role}</p>
              </div>
            </div>
          ))}
        </div>

        {/* §03 TYPOGRAPHY */}
        {sectionTitle("03", "Typography scale")}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <div style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            <div style={{ fontSize: 9, color: gold, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 10 }}>Display · Cormorant Garamond</div>
            <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 56, fontWeight: 700, lineHeight: 1, marginBottom: 6 }}>Aa</div>
            <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 700, color: fg, marginBottom: 6 }}>Editorial &amp; authoritative.</div>
            <p style={{ fontSize: 11, color: muted, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.7, margin: 0 }}>weights 400 / 600 / 700<br />h1 clamp(46px,6.5vw,78px) · tracking -0.015em<br />h2 28px · h3 22px · use for: hero, section titles, statistic values</p>
          </div>
          <div style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            <div style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 10 }}>Body · Raleway</div>
            <div style={{ fontFamily: "'Raleway', sans-serif", fontSize: 56, fontWeight: 600, lineHeight: 1, marginBottom: 6 }}>Aa</div>
            <div style={{ fontFamily: "'Raleway', sans-serif", fontSize: 16, fontWeight: 500, color: fg, lineHeight: 1.55, marginBottom: 6 }}>Clean &amp; geometric. Sets the tone for paragraph text and UI.</div>
            <p style={{ fontSize: 11, color: muted, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.7, margin: 0 }}>weights 400 / 500 / 600 / 700<br />body 14–17px · 1.55 line-height<br />use for: paragraphs, buttons, navigation, captions</p>
          </div>
          <div style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            <div style={{ fontSize: 9, color: violet, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 10 }}>Technical · JetBrains Mono</div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 56, fontWeight: 700, lineHeight: 1, marginBottom: 6 }}>Aa</div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 14, fontWeight: 700, color: fg, lineHeight: 1.55, marginBottom: 6 }}>μ ± σ · sha256:7a2d…44b1</div>
            <p style={{ fontSize: 11, color: muted, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.7, margin: 0 }}>weights 400 / 500 / 700<br />kicker 9–11px · uppercase · tracking 0.10–0.22em<br />use for: hashes, equations, citations, taglines, kickers, code</p>
          </div>
        </div>

        {/* §04 BUTTONS */}
        {sectionTitle("04", "Buttons & CTAs")}
        <div style={{ padding: "26px 28px", background: card, border: `1px solid ${border}`, borderRadius: 14, display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center" }}>
          <button style={{ padding: "12px 22px", borderRadius: 12, background: primary, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", fontFamily: "'Raleway', sans-serif" }}>Primary CTA →</button>
          <button style={{ padding: "12px 22px", borderRadius: 12, background: "transparent", color: primary, fontWeight: 700, fontSize: 14, border: `1px solid ${primary}`, cursor: "pointer", fontFamily: "'Raleway', sans-serif" }}>Secondary CTA →</button>
          <button style={{ padding: "12px 22px", borderRadius: 12, background: "rgba(255,255,255,0.04)", color: fg, fontWeight: 600, fontSize: 14, border: `1px solid ${border}`, cursor: "pointer", fontFamily: "'Raleway', sans-serif" }}>Tertiary action</button>
          <button style={{ padding: "12px 22px", borderRadius: 12, background: gold, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", fontFamily: "'Raleway', sans-serif" }}>Authority CTA →</button>
          <button style={{ padding: "10px 16px", borderRadius: 10, background: "rgba(239,68,68,0.10)", color: red, fontWeight: 700, fontSize: 13, border: `1px solid ${red}`, cursor: "pointer", fontFamily: "'Raleway', sans-serif" }}>Destructive</button>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 999, background: "rgba(0,200,160,0.18)", border: `1px solid ${primary}` }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: primary }} />
            <span style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.1em" }}>VERIFIED</span>
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 999, background: "rgba(212,168,67,0.10)", border: "1px solid rgba(212,168,67,0.40)" }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: gold }} />
            <span style={{ fontSize: 9, color: gold, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.1em" }}>SHA256-SIGNED</span>
          </span>
        </div>

        {/* §05 SPACING & RADII */}
        {sectionTitle("05", "Spacing & radii")}
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 14 }}>
          <div style={{ padding: "22px 24px", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 14 }}>Spacing scale (px)</div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 12 }}>
              {[4, 8, 12, 14, 18, 22, 28, 36, 44, 56].map(s => (
                <div key={s} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                  <div style={{ width: 28, height: s, background: primary, opacity: 0.85 }} />
                  <span style={{ fontSize: 10, color: muted, fontFamily: "'JetBrains Mono', monospace" }}>{s}</span>
                </div>
              ))}
            </div>
            <p style={{ fontSize: 11, color: muted, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.7, marginTop: 14, marginBottom: 0 }}>Base unit 4px · prefer 8 / 14 / 22 / 36 for vertical rhythm · pad cards 18–22px sides, 22–28px ends.</p>
          </div>
          <div style={{ padding: "22px 24px", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 14 }}>Radii scale (px)</div>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              {[6, 8, 10, 12, 14, 18, 999].map(r => (
                <div key={r} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                  <div style={{ width: 44, height: 44, background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: r === 999 ? "50%" : r }} />
                  <span style={{ fontSize: 10, color: muted, fontFamily: "'JetBrains Mono', monospace" }}>{r === 999 ? "pill" : r}</span>
                </div>
              ))}
            </div>
            <p style={{ fontSize: 11, color: muted, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.7, marginTop: 14, marginBottom: 0 }}>Buttons 10–12 · cards 12–14 · hero panels 16–18 · badges 999 (pill).</p>
          </div>
        </div>

        {/* §06 PATTERNS */}
        {sectionTitle("06", "Signature patterns")}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          {/* Verdict card */}
          <div style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 10 }}>Verdict card · μ ± σ + verdict pill</div>
            <div style={{ padding: "18px 20px", background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 30, fontWeight: 700, color: fg, lineHeight: 1 }}>5,000 <span style={{ color: muted, fontSize: 18 }}>± 10.6</span></div>
                <div style={{ fontSize: 10, color: mutedHi, fontFamily: "'JetBrains Mono', monospace", marginTop: 6, letterSpacing: "0.04em" }}>CV 0.212% · κ 1.00 · q 4/4</div>
              </div>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 999, background: "rgba(0,200,160,0.18)", border: `1px solid ${primary}` }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: primary }} />
                <span style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.1em" }}>VERIFIED</span>
              </span>
            </div>
          </div>
          {/* Hash receipt block */}
          <div style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 10 }}>Receipt block · hash + parent + signer</div>
            <div style={{ padding: "14px 16px", background: cardDeep, border: `1px solid ${border}`, borderLeft: `3px solid ${gold}`, borderRadius: 10 }}>
              <div style={{ fontSize: 10, color: gold, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.12em", marginBottom: 6 }}>VERIFIED OUTPUT · BLK-7f41a3</div>
              <div style={{ fontSize: 11, color: gold, fontFamily: "'JetBrains Mono', monospace", marginBottom: 2 }}>hash 7a2d…44b1</div>
              <div style={{ fontSize: 11, color: mutedHi, fontFamily: "'JetBrains Mono', monospace", marginBottom: 2 }}>parent b1c8…e09f</div>
              <div style={{ fontSize: 10, color: muted, fontFamily: "'JetBrains Mono', monospace" }}>signer pj-marssim-04 · u-jcollins</div>
            </div>
          </div>
          {/* Kicker */}
          <div style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 14 }}>Kicker pill</div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 14px", borderRadius: 999, background: primaryDim, border: `1px solid ${primaryBorder}`, fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: primary, letterSpacing: "0.14em", fontWeight: 700 }}>
              ◆ THE THESIS · v1.0
            </div>
          </div>
          {/* Section divider */}
          <div style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
            <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 14 }}>Section divider</div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ height: 1, flex: 1, background: border }} />
              <p style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.22em", margin: 0 }}>The four gates · all must pass</p>
              <div style={{ height: 1, flex: 1, background: border }} />
            </div>
          </div>
        </div>

        {/* §07 DO / DON'T */}
        {sectionTitle("07", "Do / Don't")}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <div style={{ padding: "20px 22px", background: card, border: `1px solid ${primaryBorder}`, borderRadius: 12 }}>
            <div style={{ fontSize: 10, color: primary, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 12, fontWeight: 700 }}>DO</div>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", fontSize: 12.5, color: mutedHi, lineHeight: 1.75 }}>
              <li><span style={{ color: primary, fontFamily: "'JetBrains Mono', monospace", marginRight: 8 }}>✓</span> Pair every numerical output with a verdict pill (VERIFIED / UNVERIFIED).</li>
              <li><span style={{ color: primary, fontFamily: "'JetBrains Mono', monospace", marginRight: 8 }}>✓</span> Show the math (μ ± σ, κ, q) — never just the number.</li>
              <li><span style={{ color: primary, fontFamily: "'JetBrains Mono', monospace", marginRight: 8 }}>✓</span> Cite the regulation in JetBrains Mono next to the value.</li>
              <li><span style={{ color: primary, fontFamily: "'JetBrains Mono', monospace", marginRight: 8 }}>✓</span> Use Cormorant only for editorial/display; never for paragraphs.</li>
              <li><span style={{ color: primary, fontFamily: "'JetBrains Mono', monospace", marginRight: 8 }}>✓</span> Lead app footers with "A Verified AI Systems Product" in gold.</li>
            </ul>
          </div>
          <div style={{ padding: "20px 22px", background: card, border: "1px solid rgba(239,68,68,0.30)", borderRadius: 12 }}>
            <div style={{ fontSize: 10, color: red, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 12, fontWeight: 700 }}>DON'T</div>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", fontSize: 12.5, color: mutedHi, lineHeight: 1.75 }}>
              <li><span style={{ color: red, fontFamily: "'JetBrains Mono', monospace", marginRight: 8 }}>✗</span> Show an AI answer without its consensus statistics.</li>
              <li><span style={{ color: red, fontFamily: "'JetBrains Mono', monospace", marginRight: 8 }}>✗</span> Use red for emphasis — red is reserved for failure modes only.</li>
              <li><span style={{ color: red, fontFamily: "'JetBrains Mono', monospace", marginRight: 8 }}>✗</span> Use gradients on text or buttons (top accent bar is the only gradient).</li>
              <li><span style={{ color: red, fontFamily: "'JetBrains Mono', monospace", marginRight: 8 }}>✗</span> Set body copy in Cormorant or display copy in Raleway.</li>
              <li><span style={{ color: red, fontFamily: "'JetBrains Mono', monospace", marginRight: 8 }}>✗</span> Add silent fallbacks — surface UNVERIFIED in red and halt.</li>
            </ul>
          </div>
        </div>

        {/* Footer authority strip */}
        <div style={{ marginTop: 44, paddingTop: 22, borderTop: `1px solid ${border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <p style={{ fontSize: 10, color: "rgba(255,255,255,0.32)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.06em" }}>
            VERIFIED AI SYSTEMS · Brand &amp; Design System v1.0 · Guardian Posse, LLC · Russellville, AR 72802
          </p>
          <p style={{ fontSize: 10, color: "rgba(255,255,255,0.32)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.04em" }}>
            artifacts/mockup-sandbox/.../BrandSystem.tsx
          </p>
        </div>
      </div>
    </div>
  );
}
