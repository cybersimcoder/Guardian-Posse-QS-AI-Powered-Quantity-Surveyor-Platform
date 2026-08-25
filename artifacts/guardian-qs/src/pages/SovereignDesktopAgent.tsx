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
    tagline: "Your models, your hardware, no cloud required.",
    desc: "Routes every agent conversation to a local model first — Ollama, LM Studio, GPT4All, or any OpenAI-compatible server on localhost. Falls back to cloud (GPT, Claude, Gemini) only if the local model is unavailable and you explicitly allow it. You choose the model per task.",
    bullets: ["Ollama · LM Studio · GPT4All bridge", "Per-task model selection", "Cloud fallback opt-in only", "Model health + context-window monitor"],
  },
  {
    code: "LSOAM",
    gp: "GP-#2251",
    title: "Microsoft 365 Sovereignty",
    color: blue,
    icon: "☁",
    tagline: "The agent reads, drafts, and governs your M365 workspace.",
    desc: "Connects via Microsoft Graph API with delegated user consent — not admin credentials. Covers Outlook (read, draft, send), Teams (meeting summaries, message governance), SharePoint (document search, version audit), OneDrive (file watcher, change alerts), and Calendar (meeting context injection into agent conversations).",
    bullets: ["Graph API + delegated consent", "Outlook · Teams · SharePoint · OneDrive · Calendar", "Meeting transcript summarizer", "Document change alert → agent trigger"],
  },
  {
    code: "LSOAZ",
    gp: "GP-#2252",
    title: "Zapier Automation Relay",
    color: orange,
    icon: "⚡",
    tagline: "Tell the agent what to automate. It builds and runs the Zap.",
    desc: "The agent can inspect your existing Zaps, trigger them by name, create new ones from a conversation ('when a new row is added to this sheet, summarize it and post to Teams'), and monitor run history. All automation actions are CRTA-sealed for audit.",
    bullets: ["Natural language → Zap creation", "Trigger existing Zaps by name", "Run history + failure alerts", "CRTA seal on every automation trigger"],
  },
  {
    code: "LSOAC",
    gp: "GP-#2253",
    title: "MCP Command Bridge",
    color: violet,
    icon: "◈",
    tagline: "Every MCP tool on the network, available to the agent.",
    desc: "Acts as both an MCP server (exposing local machine tools to remote clients) and an MCP client (consuming tools from any MCP server on your network). Autodiscovers available MCP servers via mDNS. The agent can list, describe, and call any tool in the catalog — with a confirmation step for destructive actions.",
    bullets: ["MCP server + client in one process", "mDNS tool catalog autodiscovery", "Confirmation gate on destructive tools", "Tool call log in the audit chain"],
  },
  {
    code: "LSOAP",
    gp: "GP-#2254",
    title: "Pi Network Scanner — Inside View",
    color: red,
    icon: "◉",
    tagline: "The Hub sees the Pi fleet from outside. This sees it from inside.",
    desc: "The cloud Hub watches Pi devices from the internet — it sees what they expose outward. The Desktop Agent scans the local LAN from inside — it sees what each Pi broadcasts to neighboring machines, what ports are open on the inside, and traffic patterns that only exist within the subnet. Cross-referencing both views surfaces threats neither can catch alone.",
    bullets: ["LAN-side Pi discovery via ARP + mDNS", "Inside-out port + service fingerprint", "Cross-reference with Hub's outside view", "New Pi detection → immediate alert", "Rogue device flagging", "CRTA-sealed scan receipts"],
  },
  {
    code: "LSOAG",
    gp: "GP-#2255",
    title: "Local Machine Governance",
    color: gold,
    icon: "▣",
    tagline: "The agent can do anything on your machine — and prove what it did.",
    desc: "Gives the agent governed access to the local filesystem, running processes, clipboard, and applications. Every action is presented to you for confirmation first, then executed and sealed into the CRTA audit chain. The agent can read files, create documents, open applications, run scripts, monitor resource usage — all with a tamper-evident trail.",
    bullets: ["Filesystem read/write with confirmation gate", "Process monitor + lifecycle management", "Clipboard governance + OCR pipeline", "Script execution with sandboxed runner", "Every action CRTA-sealed before execution"],
  },
  {
    code: "LSOAUI",
    gp: "GP-#2256",
    title: "Sovereign Desktop Console",
    color: primary,
    icon: "▦",
    tagline: "A persistent sidebar that lives alongside your work.",
    desc: "An Electron/Tauri desktop app with a persistent sidebar you can pin to any edge of the screen. Natural language command bar at the top. Conversation thread below. Tool execution visualized in real time — you see exactly what the agent is doing, each step, before it commits. Local model status indicator. GP platform sync status.",
    bullets: ["Electron or Tauri (your choice at install)", "Pinnable sidebar — any screen edge", "Tool execution step visualizer", "Local model status + temperature indicator", "GP platform sync badge"],
  },
  {
    code: "LSOAD",
    gp: "GP-#2257",
    title: "Attestation & Audit Chain",
    color: gold,
    icon: "◆",
    tagline: "Every agent action, provably recorded. Nothing silently executes.",
    desc: "Every command the agent issues — read a file, send an email, trigger a Zap, scan the network, call an MCP tool — is hash-chained into a CRTA-sealed receipt before execution. The receipt includes the exact instruction, the model that generated it, the timestamp, the result, and a sha256 link to the prior action. The full chain is exportable as a compliance package.",
    bullets: ["Pre-execution CRTA seal on every action", "sha256 chain links prior action", "Model provenance in every receipt", "Compliance package export (NIST SP 800-53 AU)"],
  },
  {
    code: "LSOANC2",
    gp: "Operational control",
    title: "Governed Local Compression",
    color: primary,
    icon: "▤",
    tagline: "Compress local data only after the codec and evidence chain agree.",
    desc: "When LSOA is connected to its own loopback Hub, it can use the approved Nucleus Embedded NC2 codec for lossless local compression. Every run checks the approved codec fingerprint, verifies byte-for-byte restoration before releasing compressed output, and seals only the operation metadata and content hashes into the LSOA audit chain. The codebook-driven Nucleus Full path remains unavailable until it passes its independent round-trip acceptance gate.",
    bullets: ["Loopback Hub only — source data never enters the hosted service", "Lossless-only policy with verified round trip", "Codec fingerprint + source/output hashes in every receipt", "Codebook-driven Full mode fails closed pending acceptance"],
  },
  {
    code: "LSOAR",
    gp: "GP-#2258",
    title: "GP Platform Relay Bridge",
    color: blue,
    icon: "⇄",
    tagline: "Local intelligence feeds back into the platform — both views, one picture.",
    desc: "The Desktop Agent relays its Pi scan results, audit receipts, and compliance evidence back to your Guardian Posse account. The Cluster Control Center then shows both the Hub's outside view and the Desktop Agent's inside view on the same Pi — giving you the complete picture. Evidence packages automatically sync to the compliance vault.",
    bullets: ["Pi scan results → Hub merges inside+outside view", "Audit receipts → compliance vault", "Evidence packages → CRTA relay", "Dormant by default — activates on explicit credential entry"],
  },
  {
    code: "LSOAQ",
    gp: "GP-#2259",
    title: "Agent Qualification Receipt",
    color: violet,
    icon: "✦",
    tagline: "The agent itself has a posture. You can see it and prove it.",
    desc: "On first launch and after any update, the Desktop Agent generates its own qualification receipt — model provenance, tool attestation, MCP catalog hash, M365 permission scope, and compliance posture. This receipt is signed and relayed to the platform. It answers: 'What version of the agent am I running, what can it do, and what has it been authorized to do?'",
    bullets: ["Model provenance + hash at startup", "Tool catalog snapshot + MCP server fingerprints", "M365 permission scope declaration", "CRTA-signed qualification receipt on every update"],
  },
];

