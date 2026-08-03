export default function Slide20SovClosing() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  const domains = [
    { label: "CODEC STACK", color: "#7DD3FC", count: "6", unit: "capabilities" },
    { label: "INFRASTRUCTURE", color: "rgba(167,243,208,0.9)", count: "11", unit: "capabilities" },
    { label: "COMMS & LEGAL", color: "rgba(251,191,36,0.9)", count: "6", unit: "capabilities" },
    { label: "MEDICAL", color: "rgba(248,113,113,0.85)", count: "6", unit: "capabilities" },
  ];

  return (
    <div style={gridBg}>
      {/* Outer border */}
      <div style={{ position: "absolute", top: "2vh", left: "2vw", right: "2vw", bottom: "2vh", border: "0.2vw solid #7DD3FC", boxSizing: "border-box" }}>
        <div style={{ position: "absolute", top: "1vh", left: "1vw", right: "1vw", bottom: "1vh", border: "0.1vw dashed rgba(125,211,252,0.5)", boxSizing: "border-box" }} />
      </div>

      {/* Blueprint annotation lines TL */}
      <div style={{ position: "absolute", top: "10vh", left: "10vw", width: "2vw", height: "0.1vh", backgroundColor: "#7DD3FC" }} />
      <div style={{ position: "absolute", top: "9vw", left: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: "#7DD3FC" }} />
      <div style={{ position: "absolute", bottom: "10vh", right: "10vw", width: "2vw", height: "0.1vh", backgroundColor: "#7DD3FC" }} />
      <div style={{ position: "absolute", bottom: "9vw", right: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: "#7DD3FC" }} />

      {/* Top marker */}
      <div style={{ position: "absolute", top: "4vh", left: "50vw", transform: "translateX(-50%)", fontSize: "0.8vw", color: "#7DD3FC", display: "flex", alignItems: "center", gap: "1vw" }}>
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION T — SOVEREIGNTY SUMMARY</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "15vw", width: "70vw", height: "64vh", display: "flex", flexDirection: "column", justifyContent: "space-between", boxSizing: "border-box" }}>

        {/* Blueprint annotation */}
        <div style={{ position: "absolute", left: "-5vw", top: "5vh", width: "4vw", height: "0.1vh", backgroundColor: "#7DD3FC" }} />
        <div style={{ position: "absolute", left: "-5vw", top: "5vh", width: "0.1vw", height: "10vh", backgroundColor: "#7DD3FC" }} />

        {/* Big closing statement */}
        <div>
          <div style={{ fontSize: "0.75vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.2vw", marginBottom: "1.5vh" }}>SOVEREIGNTY MENU — COMPLETE SPECIFICATION</div>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, textTransform: "uppercase", lineHeight: 0.88, letterSpacing: "-0.2vw" }}>
            <div style={{ fontSize: "6.5vw", color: "#FFFFFF" }}>Every Domain.</div>
            <div style={{ fontSize: "6.5vw", color: "#7DD3FC" }}>One Root.</div>
            <div style={{ fontSize: "6.5vw", color: "#FFFFFF" }}>One Receipt.</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "1.5vw", marginTop: "2.5vh" }}>
            <div style={{ width: "2vw", height: "0.2vh", backgroundColor: "#7DD3FC", flexShrink: 0 }} />
            <div style={{ fontSize: "1.3vw", color: "rgba(224,242,254,0.85)", lineHeight: 1.5, maxWidth: "48vw" }}>
              Four pillars. Twenty-nine sovereign capabilities. Every codec encode, every network packet, every AI inference, every medical command — receipted. Court-provable. Air-gap ready.
            </div>
          </div>
        </div>

        {/* 4 domain score tiles */}
        <div style={{ display: "flex", gap: "1.5vw" }}>
          {domains.map((d) => (
            <div key={d.label} style={{ flex: 1, border: `0.12vw solid ${d.color}`, backgroundColor: "rgba(125,211,252,0.03)", padding: "1.2vh 1.2vw" }}>
              <div style={{ fontSize: "0.6vw", color: d.color, letterSpacing: "0.14vw", marginBottom: "0.4vh" }}>{d.label}</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3vw", fontWeight: 700, color: "#FFFFFF", lineHeight: 1 }}>{d.count}</div>
              <div style={{ fontSize: "0.78vw", color: "rgba(224,242,254,0.55)", marginTop: "0.3vh" }}>{d.unit}</div>
            </div>
          ))}
          <div style={{ flex: 1.5, border: "0.15vw solid #7DD3FC", backgroundColor: "rgba(125,211,252,0.07)", padding: "1.2vh 1.2vw", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div style={{ fontSize: "0.6vw", color: "rgba(125,211,252,0.65)", letterSpacing: "0.14vw" }}>TOTAL CAPABILITIES</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.4vw", fontWeight: 700, color: "#7DD3FC", lineHeight: 1 }}>29</div>
            <div style={{ fontSize: "0.78vw", color: "rgba(224,242,254,0.6)" }}>across 4 sovereign pillars</div>
          </div>
        </div>

        {/* Contact row */}
        <div style={{ border: "0.1vw solid rgba(125,211,252,0.35)", padding: "1vh 1.4vw", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: "1vw", color: "#7DD3FC", letterSpacing: "0.08vw" }}>gpcybersecurity.com</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.1vw" }}>GUARDIAN POSSE™ · SOVEREIGNTY PLATFORM</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.1vw" }}>CLASSIFICATION: FOR OFFICIAL DISTRIBUTION</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", left: "15vw", right: "21vw" }}>
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.5vh" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 20/20</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
