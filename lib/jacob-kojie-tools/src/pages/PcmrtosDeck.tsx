import { useState, useEffect, useCallback, useRef } from "react";

const BASE = import.meta.env.BASE_URL ?? "/kojie-tools/";

const C = {
  navy:   "#06182B",
  coral:  "#FF6B6B",
  teal:   "#00FFC8",
  white:  "#FFFFFF",
  grid:   "#E8EDF2",
  text:   "#111111",
  sub:    "#555555",
  light:  "#888888",
  card:   "#F7F9FC",
  border: "#DDE3EA",
  accent: "#0D3B66",
};

function Grid() {
  const h = Array.from({ length: 20 }, (_, i) => (
    <div key={`h-${i}`} style={{ position: "absolute", top: `${i * 5}vh`, left: 0, width: "100%", height: "1px", background: C.grid, zIndex: 0 }} />
  ));
  const v = Array.from({ length: 20 }, (_, i) => (
    <div key={`v-${i}`} style={{ position: "absolute", top: 0, left: `${i * 5}vw`, width: "1px", height: "100%", background: C.grid, zIndex: 0 }} />
  ));
  return <>{h}{v}</>;
}

function Header({ page }: { page: number }) {
  return (
    <>
      <div style={{ position: "absolute", top: "4vh", left: "4vw", width: "2.4vw", height: "2.4vw", background: C.navy, zIndex: 1 }} />
      <div style={{ position: "absolute", top: "4vh", right: "4vw", zIndex: 1, textAlign: "right" }}>
        <div style={{ color: C.accent, fontSize: "0.85vw", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: "0.4vh" }}>
          Guardian Posse, LLC
        </div>
        <div style={{ color: C.light, fontSize: "0.75vw", textTransform: "uppercase", letterSpacing: "0.1em" }}>
          Confidential · 2026
        </div>
      </div>
      {page > 1 && (
        <div style={{ position: "absolute", bottom: "4vh", left: "4vw", color: C.light, fontSize: "0.85vw", fontWeight: 600, zIndex: 1 }}>
          {String(page).padStart(2, "0")}
        </div>
      )}
    </>
  );
}

