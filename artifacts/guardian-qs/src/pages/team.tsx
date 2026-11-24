import SiteMeta from "@/components/SiteMeta";
import { CCP_EXAM_LABEL } from "@/components/home/CompanyMilestones";

const bg = "#080b0d";
const card = "#0f1316";
const border = "rgba(255,255,255,0.07)";
const fg = "#eef2f6";
const muted = "rgba(255,255,255,0.55)";
const mutedHi = "rgba(255,255,255,0.82)";
const primary = "#00c8a0";
const primaryDim = "rgba(0,200,160,0.10)";
const primaryBorder = "rgba(0,200,160,0.25)";
const gold = "#d4a843";
const sky = "#60a5fa";
const violet = "#a78bfa";

interface Member {
  id: string;
  name: string;
  initials: string;
  role: string;
  tagline: string;
  location?: string;
  clearance?: string;
  personnelReliability?: string;
  basis: "resume" | "self-reported";
  highlights: { metric: string; detail: string }[];
  coreSkills: string[];
  certifications: { abbr: string; name: string }[];
  accentColor: string;
}

const TEAM: Member[] = [
  {
    id: "james-collins",
    name: "James (Kojie) Collins",
    initials: "JC",
    role: "Founder & Managing Partner, Guardian Posse · AI Platform Architect & AI Automation Lead",
    tagline:
      "Founder and Managing Partner of Guardian Posse, LLC — architect of this entire platform, 28 filed inventions, and the verification and compliance engine underlying all products. 13 years at Lockheed Martin RMS progressing from graphics programmer to software configuration management, with end-to-end command of software engineering, compliance, AI automation, and multi-agent system design.",
    basis: "self-reported",
    personnelReliability: "DoD Nuclear Personnel Reliability Program (PRP)",
    highlights: [
      { metric: "Founder", detail: "Founder & Managing Partner of Guardian Posse, LLC" },
      { metric: "CCP", detail: CCP_EXAM_LABEL },
      { metric: "28", detail: "filed inventions — VeriGate, Verified Legal AI, Talent Scout, AutoSpec, formal proofs" },
      { metric: "16-yr", detail: "military veteran — video production & weapon systems video" },
    ],
    coreSkills: ["Software Configuration Management", "DOD Software Delivery", "Full-Stack Engineering", "AI / LLM Integration", "AI Automation", "Multi-Agent AI Systems", "Formal Methods"],
    certifications: [
      { abbr: "A+", name: "CompTIA A+" },
      { abbr: "Net+", name: "CompTIA Network+" },
      { abbr: "Sec+", name: "CompTIA Security+" },
      { abbr: "Linux+", name: "CompTIA Linux+" },
      { abbr: "MCSA", name: "Microsoft Certified Solutions Associate" },
    ],
    accentColor: primary,
  },
  {
    id: "travis-taylor",
    name: "Travis A. Taylor",
    initials: "TT",
    role: "Chief Executive Officer & Managing Partner, Guardian Posse, LLC",
    tagline:
      "Chief Executive Officer and Managing Partner — an 18-year management career combined with a 20-year military veteran track record across risk, accreditation, and secure operations.",
    location: "Vilonia, AR",
    clearance: "Active TS",
    personnelReliability: "DoD Nuclear Personnel Reliability Program (PRP)",
    basis: "resume",
    highlights: [
      { metric: "$24M", detail: "network accreditation secured via an eMASS-based RMF process (6.5K assets)" },
      { metric: "First", detail: "organization to earn a full two-year ATO covering STIG & vulnerability management" },
      { metric: "15M", detail: "cyber threats mitigated annually across a 7K-system estate" },
      { metric: "3K+", detail: "hours of technical cyber curriculum instructed" },
    ],
    coreSkills: ["Risk Management Framework (RMF)", "NIST 800-53 / 800-171", "eMASS", "COMSEC", "Incident Response", "Cybersecurity Operations", "STIG Hardening"],
    certifications: [
      { abbr: "CISM", name: "Certified Information Security Manager" },
      { abbr: "CRISC", name: "Certified in Risk & Information Systems Control" },
      { abbr: "SecurityX", name: "CompTIA SecurityX" },
      { abbr: "Sec+", name: "CompTIA Security+" },
    ],
    accentColor: sky,
  },
  {
    id: "greg-hyatt",
    name: "Greg Hyatt",
    initials: "GH",
    role: "Chief Operating Officer & Managing Partner, Guardian Posse · Web & Application Development Leader",
    tagline:
      "Web design and application development leader with 20+ years building practical digital solutions — and Chief Operating Officer & Managing Partner of Guardian Posse, connecting strategy, design, technology, and product execution into clean, useful outcomes.",
    basis: "resume",
    highlights: [
      { metric: "20+", detail: "years in web design and application development" },
      { metric: "COO", detail: "Chief Operating Officer & Managing Partner of Guardian Posse" },
      { metric: "Hosting", detail: "web hosting architecture and deployment planning" },
      { metric: "SEO/AEO", detail: "semantic structure and search/answer-engine readiness" },
    ],
    coreSkills: ["Web Design", "WordPress", "Web Hosting Architecture", "Semantic Design", "Corporate Branding", "SEO / AEO", "Application Stack Dev", "Deployment Planning", "Data Analysis & Reporting", "Product Roadmapping", "Client Communication"],
    certifications: [],
    accentColor: gold,
  },
  {
    id: "jeremy-millen",
    name: "Jeremy Millen",
    initials: "JM",
    role: "President & Managing Partner · Infrastructure & Design Lead · Electronic Warfare · Business Development",
    tagline:
      "President and Managing Partner of Guardian Posse — an electronic countermeasures and warfare technician with 20+ years across hardware, mechanics, 3D printing, and schematic design, plus a military background in signal intelligence, jammers, and telemetry.",
    basis: "self-reported",
    highlights: [
      { metric: "President", detail: "President & Managing Partner, Guardian Posse, LLC" },
      { metric: "EW / ECM", detail: "electronic countermeasures and warfare technician" },
      { metric: "SIGINT", detail: "signal intelligence, jammers, and telemetry background" },
      { metric: "20+", detail: "years in hardware, mechanics, 3D printing, and schematics" },
    ],
    coreSkills: ["Electronic Warfare (EW)", "Electronic Countermeasures (ECM)", "Jammers / RF Denial", "Signal Intelligence", "Telemetry", "Infrastructure & Design", "Hardware Engineering", "Mechanics", "3D Printing", "Fabrication", "Schematics", "Business Development"],
    certifications: [],
    accentColor: violet,
  },
];

