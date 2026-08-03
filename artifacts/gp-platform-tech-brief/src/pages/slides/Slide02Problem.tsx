export default function Slide02Problem() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  return (
    <div style={gridBg}>
      <div style={{ position: "absolute", top: "2vh", left: "2vw", right: "2vw", bottom: "2vh", border: "0.2vw solid #7DD3FC", boxSizing: "border-box" }}>
        <div style={{ position: "absolute", top: "1vh", left: "1vw", right: "1vw", bottom: "1vh", border: "0.1vw dashed rgba(125,211,252,0.5)", boxSizing: "border-box" }} />
      </div>
      <div style={{ position: "absolute", top: "10vh", left: "10vw", width: "2vw", height: "0.1vh", backgroundColor: "#7DD3FC" }} />
      <div style={{ position: "absolute", top: "9vw", left: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: "#7DD3FC" }} />
      <div style={{ position: "absolute", bottom: "10vh", right: "10vw", width: "2vw", height: "0.1vh", backgroundColor: "#7DD3FC" }} />
      <div style={{ position: "absolute", bottom: "9vw", right: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: "#7DD3FC" }} />
      <div style={{ position: "absolute", top: "4vh", left: "50vw", transform: "translateX(-50%)", fontSize: "0.8vw", color: "#7DD3FC", display: "flex", alignItems: "center", gap: "1vw" }}>
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION B</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      {/* Content area */}
      <div style={{ position: "absolute", top: "14vh", left: "10vw", width: "80vw", height: "72vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>

        {/* Slide header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "3vh", borderBottom: "0.1vh solid rgba(125,211,252,0.3)", paddingBottom: "2vh" }}>
          <div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.8vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF", textShadow: "0.1vw 0.1vw 0 rgba(125,211,252,0.2)" }}>
              The Problem Every Vertical Shares
            </h2>
            <div style={{ fontSize: "0.85vw", color: "#7DD3FC", letterSpacing: "0.12vw", marginTop: "0.8vh" }}>
              DIAGNOSTIC — CROSS-INDUSTRY GAP ANALYSIS
            </div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>SPEC: PROBLEM-001</div>
            <div>STATUS: VERIFIED</div>
          </div>
        </div>

        {/* Two-column layout */}
        <div style={{ display: "flex", gap: "5vw", flex: 1 }}>

          {/* Left: statement panel */}
          <div style={{ width: "26vw", flexShrink: 0, display: "flex", flexDirection: "column", gap: "2vh" }}>
            <div style={{ border: "0.1vw solid #7DD3FC", backgroundColor: "rgba(125,211,252,0.05)", padding: "2vh 1.5vw" }}>
              <div style={{ position: "absolute" }}></div>
              <div style={{ fontSize: "0.75vw", color: "rgba(125,211,252,0.7)", letterSpacing: "0.15vw", marginBottom: "1.2vh" }}>GAP COUNT</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "9vw", fontWeight: 700, color: "#FFFFFF", lineHeight: 1, marginBottom: "1vh" }}>05</div>
              <div style={{ fontSize: "1.1vw", color: "#7DD3FC", lineHeight: 1.4, letterSpacing: "0.05vw" }}>Critical gaps identified across all regulated verticals</div>
            </div>
            <div style={{ border: "0.1vw solid rgba(125,211,252,0.3)", backgroundColor: "rgba(125,211,252,0.02)", padding: "1.5vh 1.5vw" }}>
              <div style={{ fontSize: "0.75vw", color: "rgba(224,242,254,0.55)", letterSpacing: "0.12vw", marginBottom: "0.8vh" }}>ROOT CAUSE</div>
              <div style={{ fontSize: "1.1vw", color: "rgba(224,242,254,0.8)", lineHeight: 1.5 }}>No cryptographic receipt chain binding action to audit record</div>
            </div>
          </div>

          {/* Right: 5 bullets */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "1vh" }}>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "#7DD3FC", marginTop: "0.4vh", height: "4.2vh" }} />
              <div style={{ fontSize: "1.3vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.5 }}>AI and OT systems produce zero tamper-evident evidence by default</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.55)", marginTop: "0.4vh", height: "4.2vh" }} />
              <div style={{ fontSize: "1.3vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.5 }}>Compliance packages assembled manually after the fact — never chain-verified</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.55)", marginTop: "0.4vh", height: "4.2vh" }} />
              <div style={{ fontSize: "1.3vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.5 }}>Audits depend on logs that can be silently altered or deleted</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.55)", marginTop: "0.4vh", height: "4.2vh" }} />
              <div style={{ fontSize: "1.3vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.5 }}>No single receipt links a sensor reading to a regulatory control to a court record</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.55)", marginTop: "0.4vh", height: "4.2vh" }} />
              <div style={{ fontSize: "1.3vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.5 }}>Every regulated vertical faces the same gap: action happened, but it cannot be proved</div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.8vh", marginTop: "auto" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 02/10</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
