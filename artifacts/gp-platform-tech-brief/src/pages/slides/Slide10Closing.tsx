export default function Slide10Closing() {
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
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION J — SUMMARY</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>

        {/* Title */}
        <div style={{ marginBottom: "2.5vh", borderBottom: "0.1vh solid rgba(125,211,252,0.3)", paddingBottom: "1.6vh" }}>
          <div style={{ fontSize: "0.75vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>SPEC SUMMARY — GP-TECH-BRIEF-001</div>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, textTransform: "uppercase", letterSpacing: "-0.1vw", lineHeight: 0.9 }}>
            <div style={{ fontSize: "4.5vw", color: "#FFFFFF" }}>One Root.</div>
            <div style={{ fontSize: "4.5vw", color: "#7DD3FC" }}>890+ Inventions.</div>
            <div style={{ fontSize: "4.5vw", color: "#FFFFFF" }}>Every Vertical.</div>
          </div>
        </div>

        {/* Three stats + bullets */}
        <div style={{ display: "flex", gap: "3vw", flex: 1 }}>

          {/* Left: 3 big stats stacked */}
          <div style={{ width: "30vw", flexShrink: 0, display: "flex", flexDirection: "column", gap: "1.2vh" }}>
            <div style={{ border: "0.1vw solid #7DD3FC", backgroundColor: "rgba(125,211,252,0.07)", padding: "1.5vh 1.2vw", flex: 1 }}>
              <div style={{ fontSize: "0.7vw", color: "rgba(224,242,254,0.55)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>TOTAL INVENTIONS</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "5.5vw", fontWeight: 700, color: "#FFFFFF", lineHeight: 1 }}>890+</div>
              <div style={{ fontSize: "0.9vw", color: "rgba(224,242,254,0.6)", marginTop: "0.5vh" }}>across 6 governance domains</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vh" }}>
              <div style={{ border: "0.1vw solid rgba(125,211,252,0.4)", backgroundColor: "rgba(125,211,252,0.03)", padding: "1.2vh 1.2vw", flex: 1 }}>
                <div style={{ fontSize: "0.65vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.12vw", marginBottom: "0.4vh" }}>USPTO FILINGS</div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.8vw", fontWeight: 700, color: "#7DD3FC", lineHeight: 1 }}>38</div>
                <div style={{ fontSize: "0.85vw", color: "rgba(224,242,254,0.55)", marginTop: "0.4vh" }}>stage: submitted</div>
              </div>
              <div style={{ border: "0.1vw solid rgba(125,211,252,0.4)", backgroundColor: "rgba(125,211,252,0.03)", padding: "1.2vh 1.2vw", flex: 1 }}>
                <div style={{ fontSize: "0.65vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.12vw", marginBottom: "0.4vh" }}>PATENT FAMILIES</div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.8vw", fontWeight: 700, color: "#7DD3FC", lineHeight: 1 }}>36</div>
                <div style={{ fontSize: "0.85vw", color: "rgba(224,242,254,0.55)", marginTop: "0.4vh" }}>one cryptographic root</div>
              </div>
            </div>
          </div>

          {/* Right: summary bullets */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "1vh" }}>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "#7DD3FC", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>890+ inventions across 6 governance domains</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>38 USPTO filings (stage: submitted → pending)</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>36 patent families — all unified by a single cryptographic root: PCM^RTOS</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>Deployment: Raspberry Pi field node to federal data center — same chain</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>Air-gap ready · Offline-capable · Court-provable</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "#7DD3FC", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "#FFFFFF", lineHeight: 1.45, fontWeight: 500 }}>Every AI decision. Every sensor reading. Every compliance finding. Receipted.</div>
            </div>

            {/* Contact bar */}
            <div style={{ marginTop: "1vh", border: "0.1vw solid rgba(125,211,252,0.35)", padding: "1vh 1.2vw", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: "1vw", color: "#7DD3FC", letterSpacing: "0.08vw" }}>CONTACT: gpcybersecurity.com</div>
              <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.55)", letterSpacing: "0.1vw" }}>CLASSIFICATION: FOR OFFICIAL DISTRIBUTION</div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.8vh", marginTop: "auto" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 10/10</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
