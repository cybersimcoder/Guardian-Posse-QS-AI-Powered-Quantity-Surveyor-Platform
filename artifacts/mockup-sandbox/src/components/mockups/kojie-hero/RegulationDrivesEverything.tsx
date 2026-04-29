export function RegulationDrivesEverything() {
  const primary = "#00c8a0";
  const primaryDim = "rgba(0,200,160,0.1)";
  const primaryBorder = "rgba(0,200,160,0.2)";
  const bg = "#080b0d";
  const card = "#0f1316";
  const cardHov = "#141a1e";
  const border = "rgba(255,255,255,0.07)";
  const muted = "rgba(255,255,255,0.42)";
  const fg = "#eef2f6";
  const orange = "#f97316";

  const flow = [
    { label: "Regulation", sub: "10 CFR · NUREG · NFPA · NEC", color: "#60a5fa" },
    { label: "Math", sub: "Rigorous derivation — no shortcuts", color: primary },
    { label: "Calculator", sub: "Free. Cited. Verified.", color: "#a78bfa" },
  ];

  const topTools = [
    { label: "DCGL Calculator", reg: "10 CFR 20.1402 · NUREG-1757", tag: "Nuclear", tagColor: primary },
    { label: "WRS & Sign Test", reg: "MARSSIM NUREG-1575 §9.3.3", tag: "Nuclear", tagColor: primary },
    { label: "Arc Flash Calc", reg: "NFPA 70E / IEEE 1584 Lee method", tag: "Electrical", tagColor: orange },
    { label: "NEC Wire Sizing", reg: "NEC 310.15(B)(16) + derating", tag: "Electrical", tagColor: orange },
    { label: "ALARA Estimator", reg: "10 CFR 20.1201 / 10 CFR 835", tag: "Nuclear", tagColor: primary },
    { label: "EVM Calculator", reg: "EIA-748 / DOE EM / NRC DCPP", tag: "Controls", tagColor: "#60a5fa" },
  ];

  return (
    <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', sans-serif", color: fg, position: "relative", overflow: "hidden" }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&display=swap" />

      {/* Hard accent bar at top */}
      <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${orange} 70%, transparent 100%)` }} />

      {/* Glow */}
      <div style={{ position: "absolute", top: -80, left: "35%", width: 600, height: 350, background: "radial-gradient(ellipse, rgba(0,200,160,0.06) 0%, transparent 65%)", pointerEvents: "none" }} />

      <div style={{ maxWidth: 900, margin: "0 auto", padding: "52px 32px 48px" }}>

        {/* Eye-catching kicker */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 28 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "7px 18px", borderRadius: 999, background: "rgba(0,200,160,0.08)", border: `1px solid ${primaryBorder}`, fontSize: 11, fontFamily: "monospace", color: muted, letterSpacing: "0.1em" }}>
            <span style={{ color: primary, fontWeight: 700 }}>NRC · MARSSIM · NFPA · NEC · ISO · NUREG</span>
          </div>
        </div>

        {/* Hero — manifesto style */}
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(40px, 6.5vw, 62px)", fontWeight: 700, lineHeight: 1.1, margin: "0 0 6px", color: fg, letterSpacing: "-0.01em" }}>
            Regulation Requires It.
          </h1>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(40px, 6.5vw, 62px)", fontWeight: 700, lineHeight: 1.1, margin: 0, color: primary, letterSpacing: "-0.01em" }}>
            Math Proves It. Kojie Builds It.
          </h1>
        </div>

        {/* Hard differentiation line */}
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <p style={{ fontSize: 16, color: muted, lineHeight: 1.65, maxWidth: 580, margin: "0 auto 10px" }}>
            From NUREG-1757 DCGL calculations to NFPA 70E arc flash analysis, every tool on this platform
            exists because a regulation requires the calculation. Not ballpark estimates. Compliant math — free.
          </p>
          <p style={{ fontSize: 13, fontFamily: "monospace", color: "rgba(0,200,160,0.6)", letterSpacing: "0.04em" }}>
            "The NRC doesn't accept Excel guesses. Neither do we."
          </p>
        </div>

        {/* Regulation → Math → Calculator flow diagram */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 0, marginBottom: 44 }}>
          {flow.map((step, i) => (
            <div key={step.label} style={{ display: "flex", alignItems: "center" }}>
              <div style={{ padding: "16px 22px", background: card, border: `1px solid ${border}`, borderRadius: 14, textAlign: "center", minWidth: 160 }}>
                <p style={{ fontSize: 15, fontWeight: 700, color: step.color, margin: "0 0 4px", fontFamily: "'Cormorant Garamond', serif" }}>{step.label}</p>
                <p style={{ fontSize: 10, fontFamily: "monospace", color: muted, margin: 0, letterSpacing: "0.04em" }}>{step.sub}</p>
              </div>
              {i < flow.length - 1 && (
                <div style={{ fontSize: 20, color: "rgba(255,255,255,0.15)", padding: "0 10px", fontWeight: 300 }}>→</div>
              )}
            </div>
          ))}
        </div>

        {/* CTA row */}
        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10, marginBottom: 44 }}>
          <button style={{ padding: "13px 24px", borderRadius: 12, background: primary, color: "#080b0d", fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer" }}>
            ⚛ DCGL Calculator — 10 CFR 20.1402
          </button>
          <button style={{ padding: "13px 24px", borderRadius: 12, background: "rgba(249,115,22,0.1)", border: "1px solid rgba(249,115,22,0.25)", color: orange, fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
            ⚡ Arc Flash — NFPA 70E
          </button>
          <button style={{ padding: "13px 24px", borderRadius: 12, background: "rgba(255,255,255,0.04)", border: `1px solid ${border}`, color: fg, fontWeight: 600, fontSize: 14, cursor: "pointer" }}>
            All 178 Tools →
          </button>
        </div>

        {/* Tools — each annotated with governing standard */}
        <div style={{ marginBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 10, fontFamily: "monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.14em", margin: 0 }}>
              Each tool — one governing standard
            </p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
            {topTools.map(t => (
              <div key={t.label} style={{ padding: "14px 16px", background: card, border: `1px solid ${border}`, borderRadius: 12, cursor: "pointer" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 5 }}>
                  <p style={{ fontSize: 13, fontWeight: 700, color: fg, margin: 0 }}>{t.label}</p>
                  <span style={{ fontSize: 9, fontFamily: "monospace", background: `${t.tagColor}18`, color: t.tagColor, padding: "2px 7px", borderRadius: 999, border: `1px solid ${t.tagColor}30` }}>{t.tag}</span>
                </div>
                <p style={{ fontSize: 10, fontFamily: "monospace", color: muted, margin: 0, lineHeight: 1.5 }}>{t.reg}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Authority footer */}
        <div style={{ textAlign: "center", marginTop: 40, paddingTop: 24, borderTop: `1px solid ${border}` }}>
          <p style={{ fontSize: 11, color: "rgba(255,255,255,0.18)", fontFamily: "monospace" }}>
            CPWE AI / James "Kojie" Collins · Guardian Posse, LLC · Nuclear Decommissioning Configuration Management
          </p>
        </div>
      </div>
    </div>
  );
}
