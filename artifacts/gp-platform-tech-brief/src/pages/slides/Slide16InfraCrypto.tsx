export default function Slide16InfraCrypto() {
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
        <span>|</span><span style={{ borderTop: `0.1vh solid ${green}`, width: "10vw" }} /><span>ELEVATION P — INFRASTRUCTURE 3/3</span><span style={{ borderTop: `0.1vh solid ${green}`, width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.5vh", borderBottom: `0.1vh solid rgba(167,243,208,0.3)`, paddingBottom: "1.6vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(167,243,208,0.7)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>INFRASTRUCTURE · PILLAR 2 OF 4 · PART 3/3 — CRYPTOGRAPHIC FOUNDATION</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              Sovereign Cryptographic Foundation
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.6vw", fontWeight: 600, color: green, marginTop: "0.4vh" }}>Composition Algebra · ZK Proof Attestation · Nucleus KISS Suite</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 11 — CRYPTO FOUNDATION</div>
            <div>STATUS: ACTIVE</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "3vw", flex: 1 }}>
          {/* Left column: 3 stacked boxes */}
          <div style={{ width: "38vw", flexShrink: 0, display: "flex", flexDirection: "column", gap: "1.2vh" }}>

            <div style={{ border: `0.1vw solid ${green}`, backgroundColor: "rgba(167,243,208,0.05)", padding: "1.4vh 1.4vw", flex: 1 }}>
              <div style={{ fontSize: "0.65vw", color: green, letterSpacing: "0.14vw", marginBottom: "0.5vh" }}>ACA-CR · COMPOSITION ALGEBRA EXTENSIONS</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.25vw", fontWeight: 700, color: "#FFFFFF", marginBottom: "0.5vh" }}>Composition Algebra Ext.</div>
              <div style={{ fontSize: "0.88vw", color: "rgba(224,242,254,0.82)", lineHeight: 1.4 }}>GP-NP-59 Trust Monoid: nine algebraic extension systems that let governance receipts compose under formal associativity and identity laws. Two receipts proven equivalent by the algebra are provably interchangeable — no manual audit required. Machine-checked arithmetic core (Z3 SMT solver).</div>
            </div>

            <div style={{ border: `0.1vw solid rgba(167,243,208,0.45)`, backgroundColor: "rgba(167,243,208,0.02)", padding: "1.4vh 1.4vw", flex: 1 }}>
              <div style={{ fontSize: "0.65vw", color: "rgba(167,243,208,0.7)", letterSpacing: "0.14vw", marginBottom: "0.5vh" }}>ZKP-CR · ZERO-KNOWLEDGE PROOF ATTESTATION</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.25vw", fontWeight: 700, color: "#E0F2FE", marginBottom: "0.5vh" }}>ZK Proof Attestation Suite</div>
              <div style={{ fontSize: "0.88vw", color: "rgba(224,242,254,0.7)", lineHeight: 1.4 }}>GP-NP-60: nine ZKP systems built over the Trust Monoid. Prove compliance without revealing the underlying data. Court-admissible: the verifier can confirm a finding without seeing the raw evidence. ZKPSD-CR terminal emits batch proofs for auditors.</div>
            </div>

            <div style={{ border: `0.1vw solid rgba(167,243,208,0.45)`, backgroundColor: "rgba(167,243,208,0.02)", padding: "1.4vh 1.4vw", flex: 1 }}>
              <div style={{ fontSize: "0.65vw", color: "rgba(167,243,208,0.7)", letterSpacing: "0.14vw", marginBottom: "0.5vh" }}>KISS-CR · NUCLEUS KISS SUITE</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.25vw", fontWeight: 700, color: "#E0F2FE", marginBottom: "0.5vh" }}>Nucleus KISS Suite</div>
              <div style={{ fontSize: "0.88vw", color: "rgba(224,242,254,0.7)", lineHeight: 1.4 }}>GP-NP-61: install, bundle, calibration, compression receipts, RTOS WCET gate, VeriGate gate, offline queue. KISS = Keep It Sovereign and Simple. The full sovereignty chain compressed into a single deploy-ready bundle for air-gapped sites.</div>
            </div>
          </div>

          {/* Right: intent + the math row */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "1.1vh" }}>
            <div style={{ fontSize: "0.7vw", color: "rgba(167,243,208,0.7)", letterSpacing: "0.14vw", marginBottom: "0.4vh" }}>THE INTENT — CRYPTOGRAPHIC FOUNDATION</div>
            {[
              { t: "Governance receipts are not just logs — they are elements of a Trust Monoid, with provable composition rules verified by SMT solver", bright: true },
              { t: "ZK proofs let regulators verify compliance without reading the underlying data — the sovereignty chain meets FOIA and attorney-client privilege simultaneously" },
              { t: "Composition Algebra means two independently-issued receipts from different GP nodes can be merged into a single proof that no human auditor needs to reconcile" },
              { t: "KISS Suite collapses 10 sovereign installation steps into one idempotent script — the same bundle deploys to a Raspberry Pi or a federal rack" },
              { t: "Offline queue in KISS holds receipts when the relay is unreachable, then flushes in order when connectivity returns — no sovereignty gap during outage" },
              { t: "All three layers — Algebra, ZKP, KISS — share the same cryptographic root: PCM^RTOS. The math and the hardware are the same chain.", bright: true },
            ].map((b, i) => (
              <div key={i} style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
                <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: b.bright ? green : "rgba(167,243,208,0.4)", marginTop: "0.4vh", height: "3.4vh" }} />
                <div style={{ fontSize: "1.02vw", color: b.bright ? "#FFFFFF" : "rgba(224,242,254,0.82)", lineHeight: 1.44, fontWeight: b.bright ? 500 : 400 }}>{b.t}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: `0.1vh solid rgba(167,243,208,0.3)`, paddingTop: "1.8vh", marginTop: "auto" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 16/20</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: `0.1vw solid ${green}`, display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: `0.1vw solid ${green}`, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
