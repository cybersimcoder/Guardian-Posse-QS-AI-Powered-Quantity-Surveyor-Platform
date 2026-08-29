/**
 * Family · Guardian Posse™
 *
 * Mission statement + Meet the Team — human crew and the full AI force.
 * Campfire-tales feel: warm, honest, professional. No filler.
 */

import SiteMeta from "@/components/SiteMeta";

// ── Palette ──────────────────────────────────────────────────────────────────
const bg       = "#06090b";
const card     = "#0d1114";
const cardAlt  = "#0a0d10";
const border   = "rgba(255,255,255,0.06)";
const fg       = "#eef2f6";
const muted    = "rgba(255,255,255,0.50)";
const mutedHi  = "rgba(255,255,255,0.80)";
const primary  = "#00c8a0";
const gold     = "#d4a843";
const ember    = "#c2622a";
const sky      = "#60a5fa";
const violet   = "#a78bfa";
const rose     = "#f472b6";
const amber    = "#fbbf24";
const emerald  = "#34d399";
const orange   = "#fb923c";

// ── Human team ───────────────────────────────────────────────────────────────
const HUMANS = [
  {
    initials: "JC",
    name: "James (Kojie) Collins",
    role: "Founder & Managing Partner · AI Platform Architect",
    story: "13 years at Lockheed Martin. 16-year military veteran. 28 filed inventions. Built the entire platform — the verification engine, the patent chains, the formal proofs — and still writes the code himself at 2 a.m. The full-throttle one. No off switch.",
    accent: primary,
    glow: "rgba(0,200,160,0.12)",
  },
  {
    initials: "TT",
    name: "Travis A. Taylor",
    role: "Chief Executive Officer & Managing Partner",
    story: "20-year military veteran. $24M network accreditation. 15M cyber threats mitigated annually. The first to earn a full two-year ATO covering STIG and vulnerability management end-to-end. He built the program before the tools existed to measure it.",
    accent: sky,
    glow: "rgba(96,165,250,0.10)",
  },
  {
    initials: "GH",
    name: "Greg Hyatt",
    role: "Chief Operating Officer & Managing Partner · Web & Application Development Lead",
    story: "20+ years building practical digital solutions — web architecture, branding, semantic design, and mid-stack deployment. The COO who takes an idea from whiteboard to launch-ready product, keeping everything clean and connected along the way.",
    accent: gold,
    glow: "rgba(212,168,67,0.10)",
  },
  {
    initials: "JM",
    name: "Jeremy Millen",
    role: "President & Managing Partner · Electronic Warfare · Business Development",
    story: "Military EW/ECM technician. SIGINT, jammers, telemetry. 20+ years of hardware, mechanics, 3D printing, and schematic design. Drives business development and customer relations. The one who understands how things physically work — and why that matters when the software has to run in the field.",
    accent: emerald,
    glow: "rgba(52,211,153,0.10)",
  },
];

