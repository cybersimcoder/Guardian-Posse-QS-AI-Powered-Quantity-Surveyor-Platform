export default function Slide04Pipeline() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  const step = (num: string, name: string, desc: string, bright: boolean) => (
    <div style={{ flex: 1, border: `0.1vw solid ${bright ? "#7DD3FC" : "rgba(125,211,252,0.35)"}`, backgroundColor: bright ? "rgba(125,211,252,0.08)" : "rgba(125,211,252,0.02)", padding: "1.8vh 1.2vw", display: "flex", flexDirection: "column" as const, gap: "0.6vh", position: "relative" as const }}>
      <div style={{ position: "absolute", top: 0, left: 0, padding: "0.5vh 0.7vw", borderBottom: `0.1vw solid ${bright ? "#7DD3FC" : "rgba(125,211,252,0.3)"}`, borderRight: `0.1vw solid ${bright ? "#7DD3FC" : "rgba(125,211,252,0.3)"}`, fontSize: "0.65vw", color: "#7DD3FC" }}>{num}</div>
      <div style={{ marginTop: "3.5vh", fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.4vw", fontWeight: 700, color: bright ? "#FFFFFF" : "#E0F2FE" }}>{name}</div>
      <div style={{ fontSize: "1.0vw", color: "rgba(224,242,254,0.75)", lineHeight: 1.45 }}>{desc}</div>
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
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION D — PIPELINE</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.5vh", borderBottom: "0.1vh solid rgba(125,211,252,0.3)", paddingBottom: "1.8vh" }}>
          <div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF", textShadow: "0.1vw 0.1vw 0 rgba(125,211,252,0.2)" }}>
              Data Flow Pipeline
            </h2>
            <div style={{ fontSize: "1.3vw", color: "#7DD3FC", marginTop: "0.4vh" }}>How a Receipt Is Born</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 01 — PIPELINE SCHEMATIC</div>
            <div>STATUS: LIVE</div>
          </div>
        </div>

        {/* Row 1: Steps 01-03 */}
        <div style={{ display: "flex", gap: "0.8vw", height: "26vh" }}>
          {step("STEP 01", "SENSOR INPUT", "Raw telemetry enters PCM^RTOS at hard deadline", true)}
          {/* Arrow */}
          <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0" }}>
              <div style={{ width: "1.5vw", height: "0.15vh", backgroundColor: "#7DD3FC" }} />
              <div style={{ width: 0, height: 0, borderTop: "0.8vh solid transparent", borderBottom: "0.8vh solid transparent", borderLeft: "0.8vw solid #7DD3FC" }} />
            </div>
          </div>
          {step("STEP 02", "ENCODE", "Nucleus codec compresses and seals a compression-ratio CRTA receipt", false)}
          <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <div style={{ width: "1.5vw", height: "0.15vh", backgroundColor: "#7DD3FC" }} />
              <div style={{ width: 0, height: 0, borderTop: "0.8vh solid transparent", borderBottom: "0.8vh solid transparent", borderLeft: "0.8vw solid #7DD3FC" }} />
            </div>
          </div>
          {step("STEP 03", "VERIGATE SEAL", "VeriGate wraps output in tamper-evident chain anchor", false)}
        </div>

        {/* Row connector */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", paddingRight: "0.6vw", height: "3vh" }}>
          <div style={{ height: "0.15vh", width: "27.5vw", backgroundColor: "rgba(125,211,252,0.4)" }} />
          <div style={{ width: "0.15vw", height: "3vh", backgroundColor: "rgba(125,211,252,0.4)" }} />
        </div>

        {/* Row 2: Steps 04-06 (reversed direction) */}
        <div style={{ display: "flex", gap: "0.8vw", height: "26vh", flexDirection: "row-reverse" }}>
          {step("STEP 04", "GOV^RND RATCHET", "Governance state machine advances; no retroactive edits", false)}
          <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <div style={{ width: 0, height: 0, borderTop: "0.8vh solid transparent", borderBottom: "0.8vh solid transparent", borderRight: "0.8vw solid #7DD3FC" }} />
              <div style={{ width: "1.5vw", height: "0.15vh", backgroundColor: "#7DD3FC" }} />
            </div>
          </div>
          {step("STEP 05", "SPIDERCLAW MAP", "Finding auto-mapped to CMMC / NERC CIP / NIST 800-82", false)}
          <div style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <div style={{ width: 0, height: 0, borderTop: "0.8vh solid transparent", borderBottom: "0.8vh solid transparent", borderRight: "0.8vw solid #7DD3FC" }} />
              <div style={{ width: "1.5vw", height: "0.15vh", backgroundColor: "#7DD3FC" }} />
            </div>
          </div>
          {step("STEP 06", "ATO PACK", "Sealed evidence pack generated; ready for continuous ATO submission", true)}
        </div>

        {/* Receipt strip */}
        <div style={{ marginTop: "1.5vh", border: "0.1vw solid rgba(125,211,252,0.3)", backgroundColor: "rgba(125,211,252,0.03)", padding: "1vh 1.5vw", display: "flex", alignItems: "center", gap: "1vw" }}>
          <div style={{ fontSize: "0.7vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.12vw", flexShrink: 0 }}>RECEIPT TYPES:</div>
          <div style={{ fontSize: "1vw", color: "#7DD3FC", letterSpacing: "0.05vw" }}>SCOID-CR · SCOAG-CR · SCOCO-CR · SCOSK-CR · SCOVF-CR</div>
          <div style={{ fontSize: "1vw", color: "rgba(224,242,254,0.5)" }}>→</div>
          <div style={{ fontSize: "1vw", color: "#FFFFFF", fontWeight: 500 }}>SCOGF-CR</div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.8vh", marginTop: "1.5vh" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 04/10</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
