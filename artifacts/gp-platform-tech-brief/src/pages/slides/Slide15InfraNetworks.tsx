export default function Slide15InfraNetworks() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  const green = "rgba(167,243,208,0.9)";

  const col = (id: string, name: string, desc: string, bright = false) => (
    <div style={{ border: `0.1vw solid ${bright ? green : "rgba(167,243,208,0.35)"}`, backgroundColor: bright ? "rgba(167,243,208,0.05)" : "rgba(167,243,208,0.02)", padding: "1.3vh 1.3vw", flex: 1, display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
      <div style={{ fontSize: "0.62vw", color: bright ? green : "rgba(167,243,208,0.6)", letterSpacing: "0.14vw" }}>{id}</div>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.2vw", fontWeight: 700, color: bright ? "#FFFFFF" : "#E0F2FE" }}>{name}</div>
      <div style={{ fontSize: "0.87vw", color: bright ? "rgba(224,242,254,0.85)" : "rgba(224,242,254,0.65)", lineHeight: 1.4 }}>{desc}</div>
    </div>
  );

  return (
    <div style={gridBg}>
      <div style={{ position: "absolute", top: "2vh", left: "2vw", right: "2vw", bottom: "2vh", border: `0.2vw solid ${green}`, boxSizing: "border-box" }}>
        <div style={{ position: "absolute", top: "1vh", left: "1vw", right: "1vw", bottom: "1vh", border: `0.1vw dashed rgba(167,243,208,0.4)`, boxSizing: "border-box" }} />
      </div>
      <div style={{ position: "absolute", top: "10vh", left: "10vw", width: "2vw", height: "0.1vh", backgroundColor: green }} />
      <div style={{ position: "absolute", top: "9vw", left: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: green }} />
      <div style={{ position: "absolute", bottom: "10vh", right: "10vw", width: "2vw", height: "0.1vh", backgroundColor: green }} />
      <div style={{ position: "absolute", bottom: "9vw", right: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: green }} />
      <div style={{ position: "absolute", top: "4vh", left: "50vw", transform: "translateX(-50%)", fontSize: "0.8vw", color: green, display: "flex", alignItems: "center", gap: "1vw" }}>
        <span>|</span><span style={{ borderTop: `0.1vh solid ${green}`, width: "10vw" }} /><span>ELEVATION O — INFRASTRUCTURE 2/3</span><span style={{ borderTop: `0.1vh solid ${green}`, width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.5vh", borderBottom: `0.1vh solid rgba(167,243,208,0.3)`, paddingBottom: "1.6vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(167,243,208,0.7)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>INFRASTRUCTURE · PILLAR 2 OF 4 · PART 2/3</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              Sovereign Networks & Grid
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.6vw", fontWeight: 600, color: green, marginTop: "0.4vh" }}>Home · Grid · Workstation Mesh · Financial Infrastructure</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 10 — NETWORK SOVEREIGNTY</div>
            <div>STATUS: ACTIVE</div>
          </div>
        </div>

        {/* 4 cards across top */}
        <div style={{ display: "flex", gap: "1.5vw", marginBottom: "2.2vh" }}>
          {col("HNS-CR · HOME NETWORK", "Home Network Sovereignty", "Sovereign routing and VeriGate-anchored traffic governance from the home gateway. Every device handshake receipted. No unreceipted inbound connection survives the gate.", true)}
          {col("GSC-CR · GRID SOVEREIGNTY", "Grid Sovereignty Chain", "NERC CIP-aligned grid topology receipts. OT/IT convergence with a CRTA chain for every SCADA command. Autonomous anomaly detection that never fires without a receipt.")}
          {col("AIT-CR · AI TRANSPARENCY", "AI Transparency Chain", "Every AI inference on the workstation or grid node is logged, receipted, and queryable. Transparency is not an audit report — it is a live chain you can query at any moment.")}
          {col("FIR-CR · FINANCIAL INFRA", "Financial Infrastructure", "Codec compresses financial data streams 40–65% with round-trip integrity. Risk gate posture receipts on every encode/decode operation. Compliance-ready for SEC, FINRA, and FinCEN reporting chains.")}
        </div>

        {/* Workstation Mesh highlight row */}
        <div style={{ border: `0.15vw solid ${green}`, backgroundColor: "rgba(167,243,208,0.05)", padding: "1.4vh 1.8vw", display: "flex", gap: "3vw", alignItems: "flex-start" }}>
          <div style={{ flexShrink: 0, width: "20vw" }}>
            <div style={{ fontSize: "0.65vw", color: green, letterSpacing: "0.14vw", marginBottom: "0.5vh" }}>WSM-CR · WORKSTATION MESH</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.5vw", fontWeight: 700, color: "#FFFFFF" }}>Workstation Mesh</div>
            <div style={{ fontSize: "0.9vw", color: "rgba(224,242,254,0.78)", lineHeight: 1.4, marginTop: "0.5vh" }}>Sovereign peer-to-peer mesh across workstations — no hub, no single point of failure, every node a receipt issuer.</div>
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "0.6vh" }}>
            {[
              "Each workstation node runs the same GP_RTOS scheduler — heterogeneous hardware, homogeneous governance",
              "SpiderClaw autonomous topology scan runs across the mesh, receipting every discovered device and connection",
              "PQC Enclave on each node issues ML-KEM-768 session keys — the mesh is post-quantum encrypted end-to-end",
              "Financial and grid nodes join the same mesh: one network-level CRTA chain for every regulated vertical",
            ].map((t, i) => (
              <div key={i} style={{ display: "flex", gap: "1vw", alignItems: "flex-start" }}>
                <div style={{ width: "0.18vw", flexShrink: 0, backgroundColor: i === 0 ? green : "rgba(167,243,208,0.4)", marginTop: "0.3vh", height: "3.2vh" }} />
                <div style={{ fontSize: "1vw", color: i === 0 ? "#FFFFFF" : "rgba(224,242,254,0.8)", lineHeight: 1.4 }}>{t}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: `0.1vh solid rgba(167,243,208,0.3)`, paddingTop: "1.8vh", marginTop: "auto" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 15/20</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: `0.1vw solid ${green}`, display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: `0.1vw solid ${green}`, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