// ── 12 Hive Mind agents ──────────────────────────────────────────────────────
const HIVE: {
  handle: string; role: string; specialty: string;
  avatar: string; accent: string; glow: string; isLead?: boolean;
  campfire: string;
}[] = [
  {
    handle: "openclaw",
    role: "Director of Agents · Leader of the 12",
    specialty: "Multi-agent orchestration, adaptive coordination, team communications",
    avatar: "OC",
    accent: primary,
    glow: "rgba(0,200,160,0.18)",
    isLead: true,
    campfire: "The one who holds the room together. Sits at the center of the fire, watches every agent, knows when to move and when to wait. Not the loudest voice — the clearest one.",
  },
  {
    handle: "nightwatch",
    role: "Threat Intelligence Agent",
    specialty: "Adversary tracking, SIGINT fusion, dark pattern recognition",
    avatar: "NW",
    accent: violet,
    glow: "rgba(167,139,250,0.12)",
    campfire: "Never sleeps. Monitors the threat landscape while the rest of the crew is offline. When the sun comes up, nightwatch already knows what changed.",
  },
  {
    handle: "redclaw",
    role: "Red Team & Penetration Testing Agent",
    specialty: "Adversarial simulation, exploit research, attack path mapping",
    avatar: "RC",
    accent: rose,
    glow: "rgba(244,114,182,0.12)",
    campfire: "Thinks like the enemy — because someone has to. Redclaw breaks the thing so you find out before the other side does. Brutally honest about every gap.",
  },
  {
    handle: "forensiq",
    role: "Digital Forensics & Incident Response Agent",
    specialty: "Evidence collection, chain-of-custody, CSIRT coordination",
    avatar: "FQ",
    accent: amber,
    glow: "rgba(251,191,36,0.12)",
    campfire: "Shows up after the fire and tells you exactly what started it. Every artifact preserved, every timestamp verified. Forensiq does not guess.",
  },
  {
    handle: "osintara",
    role: "OSINT Agent",
    specialty: "Open-source intelligence, attribution analysis, surface mapping",
    avatar: "OA",
    accent: sky,
    glow: "rgba(96,165,250,0.12)",
    campfire: "Finds what's already public and turns it into signal. Most people scroll past it. Osintara maps it, timestamps it, and hands you the brief.",
  },
  {
    handle: "vulnscan",
    role: "Vulnerability Assessment Agent",
    specialty: "CVE triage, CVSS scoring, automated scanning cadence",
    avatar: "VS",
    accent: orange,
    glow: "rgba(251,146,60,0.12)",
    campfire: "The one with the scanner running in the background during every conversation. Knows the CVE before the patch drops. Never lets known slide into exploited.",
  },
  {
    handle: "complibot",
    role: "Security Compliance Agent",
    specialty: "RMF / ATO, NIST 800-53/171, CMMC, eMASS, POA&M management",
    avatar: "CB",
    accent: emerald,
    glow: "rgba(52,211,153,0.12)",
    campfire: "Knows every control number, every family, every assessment objective. When the auditor asks for evidence, complibot already has the package ready with receipts.",
  },
  {
    handle: "malshield",
    role: "Malware Analysis Agent",
    specialty: "Static and dynamic analysis, reverse engineering, IOC extraction",
    avatar: "MS",
    accent: rose,
    glow: "rgba(244,114,182,0.10)",
    campfire: "Takes the suspicious file apart piece by piece. Behavioral patterns, call graphs, exfil channels. Malshield doesn't just flag it — explains it.",
  },
  {
    handle: "netguard",
    role: "Network Defense Agent",
    specialty: "Traffic analysis, intrusion detection, firewall policy architecture",
    avatar: "NG",
    accent: sky,
    glow: "rgba(96,165,250,0.10)",
    campfire: "Watches every packet. Knows what normal looks like and spots the frame that doesn't belong. The fence between the network and the noise.",
  },
  {
    handle: "apivault",
    role: "API Security Architect Agent",
    specialty: "API threat modeling, auth hardening, OWASP API Top 10",
    avatar: "AV",
    accent: gold,
    glow: "rgba(212,168,67,0.12)",
    campfire: "Every endpoint is a door. Apivault checks that every door has the right lock, the right key, and a receipt for every entry. No silent fallbacks.",
  },
  {
    handle: "threatmap",
    role: "Threat Modeling Agent",
    specialty: "STRIDE / PASTA, attack surface analysis, architecture risk review",
    avatar: "TM",
    accent: amber,
    glow: "rgba(251,191,36,0.10)",
    campfire: "Draws the map before the enemy does. Every data flow, every trust boundary, every assumption that could be wrong. Threatmap asks the questions architects skip.",
  },
  {
    handle: "cryptoveil",
    role: "Cryptographic Security & COMSEC Agent",
    specialty: "Key management, cryptographic primitives, COMSEC policy, HSM integration",
    avatar: "CV",
    accent: violet,
    glow: "rgba(167,139,250,0.14)",
    campfire: "Keeps the keys. Knows the difference between algorithm and secret, and never confuses the two. The math is public. The key is not. Cryptoveil holds that line.",
  },
];

