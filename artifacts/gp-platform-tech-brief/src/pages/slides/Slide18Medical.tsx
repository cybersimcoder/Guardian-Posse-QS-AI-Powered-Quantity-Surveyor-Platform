export default function Slide18Medical() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  const red = "rgba(248,113,113,0.9)";

  return (
    <div style={gridBg}>
      <div style={{ position: "absolute", top: "2vh", left: "2vw", right: "2vw", bottom: "2vh", border: `0.2vw solid ${red}`, boxSizing: "border-box" }}>
        <div style={{ position: "absolute", top: "1vh", left: "1vw", right: "1vw", bottom: "1vh", border: `0.1vw dashed rgba(248,113,113,0.35)`, boxSizing: "border-box" }} />
      </div>
      <div style={{ position: "absolute", top: "10vh", left: "10vw", width: "2vw", height: "0.1vh", backgroundColor: red }} />
      <div style={{ position: "absolute", top: "9vw", left: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: red }} />
      <div style={{ position: "absolute", bottom: "10vh", right: "10vw", width: "2vw", height: "0.1vh", backgroundColor: red }} />
      <div style={{ position: "absolute", bottom: "9vw", right: "10.95vw", width: "0.1vw", height: "2vw", backgroundColor: red }} />
      <div style={{ position: "absolute", top: "4vh", left: "50vw", transform: "translateX(-50%)", fontSize: "0.8vw", color: red, display: "flex", alignItems: "center", gap: "1vw" }}>
        <span>|</span><span style={{ borderTop: `0.1vh solid ${red}`, width: "10vw" }} /><span>ELEVATION R — MEDICAL</span><span style={{ borderTop: `0.1vh solid ${red}`, width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2vh", borderBottom: `0.1vh solid rgba(248,113,113,0.3)`, paddingBottom: "1.5vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(248,113,113,0.8)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>MEDICAL · PILLAR 4 OF 4</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              Sovereign Healthcare Chains
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.5vw", fontWeight: 600, color: red, marginTop: "0.4vh" }}>Chain-of-Custody from Implant to Insurer · Six Family Chains</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 13 — MEDICAL CHAINS</div>
            <div>STATUS: ACTIVE</div>
          </div>
        </div>

        {/* 6 chains in 3×2 grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1.4vw", flex: 1 }}>

          <div style={{ border: `0.15vw solid ${red}`, backgroundColor: "rgba(248,113,113,0.05)", padding: "1.2vh 1.2vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: red, letterSpacing: "0.14vw" }}>FAM-CIED · GP-#1288+</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.18vw", fontWeight: 700, color: "#FFFFFF" }}>CIED Chain</div>
            <div style={{ fontSize: "0.84vw", color: "rgba(224,242,254,0.82)", lineHeight: 1.4 }}>Cardiac Implantable Electronic Device sovereignty. Receipted firmware update attestation, pacing command chain, therapy event log, and sovereignty declaration. Every heartbeat-modifying command receipted before execution — patient harm prevention gate enforced at hardware level.</div>
          </div>

          <div style={{ border: `0.1vw solid rgba(248,113,113,0.45)`, backgroundColor: "rgba(248,113,113,0.02)", padding: "1.2vh 1.2vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: "rgba(248,113,113,0.75)", letterSpacing: "0.14vw" }}>FAM-CGM · GP-#1300+</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.18vw", fontWeight: 700, color: "#E0F2FE" }}>CGM Chain</div>
            <div style={{ fontSize: "0.84vw", color: "rgba(224,242,254,0.68)", lineHeight: 1.4 }}>Closed-Loop Glucose/Insulin Sovereignty. Glucose telemetry, closed-loop insulin command, loop-break receipt, pairing governance, glycemic event log, algorithm version receipt, calibration chain, temporal binding, and FDA PMA bridge. Every insulin command receipted before delivery.</div>
          </div>

          <div style={{ border: `0.1vw solid rgba(248,113,113,0.45)`, backgroundColor: "rgba(248,113,113,0.02)", padding: "1.2vh 1.2vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: "rgba(248,113,113,0.75)", letterSpacing: "0.14vw" }}>FAM-BCI · GP-#1312+</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.18vw", fontWeight: 700, color: "#E0F2FE" }}>BCI Chain</div>
            <div style={{ fontSize: "0.84vw", color: "rgba(224,242,254,0.68)", lineHeight: 1.4 }}>Brain-Computer Interface Sovereignty. Neural streaming telemetry, neural entropy binding, stimulation command receipt, firmware update attestation, AI inference receipt, patient harm prevention gate, external decode receipt, emergency override chain, and power-budget protocol.</div>
          </div>

          <div style={{ border: `0.1vw solid rgba(248,113,113,0.45)`, backgroundColor: "rgba(248,113,113,0.02)", padding: "1.2vh 1.2vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: "rgba(248,113,113,0.75)", letterSpacing: "0.14vw" }}>FAM-PSY · GP-#1324+</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.18vw", fontWeight: 700, color: "#E0F2FE" }}>Psychology Chain</div>
            <div style={{ fontSize: "0.84vw", color: "rgba(224,242,254,0.68)", lineHeight: 1.4 }}>DSM-5 → ICD-10 diagnostic derivation receipt. Validated assessment instrument chain. Clinician review gate — AI-assisted diagnostic suggestion is flagged and receipted before clinician review. No AI diagnosis without human-in-the-loop receipt.</div>
          </div>

          <div style={{ border: `0.1vw solid rgba(248,113,113,0.45)`, backgroundColor: "rgba(248,113,113,0.02)", padding: "1.2vh 1.2vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: "rgba(248,113,113,0.75)", letterSpacing: "0.14vw" }}>FAM-SFX · GP-#1336+</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.18vw", fontWeight: 700, color: "#E0F2FE" }}>Sensor Fusion Chain</div>
            <div style={{ fontSize: "0.84vw", color: "rgba(224,242,254,0.68)", lineHeight: 1.4 }}>Clinical sensor fusion and intelligence sovereignty. Multi-modal sensor feeds receipted on ingestion, fused under a Merkle composition tree, and exposed through a single CRTA-anchored clinical intelligence API. One receipt for the complete picture.</div>
          </div>

          <div style={{ border: `0.1vw solid rgba(248,113,113,0.45)`, backgroundColor: "rgba(248,113,113,0.02)", padding: "1.2vh 1.2vw", display: "flex", flexDirection: "column" as const, gap: "0.5vh" }}>
            <div style={{ fontSize: "0.62vw", color: "rgba(248,113,113,0.75)", letterSpacing: "0.14vw" }}>FAM-RX · GP-#1348+</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.18vw", fontWeight: 700, color: "#E0F2FE" }}>Pharmacy & Rx Chain</div>
            <div style={{ fontSize: "0.84vw", color: "rgba(224,242,254,0.68)", lineHeight: 1.4 }}>Prescription sovereignty from prescriber pen to dispense. Prescriber identity receipt, formulary gate, DEA schedule check, dispense receipt, and patient confirmation chain. Every controlled substance dispensing is a receipted, provable event — not a database entry.</div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: `0.1vh solid rgba(248,113,113,0.3)`, paddingTop: "1.8vh", marginTop: "1.5vh" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 18/20</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: `0.1vw solid ${red}`, display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: `0.1vw solid ${red}`, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