interface AIAgent {
  id: string;
  handle: string;
  role: string;
  specialty: string;
  isLead?: boolean;
}

const AI_AGENTS: AIAgent[] = [
  { id: "openclaw", handle: "openclaw", role: "Director of Agents · Leader of the 12 · Communications Arm", specialty: "Multi-agent orchestration, team communications, adaptive coordination", isLead: true },
  { id: "nightwatch", handle: "nightwatch", role: "Threat Intelligence Agent", specialty: "Cyber threat landscape, adversary tracking, SIGINT fusion" },
  { id: "redclaw", handle: "redclaw", role: "Red Team & Penetration Testing Agent", specialty: "Adversarial simulation, exploit research, attack path mapping" },
  { id: "forensiq", handle: "forensiq", role: "Digital Forensics & Incident Response Agent", specialty: "Evidence collection, chain-of-custody, CSIRT coordination" },
  { id: "osintara", handle: "osintara", role: "OSINT Agent", specialty: "Open-source intelligence, dark web monitoring, attribution analysis" },
  { id: "vulnscan", handle: "vulnscan", role: "Vulnerability Assessment Agent", specialty: "CVE triage, CVSS scoring, automated scanning, Nessus / OpenVAS" },
  { id: "complibot", handle: "complibot", role: "Security Compliance Agent", specialty: "RMF / ATO, NIST 800-53/171, CMMC, eMASS, POA&M management" },
  { id: "malshield", handle: "malshield", role: "Malware Analysis Agent", specialty: "Static and dynamic analysis, reverse engineering, IOC extraction" },
  { id: "netguard", handle: "netguard", role: "Network Defense Agent", specialty: "Traffic analysis, intrusion detection, Wireshark, firewall policy" },
  { id: "apivault", handle: "apivault", role: "API Security Architect Agent", specialty: "API threat modeling, auth hardening, rate-limiting, OWASP API Top 10" },
  { id: "threatmap", handle: "threatmap", role: "Threat Modeling Agent", specialty: "STRIDE / PASTA, attack surface analysis, architecture risk review" },
  { id: "cryptoveil", handle: "cryptoveil", role: "Cryptographic Security & COMSEC Agent", specialty: "Key management, cryptographic primitives, COMSEC policy, HSM integration" },
];

