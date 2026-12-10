import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { getApiBase } from "@/lib/api";

const bg       = "#080b0d";
const card     = "#0f1316";
const cardDeep = "#0a0d10";
const border   = "rgba(255,255,255,0.07)";
const fg       = "#eef2f6";
const muted    = "rgba(255,255,255,0.55)";
const mutedHi  = "rgba(255,255,255,0.82)";
const primary  = "#00c8a0";
const primaryDim    = "rgba(0,200,160,0.10)";
const primaryBorder = "rgba(0,200,160,0.25)";
const gold   = "#d4a843";
const violet = "#a78bfa";
const blue   = "#60a5fa";
const orange = "#f97316";
const red    = "#f87171";

// ── Capability modules ────────────────────────────────────────────────────────
const MODULES = [
  {
    code: "LSOAL",
    gp: "GP-#2250",
    title: "Local AI Engine",
    color: primary,
    icon: "⚡",
    tagline: "Implemented in native source · loopback Ollama only.",
    desc: "Select an installed local Ollama model and review its exact tag and reported SHA-256. Identity mismatches block inference. Model answers remain advisory.",
    bullets: ["No cloud fallback", "No LM Studio, GPT4All or OpenAI-compatible bridge"],
  },
  {
    code: "LSOAM",
    gp: "GP-#2251",
    title: "Microsoft 365 Sovereignty",
    color: blue,
    icon: "☁",
    tagline: "Unavailable in native Jacob.",
    desc: "No verified Microsoft Graph connector or delegated Office access is offered here.",
    bullets: ["Outlook, Teams, SharePoint and OneDrive are not enabled by installation"],
  },
  {
    code: "LSOAZ",
    gp: "GP-#2252",
    title: "Zapier Automation Relay",
    color: orange,
    icon: "⚡",
    tagline: "Web planning dry run only.",
    desc: "The separate web console can record and validate an intended app and event. It does not create or fire live Zaps.",
    bullets: ["Native Zapier execution unavailable"],
  },
  {
    code: "LSOAC",
    gp: "GP-#2253",
    title: "MCP Command Bridge",
    color: violet,
    icon: "◈",
    tagline: "Live native connector unavailable.",
    desc: "Jacob does not offer automatic MCP discovery or arbitrary tool execution.",
    bullets: ["No tool authority from model output"],
  },
  {
    code: "LSOAP",
    gp: "GP-#2254",
    title: "SpiderClaw network evidence",
    color: red,
    icon: "◉",
    tagline: "Separate evidence source, not a Jacob scanner.",
    desc: "SpiderClaw has a separate installation and evidence lifecycle. Jacob does not provide a complete Pi network map or take corrective action on SpiderClaw findings.",
    bullets: ["Collection does not grant action authority"],
  },
  {
    code: "LSOAG",
    gp: "GP-#2255",
    title: "Local Machine Governance",
    color: gold,
    icon: "▣",
    tagline: "The Local Machine Governor controls supported native actions only.",
    desc: "Changing Jacob’s installed model selection requires a native approval for the exact Ollama origin, tag and digest. Denial, expiry or revocation before commitment leaves the selection unchanged.",
    bullets: ["No arbitrary command execution", "No operating-system-wide or privilege enforcement"],
  },
  {
    code: "LSOAUI",
    gp: "GP-#2256",
    title: "Sovereign Desktop Console",
    color: primary,
    icon: "▦",
    tagline: "Native Electron interface.",
    desc: "The Electron app provides a local question panel, model status and native consent, plus a governor ledger view. The browser guide cannot verify an installed copy.",
    bullets: ["Physical acceptance pending for the model and governor flow"],
  },
  {
    code: "LSOAD",
    gp: "GP-#2257",
    title: "Attestation & Audit Chain",
    color: gold,
    icon: "◆",
    tagline: "Verify supported native records without replaying an effect.",
    desc: "The keyed local ledger binds a model selection to scope, policy, installation-operator role, outcome and time. This is local keyed integrity, not a third-party signature, personal identity proof or compliance certification.",
    bullets: ["Verify-only selection receipts", "Historical evidence is not fresh permission"],
  },
  {
    code: "LSOANC2",
    gp: "Operational control",
    title: "Governed Local Compression",
    color: primary,
    icon: "▤",
    tagline: "Compress local data only after the codec and evidence chain agree.",
    desc: "A separate native ingress path requires an approved Nucleus Embedded NC2 codec on a configured loopback Hub. Its source checks bind codec identity, byte-for-byte restoration and receipt metadata. This does not establish receiver or installed-device acceptance. The codebook-driven Nucleus Full path remains unavailable pending its independent gate.",
    bullets: ["Loopback Hub only — source data never enters the hosted service", "Lossless-only policy with verified round trip", "Codec fingerprint + source/output hashes in every receipt", "Codebook-driven Full mode fails closed pending acceptance"],
  },
  {
    code: "LSOAR",
    gp: "GP-#2258",
    title: "GP Platform Relay Bridge",
    color: blue,
    icon: "⇄",
    tagline: "Optional native Hub connection.",
    desc: "The app can register its session and sync completed-chat receipt metadata to an explicitly configured Hub. It does not sync the local model selection ledger or automatically merge Pi observations.",
    bullets: ["Opt in from the installed app", "Hub acknowledgment does not attest hardware or GUI availability"],
  },
  {
    code: "LSOAQ",
    gp: "GP-#2259",
    title: "Agent Qualification Receipt",
    color: violet,
    icon: "✦",
    tagline: "Independent installed-device qualification is not available here.",
    desc: "Model manifest and local ledger checks cover the bounded workflow. Neither proves release acceptance, device identity, external tool availability or compliance posture.",
    bullets: ["Witness the exact package and target separately"],
  },
];

