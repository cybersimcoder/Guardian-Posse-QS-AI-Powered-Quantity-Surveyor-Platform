export default function Slide08LegalTrade() {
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
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION H — LEGAL TRADE</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.5vh", borderBottom: "0.1vh solid rgba(125,211,252,0.3)", paddingBottom: "1.6vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>VERTICAL 04 / 05</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              Legal &amp; Trade
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.8vw", fontWeight: 600, color: "#7DD3FC", marginTop: "0.3vh" }}>VeriGate · OSCAL · Legal AI</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 05 — LEGAL PIPELINE</div>
            <div>STATUS: SEALED</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "4vw", flex: 1 }}>

          {/* Left: CO pipeline */}
          <div style={{ width: "28vw", flexShrink: 0, display: "flex", flexDirection: "column", gap: "1.5vh" }}>
            <div style={{ border: "0.1vw solid #7DD3FC", backgroundColor: "rgba(125,211,252,0.04)", padding: "1.5vh 1.2vw", position: "relative" }}>
              <div style={{ position: "absolute", top: 0, left: 0, padding: "0.4vh 0.7vw", borderBottom: "0.1vw solid #7DD3FC", borderRight: "0.1vw solid #7DD3FC", fontSize: "0.65vw", color: "#7DD3FC" }}>CO PIPELINE H.1</div>
              <div style={{ marginTop: "3.5vh", display: "flex", flexDirection: "column", gap: "0.6vh" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.8vw" }}>
                  <div style={{ width: "0.35vw", height: "0.35vw", backgroundColor: "#7DD3FC", flexShrink: 0 }} />
                  <div style={{ fontSize: "0.95vw", color: "#7DD3FC" }}>01 Draft</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.8vw" }}>
                  <div style={{ width: "0.35vw", height: "0.35vw", backgroundColor: "rgba(125,211,252,0.45)", flexShrink: 0 }} />
                  <div style={{ fontSize: "0.95vw", color: "rgba(224,242,254,0.75)" }}>02 Submitted</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.8vw" }}>
                  <div style={{ width: "0.35vw", height: "0.35vw", backgroundColor: "rgba(125,211,252,0.45)", flexShrink: 0 }} />
                  <div style={{ fontSize: "0.95vw", color: "rgba(224,242,254,0.75)" }}>03 Review</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.8vw" }}>
                  <div style={{ width: "0.35vw", height: "0.35vw", backgroundColor: "rgba(125,211,252,0.45)", flexShrink: 0 }} />
                  <div style={{ fontSize: "0.95vw", color: "rgba(224,242,254,0.75)" }}>04 Approved</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.8vw" }}>
                  <div style={{ width: "0.35vw", height: "0.35vw", backgroundColor: "rgba(125,211,252,0.45)", flexShrink: 0 }} />
                  <div style={{ fontSize: "0.95vw", color: "rgba(224,242,254,0.75)" }}>05 Patch</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.8vw" }}>
                  <div style={{ width: "0.35vw", height: "0.35vw", backgroundColor: "rgba(125,211,252,0.45)", flexShrink: 0 }} />
                  <div style={{ fontSize: "0.95vw", color: "rgba(224,242,254,0.75)" }}>06 Verify</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.8vw" }}>
                  <div style={{ width: "0.35vw", height: "0.35vw", backgroundColor: "#7DD3FC", flexShrink: 0 }} />
                  <div style={{ fontSize: "0.95vw", color: "#7DD3FC" }}>07 Archived</div>
                </div>
              </div>
            </div>
            <div style={{ border: "0.1vw solid rgba(125,211,252,0.25)", padding: "1vh 1.2vw" }}>
              <div style={{ fontSize: "0.7vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.1vw", marginBottom: "0.5vh" }}>RECEIPT CHAIN</div>
              <div style={{ fontSize: "0.9vw", color: "#7DD3FC", lineHeight: 1.5 }}>VeriGate CRTA → Legal AI bundle → ABA + NIST + EU AI Act per-run receipt</div>
            </div>
          </div>

          {/* Right: bullets */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "0.9vh" }}>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "#7DD3FC", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>VeriGate seals every AI legal output into a tamper-evident receipt chain before response returns</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>Every brief, contract, and ruling — chain-provable in court</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>OSCAL exports auto-generated: no manual document assembly for regulatory submissions</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>MCP automation: Zapier / MCP endpoints trigger receipt-generating workflows</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>Trade governance: every change order gated through a GP-approved cryptographic receipt</div>
            </div>
            <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
              <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.8vh" }} />
              <div style={{ fontSize: "1.2vw", color: "rgba(224,242,254,0.88)", lineHeight: 1.45 }}>Sovereign Composer CO pipeline: Draft → Submit → Review → Approve → Patch → Verify → Archive</div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.8vh", marginTop: "auto" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 08/10</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
