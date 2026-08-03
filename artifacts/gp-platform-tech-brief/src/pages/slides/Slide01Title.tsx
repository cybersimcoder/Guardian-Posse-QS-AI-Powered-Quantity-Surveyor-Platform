export default function Slide01Title() {
  const gridBg = {
    width: "100vw",
    height: "100vh",
    overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage:
      "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE",
    fontFamily: "'DM Mono', monospace",
    position: "relative" as const,
    boxSizing: "border-box" as const,
  };

  return (
    <div style={gridBg}>
      {/* Outer border */}
      <div style={{ position: "absolute", top: "2vh", left: "2vw", right: "2vw", bottom: "2vh", border: "0.2vw solid #7DD3FC", boxSizing: "border-box" }}>
        <div style={{ position: "absolute", top: "1vh", left: "1vw", right: "1vw", bottom: "1vh", border: "0.1vw dashed rgba(125,211,252,0.5)", boxSizing: "border-box" }} />
      </div>

      {/* TL crosshair */}
      <div style={{ position: "absolute", top: "10vh", left: "10vw", width: "2vw", height: "0.1vh", backgroundColor: "#7DD3FC" }} />
      <div style={{ position: "absolute", top: "9vw", left: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: "#7DD3FC" }} />

      {/* BR crosshair */}
      <div style={{ position: "absolute", bottom: "10vh", right: "10vw", width: "2vw", height: "0.1vh", backgroundColor: "#7DD3FC" }} />
      <div style={{ position: "absolute", bottom: "9vw", right: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: "#7DD3FC" }} />

      {/* Top dimension marker */}
      <div style={{ position: "absolute", top: "4vh", left: "50vw", transform: "translateX(-50%)", fontSize: "0.8vw", color: "#7DD3FC", display: "flex", alignItems: "center", gap: "1vw" }}>
        <span>|</span>
        <span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} />
        <span>ELEVATION A</span>
        <span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} />
        <span>|</span>
      </div>

      {/* Side dimension marker */}
      <div style={{ position: "absolute", top: "50vh", right: "3vw", transform: "translateY(-50%) rotate(90deg)", fontSize: "0.8vw", color: "#7DD3FC", display: "flex", alignItems: "center", gap: "1vw" }}>
        <span>|</span>
        <span style={{ borderTop: "0.1vh solid #7DD3FC", width: "12vw" }} />
        <span>SECT. GP-01</span>
        <span style={{ borderTop: "0.1vh solid #7DD3FC", width: "12vw" }} />
        <span>|</span>
      </div>

      {/* Content area */}
      <div style={{ position: "absolute", top: "18vh", left: "15vw", width: "70vw", height: "62vh", display: "flex", flexDirection: "column", justifyContent: "space-between", boxSizing: "border-box" }}>

        {/* Top metadata row */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: "1vw", color: "#7DD3FC", letterSpacing: "0.2vw", marginBottom: "0.8vh" }}>[ Guardian Posse™ ]</div>
            <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw" }}>PROJECT NO. GP-TECH-BRIEF-001</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw" }}>
            <div style={{ marginBottom: "0.5vh" }}>STATUS: FOR OFFICIAL DISTRIBUTION</div>
            <div>REV: 01</div>
          </div>
        </div>

        {/* Main title block */}
        <div style={{ position: "relative" }}>
          {/* Blueprint annotation lines */}
          <div style={{ position: "absolute", left: "-5vw", top: "4vh", width: "4vw", height: "0.1vh", backgroundColor: "#7DD3FC" }} />
          <div style={{ position: "absolute", left: "-5vw", top: "4vh", width: "0.1vw", height: "9vh", backgroundColor: "#7DD3FC" }} />

          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, textTransform: "uppercase", color: "#FFFFFF", textShadow: "0.2vw 0.2vw 0 rgba(125,211,252,0.18)", marginBottom: "2.5vh" }}>
            <div style={{ fontSize: "7.2vw", lineHeight: 0.92, letterSpacing: "-0.2vw" }}>GP Platform</div>
            <div style={{ fontSize: "7.2vw", lineHeight: 0.92, letterSpacing: "-0.2vw", color: "#7DD3FC" }}>Technical</div>
            <div style={{ fontSize: "7.2vw", lineHeight: 0.92, letterSpacing: "-0.2vw" }}>Briefing</div>
          </div>

          <div style={{ display: "flex", alignItems: "flex-start", gap: "2vw" }}>
            <div style={{ width: "2vw", height: "0.2vh", backgroundColor: "#7DD3FC", marginTop: "0.9vh", flexShrink: 0 }} />
            <div style={{ fontSize: "1.25vw", fontWeight: 400, lineHeight: 1.6, color: "#E0F2FE", maxWidth: "42vw" }}>
              Provable sovereignty across every vertical — one cryptographic root.
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.8vh" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 01/10</div>
        </div>
      </div>

      {/* Bottom-right title block */}
      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