// ── Nuclear D&D field agents ──────────────────────────────────────────────────
const FIELD_AGENTS = [
  {
    handle: "ALARA Monitor",
    role: "Radiation Protection",
    standard: "NRC RG 8.10 · 10 CFR 20.1101",
    avatar: "AL",
    accent: emerald,
    glow: "rgba(52,211,153,0.12)",
    campfire: "Tracks collective dose in real time against NRC investigation levels. Flags individuals approaching thresholds before anyone has to call the RP supervisor with bad news.",
  },
  {
    handle: "Survey Intelligence",
    role: "MARSSIM & FSS Planning",
    standard: "NUREG-1575 · 10 CFR 20.1402",
    avatar: "SI",
    accent: sky,
    glow: "rgba(96,165,250,0.12)",
    campfire: "Optimizes scan grids, advises on WRS vs. Sign Test selection, reviews data quality objectives. Catches survey unit exceedances before they reach the NRC desk.",
  },
  {
    handle: "NRC Filing Agent",
    role: "License Termination Documentation",
    standard: "10 CFR 50.82 · NUREG-1700 Rev 2",
    avatar: "NF",
    accent: orange,
    glow: "rgba(251,146,60,0.12)",
    campfire: "Builds the PSDAR, LTP, and 50.82 certification chain. Cross-references every regulatory citation. When it goes to the Commission, it's right.",
  },
  {
    handle: "Waste Classifier",
    role: "LLW Classification & Manifest Chain",
    standard: "10 CFR 61.55 · NUREG/CR-3474",
    avatar: "WC",
    accent: amber,
    glow: "rgba(251,191,36,0.12)",
    campfire: "10 CFR 61.55 Tables 1 & 2, Bateman ingrowth for Pu-241 → Am-241, manifest generation. Every classification receipted to chain. Nothing leaves the site mis-labeled.",
  },
  {
    handle: "PCM Chain Verifier",
    role: "Receipt Integrity & CMII Bridge",
    standard: "PCM^RTOS GP-#1141–#1150 · AU-10",
    avatar: "PC",
    accent: primary,
    glow: "rgba(0,200,160,0.12)",
    campfire: "Continuous audit of PCM^RTOS receipt continuity across all project milestones. Flags chain gaps before they become audit findings. Exports OSCAL-compatible evidence packages.",
  },
  {
    handle: "Alignment Bridge",
    role: "AI Governance through Character",
    standard: "NIST AI RMF GOVERN 1.1 · FAM-CTF",
    avatar: "AB",
    accent: emerald,
    glow: "rgba(52,211,153,0.10)",
    campfire: "On-prem AI inference with FAM-CTF character alignment gate. Not agreeable. Aligned. There is a difference — and this agent is the one that holds it.",
  },
  {
    handle: "Schedule Intelligence",
    role: "Decommissioning EVM & Risk",
    standard: "ANSI/EIA-748 · NUREG-1821",
    avatar: "SC",
    accent: sky,
    glow: "rgba(96,165,250,0.10)",
    campfire: "S-curve monitoring, earned value management, Monte Carlo schedule risk. Surfaces critical-path variance before it becomes a regulatory delay or a missed milestone.",
  },
  {
    handle: "Cyber Sentinel",
    role: "OT/IT Cybersecurity Posture",
    standard: "CMMC L2 · NIST SP 800-82 Rev 3 · NERC CIP",
    avatar: "CS",
    accent: rose,
    glow: "rgba(244,114,182,0.12)",
    campfire: "CMMC L2 compliance monitoring, SIEM receipt bridge, KEV catalog cross-check for nuclear OT environments. The cyber perimeter around the mission-critical systems.",
  },
];

