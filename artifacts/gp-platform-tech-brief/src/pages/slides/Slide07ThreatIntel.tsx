export default function Slide07ThreatIntel() {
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
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION G — THREAT INTEL</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.5vh", borderBottom: "0.1vh solid rgba(125,211,252,0.3)", paddingBottom: "1.6vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>VERTICAL 03 / 05</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              Threat Intelligence
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.8vw", fontWeight: 600, color: "#7DD3FC", marginTop: "0.3vh" }}>Autonomous Detection</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 04 — SPIDERCLAW / ZEROCLAW</div>
            <div>STATUS: SCANNING</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "4vw", flex: 1 }}>

          {/* Left: topology schematic */}
          <div style={{ width: "28vw", flexShrink: 0, display: "flex", flexDirection: "column", gap: "1.5vh" }}>
            <div style={{ border: "0.1vw solid #7DD3FC", backgroundColor: "rgba(125,211,252,0.04)", padding: "1.5vh 1.2vw", position: "relative", flex: 1 }}>
              <div style={{ position: "absolute", top: 0, left: 0, padding: "0.4vh 0.7vw", borderBottom: "0.1vw solid #7DD3FC", borderRight: "0.1vw solid #7DD3FC", fontSize: "0.65vw", color: "#7DD3FC" }}>DIAGRAM G.1</div>
              <div style={{ marginTop: "3.5vh", display: "flex", flexDirection: "column", gap: "1vh" }}>
                <div style={{ border: "0.1vw solid #7DD3FC", padding: "0.8vh 1vw", textAlign: "center", fontSize: "1vw", backgroundColor: "rgba(125,211,252,0.08)" }}>SpiderClaw · Topology Scan</div>
                <div style={{ display: "flex", justifyContent: "center" }}>
                  <div style={{ width: "0.1vw", height: "1.5vh", backgroundColor: "rgba(125,211,252,0.5)" }} />
                </div>
                <div style={{ display: "flex", gap: "1vw" }}>
                  <div style={{ flex: 1, border: "0.1vw solid rgba(125,211,252,0.4)", padding: "0.8vh 0.5vw", textAlign: "center", fontSize: "0.9vw" }}>KEV Feed</div>
                  <div style={{ flex: 1, border: "0.1vw solid rgba(125,211,252,0.4)", padding: "0.8vh 0.5vw", textAlign: "center", fontSize: "0.9vw" }}>C2 Chain</div>
                </div>
                <div style={{ display: "flex", justifyContent: "center" }}>
                  <div style={{ width: "0.1vw", height: "1.5vh", backgroundColor: "rgba(125,211,252,0.5)" }} />
                </div>
                <div style={{ border: "0.1vw solid rgba(125,211,252,0.3)", padding: "0.8vh 1vw", textAlign: "center", fontSize: "0.9vw", color: "#7DD3FC" }}>VeriGate Receipt Chain</div>
              </div>
            </div>
            <div style={{ border: "0.1vw solid rgba(125,211,252,0.25)", padding: "1vh 1.2vw", display: "flex", gap: "2vw" }}>
              <div>
                <div style={{ fontSize: "0.7vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.1vw" }}>THREAT FAM.</div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "2.2vw", fontWeight: 700, color: "#FFFFFF", lineHeight: 1 }}>7</div>
              </div>
              <div>
                <div style={{ fontSize: "0.7vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.1vw" }}>SC FAM.</div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "2.2vw", fontWeight: 700, color: "#7DD3FC", lineHeight: 1 }}>4</div>
              </div>
              <div>
                <div style={{ fontSize: "0.7vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.1vw" }}>C2 FAM.</div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "2.2vw", fontWeight: 700, color: "#7DD3FC", lineHeight: 1 }}>3</div>
              </div>
            </div>
          </div>

          {/* Right: bullets */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "0.9vh" }}>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "#7DD3FC", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>SpiderClaw: continuous OT/IT topology scan — every anomaly a chained receipt, not a dismissable alert</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>KEV feed: every CISA Known Exploited Vulnerability hit sealed and auto-mapped to controls</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>C2 receipt chain: command-and-control events chain-proven at dispatch time</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>Collusion Vulnerability Score (CVS): adversarial clustering mapped across asset graph</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>AI Escape Simulation: 8-gate scenario harness — containment proved, not assumed</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>Pentest receipts: every finding a VeriGate-sealed evidence artifact</div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.8vh", marginTop: "auto" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 07/10</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
