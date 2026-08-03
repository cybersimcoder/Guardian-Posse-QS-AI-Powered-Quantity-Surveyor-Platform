export default function Slide09SovInfra() {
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
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION I — SOV INFRA</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.5vh", borderBottom: "0.1vh solid rgba(125,211,252,0.3)", paddingBottom: "1.6vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>VERTICAL 05 / 05</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              Sovereign Infrastructure
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.8vw", fontWeight: 600, color: "#7DD3FC", marginTop: "0.3vh" }}>Edge · Pi · Data Center</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 06 — DEPLOYMENT TIERS</div>
            <div>STATUS: ACTIVE</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "4vw", flex: 1 }}>

          {/* Left: 3-tier stack */}
          <div style={{ width: "28vw", flexShrink: 0, display: "flex", flexDirection: "column", gap: "1.2vh" }}>
            <div style={{ border: "0.1vw solid rgba(125,211,252,0.4)", backgroundColor: "rgba(125,211,252,0.06)", padding: "1.2vh 1.2vw" }}>
              <div style={{ fontSize: "0.7vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.12vw", marginBottom: "0.5vh" }}>TIER 1 — EDGE</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.3vw", fontWeight: 600, color: "#FFFFFF" }}>Raspberry Pi Field Node</div>
              <div style={{ fontSize: "0.9vw", color: "rgba(224,242,254,0.65)", marginTop: "0.4vh" }}>GP_RTOS · Air-gap · ARCS-CR</div>
            </div>
            <div style={{ display: "flex", justifyContent: "center" }}>
              <div style={{ width: "0.1vw", height: "1.2vh", backgroundColor: "rgba(125,211,252,0.4)" }} />
            </div>
            <div style={{ border: "0.1vw solid rgba(125,211,252,0.3)", backgroundColor: "rgba(125,211,252,0.03)", padding: "1.2vh 1.2vw" }}>
              <div style={{ fontSize: "0.7vw", color: "rgba(125,211,252,0.5)", letterSpacing: "0.12vw", marginBottom: "0.5vh" }}>TIER 2 — DESKTOP / SERVER</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.3vw", fontWeight: 600, color: "#E0F2FE" }}>Workstation / VM Node</div>
              <div style={{ fontSize: "0.9vw", color: "rgba(224,242,254,0.55)", marginTop: "0.4vh" }}>SpiderClaw · PQC Enclave · Nucleus</div>
            </div>
            <div style={{ display: "flex", justifyContent: "center" }}>
              <div style={{ width: "0.1vw", height: "1.2vh", backgroundColor: "rgba(125,211,252,0.4)" }} />
            </div>
            <div style={{ border: "0.1vw solid #7DD3FC", backgroundColor: "rgba(125,211,252,0.07)", padding: "1.2vh 1.2vw" }}>
              <div style={{ fontSize: "0.7vw", color: "#7DD3FC", letterSpacing: "0.12vw", marginBottom: "0.5vh" }}>TIER 3 — DATA CENTER</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.3vw", fontWeight: 600, color: "#FFFFFF" }}>Sovereign Rack</div>
              <div style={{ fontSize: "0.9vw", color: "rgba(224,242,254,0.75)", marginTop: "0.4vh" }}>Same GP_RTOS scheduler · ML-KEM-768 relay</div>
            </div>
            <div style={{ border: "0.1vw solid rgba(125,211,252,0.25)", padding: "0.8vh 1.2vw", display: "flex", gap: "1.5vw" }}>
              <div>
                <div style={{ fontSize: "0.65vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.1vw" }}>INFRA FAM.</div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.8vw", fontWeight: 700, color: "#FFFFFF", lineHeight: 1 }}>10</div>
              </div>
              <div>
                <div style={{ fontSize: "0.65vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.1vw" }}>MESH FAM.</div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.8vw", fontWeight: 700, color: "#7DD3FC", lineHeight: 1 }}>6</div>
              </div>
              <div>
                <div style={{ fontSize: "0.65vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.1vw" }}>PQC FAM.</div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.8vw", fontWeight: 700, color: "#7DD3FC", lineHeight: 1 }}>5</div>
              </div>
            </div>
          </div>

          {/* Right: bullets */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "0.9vh" }}>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "#7DD3FC", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>GP_RTOS: same scheduler from a $35 Raspberry Pi to a full data-center rack</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>Every deployment tier receipted at install time — no silent provisioning</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>Nucleus codec: 4–12× lossless compression, CRTA receipt proves ratio at every encode</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>PQC Enclave: ML-KEM-768 key vault — NIST PQC-compliant on-prem, air-gapped</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>Sovereign Mesh: ML-KEM-768 encrypted relay — verified across any topology, offline-capable</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>White-label update protocol: hub-to-Pi fleet updates with poll / download / verify / apply / ack receipts</div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.8vh", marginTop: "auto" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 09/10</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