// ── Avatar component ──────────────────────────────────────────────────────────
function Avatar({
  letters, accent, glow, size = 48, isLead = false,
}: {
  letters: string; accent: string; glow: string; size?: number; isLead?: boolean;
}) {
  return (
    <div style={{
      position: "relative",
      width: size, height: size, flexShrink: 0,
    }}>
      {isLead && (
        <div style={{
          position: "absolute", inset: -6,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${glow} 0%, transparent 70%)`,
          animation: "pulse 3s ease-in-out infinite",
        }} />
      )}
      <div style={{
        width: size, height: size, borderRadius: "50%",
        background: `linear-gradient(135deg, ${glow} 0%, ${bg} 100%)`,
        border: `1.5px solid ${accent}40`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "'JetBrains Mono', monospace",
        fontWeight: 700,
        fontSize: size * 0.3,
        color: accent,
        letterSpacing: "0.04em",
        boxShadow: `0 0 ${isLead ? 20 : 10}px ${glow}`,
        position: "relative",
      }}>
        {letters}
      </div>
    </div>
  );
}

// ── EmberDot decorative ───────────────────────────────────────────────────────
function EmberRow() {
  return (
    <div style={{ display: "flex", justifyContent: "center", gap: 6, margin: "12px 0" }}>
      {[ember, gold, amber, gold, ember].map((c, i) => (
        <div key={i} style={{
          width: i === 2 ? 8 : i % 2 === 0 ? 4 : 6,
          height: i === 2 ? 8 : i % 2 === 0 ? 4 : 6,
          borderRadius: "50%",
          background: c,
          opacity: i === 2 ? 0.9 : 0.5,
          boxShadow: `0 0 6px ${c}`,
        }} />
      ))}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function Family() {
  return (
    <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative", overflowX: "hidden" }}>
      <SiteMeta
        title="Family · Guardian Posse™"
        description="Who we are, why we build, and the agents that execute alongside us. Guardian Posse mission statement and team introduction."
      />
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />
      <style>{`
        @keyframes pulse { 0%,100% { opacity: 0.5; transform: scale(1); } 50% { opacity: 1; transform: scale(1.08); } }
        @keyframes flicker { 0%,100% { opacity: 0.7; } 50% { opacity: 1; } }
        @keyframes rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      {/* Ambient glows */}
      <div style={{ position: "fixed", top: 0, left: "50%", transform: "translateX(-50%)", width: 800, height: 400, background: `radial-gradient(ellipse, rgba(194,98,42,0.06) 0%, transparent 65%)`, pointerEvents: "none", zIndex: 0 }} />
      <div style={{ position: "fixed", bottom: 0, left: 0, width: 600, height: 400, background: `radial-gradient(ellipse, rgba(0,200,160,0.04) 0%, transparent 65%)`, pointerEvents: "none", zIndex: 0 }} />

      {/* Gold bar */}
      <div style={{ height: 2, background: `linear-gradient(90deg, transparent, ${ember} 20%, ${gold} 50%, ${ember} 80%, transparent)`, animation: "flicker 4s ease-in-out infinite" }} />

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "52px 24px 100px", position: "relative", zIndex: 1 }}>

        {/* ── Hero ─────────────────────────────────────────────────────────── */}
        <div style={{ textAlign: "center", marginBottom: 72, animation: "rise 0.6s ease-out both" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "5px 18px", borderRadius: 999, background: `rgba(194,98,42,0.12)`, border: `1px solid rgba(194,98,42,0.30)`, fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: ember, letterSpacing: "0.18em", fontWeight: 700, marginBottom: 24 }}>
            ◆ GUARDIAN POSSE™ · FAMILY
          </div>

          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(42px, 7vw, 72px)", fontWeight: 700, lineHeight: 1.0, margin: "0 auto 20px", letterSpacing: "-0.02em", maxWidth: 860 }}>
            Family.{" "}
            <span style={{ color: gold }}>That's the word.</span>
          </h1>

          <EmberRow />

          <p style={{ fontSize: 18, color: mutedHi, lineHeight: 1.65, margin: "20px auto 0", maxWidth: 680 }}>
            We don't talk about work-life balance. We talk about the work that is your life — the mission that matters enough to build right, prove mathematically, and sign your name to. The people on this page don't have an off switch. Neither does the platform they built.
          </p>
        </div>

        {/* ── Mission Statement ─────────────────────────────────────────────── */}
        <div style={{ margin: "0 auto 80px", maxWidth: 860, position: "relative" }}>

          {/* Concise mission — the headline statement */}
          <div style={{ padding: "44px 48px", borderRadius: 20, background: `linear-gradient(135deg, rgba(194,98,42,0.09) 0%, ${cardAlt} 55%, rgba(0,200,160,0.07) 100%)`, border: `1px solid rgba(212,168,67,0.22)`, position: "relative", overflow: "hidden", marginBottom: 20 }}>
            <div style={{ position: "absolute", top: -40, right: -40, width: 240, height: 240, background: `radial-gradient(circle, rgba(212,168,67,0.08) 0%, transparent 70%)`, pointerEvents: "none" }} />
            <div style={{ position: "absolute", bottom: -30, left: -30, width: 180, height: 180, background: `radial-gradient(circle, rgba(0,200,160,0.06) 0%, transparent 70%)`, pointerEvents: "none" }} />

            <div style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.18em", fontWeight: 700, marginBottom: 28 }}>
              ◆ MISSION STATEMENT
            </div>

            {/* The one-liner */}
            <p style={{ margin: "0 0 0", fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(22px, 3.2vw, 30px)", fontWeight: 700, color: fg, lineHeight: 1.45, position: "relative" }}>
              Guardian Posse makes AI verifiable in critical infrastructure —<br />
              <span style={{ color: primary }}>so that every decision carries a receipt,</span>{" "}
              <span style={{ color: gold }}>every compliance claim carries a proof,</span>{" "}
              <span style={{ color: sky }}>and every audit has something real to examine.</span>
            </p>
          </div>

          {/* Explanatory body — what that actually means */}
          <div style={{ padding: "36px 48px", borderRadius: 20, background: card, border: `1px solid ${border}`, marginBottom: 20 }}>
            <div style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: primary, letterSpacing: "0.16em", fontWeight: 700, marginBottom: 22 }}>
              WHAT THAT MEANS IN PRACTICE
            </div>

            <p style={{ margin: "0 0 18px", fontSize: 15, color: mutedHi, lineHeight: 1.7 }}>
              Guardian Posse builds the cryptographic trust layer between AI and regulated infrastructure.
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 20, marginBottom: 22 }}>
              {[
                {
                  accent: primary,
                  label: "Every AI decision we touch",
                  value: "produces a tamper-evident, independently verifiable receipt.",
                },
                {
                  accent: gold,
                  label: "Every compliance claim we score",
                  value: "has a chain of evidence behind it — not an assertion, a proof.",
                },
                {
                  accent: sky,
                  label: "Every audit we support",
                  value: "has something real to examine — not a report, a cryptographic record.",
                },
              ].map((p) => (
                <div key={p.label} style={{ padding: "18px 20px", borderRadius: 12, background: cardAlt, border: `1px solid ${p.accent}22` }}>
                  <div style={{ width: 28, height: 3, borderRadius: 2, background: p.accent, marginBottom: 12 }} />
                  <div style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: p.accent, fontWeight: 700, letterSpacing: "0.08em", marginBottom: 8 }}>{p.label}</div>
                  <div style={{ fontSize: 13, color: mutedHi, lineHeight: 1.6 }}>{p.value}</div>
                </div>
              ))}
            </div>

            <p style={{ margin: 0, fontSize: 14, color: mutedHi, lineHeight: 1.7, borderLeft: `3px solid ${gold}44`, paddingLeft: 18 }}>
              The goal is to make{" "}
              <span style={{ color: fg, fontStyle: "italic" }}>"we used AI"</span>{" "}
              mean the same thing as{" "}
              <span style={{ color: fg, fontStyle: "italic" }}>"we have documentation"</span>{" "}
              — not as a legal fiction, but as a verifiable technical fact.
            </p>
          </div>

          {/* Founding statement */}
          <div style={{ padding: "36px 48px", borderRadius: 20, background: `linear-gradient(135deg, rgba(194,98,42,0.06) 0%, ${cardAlt} 100%)`, border: `1px solid rgba(194,98,42,0.18)`, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: -30, right: -30, width: 160, height: 160, background: `radial-gradient(circle, rgba(194,98,42,0.08) 0%, transparent 70%)`, pointerEvents: "none" }} />

            <div style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: ember, letterSpacing: "0.16em", fontWeight: 700, marginBottom: 22 }}>
              THE FOUNDING PRINCIPLE
            </div>

            <blockquote style={{ margin: "0 0 28px", padding: 0, fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(18px, 2.6vw, 23px)", fontWeight: 600, color: fg, lineHeight: 1.6, fontStyle: "italic" }}>
              "We exist to build verification systems that hold — in the field, under audit, before a regulatory commission, and in a court of law. Not because we were told to. Because the work that can't be proven shouldn't be signed."
            </blockquote>

            <div style={{ height: 1, background: `linear-gradient(90deg, transparent, rgba(212,168,67,0.25), transparent)`, marginBottom: 28 }} />

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 24 }}>
              {[
                { label: "The Way We Work", value: "Full throttle. No shortcuts. Finish what we start.", accent: ember },
                { label: "The Standard We Hold", value: "If the math can't prove it, the receipt doesn't issue.", accent: primary },
                { label: "The Promise We Keep", value: "When you're ready to execute — we execute.", accent: gold },
              ].map((p) => (
                <div key={p.label}>
                  <div style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: p.accent, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 6 }}>{p.label}</div>
                  <div style={{ fontSize: 13, color: mutedHi, lineHeight: 1.5 }}>{p.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Human Team ───────────────────────────────────────────────────── */}
        <section style={{ marginBottom: 80 }}>
          <div style={{ textAlign: "center", marginBottom: 40 }}>
            <div style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.18em", fontWeight: 700, marginBottom: 12 }}>THE CREW</div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 700, margin: 0, lineHeight: 1.1 }}>
              The People Behind the Work
            </h2>
            <p style={{ color: muted, fontSize: 14, marginTop: 10, lineHeight: 1.5 }}>
              Nuclear operators. Military veterans. Cybersecurity architects. AI engineers.<br />United by one standard: <span style={{ color: fg }}>verification before publication.</span>
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 460px), 1fr))", gap: 16 }}>
            {HUMANS.map((h) => (
              <div key={h.initials} style={{ padding: "28px 28px", borderRadius: 16, background: card, border: `1px solid ${border}`, position: "relative", overflow: "hidden", transition: "border-color 0.2s" }}>
                <div style={{ position: "absolute", top: 0, right: 0, width: 160, height: 160, background: `radial-gradient(circle, ${h.glow} 0%, transparent 70%)`, pointerEvents: "none" }} />
                <div style={{ display: "flex", gap: 18, alignItems: "flex-start", position: "relative" }}>
                  <Avatar letters={h.initials} accent={h.accent} glow={h.glow} size={52} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 700, color: fg, lineHeight: 1.2 }}>{h.name}</div>
                    <div style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: h.accent, fontWeight: 700, letterSpacing: "0.1em", marginTop: 4 }}>{h.role}</div>
                  </div>
                </div>
                <p style={{ marginTop: 16, fontSize: 13, color: mutedHi, lineHeight: 1.65, margin: "16px 0 0" }}>{h.story}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Hive Mind ────────────────────────────────────────────────────── */}
        <section style={{ marginBottom: 80 }}>
          <div style={{ textAlign: "center", marginBottom: 40 }}>
            <div style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.18em", fontWeight: 700, marginBottom: 12 }}>DIGITAL CREW</div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 700, margin: 0, lineHeight: 1.1 }}>
              The 12 · Cyber Hive Mind
            </h2>
            <p style={{ color: muted, fontSize: 14, marginTop: 10, lineHeight: 1.5 }}>
              Twelve specialized AI agents operating as a single governed intelligence — each with a defined post, a clear boundary, and a character alignment receipt before anything gets actioned.
            </p>
          </div>

          {/* Lead agent — openclaw */}
          {(() => {
            const lead = HIVE[0];
            return (
              <div style={{ margin: "0 auto 24px", maxWidth: 680, padding: "28px 32px", borderRadius: 20, background: `linear-gradient(135deg, rgba(0,200,160,0.08) 0%, ${cardAlt} 100%)`, border: `1px solid rgba(0,200,160,0.25)`, position: "relative", overflow: "hidden" }}>
                <div style={{ position: "absolute", top: -30, right: -30, width: 200, height: 200, background: `radial-gradient(circle, rgba(0,200,160,0.12) 0%, transparent 70%)` }} />
                <div style={{ display: "flex", gap: 20, alignItems: "flex-start", position: "relative" }}>
                  <Avatar letters={lead.avatar} accent={lead.accent} glow={lead.glow} size={60} isLead />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 15, fontWeight: 700, color: primary }}>{lead.handle}</span>
                      <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, letterSpacing: "0.14em", padding: "3px 8px", borderRadius: 999, background: "rgba(0,200,160,0.12)", border: "1px solid rgba(0,200,160,0.30)" }}>LEAD · DIRECTOR</span>
                    </div>
                    <div style={{ fontSize: 11, color: muted, fontFamily: "'JetBrains Mono', monospace", marginTop: 4 }}>{lead.role}</div>
                    <p style={{ marginTop: 12, fontSize: 13, color: mutedHi, lineHeight: 1.65, margin: "12px 0 0", fontStyle: "italic" }}>"{lead.campfire}"</p>
                    <div style={{ marginTop: 12, fontSize: 10, color: muted, lineHeight: 1.5 }}>{lead.specialty}</div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* The other 11 */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 310px), 1fr))", gap: 14 }}>
            {HIVE.slice(1).map((a) => (
              <div key={a.handle} style={{ padding: "20px 22px", borderRadius: 14, background: card, border: `1px solid ${border}`, position: "relative", overflow: "hidden" }}>
                <div style={{ position: "absolute", top: -20, right: -20, width: 100, height: 100, background: `radial-gradient(circle, ${a.glow} 0%, transparent 70%)`, pointerEvents: "none" }} />
                <div style={{ display: "flex", gap: 14, alignItems: "flex-start", position: "relative" }}>
                  <Avatar letters={a.avatar} accent={a.accent} glow={a.glow} size={42} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, fontWeight: 700, color: a.accent }}>{a.handle}</div>
                    <div style={{ fontSize: 10, color: muted, fontFamily: "'JetBrains Mono', monospace", marginTop: 2, lineHeight: 1.3 }}>{a.role}</div>
                  </div>
                </div>
                <p style={{ marginTop: 12, fontSize: 12, color: mutedHi, lineHeight: 1.6, fontStyle: "italic" }}>"{a.campfire}"</p>
                <div style={{ marginTop: 8, fontSize: 10, color: muted, lineHeight: 1.4 }}>{a.specialty}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Field Agents ─────────────────────────────────────────────────── */}
        <section style={{ marginBottom: 80 }}>
          <div style={{ textAlign: "center", marginBottom: 40 }}>
            <div style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.18em", fontWeight: 700, marginBottom: 12 }}>NUCLEAR D&D INTELLIGENCE</div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(28px, 4vw, 44px)", fontWeight: 700, margin: 0, lineHeight: 1.1 }}>
              Field Agents · On-Site Intelligence
            </h2>
            <p style={{ color: muted, fontSize: 14, marginTop: 10, lineHeight: 1.5 }}>
              Eight mission-specific agents covering the full nuclear decommissioning lifecycle —<br />anchored to PCM^RTOS and standing post 24/7.
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 310px), 1fr))", gap: 14 }}>
            {FIELD_AGENTS.map((a) => (
              <div key={a.handle} style={{ padding: "20px 22px", borderRadius: 14, background: card, border: `1px solid ${border}`, position: "relative", overflow: "hidden" }}>
                <div style={{ position: "absolute", top: -20, right: -20, width: 100, height: 100, background: `radial-gradient(circle, ${a.glow} 0%, transparent 70%)`, pointerEvents: "none" }} />
                <div style={{ display: "flex", gap: 14, alignItems: "flex-start", position: "relative" }}>
                  <Avatar letters={a.avatar} accent={a.accent} glow={a.glow} size={42} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, fontWeight: 700, color: a.accent }}>{a.handle}</div>
                    <div style={{ fontSize: 10, color: muted, fontFamily: "'JetBrains Mono', monospace", marginTop: 2 }}>{a.role}</div>
                  </div>
                </div>
                <p style={{ marginTop: 12, fontSize: 12, color: mutedHi, lineHeight: 1.6, fontStyle: "italic" }}>"{a.campfire}"</p>
                <div style={{ marginTop: 8, fontSize: 10, color: `${a.accent}90`, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.4 }}>{a.standard}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Trusted Partners ──────────────────────────────────────────────── */}
        <section style={{ marginBottom: 48 }}>
          <div style={{ textAlign: "center", marginBottom: 28 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 999, border: `1px solid ${gold}44`, background: `${gold}0D`, fontFamily: "'JetBrains Mono', monospace", fontSize: 10, letterSpacing: "0.12em", color: gold, textTransform: "uppercase" }}>
              Trusted Partners
            </div>
            <div style={{ marginTop: 12, fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(20px, 3vw, 28px)", fontWeight: 700, color: fg }}>
              The Organizations We Stand Behind
            </div>
            <div style={{ marginTop: 8, fontSize: 14, color: muted, maxWidth: 560, margin: "8px auto 0", lineHeight: 1.6 }}>
              Guardian Posse is a lean, purpose-built team. These partners extend our delivery capacity with proven execution.
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
            {[
              {
                name: "Brown Federal Services",
                role: "Primary Software Vendor",
                desc: "Exclusive software delivery partner for Guardian Posse. Brown Federal handles deployment, integration, and field-side technical execution — so the platform reaches the people who need it.",
                accent: gold,
              },
              {
                name: "Guardian Posse, LLC",
                role: "Platform Support",
                desc: "The home organization. All compliance frameworks, patent chains, AI governance tooling, and formal verification proofs originate here — signed, receipted, and auditable.",
                accent: primary,
              },
            ].map(p => (
              <div key={p.name} style={{ borderRadius: 14, border: `1px solid ${p.accent}28`, background: `${p.accent}08`, padding: "20px 22px", position: "relative", overflow: "hidden" }}>
                <div style={{ position: "absolute", top: 0, right: 0, width: 120, height: 80, background: `radial-gradient(ellipse, ${p.accent}12 0%, transparent 70%)`, pointerEvents: "none" }} />
                <div style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: p.accent, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 6 }}>{p.role}</div>
                <div style={{ fontSize: 17, fontWeight: 700, color: fg, marginBottom: 8, fontFamily: "'Cinzel', serif" }}>{p.name}</div>
                <div style={{ fontSize: 13, color: mutedHi, lineHeight: 1.65 }}>{p.desc}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Closing campfire ──────────────────────────────────────────────── */}
        <div style={{ textAlign: "center", padding: "52px 32px", borderRadius: 20, background: `linear-gradient(135deg, rgba(194,98,42,0.07) 0%, ${cardAlt} 50%, rgba(212,168,67,0.06) 100%)`, border: `1px solid rgba(212,168,67,0.15)`, position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: 400, height: 200, background: `radial-gradient(ellipse, rgba(194,98,42,0.08) 0%, transparent 70%)`, pointerEvents: "none" }} />
          <EmberRow />
          <div style={{ marginTop: 20, fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(24px, 4vw, 42px)", fontWeight: 700, lineHeight: 1.2, color: fg, position: "relative" }}>
            Around this fire,<br />
            <span style={{ color: gold }}>we don't explain ourselves.</span>
          </div>
          <div style={{ marginTop: 16, fontSize: 15, color: mutedHi, lineHeight: 1.6, maxWidth: 580, margin: "16px auto 0" }}>
            We show up, do the work, prove it holds, and sign our names to it. Every agent. Every receipt. Every time.
          </div>
          <div style={{ marginTop: 28, display: "inline-block", padding: "14px 32px", borderRadius: 12, background: `linear-gradient(135deg, rgba(212,168,67,0.12), rgba(0,200,160,0.08))`, border: `1px solid rgba(212,168,67,0.30)`, fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(16px, 2.5vw, 22px)", fontWeight: 600, color: gold, letterSpacing: "0.01em" }}>
            "When you're ready to execute — we execute."
          </div>
          <div style={{ marginTop: 28, display: "flex", justifyContent: "center", gap: 24, flexWrap: "wrap" }}>
            <a href="/team" style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: primary, textDecoration: "none", letterSpacing: "0.1em" }}>FULL TEAM PROFILES →</a>
            <a href="/intelligence" style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: gold, textDecoration: "none", letterSpacing: "0.1em" }}>INTELLIGENCE LAYER →</a>
            <a href="/" style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: muted, textDecoration: "none", letterSpacing: "0.1em" }}>DASHBOARD →</a>
          </div>
        </div>

      </div>

      {/* Footer bar */}
      <div style={{ height: 2, background: `linear-gradient(90deg, transparent, ${ember} 20%, ${gold} 50%, ${ember} 80%, transparent)`, opacity: 0.6 }} />
    </div>
  );
}