// ── Install steps ─────────────────────────────────────────────────────────────
const STEPS = [
  {
    num: "01",
    title: "Verify the approved desktop package",
    desc: "Apple Silicon macOS is the initial acceptance target. Windows and Linux build paths do not establish deployment support. Bootstrap scripts do not install Jacob.",
    color: primary,
  },
  {
    num: "02",
    title: "Point it at a local model",
    desc: "Run Ollama locally with cloud features disabled, install a local model, and review and approve its reported SHA-256 in Jacob.",
    color: blue,
  },
  {
    num: "03",
    title: "Ask a local question",
    desc: "Jacob checks the selected model and separately asks for inference consent. Answers do not authorize execution.",
    color: gold,
  },
  {
    num: "04",
    title: "Verify the receipt",
    desc: "Check the selection receipt in the native governor. Quit and relaunch to confirm the saved identity and re-verify the receipt.",
    color: violet,
  },
];

export default function SovereignDesktopAgent() {
  const [showModal, setShowModal]   = useState(false);
  const [formName, setFormName]     = useState("");
  const [formEmail, setFormEmail]   = useState("");
  const [formOs, setFormOs]         = useState<"windows" | "macos" | "linux">("macos");
  const [formOllama, setFormOllama] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted]   = useState(false);
  const [submitError, setSubmitError] = useState("");

  async function handleEarlyAccess(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || submitted) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const res = await fetch(`${getApiBase()}/lsoa/early-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: formName, email: formEmail, os: formOs, usesOllama: formOllama }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setSubmitted(true);
    } catch {
      setSubmitError("Something went wrong — email kojie@guardianposse.com directly.");
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative" }}>
      <SiteMeta
        title="GP Sovereign Desktop Agent — Guardian Posse"
        description="Jacob uses loopback Ollama for local advice and a keyed native ledger for scoped model selection receipts. Desktop qualification is separate."
      />
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

      {/* top accent bar */}
      <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 25%, ${gold} 50%, ${violet} 75%, transparent 100%)` }} />

      {/* ambient glow */}
      <div style={{ position: "absolute", top: 60, right: -140, width: 800, height: 500, background: `radial-gradient(ellipse, rgba(0,200,160,0.08) 0%, transparent 65%)`, pointerEvents: "none" }} />
      <div style={{ position: "absolute", top: 400, left: -160, width: 640, height: 440, background: `radial-gradient(ellipse, rgba(167,139,250,0.07) 0%, transparent 65%)`, pointerEvents: "none" }} />
      <div style={{ position: "absolute", top: 900, right: -100, width: 700, height: 500, background: `radial-gradient(ellipse, rgba(212,168,67,0.06) 0%, transparent 65%)`, pointerEvents: "none" }} />

      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "52px 24px 96px", position: "relative" }}>

        {/* ── HERO ──────────────────────────────────────────────────────────── */}
        <div style={{ textAlign: "center", marginBottom: 64 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 16px", borderRadius: 999, background: "rgba(0,200,160,0.10)", border: "1px solid rgba(0,200,160,0.28)", fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: primary, letterSpacing: "0.18em", fontWeight: 700, marginBottom: 20 }}>
            JACOB · LOCAL SOVEREIGN OPERATOR AGENT — CAPABILITY MAP
          </div>

          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(42px, 6.5vw, 78px)", fontWeight: 700, lineHeight: 1.0, margin: "0 auto 18px", letterSpacing: "-0.025em", maxWidth: 1000 }}>
            Your AI assistant runs<br />
            <span style={{ color: primary }}>on your own machine.</span>
          </h1>

          <p style={{ fontSize: 18, color: mutedHi, lineHeight: 1.6, margin: "0 auto 28px", maxWidth: 740 }}>
            Jacob is the native app for loopback Ollama and scoped approvals. SpiderClaw remains a separate network evidence source. Neither browser page verifies this workstation.
          </p>

          <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
            {[
              { label: "Loopback Ollama only", color: primary },
              { label: "No cloud fallback", color: blue },
              { label: "Keyed local governor receipts", color: gold },
              { label: "Native qualification separate", color: violet },
            ].map(b => (
              <span key={b.label} style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: b.color, background: `${b.color}14`, border: `1px solid ${b.color}35`, borderRadius: 999, padding: "5px 14px", fontWeight: 700, letterSpacing: "0.08em" }}>
                {b.label}
              </span>
            ))}
          </div>

          <div style={{ marginTop: 30, display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
            <a
              href="/lsoa-desktop-agent/#install"
              style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "13px 22px", background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: 12, color: primary, fontSize: 12, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, textDecoration: "none", letterSpacing: "0.05em" }}
            >
              Install & activation guide →
            </a>
            <a
              href="/lsoa-dashboard"
              style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "13px 22px", background: card, border: `1px solid ${border}`, borderRadius: 12, color: mutedHi, fontSize: 12, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, textDecoration: "none", letterSpacing: "0.05em" }}
            >
              Open Guardian Hub →
            </a>
          </div>

          <div style={{ marginTop: 18, display: "inline-flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 14, padding: "13px 22px", background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: 14, cursor: "default" }}>
            <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, letterSpacing: "0.06em" }}>NATIVE SOURCE IMPLEMENTED</span>
            <span style={{ color: muted }}>·</span>
            <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: gold, fontWeight: 700, letterSpacing: "0.06em" }}>PHYSICAL ACCEPTANCE NOT VERIFIED HERE</span>
          </div>
        </div>

        {/* ── THE BIG INSIGHT — Two Perspectives ───────────────────────────── */}
        <div style={{ marginBottom: 64 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>Why two views beat one</p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>

          <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 20, padding: "36px 36px", textAlign: "center" }}>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(26px, 3.5vw, 42px)", fontWeight: 700, lineHeight: 1.1, margin: "0 auto 16px", maxWidth: 780 }}>
              The Hub receives reports from <span style={{ color: blue }}>outside</span> the desktop.<br />
              Jacob records supported activity <span style={{ color: primary }}>inside</span> its native runtime.
            </h2>
            <p style={{ fontSize: 15, color: mutedHi, lineHeight: 1.65, margin: "0 auto 32px", maxWidth: 720 }}>
              Hub telemetry, Jacob’s local receipts and SpiderClaw observations have distinct sources and limitations. Review each on its own; together they do not prove comprehensive detection or grant authority to take an action.
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 14 }}>
              {[
                {
                  label: "Cloud Hub — Outside View",
                  color: blue,
                  icon: "☁",
                  points: ["Reported telemetry and receipt metadata, where configured", "Reachability is not desktop identity"],
                },
                {
                  label: "Desktop Agent — Inside View",
                  color: primary,
                  icon: "◉",
                  points: ["Local model status and consent", "Bounded local host observations"],
                },
                {
                  label: "SpiderClaw — Separate Evidence",
                  color: gold,
                  icon: "◆",
                  points: ["Separate collector and provenance", "No automatic effect or authority from findings"],
                },
              ].map(col => (
                <div key={col.label} style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderTop: `2px solid ${col.color}`, borderRadius: 14, textAlign: "left" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                    <span style={{ fontFamily: "'JetBrains Mono', monospace", color: col.color, fontSize: 18, fontWeight: 700 }}>{col.icon}</span>
                    <span style={{ fontSize: 11, color: col.color, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.10em", textTransform: "uppercase" }}>{col.label}</span>
                  </div>
                  <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 7 }}>
                    {col.points.map(p => (
                      <li key={p} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12, color: mutedHi, lineHeight: 1.5 }}>
                        <span style={{ color: col.color, marginTop: 2, flexShrink: 0 }}>›</span>
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── HOW IT WORKS — Install Flow ────────────────────────────────────── */}
        <div style={{ marginBottom: 64 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>Getting started — four steps</p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: 14 }}>
            {STEPS.map(s => (
              <div key={s.num} style={{ padding: "24px 22px", background: card, border: `1px solid ${border}`, borderTop: `2px solid ${s.color}`, borderRadius: 16 }}>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 42, fontWeight: 700, color: s.color, lineHeight: 1, marginBottom: 12, opacity: 0.55 }}>{s.num}</div>
                <div style={{ fontSize: 15, fontWeight: 700, color: fg, marginBottom: 10, fontFamily: "'Cormorant Garamond', serif" }}>{s.title}</div>
                <p style={{ fontSize: 12.5, color: mutedHi, lineHeight: 1.65, margin: 0 }}>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ── LOCAL MODEL SUPPORT ────────────────────────────────────────────── */}
        <div style={{ marginBottom: 64, padding: "28px 32px", background: cardDeep, border: `1px solid ${primaryBorder}`, borderRadius: 18 }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 24, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 320px" }}>
              <div style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.20em", textTransform: "uppercase", fontWeight: 700, marginBottom: 10 }}>Local inference · no cloud fallback</div>
              <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 700, color: fg, margin: "0 0 12px", lineHeight: 1.1 }}>
                Your compute. Your data. <span style={{ color: primary }}>Your choice.</span>
              </h3>
              <p style={{ fontSize: 13.5, color: mutedHi, lineHeight: 1.7, margin: 0 }}>
                Jacob sends inference only to the configured HTTP loopback Ollama origin. Compare the exact reported manifest digest before approving a selection. Use a local Ollama runtime with cloud features disabled.
              </p>
            </div>
            <div style={{ flex: "1 1 280px", display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                { name: "Ollama", models: "Installed local model with a reported manifest", status: "Native source", color: primary },
                { name: "Other local providers", models: "LM Studio, GPT4All and OpenAI-compatible endpoints", status: "Unavailable", color: gold },
                { name: "Cloud fallback", models: "OpenAI, Anthropic, Gemini and other cloud providers", status: "Unavailable", color: gold },
              ].map(m => (
                <div key={m.name} style={{ padding: "10px 14px", background: card, border: `1px solid ${border}`, borderLeft: `2px solid ${m.color}`, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: fg, fontFamily: "'JetBrains Mono', monospace" }}>{m.name}</div>
                    <div style={{ fontSize: 10, color: muted, marginTop: 2 }}>{m.models}</div>
                  </div>
                  <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: m.color, background: `${m.color}15`, border: `1px solid ${m.color}35`, borderRadius: 4, padding: "2px 8px", fontWeight: 700, letterSpacing: "0.08em", whiteSpace: "nowrap" }}>{m.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── CAPABILITY MODULES ─────────────────────────────────────────────── */}
        <div style={{ marginBottom: 64 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>Native capabilities and unavailable features</p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 520px), 1fr))", gap: 16 }}>
            {MODULES.map(m => (
              <div key={m.code} style={{ background: card, border: `1px solid ${border}`, borderTop: `2px solid ${m.color}`, borderRadius: 16, padding: "24px 26px" }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 20, color: m.color, fontWeight: 700 }}>{m.icon}</span>
                    <div>
                      <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg, lineHeight: 1.1 }}>{m.title}</div>
                    </div>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: m.color, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.04em", marginBottom: 10, fontStyle: "italic" }}>"{m.tagline}"</div>
                <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.65, margin: "0 0 14px" }}>{m.desc}</p>
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 5 }}>
                  {m.bullets.map(b => (
                    <li key={b} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 11.5, color: muted, fontFamily: "'JetBrains Mono', monospace" }}>
                      <span style={{ color: m.color, flexShrink: 0, marginTop: 1 }}>›</span>
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* ── MODEL SELECTION APPROVAL AND EVIDENCE ────────────────────────── */}
        <div style={{ marginBottom: 64, background: cardDeep, border: `1px solid ${border}`, borderRadius: 18, padding: "32px 32px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
            <span style={{ fontFamily: "'JetBrains Mono', monospace", color: gold, fontSize: 22, fontWeight: 700 }}>◆</span>
            <div>
              <div style={{ fontSize: 10, color: gold, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", fontWeight: 700, marginBottom: 4 }}>Local Machine Governor · model selection</div>
              <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 700, color: fg, margin: 0, lineHeight: 1.1 }}>Approve an exact scope, then verify the outcome.</h3>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 10, marginBottom: 20 }}>
            {[
              { step: "01", label: "Installed model chosen", detail: "Jacob resolves the exact loopback origin, tag and manifest digest", color: primary },
              { step: "02", label: "Scope reviewed", detail: "The operator sees the full fingerprint in a native dialog", color: blue },
              { step: "03", label: "Native consent", detail: "Approval is short-lived and remains subject to pause and revocation", color: orange },
              { step: "04", label: "Admission recorded", detail: "The keyed ledger records the scope and policy before committing the selection", color: gold },
              { step: "05", label: "Outcome recorded", detail: "Only a completed record updates the configured selection", color: violet },
              { step: "06", label: "Verify, do not repeat", detail: "Verify the receipt without authorizing or running another effect", color: red },
            ].map(s => (
              <div key={s.step} style={{ padding: "14px 16px", background: card, border: `1px solid ${border}`, borderLeft: `2px solid ${s.color}`, borderRadius: 10 }}>
                <div style={{ fontSize: 9, color: s.color, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.12em", marginBottom: 4 }}>STEP {s.step}</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: fg, marginBottom: 5 }}>{s.label}</div>
                <div style={{ fontSize: 11, color: muted, lineHeight: 1.5 }}>{s.detail}</div>
              </div>
            ))}
          </div>

          <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.65, margin: 0, maxWidth: 780 }}>
            The keyed chain can be checked locally. A receipt does not prove auditor acceptance, compliance or operating-system-wide enforcement.
          </p>
        </div>

        {/* ── INVENTION REGISTRY ────────────────────────────────────────────── */}
        <div style={{ marginBottom: 48, background: card, border: `1px solid ${border}`, borderRadius: 18, padding: "28px 32px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>Invention registry</p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 10, marginBottom: 20 }}>
            {MODULES.map(m => (
              <div key={m.code} style={{ padding: "10px 14px", background: cardDeep, border: `1px solid ${border}`, borderLeft: `2px solid ${m.color}`, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: fg, fontFamily: "'JetBrains Mono', monospace" }}>{m.code}</span>
                <span style={{ fontSize: 11, color: muted, flex: 1, marginLeft: 8 }}>{m.title}</span>
                <span style={{ fontSize: 10, color: m.color, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, whiteSpace: "nowrap" }}>{m.gp}</span>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, padding: "16px 18px", background: cardDeep, border: `1px solid ${primaryBorder}`, borderRadius: 12 }}>
            {[
              { label: "Family", value: "FAM-LSOA · Local Sovereign Operator Agent" },
              { label: "Patent application", value: "GP-NP-134 · preparing" },
              { label: "Invention range", value: "GP-#2250 – GP-#2259" },
              { label: "Status", value: "Native source · target verification separate" },
            ].map(item => (
              <div key={item.label} style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                <span style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.14em", textTransform: "uppercase", fontWeight: 700, flexShrink: 0 }}>{item.label}</span>
                <span style={{ fontSize: 11, color: mutedHi, fontFamily: "'JetBrains Mono', monospace" }}>{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── CTA ───────────────────────────────────────────────────────────── */}
        <div style={{ textAlign: "center", padding: "40px 32px", background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: 20 }}>
          <div style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.22em", textTransform: "uppercase", fontWeight: 700, marginBottom: 14 }}>Guardian Posse, LLC · Russellville, AR</div>
          <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(26px, 3.5vw, 40px)", fontWeight: 700, color: fg, margin: "0 auto 12px", lineHeight: 1.1, maxWidth: 640 }}>
            Local models. Scoped approvals.<br />
            <span style={{ color: primary }}>Your machine, your rules.</span>
          </h2>
          <p style={{ fontSize: 14, color: mutedHi, lineHeight: 1.65, margin: "0 auto 24px", maxWidth: 560 }}>
            Check the install guide for separately approved media. Microsoft 365 is unavailable in this native flow, and there is no cloud-model fallback.
          </p>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14, flexWrap: "wrap" }}>
            <button
              onClick={() => { setShowModal(true); setSubmitted(false); setSubmitError(""); }}
              style={{ display: "inline-flex", alignItems: "center", gap: 12, padding: "16px 32px", background: "rgba(0,200,160,0.20)", border: `1px solid ${primary}`, borderRadius: 14, cursor: "pointer", outline: "none", transition: "background 0.2s" }}
              onMouseEnter={e => (e.currentTarget.style.background = "rgba(0,200,160,0.30)")}
              onMouseLeave={e => (e.currentTarget.style.background = "rgba(0,200,160,0.20)")}
            >
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: gold, boxShadow: `0 0 10px ${gold}` }} />
              <span style={{ fontSize: 14, fontFamily: "'JetBrains Mono', monospace", color: gold, fontWeight: 700, letterSpacing: "0.06em" }}>Request installer access →</span>
            </button>
            <a
              href="/lsoa-desktop-agent/#install"
              style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "16px 28px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 14, cursor: "pointer", textDecoration: "none", transition: "background 0.2s" }}
              onMouseEnter={e => (e.currentTarget.style.background = card)}
              onMouseLeave={e => (e.currentTarget.style.background = cardDeep)}
            >
              <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: mutedHi, fontWeight: 700, letterSpacing: "0.06em" }}>Install & activation guide →</span>
            </a>
            <a
              href="/lsoa-dashboard"
              style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "16px 28px", background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: 14, cursor: "pointer", textDecoration: "none", transition: "background 0.2s" }}
              onMouseEnter={e => (e.currentTarget.style.background = "rgba(0,200,160,0.18)")}
              onMouseLeave={e => (e.currentTarget.style.background = primaryDim)}
            >
              <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, letterSpacing: "0.06em" }}>Open Guardian Hub →</span>
            </a>
          </div>
          <div style={{ marginTop: 16, fontSize: 11, color: muted, fontFamily: "'JetBrains Mono', monospace" }}>
            Contact: gpcybersecurity.com · kojie@guardianposse.com
          </div>
        </div>

      </div>

      {/* ── EARLY ACCESS MODAL ─────────────────────────────────────────────── */}
      {showModal && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.80)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
          onClick={() => setShowModal(false)}
        >
        <div
          style={{ background: card, border: `1px solid ${primaryBorder}`, borderRadius: 20, padding: "36px 32px", maxWidth: 460, width: "100%" }}
          onClick={e => e.stopPropagation()}
        >
          {submitted ? (
            <div style={{ textAlign: "center", padding: "16px 0" }}>
              <div style={{ fontSize: 32, marginBottom: 16 }}>✓</div>
              <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 700, color: fg, margin: "0 0 10px" }}>You're on the list.</h3>
              <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.6, margin: "0 0 24px" }}>
                Your contact request is recorded. This does not grant installer access, enroll a device or activate Jacob.
              </p>
              <button onClick={() => setShowModal(false)} style={{ padding: "10px 24px", background: primaryDim, border: `1px solid ${primary}`, borderRadius: 10, color: primary, fontSize: 13, fontFamily: "'JetBrains Mono', monospace", cursor: "pointer", fontWeight: 700 }}>
                Close
              </button>
            </div>
          ) : (
            <form onSubmit={handleEarlyAccess}>
              <div style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.2em", textTransform: "uppercase", fontWeight: 700, marginBottom: 12 }}>GP Sovereign Desktop Agent · Controlled Release</div>
              <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 700, color: fg, margin: "0 0 20px", lineHeight: 1.1 }}>
                Request the desktop installer.
              </h3>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: 10, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 6 }}>Full name</label>
                <input
                  required value={formName} onChange={e => setFormName(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, color: fg, fontSize: 13, outline: "none", boxSizing: "border-box" }}
                  placeholder="Jane Smith"
                />
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: 10, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 6 }}>Work email</label>
                <input
                  required type="email" value={formEmail} onChange={e => setFormEmail(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, color: fg, fontSize: 13, outline: "none", boxSizing: "border-box" }}
                  placeholder="jane@company.com"
                />
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: 10, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 6 }}>Primary machine</label>
                <div style={{ display: "flex", gap: 8 }}>
                  {(["macos", "windows", "linux"] as const).map(os => (
                    <button
                      key={os} type="button"
                      onClick={() => setFormOs(os)}
                      style={{ flex: 1, padding: "8px 0", background: formOs === os ? primaryDim : cardDeep, border: `1px solid ${formOs === os ? primary : border}`, borderRadius: 8, color: formOs === os ? primary : muted, fontSize: 11, fontFamily: "'JetBrains Mono', monospace", cursor: "pointer", fontWeight: formOs === os ? 700 : 400, textTransform: "capitalize" }}
                    >
                      {os === "macos" ? "macOS" : os.charAt(0).toUpperCase() + os.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: 20, display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }} onClick={() => setFormOllama(v => !v)}>
                <div style={{ width: 18, height: 18, borderRadius: 4, border: `1px solid ${formOllama ? primary : border}`, background: formOllama ? primaryDim : cardDeep, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {formOllama && <span style={{ color: primary, fontSize: 11, fontWeight: 700 }}>✓</span>}
                </div>
                <span style={{ fontSize: 12, color: mutedHi }}>I already run Ollama locally</span>
              </div>

              {submitError && (
                <div style={{ marginBottom: 14, padding: "10px 14px", background: "rgba(248,113,113,0.10)", border: "1px solid rgba(248,113,113,0.25)", borderRadius: 8, fontSize: 12, color: red }}>
                  {submitError}
                </div>
              )}

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="submit" disabled={submitting}
                  style={{ flex: 1, padding: "13px 0", background: submitting ? primaryDim : "rgba(0,200,160,0.20)", border: `1px solid ${primary}`, borderRadius: 10, color: primary, fontSize: 13, fontFamily: "'JetBrains Mono', monospace", cursor: submitting ? "not-allowed" : "pointer", fontWeight: 700 }}
                >
                  {submitting ? "Saving…" : "Request installer access →"}
                </button>
                <button
                  type="button" onClick={() => setShowModal(false)}
                  style={{ padding: "13px 18px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 10, color: muted, fontSize: 13, fontFamily: "'JetBrains Mono', monospace", cursor: "pointer" }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
