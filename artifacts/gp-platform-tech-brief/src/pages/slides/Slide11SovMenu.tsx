export default function Slide11SovMenu() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  const quad = (label: string, color: string, items: string[]) => (
    <div style={{ border: `0.1vw solid ${color}`, backgroundColor: "rgba(125,211,252,0.03)", padding: "1.4vh 1.4vw", display: "flex", flexDirection: "column" as const, gap: "0.4vh" }}>
      <div style={{ fontSize: "0.65vw", color, letterSpacing: "0.18vw", marginBottom: "0.5vh" }}>{label}</div>
      {items.map((item, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: "0.6vw" }}>
          <div style={{ width: "0.35vw", height: "0.35vw", backgroundColor: color, flexShrink: 0, opacity: i === 0 ? 1 : 0.5 }} />
          <div style={{ fontSize: "1vw", color: i === 0 ? "#FFFFFF" : "rgba(224,242,254,0.78)", fontWeight: i === 0 ? 600 : 400 }}>{item}</div>
        </div>
      ))}
    </div>
  );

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
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION K — SOVEREIGNTY MENU</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.5vh", borderBottom: "0.1vh solid rgba(125,211,252,0.3)", paddingBottom: "1.6vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>PART 02 — SLIDES 11–20</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.6vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              The Sovereignty Menu
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.8vw", fontWeight: 600, color: "#7DD3FC", marginTop: "0.4vh" }}>Four Pillars. Twenty-Nine Capabilities. One Chain.</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>SPEC: SOVEREIGNTY MENU</div>
            <div>STATUS: ACTIVE</div>
          </div>
        </div>

        {/* 4-quadrant grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5vw", flex: 1 }}>
          {quad("CODEC STACK", "#7DD3FC", ["Codebook Sovereignty", "Codeword Encryption", "Nucleus Codec Attestation", "VeriGate Sovereign Bridge", "Sovereign Platform Network", "AI Intelligence Router"])}
          {quad("INFRASTRUCTURE", "rgba(167,243,208,0.9)", ["GP_RTOS AI Stack", "PCM⁴ Sovereignty Stack", "Home Network Sovereignty", "Quadradisic Compute", "Grid Sovereignty Chain", "AI Transparency Chain", "Workstation Mesh", "Financial Infrastructure", "Composition Algebra Ext.", "ZK Proof Attestation", "Nucleus KISS Suite"])}
          {quad("COMMS & LEGAL", "rgba(251,191,36,0.9)", ["Sovereign Messenger", "MINT Networking", "Emergency Management", "Sovereign Visibility", "Drone Command Hub", "VCG Trade Governance"])}
          {quad("MEDICAL", "rgba(248,113,113,0.85)", ["Medical Breakthroughs", "Sensor Fusion Chain", "Psychology Chain", "CIED Chain", "CGM Chain", "BCI Chain"])}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.8vh", marginTop: "1.5vh" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 11/20</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