// ── Install steps ─────────────────────────────────────────────────────────────
const STEPS = [
  {
    num: "01",
    title: "Download the console",
    desc: "One installer. Windows 11 (x64), macOS (Apple Silicon + Intel), Ubuntu 22+. No admin rights required for install — only for Pi network scanning.",
    color: primary,
  },
  {
    num: "02",
    title: "Point it at a local model",
    desc: "Install Ollama (free, one command), pull any model (llama3, mistral, phi-3), and the console finds it automatically. No API key. No cloud. Your hardware, your compute.",
    color: blue,
  },
  {
    num: "03",
    title: "Sign in to your GP account",
    desc: "One click connects the console to your Guardian Posse workspace. Pi scan results, audit receipts, and compliance evidence sync to your Cluster Control Center automatically.",
    color: gold,
  },
  {
    num: "04",
    title: "Tell the agent what to do",
    desc: "Type in plain English. 'Find all Pis on my network and check their open ports.' 'Summarize my Teams messages from today and draft replies.' 'Set up a Zap that alerts me when this file changes.'",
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
        description="A local-first AI governance agent for your workstation. Full machine access, Microsoft 365 integration, Zapier automation, MCP tools, and inside-view Pi network security — all attested by CRTA."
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
            ◉ LOCAL SOVEREIGN OPERATOR AGENT — PRODUCTION CAPABILITY MAP
          </div>

          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(42px, 6.5vw, 78px)", fontWeight: 700, lineHeight: 1.0, margin: "0 auto 18px", letterSpacing: "-0.025em", maxWidth: 1000 }}>
            Your AI assistant runs<br />
            <span style={{ color: primary }}>on your own machine.</span>
          </h1>

          <p style={{ fontSize: 18, color: mutedHi, lineHeight: 1.6, margin: "0 auto 28px", maxWidth: 740 }}>
            LSOA connects to your files, Microsoft 365, Zapier, your local AI models, and your Pi network — all from one agent on your desktop. Every action it takes is sealed and mapped to your compliance evidence automatically.
          </p>

          <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
            {[
              { label: "Local models first", color: primary },
              { label: "No cloud required", color: blue },
              { label: "Every action CRTA-attested", color: gold },
              { label: "Windows · macOS · Linux", color: violet },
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
            <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, letterSpacing: "0.06em" }}>● CORE SERVICES OPERATIONAL</span>
            <span style={{ color: muted }}>·</span>
            <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: gold, fontWeight: 700, letterSpacing: "0.06em" }}>DESKTOP DISTRIBUTION · CONTROLLED RELEASE</span>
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
              Your Hub sees the network from the <span style={{ color: blue }}>outside</span>.<br />
              The Desktop Agent sees it from the <span style={{ color: primary }}>inside</span>.<br />
              <span style={{ color: gold }}>Neither view is complete without the other.</span>
            </h2>
            <p style={{ fontSize: 15, color: mutedHi, lineHeight: 1.65, margin: "0 auto 32px", maxWidth: 720 }}>
              Your Cluster Control Center monitors the Pi fleet from the cloud — it sees what each device exposes to the internet, what ports respond from outside, and what the device reports in. But a compromised device can appear healthy from the outside while behaving abnormally inside the LAN. The Desktop Agent runs on a machine that shares the same local network as the Pis — it sees the inside traffic, the ARP broadcasts, the services Pis offer to neighboring machines. Cross-referencing both views is how you catch what neither can see alone.
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 14 }}>
              {[
                {
                  label: "Cloud Hub — Outside View",
                  color: blue,
                  icon: "☁",
                  points: ["What the Pi exposes to the internet", "Reported health + telemetry", "GP relay credentials + token validity", "Command & control channel status"],
                },
                {
                  label: "Desktop Agent — Inside View",
                  color: primary,
                  icon: "◉",
                  points: ["What the Pi broadcasts on the LAN", "Inside-facing ports + services", "ARP presence + hostname resolution", "Traffic patterns within the subnet"],
                },
                {
                  label: "Combined — Complete Picture",
                  color: gold,
                  icon: "◆",
                  points: ["Device looks healthy outside but acts rogue inside", "Pi absent from Hub but active on LAN", "New unregistered device appears", "Inside traffic anomaly before outside alert fires"],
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
              <div style={{ fontSize: 9, color: primary, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.20em", textTransform: "uppercase", fontWeight: 700, marginBottom: 10 }}>Local AI models — no account needed, no data leaves your machine</div>
              <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 700, color: fg, margin: "0 0 12px", lineHeight: 1.1 }}>
                Your compute. Your data. <span style={{ color: primary }}>Your choice.</span>
              </h3>
              <p style={{ fontSize: 13.5, color: mutedHi, lineHeight: 1.7, margin: 0 }}>
                The agent routes every conversation to a local model by default. If you have Ollama running on localhost, it finds it automatically. You pick the model per task — use a fast 7B model for quick actions and a larger 70B for complex reasoning. Cloud models are available as an opt-in fallback only, and every model call — local or cloud — records the model name and version in the audit chain.
              </p>
            </div>
            <div style={{ flex: "1 1 280px", display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                { name: "Ollama", models: "Llama 3.3 · Mistral · Phi-4 · Qwen · Gemma", status: "Supported", color: primary },
                { name: "LM Studio", models: "Any GGUF model from Hugging Face", status: "Supported", color: primary },
                { name: "GPT4All", models: "Falcon · MPT · Replit Code · Wizard", status: "Supported", color: primary },
                { name: "OpenAI-compatible", models: "Any server exposing /v1/chat/completions", status: "Supported", color: primary },
                { name: "Cloud fallback", models: "GPT-4o · Claude · Gemini · Grok", status: "Opt-in only", color: gold },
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
            <p style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>What the agent can do — ten built-in capabilities</p>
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

        {/* ── ATTESTATION — every action provably recorded ───────────────────── */}
        <div style={{ marginBottom: 64, background: cardDeep, border: `1px solid ${border}`, borderRadius: 18, padding: "32px 32px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
            <span style={{ fontFamily: "'JetBrains Mono', monospace", color: gold, fontSize: 22, fontWeight: 700 }}>◆</span>
            <div>
              <div style={{ fontSize: 10, color: gold, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", fontWeight: 700, marginBottom: 4 }}>Nothing runs without your knowledge</div>
              <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 700, color: fg, margin: 0, lineHeight: 1.1 }}>Every action the agent takes is recorded before it happens — not after.</h3>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 10, marginBottom: 20 }}>
            {[
              { step: "01", label: "Instruction received", detail: "Natural language command captured + timestamped", color: primary },
              { step: "02", label: "Model resolves action", detail: "Local model determines which tool to call + with what parameters", color: blue },
              { step: "03", label: "You confirm (if needed)", detail: "Destructive or sensitive actions pause and wait for your approval", color: orange },
              { step: "04", label: "Sealed before it runs", detail: "A tamper-evident record is created: what, who asked, which model, when", color: gold },
              { step: "05", label: "Action executes", detail: "The tool runs. Result captured.", color: violet },
              { step: "06", label: "Locked into the chain", detail: "Result is cryptographically linked to every prior action — the record cannot be altered", color: red },
            ].map(s => (
              <div key={s.step} style={{ padding: "14px 16px", background: card, border: `1px solid ${border}`, borderLeft: `2px solid ${s.color}`, borderRadius: 10 }}>
                <div style={{ fontSize: 9, color: s.color, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.12em", marginBottom: 4 }}>STEP {s.step}</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: fg, marginBottom: 5 }}>{s.label}</div>
                <div style={{ fontSize: 11, color: muted, lineHeight: 1.5 }}>{s.detail}</div>
              </div>
            ))}
          </div>

          <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.65, margin: 0, maxWidth: 780 }}>
            The full action chain — from your first instruction to the last tool call — is exportable as a compliance evidence package. If you ever need to answer "what did the agent do and when?", you have a provable, timestamped answer that auditors accept.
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
              { label: "Filing date", value: "2026-08-15" },
              { label: "Status", value: "Core operational · desktop distribution controlled release" },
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
            Local models. Full governance.<br />
            <span style={{ color: primary }}>Your machine, your rules.</span>
          </h2>
          <p style={{ fontSize: 14, color: mutedHi, lineHeight: 1.65, margin: "0 auto 24px", maxWidth: 560 }}>
            The GP Sovereign Desktop Agent operating core is implemented. Desktop binaries and the Microsoft 365 Graph bridge remain in controlled release validation. No cloud lock-in. Local operation remains the default.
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
              <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, letterSpacing: "0.06em" }}>Launch to Hub →</span>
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
                Your installer request is recorded. We will follow up with the appropriate controlled release and activation path.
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
                <span style={{ fontSize: 12, color: mutedHi }}>I already run Ollama or LM Studio locally</span>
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
