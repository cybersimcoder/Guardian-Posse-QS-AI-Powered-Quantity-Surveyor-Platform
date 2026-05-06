import { Fragment } from "react";

export default function AuditTrail() {
  const bg = "#080b0d";
  const card = "#0f1316";
  const cardDeep = "#0a0d10";
  const border = "rgba(255,255,255,0.07)";
  const muted = "rgba(255,255,255,0.42)";
  const mutedHi = "rgba(255,255,255,0.62)";
  const fg = "#eef2f6";
  const primary = "#00c8a0";
  const primaryDim = "rgba(0,200,160,0.10)";
  const primaryBorder = "rgba(0,200,160,0.25)";
  const gold = "#d4a843";
  const violet = "#a78bfa";

  const chain = [
    {
      block: "BLK-7f41a3",
      ts:    "2026-05-06T14:22:08Z",
      kind:  "VERIFIED OUTPUT",
      kindColor: primary,
      claim: "DCGL_C14_surface = 5,000 ± 10.6 dpm/100cm²",
      meta:  "4 agents · κ=1.00 · q=4/4 · CV=0.212% · EC-DCGL-C14",
      hash:  "7a2d…44b1",
      parent:"b1c8…e09f",
      signer:"projectId pj-marssim-04 · userId u-jcollins",
    },
    {
      block: "BLK-b1c8e0",
      ts:    "2026-05-06T14:22:07Z",
      kind:  "AGENT VOTES",
      kindColor: violet,
      claim: "GPT-4o → 4,988 · Claude → 5,012 · Gemini → 4,995 · Grok → 5,005",
      meta:  "4 raw responses · 4 citations captured · 0 timeouts",
      hash:  "b1c8…e09f",
      parent:"3a91…77c2",
      signer:"orchestratorId orch-v1.0 · region us-central1",
    },
    {
      block: "BLK-3a9177",
      ts:    "2026-05-06T14:22:06Z",
      kind:  "PROMPT CONSTRUCTION",
      kindColor: gold,
      claim: "Prompt sanitized · injection patterns checked · template v3.2",
      meta:  "input hash 9c4e…2a18 · sanitizer_id ps-v3.2 · 0 patterns triggered",
      hash:  "3a91…77c2",
      parent:"041e…aabd",
      signer:"templateId tpl-dcgl-c14 · classification reg.nuclear",
    },
    {
      block: "BLK-041eaa",
      ts:    "2026-05-06T14:22:05Z",
      kind:  "QUERY RECEIVED",
      kindColor: muted,
      claim: "What is DCGL_W for C-14 surface contamination per 10 CFR 20.1402?",
      meta:  "queryId q-7f41a3 · sessionId s-2c84 · ip-redacted · userAgent kojie-tools",
      hash:  "041e…aabd",
      parent:"— GENESIS —",
      signer:"projectId pj-marssim-04 · userId u-jcollins",
    },
  ];

  return (
    <div style={{ width: "100%", minHeight: "100vh", background: bg, fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative", overflow: "hidden" }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

      <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />
      <div style={{ position: "absolute", top: 60, right: -100, width: 700, height: 460, background: "radial-gradient(ellipse, rgba(212,168,67,0.08) 0%, transparent 65%)", pointerEvents: "none" }} />

      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "44px 36px 56px", position: "relative" }}>

        {/* Brand lockup */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 36 }}>
          <div style={{ width: 36, height: 36, borderRadius: 8, background: primaryDim, border: `1px solid ${primaryBorder}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, fontSize: 16 }}>⚛</div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: fg, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.08em" }}>VERIFIED AI SYSTEMS</div>
            <div style={{ fontSize: 9, color: gold, fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace", marginTop: 2 }}>by Guardian Posse, LLC · Russellville, AR 72802</div>
          </div>
        </div>

        {/* Hero */}
        <div style={{ marginBottom: 40 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 14px", borderRadius: 999, background: "rgba(212,168,67,0.10)", border: "1px solid rgba(212,168,67,0.30)", fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.14em", marginBottom: 22, fontWeight: 700 }}>
            ◆ THE RECEIPT · v1.0
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(48px, 7vw, 78px)", fontWeight: 700, lineHeight: 0.98, margin: "0 0 18px", letterSpacing: "-0.015em" }}>
            Every Answer.<br />
            <span style={{ color: gold }}>Stamped.</span> <span style={{ color: muted, fontStyle: "italic" }}>Forever.</span>
          </h1>
          <p style={{ fontSize: 17, color: mutedHi, lineHeight: 1.55, margin: 0, maxWidth: 720 }}>
            Every output from a Verified AI System is the tip of a sha256 hash chain. Click any number — six months from now, six years from now —
            and trace the full lineage: which agents voted, which citations they pulled, what prompt produced them, who signed the consensus. <span style={{ color: fg }}>Audit-ready by construction.</span>
          </p>
        </div>

        {/* Chain visual */}
        <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 18, padding: "26px 28px", marginBottom: 32 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 18, flexWrap: "wrap", gap: 6 }}>
            <div>
              <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 4 }}>Receipt Chain · queryId q-7f41a3</div>
              <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, color: fg, fontWeight: 600 }}>One verified answer → 4 immutable blocks</div>
            </div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 999, background: "rgba(0,200,160,0.18)", border: `1px solid ${primary}` }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: primary }} />
              <span style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.1em" }}>CHAIN VALID</span>
            </div>
          </div>

          {chain.map((b, i) => (
            <Fragment key={b.block}>
              <div style={{ padding: "16px 18px", background: card, border: `1px solid ${border}`, borderLeft: `3px solid ${b.kindColor}`, borderRadius: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6, flexWrap: "wrap", gap: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: b.kindColor, fontWeight: 700, letterSpacing: "0.12em" }}>{b.kind}</span>
                    <span style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.04em" }}>{b.block}</span>
                  </div>
                  <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: muted }}>{b.ts}</span>
                </div>
                <p style={{ fontSize: 13, color: fg, margin: "4px 0 6px", lineHeight: 1.45 }}>{b.claim}</p>
                <p style={{ fontSize: 10, color: muted, fontFamily: "'JetBrains Mono', monospace", margin: "0 0 8px", letterSpacing: "0.02em", lineHeight: 1.5 }}>{b.meta}</p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, paddingTop: 8, borderTop: `1px dashed ${border}` }}>
                  <div>
                    <span style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.1em", textTransform: "uppercase" }}>hash </span>
                    <span style={{ fontSize: 11, color: gold, fontFamily: "'JetBrains Mono', monospace" }}>{b.hash}</span>
                  </div>
                  <div>
                    <span style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.1em", textTransform: "uppercase" }}>parent </span>
                    <span style={{ fontSize: 11, color: b.parent === "— GENESIS —" ? muted : mutedHi, fontFamily: "'JetBrains Mono', monospace" }}>{b.parent}</span>
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <span style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.1em", textTransform: "uppercase" }}>signer </span>
                    <span style={{ fontSize: 10, color: mutedHi, fontFamily: "'JetBrains Mono', monospace" }}>{b.signer}</span>
                  </div>
                </div>
              </div>
              {i < chain.length - 1 && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "6px 0" }}>
                  <div style={{ width: 1, height: 14, background: "rgba(212,168,67,0.5)" }} />
                  <span style={{ fontSize: 10, color: gold, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.08em", padding: "1px 0" }}>↑ parent ↑</span>
                  <div style={{ width: 1, height: 14, background: "rgba(212,168,67,0.5)" }} />
                </div>
              )}
            </Fragment>
          ))}
        </div>

        {/* Why it matters strip */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
          <div style={{ height: 1, flex: 1, background: border }} />
          <p style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.22em", margin: 0 }}>Why a hash chain · not a log file</p>
          <div style={{ height: 1, flex: 1, background: border }} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 28 }}>
          {[
            { stat: "Tamper-evident", desc: "Change a single byte upstream → every downstream hash breaks. Auditors see it instantly. NRC-grade integrity, not log-file integrity." },
            { stat: "Reproducible",   desc: "Every block carries the inputs, the model versions, the prompt template, and the seed. Six years from now, the same answer can be re-derived." },
            { stat: "Defensible",     desc: "Show a regulator the chain — they replay it. EIA-649C, ASME NQA-1 Req.3, 10 CFR 50.59 status accounting all satisfied by construction." },
          ].map(p => (
            <div key={p.stat} style={{ padding: "18px 18px", background: card, border: `1px solid ${border}`, borderRadius: 12 }}>
              <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: gold, marginBottom: 8 }}>{p.stat}</div>
              <p style={{ fontSize: 12, color: mutedHi, lineHeight: 1.55, margin: 0 }}>{p.desc}</p>
            </div>
          ))}
        </div>

        {/* Stat strip */}
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 16, padding: "18px 22px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, marginBottom: 22 }}>
          {[
            { v: "12,847", label: "Verified outputs to date" },
            { v: "0",      label: "Unaudited" },
            { v: "0",      label: "Silent fallbacks" },
            { v: "100%",   label: "Reproducible" },
            { v: "sha256", label: "Hash function" },
          ].map((s, i, arr) => (
            <Fragment key={s.label}>
              <div style={{ textAlign: "center", flex: 1, minWidth: 110 }}>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 700, color: gold, lineHeight: 1, marginBottom: 4 }}>{s.v}</div>
                <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.1em", textTransform: "uppercase" }}>{s.label}</div>
              </div>
              {i < arr.length - 1 && <div style={{ width: 1, background: border }} />}
            </Fragment>
          ))}
        </div>

        {/* Footer authority */}
        <div style={{ paddingTop: 20, borderTop: `1px solid ${border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <p style={{ fontSize: 10, color: "rgba(255,255,255,0.32)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.06em" }}>
            VERIFIED AI SYSTEMS · Powered by Guardian Posse · Russellville, AR 72802
          </p>
          <p style={{ fontSize: 10, color: "rgba(255,255,255,0.32)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.04em" }}>
            EIA-649C · ASME NQA-1 Req.3 · 10 CFR 50.59 · NIST SP 800-92
          </p>
        </div>
      </div>
    </div>
  );
}
