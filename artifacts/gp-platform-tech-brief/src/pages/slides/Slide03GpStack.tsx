export default function Slide03GpStack() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  const card = (tag: string, name: string, desc: string, bright: boolean) => (
    <div style={{ border: `0.1vw solid ${bright ? "#7DD3FC" : "rgba(125,211,252,0.35)"}`, backgroundColor: bright ? "rgba(125,211,252,0.07)" : "rgba(125,211,252,0.02)", padding: "1.2vh 1.2vw", display: "flex", flexDirection: "column" as const, gap: "0.4vh" }}>
      <div style={{ fontSize: "0.65vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.15vw" }}>{tag}</div>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.5vw", fontWeight: 700, color: bright ? "#FFFFFF" : "#E0F2FE" }}>{name}</div>
      <div style={{ fontSize: "1.05vw", color: "rgba(224,242,254,0.78)", lineHeight: 1.45 }}>{desc}</div>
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
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION C</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.5vh", borderBottom: "0.1vh solid rgba(125,211,252,0.3)", paddingBottom: "1.8vh" }}>
          <div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.4vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF", textShadow: "0.1vw 0.1vw 0 rgba(125,211,252,0.2)" }}>
              The GP Stack
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "2vw", fontWeight: 600, color: "#7DD3FC", marginTop: "0.4vh" }}>Seven Sovereign Layers</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>SPEC: STACK-FULL</div>
            <div>STATUS: ACTIVE</div>
          </div>
        </div>

        {/* 7 cards: 4 left + 3 right */}
        <div style={{ display: "flex", gap: "2vw", flex: 1 }}>

          {/* Left: 4 cards */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "1vh" }}>
            {card("GP-LAYER-01", "GP_RTOS", "Hard-deadline task scheduler; a missed deadline is a chain event, not a silent drop", true)}
            {card("GP-LAYER-02", "AI Governer™", "Every AI inference gets a CRTA receipt before the response returns", false)}
            {card("GP-LAYER-03", "Gov^rnd", "Governance ratchet; each round advances a verifiable state machine", false)}
            {card("GP-LAYER-04", "SpiderClaw", "Autonomous OT/IT topology scan; every finding a chained receipt", false)}
          </div>

          {/* Right: 3 cards */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "1vh" }}>
            {card("GP-LAYER-05", "Nucleus", "4–12× lossless codec with a CRTA receipt proving the ratio", false)}
            {card("GP-LAYER-06", "PQC Enclave", "ML-KEM-768 + ML-DSA-65; CNSA 2.0 SHA-384/512 hash agility", false)}
            {card("GP-LAYER-07", "PCM^RTOS", "Pulse control codec sovereignty from sensor edge to data center", true)}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.8vh", marginTop: "1.5vh" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 03/10</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