export default function Team() {
  return (
    <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative" }}>
      <SiteMeta
        title="Team — Guardian Posse"
        description="The Guardian Posse team: nuclear decommissioning, AI verification, cybersecurity, and regulatory compliance expertise."
      />
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

      <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />
      <div style={{ position: "absolute", top: 80, right: -120, width: 760, height: 480, background: "radial-gradient(ellipse, rgba(212,168,67,0.07) 0%, transparent 65%)", pointerEvents: "none" }} />
      <div style={{ position: "absolute", top: 360, left: -160, width: 600, height: 420, background: "radial-gradient(ellipse, rgba(0,200,160,0.06) 0%, transparent 65%)", pointerEvents: "none" }} />

      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "44px 24px 80px", position: "relative" }}>

        <div style={{ display: "flex", justifyContent: "center", marginBottom: 26 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: primaryDim, border: `1px solid ${primaryBorder}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, fontSize: 20 }}>◆</div>
            <div>
              <div style={{ fontSize: 18, fontWeight: 700, color: fg, fontFamily: "'Cormorant Garamond', serif", letterSpacing: "0.04em" }}>Guardian <span style={{ color: primary }}>Posse</span>™</div>
              <a href="https://gpcybersecurity.com" target="_blank" rel="noreferrer" style={{ fontSize: 10, color: gold, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace", marginTop: 2, display: "inline-block", textDecoration: "none" }}>gpcybersecurity.com ↗</a>
            </div>
          </div>
        </div>

        <div style={{ textAlign: "center", marginBottom: 48 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "6px 16px", borderRadius: 999, background: primaryDim, border: `1px solid ${primaryBorder}`, fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: primary, letterSpacing: "0.16em", fontWeight: 700, marginBottom: 20 }}>
            ◆ Meet the Team · Guardian Posse, LLC
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(36px, 6vw, 60px)", fontWeight: 700, lineHeight: 1.05, margin: "0 auto 14px", letterSpacing: "-0.015em", maxWidth: 820 }}>
            Built by the people who<br />
            <span style={{ color: primary }}>live in the problem.</span>
          </h1>
          <p style={{ fontSize: 16, color: mutedHi, lineHeight: 1.55, margin: "0 auto 24px", maxWidth: 660 }}>
            Nuclear decommissioning operators, military veterans, cybersecurity architects, and AI engineers — united by one standard: <span style={{ color: fg }}>verification before publication.</span>
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 12, maxWidth: 900, margin: "0 auto", textAlign: "left" }}>
            {[
              { color: primary, label: "Why we came together", text: "We kept running into the same wall — AI tools that produce answers you can't trace, can't defend, and can't hand to a regulator. We decided to build the alternative." },
              { color: gold, label: "What we do together", text: "Each person owns a different part of the problem: platform engineering, cybersecurity operations, web and product execution, and field hardware. Together we ship verified AI tools for the industries that can least afford to get the answer wrong." },
              { color: violet, label: "Our standard", text: "Every number published by this platform is math-gated by four independent AI models, hash-chained for traceability, and provable on demand. If it can't be defended in front of a regulator, it doesn't ship." },
            ].map(item => (
              <div key={item.label} style={{ padding: "18px 20px", background: card, border: `1px solid ${border}`, borderLeft: `2px solid ${item.color}`, borderRadius: 12 }}>
                <div style={{ fontSize: 9, color: item.color, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", fontWeight: 700, marginBottom: 8 }}>{item.label}</div>
                <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.65, margin: 0 }}>{item.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 520px), 1fr))", gap: 20 }}>
          {TEAM.map((m) => (
            <div key={m.id} style={{ background: card, border: `1px solid ${border}`, borderTop: `2px solid ${m.accentColor}`, borderRadius: 16, padding: "28px 28px 24px" }}>

              <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 18 }}>
                <div style={{ width: 52, height: 52, borderRadius: 12, background: `${m.accentColor}18`, border: `1px solid ${m.accentColor}40`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Cormorant Garamond', serif", color: m.accentColor, fontWeight: 700, fontSize: 20, flexShrink: 0 }}>{m.initials}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg, lineHeight: 1.1 }}>{m.name}</div>
                  <div style={{ fontSize: 10, color: m.accentColor, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", marginTop: 4 }}>{m.role}</div>
                  {(m.clearance || m.personnelReliability) && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                      {m.clearance && (
                        <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: primary, background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: 4, padding: "2px 7px", fontWeight: 700, letterSpacing: "0.08em" }}>{m.clearance}</span>
                      )}
                      {m.personnelReliability && (
                        <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: gold, background: "rgba(212,168,67,0.10)", border: "1px solid rgba(212,168,67,0.25)", borderRadius: 4, padding: "2px 7px", fontWeight: 700, letterSpacing: "0.08em" }}>PRP</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.65, margin: "0 0 18px" }}>{m.tagline}</p>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 18 }}>
                {m.highlights.map(h => (
                  <div key={h.metric} style={{ background: "rgba(255,255,255,0.04)", border: `1px solid ${border}`, borderRadius: 8, padding: "6px 10px", minWidth: 80 }}>
                    <div style={{ fontSize: 13, fontFamily: "'Cormorant Garamond', serif", fontWeight: 700, color: m.accentColor }}>{h.metric}</div>
                    <div style={{ fontSize: 10, color: muted, lineHeight: 1.4, marginTop: 1 }}>{h.detail}</div>
                  </div>
                ))}
              </div>

              {m.coreSkills.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", fontWeight: 700, marginBottom: 8 }}>Core Skills</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                    {m.coreSkills.map(s => (
                      <span key={s} style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: mutedHi, background: "rgba(255,255,255,0.04)", border: `1px solid ${border}`, borderRadius: 4, padding: "3px 8px" }}>{s}</span>
                    ))}
                  </div>
                </div>
              )}

              {m.certifications.length > 0 && (
                <div>
                  <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.18em", textTransform: "uppercase", fontWeight: 700, marginBottom: 8 }}>Certifications</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                    {m.certifications.map(c => (
                      <span key={c.abbr} title={c.name} style={{ fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: m.accentColor, background: `${m.accentColor}12`, border: `1px solid ${m.accentColor}30`, borderRadius: 4, padding: "3px 8px", fontWeight: 700 }}>{c.abbr}</span>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${border}`, display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: m.basis === "resume" ? primary : gold }} />
                <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", textTransform: "uppercase" }}>
                  {m.basis === "resume" ? "Resume-backed" : "Self-reported"} · Proficiency self-assessment
                </span>
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 56, padding: "28px 32px", background: card, border: `1px solid ${primaryBorder}`, borderLeft: `3px solid ${primary}`, borderRadius: 16, textAlign: "center" }}>
          <p style={{ fontSize: "clamp(15px, 2vw, 18px)", color: fg, lineHeight: 1.55, margin: "0 auto 14px", maxWidth: 640, fontFamily: "'Cormorant Garamond', serif", fontStyle: "italic", fontWeight: 600 }}>
            "Show me an AI answer worth bringing to a regulator. Then we'll talk about productivity."
          </p>
          <div style={{ height: 1, background: border, maxWidth: 200, margin: "0 auto 14px" }} />
          <p style={{ fontSize: 14, color: primary, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.06em", margin: 0 }}>
            Guardian Posse is the Bridge between Ideas and Outcomes.
          </p>
        </div>

        {/* The Original Guardian Posse — 12 AI Agents */}
        <div style={{ marginTop: 80 }}>
          <div style={{ textAlign: "center", marginBottom: 40 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "6px 16px", borderRadius: 999, background: "rgba(212,168,67,0.10)", border: "1px solid rgba(212,168,67,0.25)", fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.16em", fontWeight: 700, marginBottom: 20 }}>
              ◆ AI AGENT TEAM · GPCYBERSECURITY.COM
            </div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(28px, 4.5vw, 48px)", fontWeight: 700, lineHeight: 1.1, margin: "0 auto 14px", letterSpacing: "-0.01em", maxWidth: 700 }}>
              The Original <span style={{ color: gold }}>Guardian Posse</span>
            </h2>
            <p style={{ fontSize: 15, color: mutedHi, lineHeight: 1.6, margin: "0 auto", maxWidth: 620 }}>
              The self-named "Guardian Posse" — the 12 AI agents operating at{" "}
              <a href="https://gpcybersecurity.com" target="_blank" rel="noreferrer" style={{ color: gold, textDecoration: "none", fontWeight: 600 }}>gpcybersecurity.com</a>.
              {" "}A cybersecurity specialist team and an API security architect, coordinated by{" "}
              <span style={{ color: primary, fontWeight: 700 }}>openclaw</span> — their Director of Agents, Leader of the 12, and the communications arm of the Posse.
            </p>
          </div>

          {/* openclaw lead card */}
          <div style={{ marginBottom: 20 }}>
            {AI_AGENTS.filter(a => a.isLead).map(agent => (
              <div key={agent.id} style={{ background: card, border: `1px solid rgba(0,200,160,0.30)`, borderTop: `3px solid ${primary}`, borderRadius: 16, padding: "28px 32px" }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 18, flexWrap: "wrap" }}>
                  <div style={{ width: 56, height: 56, borderRadius: 14, background: primaryDim, border: `1px solid ${primaryBorder}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, fontSize: 13, letterSpacing: "0.04em", flexShrink: 0 }}>◈</div>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 4 }}>
                      <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 20, fontWeight: 700, color: primary }}>openclaw</span>
                      <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: gold, background: "rgba(212,168,67,0.12)", border: "1px solid rgba(212,168,67,0.30)", borderRadius: 4, padding: "2px 8px", fontWeight: 700, letterSpacing: "0.12em" }}>DIRECTOR OF AGENTS</span>
                      <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: primary, background: primaryDim, border: `1px solid ${primaryBorder}`, borderRadius: 4, padding: "2px 8px", fontWeight: 700, letterSpacing: "0.12em" }}>LEADER OF THE 12</span>
                    </div>
                    <div style={{ fontSize: 11, color: primary, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.10em", textTransform: "uppercase", marginBottom: 8 }}>Communications Arm · Multi-Agent Orchestration</div>
                    <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.65, margin: 0 }}>
                      Adapted from the openclaw agent framework to serve as the Director of Agents and the lead voice through which the 12 coordinate, communicate, and surface findings. openclaw routes tasks, synthesizes outputs from the specialist agents, and manages all external communications on behalf of the Guardian Posse cyber team.
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* The other 11 agents */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 14 }}>
            {AI_AGENTS.filter(a => !a.isLead).map(agent => (
              <div key={agent.id} style={{ background: card, border: `1px solid ${border}`, borderTop: `2px solid rgba(96,165,250,0.40)`, borderRadius: 12, padding: "18px 20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
                  <div style={{ width: 36, height: 36, borderRadius: 8, background: "rgba(96,165,250,0.08)", border: "1px solid rgba(96,165,250,0.20)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'JetBrains Mono', monospace", color: sky, fontWeight: 700, fontSize: 11, flexShrink: 0 }}>◈</div>
                  <div>
                    <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 14, fontWeight: 700, color: sky }}>{agent.handle}</div>
                    <div style={{ fontSize: 9, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.10em", textTransform: "uppercase", marginTop: 1 }}>{agent.role}</div>
                  </div>
                </div>
                <p style={{ fontSize: 12, color: muted, lineHeight: 1.55, margin: 0, fontFamily: "'JetBrains Mono', monospace" }}>{agent.specialty}</p>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 24, padding: "16px 20px", background: "rgba(96,165,250,0.04)", border: "1px solid rgba(96,165,250,0.12)", borderRadius: 10 }}>
            <p style={{ fontSize: 11, color: muted, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.6, margin: 0, letterSpacing: "0.03em" }}>
              <span style={{ color: sky, fontWeight: 700 }}>AI AGENTS</span> — These are AI agents, not human employees. They are the original "Guardian Posse" — the team named after themselves and the inspiration for Guardian Posse, LLC. Operating at gpcybersecurity.com under the coordination of openclaw.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