function Slide1() {
  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={1} />
      <div style={{ position: "absolute", bottom: "10vh", left: "9vw", zIndex: 1, maxWidth: "65vw" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: "0.2vw", marginBottom: "2.5vh" }}>
          <span style={{ color: C.navy, fontSize: "1.1vw", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>PCM</span>
          <sup style={{ color: C.teal, fontSize: "0.7vw", fontWeight: 800, lineHeight: 1 }}>rtos</sup>
          <span style={{ color: C.light, fontSize: "0.9vw", marginLeft: "0.5vw", letterSpacing: "0.06em" }}>× Nucleus</span>
        </div>
        <h1 style={{ color: C.text, fontSize: "6.2vw", margin: "0 0 2.5vh 0", fontWeight: 800, lineHeight: 1.02, letterSpacing: "-0.035em" }}>
          AI Governance<br />at RTOS Speed
        </h1>
        <div style={{ display: "flex", gap: "2vw", alignItems: "center", marginTop: "1vh" }}>
          <div style={{ background: C.navy, color: C.white, padding: "0.8vh 2vw", fontSize: "1vw", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase" }}>
            Hardware-Rooted Compliance
          </div>
          <div style={{ color: C.coral, fontSize: "1vw", fontWeight: 600 }}>Tamper-Evident Receipts</div>
          <div style={{ color: C.light, fontSize: "1vw" }}>·</div>
          <div style={{ color: C.teal, fontSize: "1vw", fontWeight: 600 }}>Patent-Protected</div>
        </div>
      </div>
    </div>
  );
}

function Slide2() {
  const bullets = [
    { icon: "◈", text: "No tamper-evident log of model decisions — dashboards show status, not proof" },
    { icon: "◈", text: "No hardware binding — compliance posture is spoofable on any cloud VM" },
    { icon: "◈", text: "No offline verifiability — if the vendor goes dark, so does the audit trail" },
  ];
  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={2} />
      <div style={{ position: "absolute", top: "18vh", left: "9vw", zIndex: 1, maxWidth: "82vw" }}>
        <h2 style={{ color: C.text, fontSize: "3.8vw", margin: "0 0 1.5vh 0", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          The Problem Every AI<br />Governance Buyer Has
        </h2>
        <p style={{ color: C.sub, fontSize: "1.25vw", margin: "0 0 5vh 0", maxWidth: "55vw", lineHeight: 1.5 }}>
          AI systems are deployed without a hardware-rooted chain of custody. SaaS dashboards show policy status — none issue a cryptographic receipt the auditor can re-derive offline. Regulators (CMMC L2, IEC 62443, EU AI Act) are moving to require exactly that.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: "2.5vh" }}>
          {bullets.map((b, i) => (
            <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "2vw", padding: "2.2vh 2.5vw", border: `1px solid ${C.border}`, background: C.card }}>
              <span style={{ color: C.coral, fontSize: "1.4vw", marginTop: "0.1vh", flexShrink: 0 }}>{b.icon}</span>
              <span style={{ color: C.text, fontSize: "1.15vw", lineHeight: 1.5 }}>{b.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Slide3() {
  const diffs = [
    { color: C.navy,  label: "RTOS-Speed", body: "Runs at interrupt latency on bare metal — VxWorks, QNX, FreeRTOS" },
    { color: C.coral, label: "Cryptographic", body: "Each receipt is sha256-anchored, HMAC-keyed, and independently offline-verifiable" },
    { color: C.teal,  label: "Patent-Protected", body: "504 issued patents and provisionals cover the full chain from codec to audit log" },
  ];
  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={3} />
      <div style={{ position: "absolute", top: "18vh", left: "9vw", zIndex: 1, maxWidth: "82vw" }}>
        <h2 style={{ color: C.text, fontSize: "3.8vw", margin: "0 0 1vh 0", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          What PCMrtos Is
        </h2>
        <p style={{ color: C.sub, fontSize: "1.2vw", margin: "0 0 5vh 0", maxWidth: "70vw", lineHeight: 1.6, borderLeft: `4px solid ${C.navy}`, paddingLeft: "2vw" }}>
          PCMrtos is a RTOS-speed, hardware-rooted codec layer that writes a tamper-evident PCM chain receipt for every AI governance event — model inference, config change, audit log entry, or compliance decision.
        </p>
        <div style={{ display: "flex", gap: "3vw" }}>
          {diffs.map((d, i) => (
            <div key={i} style={{ flex: 1, padding: "3vh 2.5vw", border: `1px solid ${C.border}`, background: C.card }}>
              <div style={{ width: "2vw", height: "2vw", background: d.color, marginBottom: "2vh" }} />
              <div style={{ color: C.text, fontSize: "1.3vw", fontWeight: 700, marginBottom: "1.2vh" }}>{d.label}</div>
              <div style={{ color: C.sub, fontSize: "1.05vw", lineHeight: 1.6 }}>{d.body}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Slide4() {
  const verticals = [
    { color: C.navy,  label: "Nuclear / OT-ICS", regs: "CMMC L2 · IEC 62443 · 10 CFR 73.54", desc: "Chain receipts for every OT configuration change, firmware update, and audit log entry" },
    { color: C.coral, label: "Education / EdTech", regs: "AuthentiaAD · FERPA · Credential Governance", desc: "PCM receipt per education document processed — issuer, hash, FERPA scope, timestamp" },
    { color: C.teal,  label: "Defense / ISR", regs: "Drone-UAS · Maritime Ops · XDSD-CR", desc: "Cross-domain sovereignty receipt — single annual XDSD-CR submission spans all 4 domain roots" },
  ];
  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={4} />
      <div style={{ position: "absolute", top: "18vh", left: "9vw", zIndex: 1, maxWidth: "82vw" }}>
        <h2 style={{ color: C.text, fontSize: "3.8vw", margin: "0 0 1vh 0", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          Nucleus Verticals
        </h2>
        <p style={{ color: C.sub, fontSize: "1.2vw", margin: "0 0 5vh 0", lineHeight: 1.5 }}>
          Nucleus is PCMrtos running inside each regulated domain. The codec and receipt layer is identical — only the compliance ruleset and audit cadence differ. Each vertical pays per chain event.
        </p>
        <div style={{ display: "flex", gap: "3vw" }}>
          {verticals.map((v, i) => (
            <div key={i} style={{ flex: 1, padding: "3vh 2.5vw", border: `1px solid ${C.border}`, background: C.card, position: "relative" }}>
              <div style={{ width: "100%", height: "4px", background: v.color, position: "absolute", top: 0, left: 0 }} />
              <div style={{ color: C.text, fontSize: "1.25vw", fontWeight: 800, marginBottom: "1vh", marginTop: "1vh" }}>{v.label}</div>
              <div style={{ color: v.color === C.teal ? "#009B78" : v.color, fontSize: "0.85vw", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "1.5vh" }}>{v.regs}</div>
              <div style={{ color: C.sub, fontSize: "1.05vw", lineHeight: 1.6 }}>{v.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Slide5() {
  const levers = [
    {
      num: "01", color: C.navy, title: "SDK Call Metering",
      body: "$0.02–$0.05 per PCM receipt issued",
      example: "AuthentiaAD: 10K docs/day × $0.03 = $9K/mo floor at one customer"
    },
    {
      num: "02", color: C.coral, title: "Nucleus Vertical SaaS Tiers",
      body: "Developer $99/mo · Vertical $499/mo · Enterprise custom",
      example: "Includes compliance bundle, API key, full chain + offline verifier"
    },
    {
      num: "03", color: C.teal, title: "Patent Licensing / OEM Embed",
      body: "Royalty per unit or annual site license",
      example: "CMMC assessors, COTS OT vendors, defense primes embedding the chain"
    },
  ];
  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={5} />
      <div style={{ position: "absolute", top: "18vh", left: "9vw", zIndex: 1, maxWidth: "82vw" }}>
        <h2 style={{ color: C.text, fontSize: "3.8vw", margin: "0 0 1.5vh 0", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          Three Revenue Levers
        </h2>
        <div style={{ display: "flex", flexDirection: "column", gap: "2.5vh", marginTop: "2vh" }}>
          {levers.map((l) => (
            <div key={l.num} style={{ display: "flex", gap: "3vw", padding: "2.5vh 2.5vw", border: `1px solid ${C.border}`, background: C.card, alignItems: "flex-start" }}>
              <div style={{ color: l.color, fontSize: "2vw", fontWeight: 900, minWidth: "3vw", lineHeight: 1 }}>{l.num}</div>
              <div style={{ flex: 1 }}>
                <div style={{ color: C.text, fontSize: "1.3vw", fontWeight: 700, marginBottom: "0.6vh" }}>{l.title}</div>
                <div style={{ color: C.sub, fontSize: "1.1vw", marginBottom: "0.5vh" }}>{l.body}</div>
                <div style={{ color: l.color === C.teal ? "#009B78" : l.color, fontSize: "0.95vw", fontWeight: 600 }}>→ {l.example}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Slide6() {
  const tiers = [
    { name: "Free", price: "—", receipts: "Open calculators", features: ["No API key", "No receipts", "264 engineering calculators"], color: C.light, bg: C.card },
    { name: "Developer", price: "$99/mo", receipts: "10K receipts", features: ["REST + Node SDK", "API key", "Offline verifier bundle"], color: C.accent, bg: C.white },
    { name: "Vertical", price: "$499/mo", receipts: "100K receipts", features: ["Full Nucleus chain", "Compliance bundle", "SLA support"], color: C.coral, bg: C.white, featured: true },
    { name: "Enterprise", price: "Custom", receipts: "Unlimited", features: ["Multi-vertical", "SLA + OEM embed", "Patent licensing"], color: C.navy, bg: C.navy },
  ];
  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={6} />
      <div style={{ position: "absolute", top: "16vh", left: "9vw", zIndex: 1, maxWidth: "82vw", width: "82vw" }}>
        <h2 style={{ color: C.text, fontSize: "3.8vw", margin: "0 0 0.8vh 0", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          Pricing Architecture
        </h2>
        <p style={{ color: C.sub, fontSize: "1.1vw", margin: "0 0 4vh 0" }}>
          Usage-based overage: $0.03/receipt above tier · Annual prepay: 15% discount
        </p>
        <div style={{ display: "flex", gap: "2vw" }}>
          {tiers.map((t) => (
            <div key={t.name} style={{
              flex: 1, padding: "3vh 2vw",
              border: t.featured ? `2px solid ${C.coral}` : `1px solid ${C.border}`,
              background: t.name === "Enterprise" ? C.navy : C.card,
              position: "relative",
              boxShadow: t.featured ? `0 0 0 1px ${C.coral}20` : "none"
            }}>
              {t.featured && (
                <div style={{ position: "absolute", top: "-1.5vh", left: "50%", transform: "translateX(-50%)", background: C.coral, color: C.white, fontSize: "0.7vw", fontWeight: 700, padding: "0.3vh 1vw", textTransform: "uppercase", letterSpacing: "0.1em", whiteSpace: "nowrap" }}>
                  Most Popular
                </div>
              )}
              <div style={{ color: t.name === "Enterprise" ? C.teal : t.color, fontSize: "0.8vw", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: "1vh" }}>{t.name}</div>
              <div style={{ color: t.name === "Enterprise" ? C.white : C.text, fontSize: "2.2vw", fontWeight: 800, marginBottom: "0.5vh" }}>{t.price}</div>
              <div style={{ color: t.name === "Enterprise" ? "rgba(255,255,255,0.6)" : C.light, fontSize: "0.9vw", marginBottom: "2vh" }}>{t.receipts}</div>
              <div style={{ borderTop: `1px solid ${t.name === "Enterprise" ? "rgba(255,255,255,0.1)" : C.border}`, paddingTop: "1.5vh" }}>
                {t.features.map((f, i) => (
                  <div key={i} style={{ color: t.name === "Enterprise" ? "rgba(255,255,255,0.8)" : C.sub, fontSize: "0.9vw", marginBottom: "0.8vh", display: "flex", gap: "0.7vw", alignItems: "flex-start" }}>
                    <span style={{ color: t.name === "Enterprise" ? C.teal : t.color, flexShrink: 0 }}>✓</span> {f}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Slide7() {
  const steps = [
    {
      n: "01", title: "Install",
      code: `npm install @guardian-posse/pcmrtos-sdk`,
      note: "Configure API key + vertical (nuclear | edtech | defense)"
    },
    {
      n: "02", title: "Issue Receipts",
      code: `const receipt = await pcm.record({\n  event, payload, sessionId\n})`,
      note: "Returns: sha256 chain hash · HMAC tag · timestamp · prevRoot binding"
    },
    {
      n: "03", title: "Verify Offline",
      code: `pcm-verify --bundle ./audit-pack.zip`,
      note: "No server needed — download the verifier bundle, run anywhere"
    },
  ];
  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={7} />
      <div style={{ position: "absolute", top: "18vh", left: "9vw", zIndex: 1, maxWidth: "82vw" }}>
        <h2 style={{ color: C.text, fontSize: "3.8vw", margin: "0 0 1.5vh 0", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          SDK Deployment — 3 Steps
        </h2>
        <div style={{ display: "flex", gap: "3vw" }}>
          {steps.map((s) => (
            <div key={s.n} style={{ flex: 1, padding: "3vh 2.5vw", border: `1px solid ${C.border}`, background: C.card }}>
              <div style={{ color: C.navy, fontSize: "2vw", fontWeight: 900, marginBottom: "1.5vh", lineHeight: 1 }}>{s.n}</div>
              <div style={{ color: C.text, fontSize: "1.3vw", fontWeight: 700, marginBottom: "2vh" }}>{s.title}</div>
              <div style={{ background: C.navy, padding: "1.5vh 1.5vw", borderRadius: "4px", marginBottom: "1.5vh" }}>
                <code style={{ color: C.teal, fontSize: "0.85vw", fontFamily: "'Space Mono', monospace", whiteSpace: "pre", display: "block", lineHeight: 1.6 }}>{s.code}</code>
              </div>
              <div style={{ color: C.sub, fontSize: "0.95vw", lineHeight: 1.5 }}>→ {s.note}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: "3vh", padding: "1.5vh 2.5vw", border: `1px solid ${C.border}`, background: C.white, display: "flex", alignItems: "center", gap: "2vw" }}>
          <div style={{ color: C.accent, fontSize: "0.9vw", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>SDK Docs</div>
          <div style={{ color: C.sub, fontSize: "0.95vw" }}>kojie.works/kojie-tools/authentiaad-sdk</div>
        </div>
      </div>
    </div>
  );
}

function Slide8() {
  const families = [
    { range: "GP-#001–#088", label: "Nucleus Codec + CRTA Chain Binding", color: C.navy },
    { range: "GP-#089–#128", label: "PCMrtos RTOS-Speed Chain — VxWorks, QNX, FreeRTOS", color: C.coral },
    { range: "GP-#409–#416", label: "VeriGate Image + Video Anchor Families", color: C.teal },
    { range: "GP-#465–#504", label: "Full-Chain Audit Families across 7 Domains", color: C.accent },
  ];
  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={8} />
      <div style={{ position: "absolute", top: "18vh", left: "9vw", zIndex: 1, maxWidth: "82vw" }}>
        <h2 style={{ color: C.text, fontSize: "3.8vw", margin: "0 0 1vh 0", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          The Patent Moat
        </h2>
        <p style={{ color: C.sub, fontSize: "1.2vw", margin: "0 0 4vh 0", borderLeft: `4px solid ${C.coral}`, paddingLeft: "2vw" }}>
          504 issued patents and provisional applications. A COTS vendor or assessor embedding the chain needs a <strong>license</strong> — not just a subscription.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: "2vh", marginBottom: "3vh" }}>
          {families.map((f, i) => (
            <div key={i} style={{ display: "flex", gap: "2.5vw", alignItems: "center", padding: "1.8vh 2.5vw", border: `1px solid ${C.border}`, background: C.card }}>
              <div style={{ color: f.color, fontSize: "0.8vw", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.1em", minWidth: "14vw", fontFamily: "'Space Mono', monospace" }}>{f.range}</div>
              <div style={{ color: C.text, fontSize: "1.05vw", lineHeight: 1.4 }}>{f.label}</div>
            </div>
          ))}
        </div>
        <div style={{ padding: "1.8vh 2.5vw", background: C.navy, color: C.white, display: "flex", gap: "2vw", alignItems: "center" }}>
          <span style={{ color: C.teal, fontSize: "1vw", fontWeight: 700 }}>+ Formal Machine-Checked Proofs</span>
          <span style={{ color: "rgba(255,255,255,0.5)" }}>·</span>
          <span style={{ color: "rgba(255,255,255,0.8)", fontSize: "0.95vw" }}>Isabelle/HOL theorem prover + Z3 SMT arithmetic core verification</span>
        </div>
      </div>
    </div>
  );
}

function Slide9() {
  const phases = [
    {
      q: "Q3 2026", label: "AuthentiaAD — EdTech", color: C.teal,
      items: ["SDK live · metered billing", "FERPA receipt pilot", "3 institutions"]
    },
    {
      q: "Q4 2026", label: "OT/ICS — Nuclear + Industrial", color: C.coral,
      items: ["CMMC L2 bundle", "IEC 62443 compliance pack", "2 OT assessors pilot"]
    },
    {
      q: "Q1 2027", label: "Defense / ISR", color: C.navy,
      items: ["Cross-domain XDSD-CR", "DoD CMMC assessor partnership", "Royalty licensing begins"]
    },
  ];
  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={9} />
      <div style={{ position: "absolute", top: "18vh", left: "9vw", zIndex: 1, maxWidth: "82vw", width: "82vw" }}>
        <h2 style={{ color: C.text, fontSize: "3.8vw", margin: "0 0 1.5vh 0", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          Go-To-Market — First 3 Verticals
        </h2>
        <div style={{ display: "flex", gap: "3vw", marginTop: "3vh" }}>
          {phases.map((p, i) => (
            <div key={i} style={{ flex: 1, position: "relative" }}>
              <div style={{ width: "100%", height: "4px", background: p.color, marginBottom: "2.5vh" }} />
              <div style={{ color: p.color === C.teal ? "#009B78" : p.color === C.navy ? C.navy : p.color, fontSize: "0.85vw", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: "0.8vh" }}>{p.q}</div>
              <div style={{ color: C.text, fontSize: "1.3vw", fontWeight: 700, marginBottom: "2.5vh", lineHeight: 1.3 }}>{p.label}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "1.5vh" }}>
                {p.items.map((item, j) => (
                  <div key={j} style={{ display: "flex", gap: "1vw", alignItems: "flex-start" }}>
                    <span style={{ color: p.color === C.teal ? "#009B78" : p.color, fontSize: "0.9vw", flexShrink: 0, marginTop: "0.15vh" }}>→</span>
                    <span style={{ color: C.sub, fontSize: "1.05vw", lineHeight: 1.4 }}>{item}</span>
                  </div>
                ))}
              </div>
              {i < phases.length - 1 && (
                <div style={{ position: "absolute", top: "2vh", right: "-1.5vw", color: C.border, fontSize: "2vw" }}>›</div>
              )}
            </div>
          ))}
        </div>
        <div style={{ marginTop: "5vh", padding: "2vh 2.5vw", border: `1px solid ${C.border}`, background: C.card, display: "flex", gap: "4vw" }}>
          <div>
            <div style={{ color: C.light, fontSize: "0.8vw", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.5vh" }}>Year-1 ARR Target</div>
            <div style={{ color: C.text, fontSize: "1.8vw", fontWeight: 800 }}>$250K–$500K</div>
          </div>
          <div style={{ width: "1px", background: C.border }} />
          <div>
            <div style={{ color: C.light, fontSize: "0.8vw", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.5vh" }}>Primary Lever</div>
            <div style={{ color: C.coral, fontSize: "1.8vw", fontWeight: 800 }}>Metered SDK</div>
          </div>
          <div style={{ width: "1px", background: C.border }} />
          <div>
            <div style={{ color: C.light, fontSize: "0.8vw", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.5vh" }}>Long-Term Moat</div>
            <div style={{ color: C.navy, fontSize: "1.8vw", fontWeight: 800 }}>Patent Licensing</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Slide10() {
  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={10} />
      <div style={{ position: "absolute", top: "30vh", left: "9vw", zIndex: 1, maxWidth: "60vw" }}>
        <h2 style={{ color: C.text, fontSize: "5vw", margin: "0 0 2vh 0", fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.03em" }}>
          Start the Conversation
        </h2>
        <p style={{ color: C.sub, fontSize: "1.35vw", margin: "0 0 6vh 0", lineHeight: 1.5 }}>
          Request a Developer API key or schedule a call to discuss vertical licensing, OEM embed, or the patent portfolio.
        </p>
        <div style={{ display: "flex", gap: "2vw", flexWrap: "wrap" }}>
          <a href="https://kojie.works/kojie-tools/authentiaad-sdk"
            style={{ background: C.navy, color: C.white, padding: "1.5vh 3vw", fontSize: "1.1vw", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", textDecoration: "none", display: "inline-block" }}>
            Developer API Key →
          </a>
          <a href="https://calendly.com/cpwe"
            style={{ border: `2px solid ${C.navy}`, color: C.navy, padding: "1.5vh 3vw", fontSize: "1.1vw", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", textDecoration: "none", display: "inline-block" }}>
            Schedule a Call →
          </a>
        </div>
      </div>
      <div style={{ position: "absolute", bottom: "10vh", right: "9vw", zIndex: 1, textAlign: "right" }}>
        <div style={{ color: C.text, fontSize: "1.3vw", fontWeight: 700, marginBottom: "0.8vh" }}>kojie@guardianposse.com</div>
        <div style={{ color: C.sub, fontSize: "1.1vw", marginBottom: "0.8vh" }}>kojie.works/kojie-tools</div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5vw", justifyContent: "flex-end" }}>
          <span style={{ color: C.navy, fontWeight: 800, fontSize: "1vw" }}>PCM</span>
          <sup style={{ color: C.teal, fontWeight: 800, fontSize: "0.65vw" }}>rtos</sup>
          <span style={{ color: C.light, fontSize: "0.9vw", marginLeft: "0.3vw" }}>× Nucleus · Guardian Posse, LLC</span>
        </div>
      </div>
    </div>
  );
}

function Slide11() {
  const chain = [
    {
      tag: "DOC-COMP-CR",
      color: C.teal,
      label: "Document Compression Receipt",
      fields: [
        { k: "receiptId",    v: "uuid-v4 — unique per event" },
        { k: "mac",          v: "HMAC-SHA256(payload ∥ secret)" },
        { k: "issuedAt",     v: "ISO 8601 — millisecond precision" },
        { k: "prevMac",      v: "null — chain root for this session" },
        { k: "inputHash",    v: "SHA-256 of raw document bytes" },
        { k: "codecAlgo",    v: "GCQ-4bit — Geometric Centroid Quantization" },
      ],
      seals: "Raw document bytes → compressed artifact + attestation tag",
    },
    {
      tag: "DOC-SEAL-CR",
      color: C.coral,
      label: "Bundle Seal Receipt",
      fields: [
        { k: "receiptId",    v: "uuid-v4" },
        { k: "mac",          v: "HMAC-SHA256(payload ∥ secret)" },
        { k: "prevMac",      v: "← DOC-COMP-CR mac (chain link)" },
        { k: "outputHash",   v: "SHA-256 of compressed NucleusBundle" },
        { k: "sessionId",    v: "Session binding — ties all receipts together" },
        { k: "modelLabel",   v: "AI model identifier + version hash" },
      ],
      seals: "Compressed bundle → sealed artifact; prevMac links to compression receipt",
    },
    {
      tag: "COMPLIANCE-CR",
      color: C.navy,
      label: "Compliance Posture Receipt",
      fields: [
        { k: "receiptId",    v: "uuid-v4" },
        { k: "mac",          v: "HMAC-SHA256(payload ∥ secret)" },
        { k: "prevMac",      v: "← DOC-SEAL-CR mac (chain tip)" },
        { k: "framework",    v: "CMMC-L2 | NIST-CSF | IEC-62443 | NERC-CIP" },
        { k: "maturityLevel",v: "Derived from control mapping posture" },
        { k: "gapCount",     v: "Missing controls → remediation roadmap" },
      ],
      seals: "Control mapping → audit posture report; full chain verifiable offline",
    },
  ];

  const metrics = [
    { label: "Receipts / run",   value: "3",          note: "COMP → SEAL → COMPLIANCE" },
    { label: "Hash algo",        value: "SHA-256",     note: "Payload integrity anchor" },
    { label: "MAC algo",         value: "HMAC-SHA256", note: "Keyed chain binding" },
    { label: "Chain linkage",    value: "prevMac →",   note: "Every receipt binds its predecessor" },
    { label: "Offline verify",   value: "✓",           note: "pcm-verify --bundle audit-pack.zip" },
    { label: "RTOS context",     value: "taskId/tick", note: "Hardware-bound when on bare metal" },
  ];

  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={11} />
      <div style={{ position: "absolute", top: "14vh", left: "9vw", zIndex: 1, maxWidth: "82vw", width: "82vw" }}>
        <h2 style={{ color: C.text, fontSize: "3.4vw", margin: "0 0 0.6vh 0", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          PCM Telemetry — Full Receipt Chain
        </h2>
        <p style={{ color: C.sub, fontSize: "1.05vw", margin: "0 0 2.5vh 0", lineHeight: 1.5 }}>
          Every SDK call issues a 3-receipt tamper-evident chain. Each receipt binds <code style={{ background: "#f0f4f8", padding: "0 4px", borderRadius: 3, fontSize: "0.95vw", color: C.navy }}>prevMac</code> to the prior receipt's HMAC — forming a linked chain that cannot be altered without breaking all downstream MACs.
        </p>

        {/* Receipt chain */}
        <div style={{ display: "flex", gap: "1.5vw", marginBottom: "2.5vh" }}>
          {chain.map((r, i) => (
            <div key={i} style={{ flex: 1, border: `1px solid ${C.border}`, background: C.card, position: "relative", overflow: "hidden" }}>
              <div style={{ background: r.color, padding: "1vh 1.5vw", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ color: r.color === C.navy ? C.teal : C.navy, fontSize: "0.75vw", fontWeight: 800, fontFamily: "'Space Mono', monospace", textTransform: "uppercase", letterSpacing: "0.08em" }}>{r.tag}</span>
                {i < 2 && <span style={{ color: r.color === C.navy ? C.teal : C.navy, fontSize: "1.2vw", fontWeight: 900 }}>→</span>}
              </div>
              <div style={{ padding: "1.2vh 1.5vw" }}>
                <div style={{ color: C.text, fontSize: "0.8vw", fontWeight: 700, marginBottom: "1vh" }}>{r.label}</div>
                {r.fields.map((f, j) => (
                  <div key={j} style={{ display: "flex", gap: "0.5vw", marginBottom: "0.4vh", alignItems: "flex-start" }}>
                    <code style={{ color: r.color === C.navy ? "#0D3B66" : r.color, fontSize: "0.7vw", fontFamily: "'Space Mono', monospace", minWidth: "6vw", flexShrink: 0, marginTop: "0.1vh" }}>{f.k}</code>
                    <span style={{ color: C.sub, fontSize: "0.7vw", lineHeight: 1.4 }}>{f.v}</span>
                  </div>
                ))}
                <div style={{ marginTop: "1vh", paddingTop: "0.8vh", borderTop: `1px solid ${C.border}`, color: C.light, fontSize: "0.68vw", lineHeight: 1.4, fontStyle: "italic" }}>
                  {r.seals}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Metrics bar */}
        <div style={{ display: "flex", gap: "0", border: `1px solid ${C.border}`, overflow: "hidden" }}>
          {metrics.map((m, i) => (
            <div key={i} style={{ flex: 1, padding: "1.2vh 1vw", background: i % 2 === 0 ? C.card : C.white, borderRight: i < metrics.length - 1 ? `1px solid ${C.border}` : "none", textAlign: "center" }}>
              <div style={{ color: C.navy, fontSize: "1.1vw", fontWeight: 800, fontFamily: "'Space Mono', monospace", marginBottom: "0.3vh" }}>{m.value}</div>
              <div style={{ color: C.text, fontSize: "0.72vw", fontWeight: 700, marginBottom: "0.2vh", textTransform: "uppercase", letterSpacing: "0.06em" }}>{m.label}</div>
              <div style={{ color: C.light, fontSize: "0.65vw" }}>{m.note}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Slide12() {
  const cards = [
    {
      color: C.teal,
      title: "Nucleus Audit Engine",
      sub: "Full 3-receipt chain — live",
      desc: "Upload any compliance document. The engine runs DOC-COMP-CR → DOC-SEAL-CR → COMPLIANCE-CR and returns a real, downloadable NucleusBundle with offline-verifiable receipts.",
      receipt: "COMPLIANCE-CR",
      saving: "Replaces ~40 hrs of manual evidence collection per CMMC assessment cycle",
      path: "nucleus-audit-engine",
    },
    {
      color: C.coral,
      title: "AuthentiaAD — EdTech Audit",
      sub: "FERPA · DoD 8140 · HIPAA Training",
      desc: "Submit student records, training completions, or accreditation docs. Returns a FERPA-scoped PCM receipt chain — your auditor-ready evidence package for AT-domain compliance.",
      receipt: "DOC-SEAL-CR → COMPLIANCE-CR",
      saving: "Eliminates manual training-record assembly before Title IV or DoD audits",
      path: "authentiaad-audit",
    },
    {
      color: C.accent,
      title: "NIST 800-171 Tracker",
      sub: "110 controls · CMMC L2 mapping",
      desc: "Track your posture across all 14 CMMC L2 domains. The tracker output feeds FCGR-CR (full-chain audit governance root) — the chain receipt that pre-loads your C3PAO evidence file.",
      receipt: "FCGR-CR (full-chain root)",
      saving: "C3PAO assessments cost $30K–$80K — a current posture receipt cuts prep time in half",
      path: "nist-800-171",
    },
    {
      color: "#7C3AED",
      title: "Decom Cost Estimate",
      sub: "NUREG-1757 · 10 CFR 50.75 basis",
      desc: "Nuclear D&D WBS cost model with NUREG benchmark percentages. Engineering cost estimates generate the planning-and-licensing records that feed PHYD-CR (physical device integrity) in the audit chain.",
      receipt: "PHYD-CR (physical anchor)",
      saving: "One receipted cost basis = one fewer NRC documentation request during PSDAR review",
      path: "decom-cost-estimate",
    },
  ];

  return (
    <div style={{ width: "100%", height: "100%", background: C.white, fontFamily: "'Inter', sans-serif", position: "relative", overflow: "hidden" }}>
      <Grid />
      <Header page={12} />
      <div style={{ position: "absolute", top: "14vh", left: "9vw", zIndex: 1, maxWidth: "82vw", width: "82vw" }}>
        <h2 style={{ color: C.text, fontSize: "3.4vw", margin: "0 0 0.5vh 0", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.02em" }}>
          Try It Live — See the Savings
        </h2>
        <p style={{ color: C.sub, fontSize: "1.05vw", margin: "0 0 2.5vh 0", lineHeight: 1.5 }}>
          Every calculator below is live on the platform. Click any card to open it in the full tool — free, no account required.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.8vw" }}>
          {cards.map((card, i) => (
            <a
              key={i}
              href={`${BASE}${card.path}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ textDecoration: "none", display: "block", border: `1px solid ${C.border}`, background: C.card, padding: "2.2vh 2vw", cursor: "pointer", transition: "border-color 0.15s", position: "relative", overflow: "hidden" }}
              onMouseEnter={e => (e.currentTarget.style.borderColor = card.color)}
              onMouseLeave={e => (e.currentTarget.style.borderColor = C.border)}
            >
              <div style={{ width: "100%", height: "3px", background: card.color, position: "absolute", top: 0, left: 0 }} />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1vh", marginTop: "0.5vh" }}>
                <div>
                  <div style={{ color: C.text, fontSize: "1.1vw", fontWeight: 800, marginBottom: "0.2vh" }}>{card.title}</div>
                  <div style={{ color: card.color, fontSize: "0.72vw", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>{card.sub}</div>
                </div>
                <span style={{ color: card.color, fontSize: "1.2vw", fontWeight: 700, marginTop: "0.2vh" }}>↗</span>
              </div>
              <p style={{ color: C.sub, fontSize: "0.85vw", lineHeight: 1.55, margin: "0 0 1.2vh 0" }}>{card.desc}</p>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "1vh", borderTop: `1px solid ${C.border}` }}>
                <code style={{ color: card.color, fontSize: "0.68vw", fontFamily: "'Space Mono', monospace", background: `${card.color}12`, padding: "0.2vh 0.6vw", borderRadius: 3 }}>{card.receipt}</code>
                <span style={{ color: C.light, fontSize: "0.68vw", lineHeight: 1.3, maxWidth: "55%", textAlign: "right" }}>{card.saving}</span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

const SLIDES = [Slide1, Slide2, Slide3, Slide4, Slide5, Slide6, Slide7, Slide8, Slide9, Slide10, Slide11, Slide12];
const SLIDE_TITLES = [
  "AI Governance at RTOS Speed",
  "The Problem",
  "What PCMrtos Is",
  "Nucleus Verticals",
  "Three Revenue Levers",
  "Pricing Architecture",
  "SDK Deployment",
  "The Patent Moat",
  "Go-To-Market",
  "Next Steps",
  "PCM Telemetry",
  "Try It Live",
];

export default function PcmrtosDeck() {
  const [current, setCurrent] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const slideRef = useRef<HTMLDivElement>(null);
  const total = SLIDES.length;

  const prev = useCallback(() => setCurrent(c => Math.max(0, c - 1)), []);
  const next = useCallback(() => setCurrent(c => Math.min(total - 1, c + 1)), [total]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (exporting) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === " ") { e.preventDefault(); next(); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); prev(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [next, prev, exporting]);

  const exportPDF = useCallback(async () => {
    if (!slideRef.current || exporting) return;
    setExporting(true);
    setExportProgress(0);
    const savedSlide = current;

    try {
      const { default: jsPDF } = await import("jspdf");
      const { default: html2canvas } = await import("html2canvas");

      const el = slideRef.current!;
      const SCALE = 2;

      // Derive PDF page size from the actual rendered element (no hardcoding)
      // 1px = 0.75pt — use pt so jsPDF doesn't do its own DPI conversion
      const elW = el.offsetWidth;
      const elH = el.offsetHeight;
      const ptW = elW * 0.75;
      const ptH = elH * 0.75;

      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "pt",
        format: [ptW, ptH],
        compress: true,
      });

      for (let i = 0; i < total; i++) {
        setCurrent(i);
        setExportProgress(Math.round((i / total) * 88));
        await new Promise(r => setTimeout(r, 220));

        const canvas = await html2canvas(el, {
          scale: SCALE,
          useCORS: true,
          logging: false,
          backgroundColor: "#ffffff",
          // Explicitly match element bounds — avoid capturing scrolled content
          width: elW,
          height: elH,
          x: 0,
          y: 0,
          windowWidth: elW,
          windowHeight: elH,
        });

        const imgData = canvas.toDataURL("image/jpeg", 0.92);
        if (i > 0) pdf.addPage([ptW, ptH], "landscape");
        // Draw image at exact PDF page dimensions — no stretch
        pdf.addImage(imgData, "JPEG", 0, 0, ptW, ptH);
      }

      setExportProgress(96);
      pdf.save("PCMrtos-AI-Governance-Deck.pdf");
      setExportProgress(100);
    } catch (err) {
      console.error("PDF export failed:", err);
    } finally {
      setCurrent(savedSlide);
      setExporting(false);
      setExportProgress(0);
    }
  }, [current, exporting, total]);

  const SlideComponent = SLIDES[current];

  return (
    <div style={{ width: "100vw", height: "100vh", overflow: "hidden", background: C.white, fontFamily: "'Inter', sans-serif", display: "flex", flexDirection: "column" }}>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet" />

      {/* Export overlay */}
      {exporting && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(6,24,43,0.88)", zIndex: 9999, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "24px" }}>
          <div style={{ color: C.teal, fontSize: "13px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.15em", fontFamily: "'Space Mono', monospace" }}>
            Exporting PDF — slide {Math.min(Math.round(exportProgress / (90 / total)) + 1, total)} of {total}
          </div>
          <div style={{ width: "320px", height: "4px", background: "rgba(255,255,255,0.1)", borderRadius: "2px", overflow: "hidden" }}>
            <div style={{ height: "100%", background: C.teal, width: `${exportProgress}%`, transition: "width 0.2s", borderRadius: "2px" }} />
          </div>
          <div style={{ color: "rgba(255,255,255,0.4)", fontSize: "11px" }}>PCMrtos-AI-Governance-Deck.pdf</div>
        </div>
      )}

      {/* Slide area */}
      <div ref={slideRef} style={{ flex: 1, position: "relative", overflow: "hidden" }}>
        <SlideComponent />
      </div>

      {/* Controls bar */}
      <div style={{ height: "52px", background: C.navy, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 2vw", flexShrink: 0, zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: "2px" }}>
            <span style={{ color: C.teal, fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>PCM</span>
            <sup style={{ color: "#00FFC8", fontSize: "7px", fontWeight: 800 }}>rtos</sup>
          </div>
          <span style={{ color: "rgba(255,255,255,0.4)", fontSize: "11px" }}>AI Governance · Monetization Deck</span>
          <button
            onClick={exportPDF}
            disabled={exporting}
            title="Download all 12 slides as PDF"
            style={{
              display: "flex", alignItems: "center", gap: "6px",
              background: exporting ? "rgba(255,255,255,0.05)" : "rgba(0,255,200,0.12)",
              border: `1px solid ${exporting ? "rgba(255,255,255,0.1)" : "rgba(0,255,200,0.35)"}`,
              color: exporting ? "rgba(255,255,255,0.3)" : C.teal,
              padding: "0 12px", height: "28px", borderRadius: "4px",
              cursor: exporting ? "default" : "pointer",
              fontSize: "11px", fontWeight: 700, letterSpacing: "0.06em",
              textTransform: "uppercase", whiteSpace: "nowrap",
            }}
          >
            {exporting ? `Exporting ${exportProgress}%…` : "↓ Export PDF"}
          </button>
        </div>

        {/* Slide picker dots */}
        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
          {SLIDES.map((_, i) => (
            <button
              key={i}
              onClick={() => !exporting && setCurrent(i)}
              title={SLIDE_TITLES[i]}
              style={{ width: i === current ? "24px" : "6px", height: "6px", background: i === current ? C.teal : "rgba(255,255,255,0.3)", border: "none", cursor: exporting ? "default" : "pointer", borderRadius: "3px", padding: 0, transition: "all 0.2s" }}
            />
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "12px", fontFamily: "'Space Mono', monospace" }}>
            {String(current + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
          </span>
          <button onClick={prev} disabled={current === 0 || exporting}
            style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.15)", color: current === 0 ? "rgba(255,255,255,0.2)" : C.white, width: "32px", height: "32px", borderRadius: "4px", cursor: (current === 0 || exporting) ? "default" : "pointer", fontSize: "14px", display: "flex", alignItems: "center", justifyContent: "center" }}>
            ‹
          </button>
          <button onClick={next} disabled={current === total - 1 || exporting}
            style={{ background: (current === total - 1 || exporting) ? "rgba(255,255,255,0.08)" : C.teal, border: `1px solid ${(current === total - 1 || exporting) ? "rgba(255,255,255,0.15)" : C.teal}`, color: (current === total - 1 || exporting) ? "rgba(255,255,255,0.2)" : C.navy, width: "32px", height: "32px", borderRadius: "4px", cursor: (current === total - 1 || exporting) ? "default" : "pointer", fontSize: "14px", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
            ›
          </button>
        </div>
      </div>
    </div>
  );
}
