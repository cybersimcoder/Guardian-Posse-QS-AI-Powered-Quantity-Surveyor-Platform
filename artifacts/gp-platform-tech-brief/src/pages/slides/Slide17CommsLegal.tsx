export default function Slide17CommsLegal() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  const gold = "rgba(251,191,36,0.9)";

  return (
    <div style={gridBg}>
      <div style={{ position: "absolute", top: "2vh", left: "2vw", right: "2vw", bottom: "2vh", border: `0.2vw solid ${gold}`, boxSizing: "border-box" }}>
        <div style={{ position: "absolute", top: "1vh", left: "1vw", right: "1vw", bottom: "1vh", border: `0.1vw dashed rgba(251,191,36,0.35)`, boxSizing: "border-box" }} />
      </div>
      <div style={{ position: "absolute", top: "10vh", left: "10vw", width: "2vw", height: "0.1vh", backgroundColor: gold }} />
      <div style={{ position: "absolute", top: "9vw", left: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: gold }} />
      <div style={{ position: "absolute", bottom: "10vh", right: "10vw", width: "2vw", height: "0.1vh", backgroundColor: gold }} />
      <div style={{ position: "absolute", bottom: "9vw", right: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: gold }} />
      <div style={{ position: "absolute", top: "4vh", left: "50vw", transform: "translateX(-50%)", fontSize: "0.8vw", color: gold, display: "flex", alignItems: "center", gap: "1vw" }}>
        <span>|</span><span style={{ borderTop: `0.1vh solid ${gold}`, width: "10vw" }} /><span>ELEVATION Q — COMMS & LEGAL</span><span style={{ borderTop: `0.1vh solid ${gold}`, width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2vh", borderBottom: `0.1vh solid rgba(251,191,36,0.3)`, paddingBottom: "1.5vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(251,191,36,0.7)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>COMMS & LEGAL · PILLAR 3 OF 4</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              Sovereign Communications
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.5vw", fontWeight: 600, color: gold, marginTop: "0.4vh" }}>Messenger · MINT · Emergency · Visibility · Drone C2 · VCG Trade</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 12 — COMMS SOVEREIGNTY</div>
            <div>STATUS: ACTIVE</div>
          </div>
        </div>

        {/* 3 × 2 grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1.5vw", flex: 1 }}>

          <div style={{ border: `0.15vw solid ${gold}`, backgroundColor: "rgba(251,191,36,0.05)", padding: "1.3vh 1.3vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: gold, letterSpacing: "0.14vw" }}>SCSH-CR · C2 SERVICE</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.2vw", fontWeight: 700, color: "#FFFFFF" }}>Sovereign Messenger</div>
            <div style={{ fontSize: "0.85vw", color: "rgba(224,242,254,0.82)", lineHeight: 1.4 }}>ML-KEM-768 post-quantum encrypted C2 channel. Every message receipted with sender identity, timestamp, and key-binding proof. No unreceipted message leaves the platform. Offline-capable with relay queue.</div>
          </div>

          <div style={{ border: `0.1vw solid rgba(251,191,36,0.4)`, backgroundColor: "rgba(251,191,36,0.02)", padding: "1.3vh 1.3vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: "rgba(251,191,36,0.7)", letterSpacing: "0.14vw" }}>MINT-CR · NETWORKING</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.2vw", fontWeight: 700, color: "#E0F2FE" }}>MINT Networking</div>
            <div style={{ fontSize: "0.85vw", color: "rgba(224,242,254,0.68)", lineHeight: 1.4 }}>Minimal Intrusion Network Topology: receipted peer discovery with zero passive broadcast. Nodes announce only to authorised peers. Every topology change triggers a CRTA receipt — no silent re-routing.</div>
          </div>

          <div style={{ border: `0.1vw solid rgba(251,191,36,0.4)`, backgroundColor: "rgba(251,191,36,0.02)", padding: "1.3vh 1.3vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: "rgba(251,191,36,0.7)", letterSpacing: "0.14vw" }}>ICS-CR · EMERGENCY MGMT</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.2vw", fontWeight: 700, color: "#E0F2FE" }}>Emergency Management</div>
            <div style={{ fontSize: "0.85vw", color: "rgba(224,242,254,0.68)", lineHeight: 1.4 }}>ICS command structure with receipted operations, resource staging, and ICS 205 comm plan (frequencies, users, encryption, dispatcher). Receipted chain-of-command from EOC to field unit — court-admissible incident record.</div>
          </div>

          <div style={{ border: `0.1vw solid rgba(251,191,36,0.4)`, backgroundColor: "rgba(251,191,36,0.02)", padding: "1.3vh 1.3vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: "rgba(251,191,36,0.7)", letterSpacing: "0.14vw" }}>SVR-CR · VISIBILITY</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.2vw", fontWeight: 700, color: "#E0F2FE" }}>Sovereign Visibility</div>
            <div style={{ fontSize: "0.85vw", color: "rgba(224,242,254,0.68)", lineHeight: 1.4 }}>Real-time situational awareness with CRTA-anchored sensor feeds. Every sensor reading, camera frame, and RF signal receipted on ingestion. Evidence preserves chain-of-custody from sensor to courtroom.</div>
          </div>

          <div style={{ border: `0.1vw solid rgba(251,191,36,0.4)`, backgroundColor: "rgba(251,191,36,0.02)", padding: "1.3vh 1.3vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: "rgba(251,191,36,0.7)", letterSpacing: "0.14vw" }}>DCHB-CR · DRONE C2</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.2vw", fontWeight: 700, color: "#E0F2FE" }}>Drone Command Hub</div>
            <div style={{ fontSize: "0.85vw", color: "rgba(224,242,254,0.68)", lineHeight: 1.4 }}>Receipted drone command and telemetry over encrypted C2 channel. Every waypoint, command, and sensor payload receipted before transmission. Character of true friendship: the platform that protects those who protect us.</div>
          </div>

          <div style={{ border: `0.1vw solid rgba(251,191,36,0.4)`, backgroundColor: "rgba(251,191,36,0.02)", padding: "1.3vh 1.3vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: "rgba(251,191,36,0.7)", letterSpacing: "0.14vw" }}>VCG-CR · TRADE GOVERNANCE</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.2vw", fontWeight: 700, color: "#E0F2FE" }}>VCG Trade Governance</div>
            <div style={{ fontSize: "0.85vw", color: "rgba(224,242,254,0.68)", lineHeight: 1.4 }}>Posture gate on codec encoder/decoder/signal ingest/risk for every trade. Six strategy policy gates. Market stream compression 40–65% with round-trip integrity. Position, drawdown, sector, and leverage risk receipted per operation.</div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: `0.1vh solid rgba(251,191,36,0.3)`, paddingTop: "1.8vh", marginTop: "1.5vh" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 17/20</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: `0.1vw solid ${gold}`, display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: `0.1vw solid ${gold}`, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
