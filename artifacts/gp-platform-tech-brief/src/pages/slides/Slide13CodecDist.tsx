export default function Slide13CodecDist() {
  const gridBg = {
    width: "100vw", height: "100vh", overflow: "hidden",
    backgroundColor: "#0F2537",
    backgroundImage: "linear-gradient(rgba(255,255,255,0.1) 0.1vh, transparent 0.1vh), linear-gradient(90deg, rgba(255,255,255,0.1) 0.1vw, transparent 0.1vw), linear-gradient(rgba(255,255,255,0.05) 0.05vh, transparent 0.05vh), linear-gradient(90deg, rgba(255,255,255,0.05) 0.05vw, transparent 0.05vw)",
    backgroundSize: "5vw 5vw, 5vw 5vw, 1vw 1vw, 1vw 1vw",
    color: "#E0F2FE", fontFamily: "'DM Mono', monospace",
    position: "relative" as const, boxSizing: "border-box" as const,
  };

  const card = (id: string, name: string, body: string, bright: boolean) => (
    <div style={{ border: `0.1vw solid ${bright ? "#7DD3FC" : "rgba(125,211,252,0.35)"}`, backgroundColor: bright ? "rgba(125,211,252,0.07)" : "rgba(125,211,252,0.02)", padding: "1.4vh 1.4vw", flex: 1 }}>
      <div style={{ fontSize: "0.65vw", color: bright ? "#7DD3FC" : "rgba(125,211,252,0.6)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>{id}</div>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.35vw", fontWeight: 700, color: bright ? "#FFFFFF" : "#E0F2FE", marginBottom: "0.6vh" }}>{name}</div>
      <div style={{ fontSize: "0.92vw", color: bright ? "rgba(224,242,254,0.88)" : "rgba(224,242,254,0.7)", lineHeight: 1.45 }}>{body}</div>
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
        <span>|</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>ELEVATION M — CODEC STACK 2/2</span><span style={{ borderTop: "0.1vh solid #7DD3FC", width: "10vw" }} /><span>|</span>
      </div>

      <div style={{ position: "absolute", top: "13vh", left: "10vw", width: "80vw", height: "73vh", display: "flex", flexDirection: "column", boxSizing: "border-box" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "2.5vh", borderBottom: "0.1vh solid rgba(125,211,252,0.3)", paddingBottom: "1.6vh" }}>
          <div>
            <div style={{ fontSize: "0.75vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.15vw", marginBottom: "0.5vh" }}>CODEC STACK · PILLAR 1 OF 4 (CONT.)</div>
            <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "3.2vw", fontWeight: 700, margin: 0, textTransform: "uppercase", letterSpacing: "-0.1vw", color: "#FFFFFF" }}>
              Sovereign Verification & Distribution
            </h2>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.6vw", fontWeight: 600, color: "#7DD3FC", marginTop: "0.4vh" }}>VeriGate Bridge · Platform Network · AI Intelligence Router</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "0.8vw", color: "rgba(224,242,254,0.65)", letterSpacing: "0.1vw", flexShrink: 0, marginLeft: "2vw" }}>
            <div>FIG. 08 — DISTRIBUTION LAYER</div>
            <div>STATUS: ACTIVE</div>
          </div>
        </div>

        {/* Three capability cards side by side */}
        <div style={{ display: "flex", gap: "2vw", marginBottom: "2.5vh" }}>
          {card("VGBR-CR · VERIGATE SOVEREIGN BRIDGE", "VeriGate Sovereign Bridge", "The cryptographic bridge between every sovereignty domain and the VeriGate evidence chain. Every receipt from Codebook, Codeword, and Nucleus flows into a single Merkle-anchored audit trail. VeriGate does not trust assertions — it re-derives.", true)}
          {card("SPNR-CR · SOVEREIGN PLATFORM NETWORK", "Sovereign Platform Network", "Distributes sovereignty receipts across nodes without a cloud intermediary. Each platform node maintains its own CRTA chain; receipts are gossiped over ML-KEM-768 encrypted relay channels. Connectivity is optional — offline-capable by design.", false)}
          {card("AIRR-CR · AI INTELLIGENCE ROUTER", "AI Intelligence Router", "Every AI inference request is routed through a governance gate before execution. The router dispatches to the right AI model for the domain, attaches a receipt to the response, and refuses to return an unreceipted inference. No silent AI calls.", false)}
        </div>

        {/* Intent statement */}
        <div style={{ border: "0.1vw solid rgba(125,211,252,0.3)", backgroundColor: "rgba(125,211,252,0.04)", padding: "1.6vh 1.8vw", display: "flex", gap: "2vw", alignItems: "flex-start" }}>
          <div style={{ width: "0.3vw", backgroundColor: "#7DD3FC", alignSelf: "stretch", flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: "0.7vw", color: "rgba(125,211,252,0.6)", letterSpacing: "0.15vw", marginBottom: "0.6vh" }}>THE INTENT — FULL CODEC STACK</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: "1.5vw", fontWeight: 600, color: "#FFFFFF", lineHeight: 1.4 }}>
              From raw corpus to distributed inference: every bit compressed, every decision routed, every receipt chained.
              The codec stack is not a feature — it is the evidence layer every other sovereignty pillar writes to.
            </div>
          </div>
        </div>

        {/* Flow diagram row */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.6vw", marginTop: "1.8vh", padding: "0 0.5vw" }}>
          {["Corpus", "Codebook-CR", "Codeword-CR", "Nucleus-CR", "VeriGate Bridge", "Platform Network", "AI Router-CR"].map((step, i, arr) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: "0.6vw", flex: i === 4 ? 1.3 : 1 }}>
              <div style={{ border: `0.1vw solid ${i === 0 || i === arr.length - 1 ? "#7DD3FC" : "rgba(125,211,252,0.4)"}`, backgroundColor: i === 0 || i === arr.length - 1 ? "rgba(125,211,252,0.07)" : "rgba(125,211,252,0.02)", padding: "0.6vh 0.5vw", fontSize: "0.75vw", color: i === 0 || i === arr.length - 1 ? "#FFFFFF" : "rgba(224,242,254,0.7)", whiteSpace: "nowrap" as const, flex: 1, textAlign: "center" as const }}>{step}</div>
              {i < arr.length - 1 && <div style={{ fontSize: "0.9vw", color: "#7DD3FC", flexShrink: 0 }}>→</div>}
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", borderTop: "0.1vh solid rgba(125,211,252,0.3)", paddingTop: "1.8vh", marginTop: "auto" }}>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DRAWN BY: Guardian Posse™</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>DATE: 2026</div>
          <div style={{ fontSize: "0.8vw", color: "rgba(224,242,254,0.65)" }}>SHEET: 13/20</div>
        </div>
      </div>

      <div style={{ position: "absolute", bottom: "4vh", right: "4vw", width: "15vw", height: "8vh", border: "0.1vw solid #7DD3FC", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, borderBottom: "0.1vw solid #7DD3FC", display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>APPR: _________</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", paddingLeft: "0.5vw", fontSize: "0.7vw" }}>SCALE: NTS</div>
      </div>
    </div>
  );
}
