import SiteMeta from "@/components/SiteMeta";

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
    role: "CEO & Founder · AI Director of Operations & AI Cyber Lead",
    tagline:
      "CEO and Founder of Guardian Posse, LLC — architect and builder of this platform. 13 years at Lockheed Martin RMS progressing from graphics programmer to software configuration management, with end-to-end command of software engineering, compliance, and server operations.",
    basis: "self-reported",
    personnelReliability: "DoD Nuclear Personnel Reliability Program (PRP)",
    highlights: [
      { metric: "CEO", detail: "Founder & CEO of Guardian Posse, LLC" },
      { metric: "16-yr", detail: "military veteran — video production & weapon systems video" },
      { metric: "13-yr", detail: "Lockheed Martin RMS — graphics programmer to software configuration management" },
    ],
    coreSkills: ["Software Configuration Management", "DOD Software Delivery", "Full-Stack Engineering", "AI / LLM Integration", "Linux Administration", "Python", "Docker / CI-CD"],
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
    role: "CIO & CISO, Guardian Posse, LLC",
    tagline:
      "Chief Information & Chief Information Security Officer — an 18-year management career combined with a 20-year military veteran track record across risk, accreditation, and secure operations.",
    location: "Vilonia, AR",
    clearance: "Active TS · TS/SCI capable",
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
      { abbr: "CISSP", name: "CISSP (pursuing)" },
      { abbr: "Sec+", name: "CompTIA Security+" },
    ],
    accentColor: sky,
  },
  {
    id: "randy-moore",
    name: "Randy Moore",
    initials: "RM",
    role: "Chief Nuclear Safety Officer · Radiation Protection",
    tagline:
      "Nuclear safety and radiation protection specialist — extensive hands-on experience in decommissioning, MARSSIM survey execution, ALARA programs, and NRC regulatory compliance across commercial and DOE nuclear facilities.",
    basis: "self-reported",
    highlights: [
      { metric: "RP", detail: "Radiation Protection specialist across commercial & DOE nuclear sites" },
      { metric: "D&D", detail: "Deactivation & Demolition survey execution and FSS oversight" },
      { metric: "ALARA", detail: "ALARA program implementation and dose compliance" },
    ],
    coreSkills: ["MARSSIM Survey Design", "ALARA Programs", "Radiation Protection", "Nuclear D&D", "FSS Reporting", "NRC Regulatory Compliance", "Dose Assessment"],
    certifications: [],
    accentColor: gold,
  },
  {
    id: "shannon-boyce",
    name: "Shannon Boyce",
    initials: "SB",
    role: "Chief Legal & Compliance Officer",
    tagline:
      "Legal and regulatory compliance lead — nuclear licensing, NRC regulatory affairs, decommissioning license termination, and environmental compliance across large-scale nuclear programs.",
    basis: "self-reported",
    highlights: [
      { metric: "NRC", detail: "Nuclear regulatory licensing and compliance oversight" },
      { metric: "D&D", detail: "License termination and decommissioning regulatory affairs" },
      { metric: "Legal", detail: "Chief Legal Officer, Guardian Posse, LLC" },
    ],
    coreSkills: ["NRC Licensing", "Regulatory Compliance", "License Termination", "Environmental Compliance", "Nuclear Law", "Decommissioning Regulatory Affairs"],
    certifications: [],
    accentColor: violet,
  },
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
            ◆ THE TEAM · GUARDIAN POSSE, LLC
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(36px, 6vw, 60px)", fontWeight: 700, lineHeight: 1.05, margin: "0 auto 14px", letterSpacing: "-0.015em", maxWidth: 820 }}>
            Built by the people who<br />
            <span style={{ color: primary }}>live in the problem.</span>
          </h1>
          <p style={{ fontSize: 16, color: mutedHi, lineHeight: 1.55, margin: "0 auto", maxWidth: 660 }}>
            Nuclear decommissioning operators, military veterans, cybersecurity architects, and AI engineers — united by one standard: <span style={{ color: fg }}>verification before publication.</span>
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 520px), 1fr))", gap: 20 }}>
          {TEAM.map((m) => (
            <div key={m.id} style={{ background: card, border: `1px solid ${border}`, borderTop: `2px solid ${m.accentColor}`, borderRadius: 16, padding: "28px 28px 24px" }}>

              <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 18 }}>
                <div style={{ width: 52, height: 52, borderRadius: 12, background: `${m.accentColor}18`, border: `1px solid ${m.accentColor}40`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Cormorant Garamond', serif", color: m.accentColor, fontWeight: 700, fontSize: 20, shrink: 0 } as React.CSSProperties}>{m.initials}</div>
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

      </div>
    </div>
  );
}
