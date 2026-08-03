export default function Slide19CrtaChain() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  const pillars = [
    { label: "CODEC STACK", color: "#7DD3FC", receipts: ["CBSDI-CR", "CWSD-CR", "NCASD-CR", "VGBR-CR", "SPNR-CR", "AIRR-CR"] },
    { label: "INFRASTRUCTURE", color: "rgba(167,243,208,0.9)", receipts: ["RTOS-CR", "PCM4-CR", "QDC-CR", "HNS-CR", "GSC-CR", "WSM-CR", "ACA-CR", "ZKP-CR", "KISS-CR"] },
    { label: "COMMS & LEGAL", color: "rgba(251,191,36,0.9)", receipts: ["SCSH-CR", "MINT-CR", "ICS-CR", "SVR-CR", "DCHB-CR", "VCG-CR"] },
    { label: "MEDICAL", color: "rgba(248,113,113,0.85)", receipts: ["CIED-CR", "CGM-CR", "BCI-CR", "PSY-CR", "SFX-CR", "RX-CR"] },
  ];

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
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION S — CRTA CHAIN ARCHITECTURE</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.2vh", borderBottom: "0.1vh solid rgba(125,211,252,0.3)", paddingBottom: "1.5vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>CROSS-DOMAIN · ALL 4 PILLARS</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              One Receipt Chain. Every Domain.
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.5vw", fontWeight: 600, color: "#7DD3FC", marginTop: "0.4vh" }}>All 27 receipts flow into a single CRTA Merkle root — PCM^RTOS</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 14 — CRTA ARCHITECTURE</div>
            <div>STATUS: ACTIVE</div>
          </div>
        </div>

        {/* 4 pillar columns → root */}
        <div style={{ display: "flex", gap: "2vw", flex: 1 }}>
          {pillars.map((p) => (
            <div key={p.label} style={{ flex: 1, display: "flex", flexDirection: "column", gap: "0.5vh" }}>
              <div style={{ border: `0.15vw solid ${p.color}`, backgroundColor: "rgba(125,211,252,0.04)", padding: "0.7vh 0.8vw", textAlign: "center" as const }}>
                <div style={{ fontSize: "0.65vw", color: p.color, letterSpacing: "0.14vw" }}>{p.label}</div>
              </div>
              {p.receipts.map((r) => (
                <div key={r} style={{ border: `0.08vw solid ${p.color}`, opacity: 0.7, padding: "0.5vh 0.7vw", display: "flex", alignItems: "center", gap: "0.4vw" }}>
                  <div style={{ width: "0.3vw", height: "0.3vw", backgroundColor: p.color, flexShrink: 0, opacity: 0.8 }} />
                  <div style={{ fontSize: "0.78vw", color: "rgba(224,242,254,0.75)" }}>{r}</div>
                </div>
              ))}
              {/* Down-arrow */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.1vh", marginTop: "0.4vh" }}>
                <div style={{ width: "0.08vw", height: "2.5vh", backgroundColor: p.color, opacity: 0.5 }} />
                <div style={{ width: 0, height: 0, borderLeft: "0.5vw solid transparent", borderRight: "0.5vw solid transparent", borderTop: `0.6vh solid ${p.color}`, opacity: 0.6 }} />
              </div>
            </div>
          ))}
        </div>

        {/* Root block */}
        <div style={{ border: "0.2vw solid #7DD3FC", backgroundColor: "rgba(125,211,252,0.08)", padding: "1.4vh 1.8vw", display: "flex", alignItems: "center", gap: "2.5vw", margin: "0.5vh 0 0" }}>
          <div style={{ flexShrink: 0 }}>
            <div style={{ fontSize: "0.65vw", color: "rgba(125,211,252,0.65)", letterSpacing: "0.15vw", marginBottom: "0.3vh" }}>CRYPTOGRAPHIC ROOT</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "2.2vw", fontWeight: 700, color: "#7DD3FC", lineHeight: 1 }}>PCM^RTOS</div>
            <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.6)", marginTop: "0.3vh" }}>CRTA Merkle Anchor</div>
          </div>
          <div style={{ width: "0.1vw", height: "6vh", backgroundColor: "rgba(125,211,252,0.4)", flexShrink: 0 }} />
          <div style={{ flex: 1, display: "flex", gap: "2.5vw" }}>
            {[
              { label: "TOTAL RECEIPTS", value: "27+", sub: "across all 4 pillars" },
              { label: "CHAIN POLICY", value: "HMAC", sub: "SHA-384 / SHA-512" },
              { label: "OFFLINE-CAPABLE", value: "YES", sub: "queue → flush on reconnect" },
              { label: "COURT-ADMISSIBLE", value: "YES", sub: "ZKP-verifiable, re-derivable" },
            ].map((s) => (
              <div key={s.label}>
                <div style={{ fontSize: "0.6vw", color: "rgba(224,242,254,0.5)", letterSpacing: "0.12vw" }}>{s.label}</div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.8vw", fontWeight: 700, color: "#FFFFFF", lineHeight: 1.1 }}>{s.value}</div>
                <div style={{ fontSize: "0.75vw", color: "rgba(224,242,254,0.55)" }}>{s.sub}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.5vh", marginTop: "0.8vh" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 19/20</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
