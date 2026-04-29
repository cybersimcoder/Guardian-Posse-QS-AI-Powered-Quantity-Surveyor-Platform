export function BuiltFromTheStandard() {
  const primary = "#00c8a0";
  const primaryDim = "rgba(0,200,160,0.12)";
  const primaryBorder = "rgba(0,200,160,0.25)";
  const bg = "#0b0d0f";
  const card = "#111418";
  const border = "rgba(255,255,255,0.08)";
  const muted = "rgba(255,255,255,0.45)";
  const fg = "#f1f5f9";

  const tools = [
    { label: "DCGL Calculator", std: "10 CFR 20.1402", color: primary },
    { label: "WRS / Sign Test", std: "NUREG-1575 §9.3", color: primary },
    { label: "Arc Flash Calc", std: "NFPA 70E Table 130.7", color: "#f97316" },
    { label: "Fault Current", std: "NEC 110.9", color: "#f97316" },
    { label: "ALARA Estimator", std: "10 CFR 20.1201", color: primary },
    { label: "Wire Sizing NEC", std: "NEC 310.15(B)(16)", color: "#f97316" },
  ];

  const stats = [
    { value: "178", label: "Regulation-driven calculators" },
    { value: "100+", label: "Standards cited by chapter" },
    { value: "6", label: "Engineering disciplines" },
    { value: "0", label: "Sign-ups to use core tools" },
  ];

  return (
    <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', sans-serif", color: fg, position: "relative", overflow: "hidden" }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&display=swap" />

      {/* Subtle background glow */}
      <div style={{ position: "absolute", top: -120, left: "50%", transform: "translateX(-50%)", width: 700, height: 400, background: "radial-gradient(ellipse, rgba(0,200,160,0.07) 0%, transparent 70%)", pointerEvents: "none" }} />

      <div style={{ maxWidth: 900, margin: "0 auto", padding: "60px 32px 48px" }}>

        {/* Nav pill — regulation citations */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 32 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, background: primaryDim, border: `1px solid ${primaryBorder}`, fontSize: 10, fontFamily: "monospace", color: primary, letterSpacing: "0.12em", textTransform: "uppercase" }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: primary, display: "inline-block" }} />
            10 CFR · NUREG · MARSSIM · NFPA · NEC · ISO
          </div>
        </div>

        {/* Hero headline */}
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(42px, 7vw, 68px)", fontWeight: 700, lineHeight: 1.08, margin: 0, color: fg, letterSpacing: "-0.01em" }}>
            Built from the Standard.
          </h1>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(42px, 7vw, 68px)", fontWeight: 700, lineHeight: 1.08, margin: 0, color: primary, letterSpacing: "-0.01em" }}>
            Nothing Watered Down.
          </h1>
        </div>

        {/* Positioning statement */}
        <p style={{ textAlign: "center", fontSize: 17, lineHeight: 1.7, color: muted, maxWidth: 600, margin: "0 auto 12px" }}>
          Every tool on this platform exists because a regulation requires the calculation.
          That standard drives the math. The math drives the calculator.
        </p>
        <p style={{ textAlign: "center", fontSize: 14, lineHeight: 1.6, color: "rgba(255,255,255,0.28)", maxWidth: 520, margin: "0 auto 40px", fontFamily: "monospace" }}>
          Nuclear D&D · Electrical Engineering · Data Center · Civil & Structural · Project Controls
        </p>

        {/* CTA row */}
        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10, marginBottom: 52 }}>
          <button style={{ padding: "12px 22px", borderRadius: 12, background: primary, color: "#0b0d0f", fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}>
            <span>⚛</span> DCGL Calculator
          </button>
          <button style={{ padding: "12px 22px", borderRadius: 12, background: primaryDim, border: `1px solid ${primaryBorder}`, color: primary, fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
            WRS Test →
          </button>
          <button style={{ padding: "12px 22px", borderRadius: 12, background: "rgba(249,115,22,0.1)", border: "1px solid rgba(249,115,22,0.25)", color: "#f97316", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
            Arc Flash →
          </button>
          <button style={{ padding: "12px 22px", borderRadius: 12, background: "rgba(255,255,255,0.04)", border: `1px solid ${border}`, color: fg, fontWeight: 600, fontSize: 14, cursor: "pointer" }}>
            All 178 Tools →
          </button>
        </div>

        {/* Stats strip */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 52 }}>
          {stats.map(s => (
            <div key={s.label} style={{ padding: "18px 12px", background: card, border: `1px solid ${border}`, borderRadius: 16, textAlign: "center" }}>
              <p style={{ fontSize: 28, fontFamily: "monospace", fontWeight: 700, color: primary, margin: 0 }}>{s.value}</p>
              <p style={{ fontSize: 11, color: muted, margin: "4px 0 0", lineHeight: 1.4 }}>{s.label}</p>
            </div>
          ))}
        </div>

        {/* Tools grid — each with its governing standard */}
        <div style={{ marginBottom: 20 }}>
          <p style={{ fontSize: 10, fontFamily: "monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 14 }}>
            Each tool — one governing standard
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {tools.map(t => (
              <div key={t.label} style={{ padding: "14px 16px", background: card, border: `1px solid ${border}`, borderRadius: 12, cursor: "pointer", transition: "border-color 0.15s" }}>
                <p style={{ fontSize: 13, fontWeight: 700, color: fg, margin: "0 0 4px" }}>{t.label}</p>
                <p style={{ fontSize: 11, fontFamily: "monospace", color: t.color, margin: 0, opacity: 0.9 }}>{t.std}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer authority line */}
        <p style={{ textAlign: "center", fontSize: 11, color: "rgba(255,255,255,0.2)", marginTop: 32, fontFamily: "monospace" }}>
          CPWE AI / James "Kojie" Collins · Guardian Posse, LLC · Nuclear Decommissioning Configuration Management
        </p>
      </div>
    </div>
  );
}
