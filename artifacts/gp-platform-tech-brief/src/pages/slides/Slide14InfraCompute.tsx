export default function Slide14InfraCompute() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  const green = "rgba(167,243,208,0.9)";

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
        <span>|</span><span style={{ borderTop: `0.1vh solid ${green}`, width: "10vw" }} /><span>ELEVATION N — INFRASTRUCTURE 1/3</span><span style={{ borderTop: `0.1vh solid ${green}`, width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.5vh", borderBottom: `0.1vh solid rgba(167,243,208,0.3)`, paddingBottom: "1.6vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(167,243,208,0.7)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>INFRASTRUCTURE · PILLAR 2 OF 4 · PART 1/3</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              Sovereign Compute
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.6vw", fontWeight: 600, color: green, marginTop: "0.4vh" }}>GP_RTOS AI Stack · PCM⁴ Sovereignty · Quadradisic Compute</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 09 — COMPUTE SOVEREIGNTY</div>
            <div>STATUS: ACTIVE</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "3vw", flex: 1 }}>

          {/* Left: 3 stacked boxes */}
          <div style={{ width: "34vw", flexShrink: 0, display: "flex", flexDirection: "column", gap: "1.2vh" }}>
            <div style={{ border: `0.1vw solid ${green}`, backgroundColor: "rgba(167,243,208,0.05)", padding: "1.4vh 1.4vw", flex: 1 }}>
              <div style={{ fontSize: "0.65vw", color: green, letterSpacing: "0.14vw", marginBottom: "0.5vh" }}>GP_RTOS AI STACK</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.25vw", fontWeight: 700, color: "#FFFFFF", marginBottom: "0.5vh" }}>GP_RTOS AI Stack</div>
              <div style={{ fontSize: "0.88vw", color: "rgba(224,242,254,0.78)", lineHeight: 1.4 }}>On boot: GP_RTOS task scheduler runs, WCET bounds are certified, PCM codebook is provisioned, VeriGate relay activates. Compliance export includes OSCAL + CRTA + WCET + codebook + VeriGate seal. A missed deadline is a chain event — not a silent drop.</div>
            </div>
            <div style={{ border: `0.1vw solid rgba(167,243,208,0.45)`, backgroundColor: "rgba(167,243,208,0.02)", padding: "1.4vh 1.4vw", flex: 1 }}>
              <div style={{ fontSize: "0.65vw", color: "rgba(167,243,208,0.7)", letterSpacing: "0.14vw", marginBottom: "0.5vh" }}>PCM⁴ SOVEREIGNTY STACK</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.25vw", fontWeight: 700, color: "#E0F2FE", marginBottom: "0.5vh" }}>PCM⁴ Sovereignty Stack</div>
              <div style={{ fontSize: "0.88vw", color: "rgba(224,242,254,0.7)", lineHeight: 1.4 }}>Four formerly separate PCM disciplines unified on a single $35 Pi: Pulse Control Memory + Phase Control Modulation + PCM^RTOS Codec + Cognitive AI. Unbroken physics→cryptography chain. WCET-certified domain AI from edge to rack.</div>
            </div>
            <div style={{ border: `0.1vw solid rgba(167,243,208,0.45)`, backgroundColor: "rgba(167,243,208,0.02)", padding: "1.4vh 1.4vw", flex: 1 }}>
              <div style={{ fontSize: "0.65vw", color: "rgba(167,243,208,0.7)", letterSpacing: "0.14vw", marginBottom: "0.5vh" }}>QUADRADISIC COMPUTE GOVERNOR™</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.25vw", fontWeight: 700, color: "#E0F2FE", marginBottom: "0.5vh" }}>Quadradisic Compute</div>
              <div style={{ fontSize: "0.88vw", color: "rgba(224,242,254,0.7)", lineHeight: 1.4 }}>PCM^RTOS codec governance chain, NEON-optimised for Raspberry Pi at 5W. Governs compute allocation across four independent codec lanes simultaneously — receipted per lane, per cycle.</div>
            </div>
          </div>

          {/* Right: key claims */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "1.2vh" }}>
            <div style={{ fontSize: "0.7vw", color: "rgba(167,243,208,0.7)", letterSpacing: "0.14vw", marginBottom: "0.4vh" }}>THE INTENT — COMPUTE SOVEREIGNTY</div>
            {[
              { text: "The same GP_RTOS task scheduler that runs on a $35 Pi runs in a federal data center — one codebase, one compliance posture", bright: true },
              { text: "PCM⁴ unifies the four PCM disciplines so a single sovereignty deployment covers all four compute modes without separate licenses or separate receipts" },
              { text: "WCET bounds are certified before the system is trusted — a soft real-time system that might miss a deadline cannot make sovereignty claims" },
              { text: "Quadradisic Compute gives the Pi four codec lanes at 5W — sovereign compute that runs on battery, solar, or emergency power" },
              { text: "Every boot sequence emits a chain: WCET-CR → CODEBOOK-CR → RELAY-CR → OSCAL export. No silent provisioning." },
              { text: "Physics→cryptography chain: PCM physics governs codec → codec governs compression → compression governs the evidence layer", bright: true },
            ].map((b, i) => (
              <div key={i} style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
                <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: b.bright ? green : "rgba(167,243,208,0.4)", marginTop: "0.4vh", height: "3.6vh" }} />
                <div style={{ fontSize: "1.05vw", color: b.bright ? "#FFFFFF" : "rgba(224,242,254,0.82)", lineHeight: 1.45, fontWeight: b.bright ? 500 : 400 }}>{b.text}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: `0.1vh solid rgba(167,243,208,0.3)`, paddingTop: "1.8vh", marginTop: "auto" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 14/20</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: `0.1vw solid ${green}`, display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: `0.1vw solid ${green}`, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
