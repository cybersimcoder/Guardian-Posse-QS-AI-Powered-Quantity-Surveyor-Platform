export default function Slide12CodecScience() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  const bullet = (text: string, bright = false) => (
    <div style={{ display: "flex", gap: "1.2vw", alignItems: "flex-start" }}>
      <div style={{ width: "0.22vw", flexShrink: 0, backgroundColor: bright ? "#7DD3FC" : "rgba(125,211,252,0.5)", marginTop: "0.4vh", height: "3.6vh" }} />
      <div style={{ fontSize: "1.1vw", color: bright ? "#FFFFFF" : "rgba(224,242,254,0.85)", lineHeight: 1.45, fontWeight: bright ? 500 : 400 }}>{text}</div>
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
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION L — CODEC STACK 1/2</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.5vh", borderBottom: "0.1vh solid rgba(125,211,252,0.3)", paddingBottom: "1.6vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>CODEC STACK · PILLAR 1 OF 4</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              The Science of Sovereign Compression
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.6vw", fontWeight: 600, color: "#7DD3FC", marginTop: "0.4vh" }}>Codebook · Codeword Encryption · Nucleus Attestation</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 07 — CODEC PIPELINE</div>
            <div>STATUS: ACTIVE</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "3vw", flex: 1 }}>

          {/* Left: 3 stacked capability boxes */}
          <div style={{ width: "34vw", flexShrink: 0, display: "flex", flexDirection: "column", gap: "1.2vh" }}>
            <div style={{ border: "0.1vw solid #7DD3FC", backgroundColor: "rgba(125,211,252,0.07)", padding: "1.4vh 1.4vw" }}>
              <div style={{ fontSize: "0.65vw", color: "#7DD3FC", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>CBSDI-CR · CODEBOOK SOVEREIGNTY</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.3vw", fontWeight: 700, color: "#FFFFFF", marginBottom: "0.5vh" }}>Codebook Sovereignty</div>
              <div style={{ fontSize: "0.9vw", color: "rgba(224,242,254,0.75)", lineHeight: 1.4 }}>Corpus-bound domain inventory. Entropy-weighted K-means + spectral clustering builds a domain-optimised codebook. Merkle composition locks every codeword. Governance HMAC gates every revision.</div>
            </div>
            <div style={{ display: "flex", justifyContent: "center" }}><div style={{ width: "0.1vw", height: "1.2vh", backgroundColor: "rgba(125,211,252,0.4)" }} /></div>
            <div style={{ border: "0.1vw solid rgba(125,211,252,0.45)", backgroundColor: "rgba(125,211,252,0.03)", padding: "1.4vh 1.4vw" }}>
              <div style={{ fontSize: "0.65vw", color: "rgba(125,211,252,0.7)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>CWSD-CR · CODEWORD ENCRYPTION</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.3vw", fontWeight: 700, color: "#E0F2FE", marginBottom: "0.5vh" }}>Codeword Encryption</div>
              <div style={{ fontSize: "0.9vw", color: "rgba(224,242,254,0.65)", lineHeight: 1.4 }}>K_codeword derives from CBSSD-CR. Every encode operation produces a VeriGate-anchored proof. Position-binding defeats substitution, replay, and reordering attacks.</div>
            </div>
            <div style={{ display: "flex", justifyContent: "center" }}><div style={{ width: "0.1vw", height: "1.2vh", backgroundColor: "rgba(125,211,252,0.4)" }} /></div>
            <div style={{ border: "0.1vw solid rgba(125,211,252,0.45)", backgroundColor: "rgba(125,211,252,0.03)", padding: "1.4vh 1.4vw" }}>
              <div style={{ fontSize: "0.65vw", color: "rgba(125,211,252,0.7)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>NCASD-CR · NUCLEUS CODEC ATTESTATION</div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.3vw", fontWeight: 700, color: "#E0F2FE", marginBottom: "0.5vh" }}>Nucleus Codec Attestation</div>
              <div style={{ fontSize: "0.9vw", color: "rgba(224,242,254,0.65)", lineHeight: 1.4 }}>Encoder only starts after binding both Codebook and Codeword Sovereignty declarations. Decode-time VeriGate re-derives and verifies NCASD-CR. No unreceipted decode.</div>
            </div>
          </div>

          {/* Right: intent bullets */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "1vh" }}>
            <div style={{ fontSize: "0.75vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.15vw", marginBottom: "0.6vh" }}>THE INTENT</div>
            {bullet("Every encode operation produces a mathematically verifiable receipt — compression is never a black box", true)}
            {bullet("Domain corpora drive codebook construction; a nuclear facility's codebook is statistically distinct from a financial institution's")}
            {bullet("Entropy calibration is measured against Shannon bound — ratio claims are backed by held-out test sets, not marketing copy")}
            {bullet("Position-binding in codeword encryption closes the substitution gap: an attacker cannot swap a valid codeword for a different valid one")}
            {bullet("Nucleus attestation chains encode and decode receipts — the same root that locked the data unlocks the proof")}
            {bullet("4–12× lossless compression on domain-specific corpora; ratio is CRTA-receipted on every encode, not a benchmark claim", true)}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.8vh", marginTop: "auto" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 12/20</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
