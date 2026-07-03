import SiteMeta from "@/components/SiteMeta";

const bg = "#080b0d";
const card = "#0f1316";
const cardDeep = "#0a0d10";
const border = "rgba(255,255,255,0.07)";
const fg = "#eef2f6";
const muted = "rgba(255,255,255,0.55)";
const mutedHi = "rgba(255,255,255,0.82)";
const primary = "#00c8a0";
const primaryDim = "rgba(0,200,160,0.10)";
const primaryBorder = "rgba(0,200,160,0.25)";
const gold = "#d4a843";
const goldDim = "rgba(212,168,67,0.10)";
const violet = "#a78bfa";
const sky = "#60a5fa";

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
      'CEO and Founder of Guardian Posse, LLC — architect and builder of this platform. 13 years at Lockheed Martin RMS progressing from graphics programmer to software configuration management, with end-to-end command of software engineering, compliance, and server operations.',
    basis: "self-reported",
    personnelReliability: "DoD Nuclear Personnel Reliability Program (PRP)",
    highlights: [
      { metric: "CEO", detail: "Founder & CEO of Guardian Posse, LLC" },
      { metric: "16-yr", detail: "military veteran — video production & weapon systems video" },
      { metric: "13-yr", detail: "Lockheed Martin RMS — ActionScript to software configuration management" },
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
    id: "randy-moore",
    name: "Randy Moore",
    initials: "RM",
    role: "Chief Financial Officer · Bookkeeping",
    tagline:
      "Founder & CEO of VirtuoCFO — 25+ years in trucking and logistics finance, bringing fractional-CFO, controller, payroll, and IFTA-compliance depth. Local bookkeeping lead for the team.",
    location: "Dardanelle, AR",
    basis: "self-reported",
    highlights: [
      { metric: "25+", detail: "years in trucking & logistics finance" },
      { metric: "CFO", detail: "Founder & CEO of VirtuoCFO (est. 2021)" },
      { metric: "B.B.A.", detail: "Accounting — University of Central Arkansas" },
    ],
    coreSkills: ["CFO Services", "Bookkeeping", "Payroll", "Financial Accounting", "Cash-Flow Forecasting", "IFTA Compliance", "QuickBooks"],
    certifications: [],
    accentColor: gold,
  },
  {
    id: "christopher-stephens",
    name: "Christopher Stephens",
    initials: "CS",
    role: "CTO & President · Offline LLM Training & Integration Specialist",
    tagline:
      "Senior IT Analyst with the U.S. Department of Veterans Affairs and a former VistA System Administrator — 17+ years securing healthcare systems and patient data. Co-Owner/CTO of Guardian Posse, leading software development with a focus on local, offline LLM integration. U.S. Air Force veteran.",
    location: "Beebe, AR",
    clearance: "Public Trust",
    basis: "resume",
    highlights: [
      { metric: "17+", detail: "years in VA healthcare IT (Office of Information & Technology)" },
      { metric: "30 sites", detail: "Senior IT Analyst supporting VISN 12, 15, 16, 17, and 23" },
      { metric: "USAF", detail: "Air Force veteran — C-130 Crew Chief" },
    ],
    coreSkills: ["VistA System Administration", "Healthcare IT Security", "Systems Administration", "Network Infrastructure", "ITIL v3", "Local LLM Integration"],
    certifications: [
      { abbr: "ITIL v3", name: "ITIL v3 Foundations + Intermediate" },
    ],
    accentColor: sky,
  },
  {
    id: "travis-taylor",
    name: "Travis A. Taylor",
    initials: "TT",
    role: "CIO & CISO · Guardian Posse, LLC",
    tagline:
      "Chief Information & Chief Information Security Officer — cybersecurity and IT leader pairing an 18-year management career with a 20-year military veteran track record across risk, accreditation, and secure operations.",
    location: "Vilonia, AR",
    clearance: "Active TS · TS/SCI capable",
    personnelReliability: "DoD Nuclear Personnel Reliability Program (PRP)",
    basis: "resume",
    highlights: [
      { metric: "$24M", detail: "network accreditation via eMASS-based RMF (6.5K assets)" },
      { metric: "First", detail: "org to earn a full two-year ATO covering STIG & vulnerability management" },
      { metric: "15M", detail: "cyber threats mitigated annually across a 7K-system estate" },
    ],
    coreSkills: ["Risk Management Framework (RMF)", "NIST 800-53 / 800-171", "COMSEC Account Management", "Incident Response", "eMASS", "ATO Management", "SCIF Management"],
    certifications: [],
    accentColor: violet,
  },
  {
    id: "john-weathersby",
    name: "John M. Weathersby",
    initials: "JW",
    role: "Principal & Partner, Ark-Tos · Federal Strategy & Capture Management",
    tagline:
      "Federal strategy, capture-management, and technology-transfer executive — 25+ years across national defense, disaster recovery, and public-sector innovation. Current FEMA Federal Disaster Recovery Officer. Founder of two federally focused nonprofits.",
    location: "Hattiesburg, MS",
    basis: "resume",
    highlights: [
      { metric: "$20M+", detail: "in targeted federal research grants & commercial contracts secured" },
      { metric: "FEMA FDRO", detail: "senior federal official for long-term disaster-recovery operations" },
      { metric: "Top 50", detail: "Federal Government Influencer — Government Computer News" },
    ],
    coreSkills: ["Federal Capture Management", "Strategic Planning", "Business Development", "Technology Transfer", "Association Leadership", "Disaster Recovery", "Public Affairs"],
    certifications: [],
    accentColor: gold,
  },
  {
    id: "chris-grauel",
    name: "Chris Grauel",
    initials: "CG",
    role: "Founder & CEO, Ark-Tos · Defense Technology Architect & AI/Cyber Lead",
    tagline:
      "Veteran-owned founder and technical architect spanning AI workflow automation, offensive security and forensics, and tactical defense systems — a court-qualified cybersecurity expert and sole inventor on a filed USPTO patent.",
    basis: "resume",
    highlights: [
      { metric: "TRL 7", detail: "tactical mesh communications prototype — mesh radios, ATAK, and drone reconnaissance" },
      { metric: "Patent", detail: "sole inventor on a filed USPTO provisional patent (advanced plasma energy device)" },
      { metric: "Court-qualified", detail: "cybersecurity expert — qualification materials accepted by legal counsel" },
    ],
    coreSkills: ["AI Workflow Automation", "Multi-Model LLM", "Penetration Testing", "Red Team", "Incident Response", "Tactical Mesh Comms", "VOSB / GovCon"],
    certifications: [],
    accentColor: primary,
  },
  {
    id: "jeremy-millen",
    name: "Jeremy Millen",
    initials: "JM",
    role: "Infrastructure & Design Lead · Electronic Warfare · Business Development",
    tagline:
      "Electronic countermeasures and warfare technician with 20+ years across hardware, mechanics, 3D printing, and schematic design — military background in signal intelligence, jammers, and telemetry. Drives business development and customer relations.",
    basis: "self-reported",
    highlights: [
      { metric: "EW / ECM", detail: "electronic countermeasures and warfare technician" },
      { metric: "SIGINT", detail: "signal intelligence, jammers, and telemetry background" },
      { metric: "20+", detail: "years in hardware, mechanics, 3D printing, and schematics" },
    ],
    coreSkills: ["Electronic Warfare (EW)", "ECM", "Signal Intelligence", "3D Printing", "Schematic Design", "Hardware Engineering", "Business Development"],
    certifications: [],
    accentColor: sky,
  },
  {
    id: "greg-hyatt",
    name: "Greg Hyatt",
    initials: "GH",
    role: "COO · Web & Application Development Leader",
    tagline:
      "Web design and application development professional with 20+ years building practical digital solutions — hosting architecture, semantic design, corporate branding, and mid-level application-stack development. Chief Operating Officer of Guardian Posse.",
    location: "Pottsville, AR",
    basis: "resume",
    highlights: [
      { metric: "20+", detail: "years in web design and application development" },
      { metric: "COO", detail: "Chief Operating Officer of Guardian Posse" },
      { metric: "SEO/AEO", detail: "semantic structure and search/answer-engine readiness" },
    ],
    coreSkills: ["Web Design", "WordPress", "Web Hosting Architecture", "Semantic Design", "Corporate Branding", "SEO / AEO", "Deployment Planning"],
    certifications: [],
    accentColor: gold,
  },
];

function initialsColor(accentColor: string) {
  if (accentColor === primary) return { bg: primaryDim, border: primaryBorder, color: primary };
  if (accentColor === gold) return { bg: goldDim, border: "rgba(212,168,67,0.25)", color: gold };
  if (accentColor === violet) return { bg: "rgba(167,139,250,0.10)", border: "rgba(167,139,250,0.25)", color: violet };
  return { bg: "rgba(96,165,250,0.10)", border: "rgba(96,165,250,0.25)", color: sky };
}

export default function Team() {
  return (
    <>
      <SiteMeta
        title="Guardian Posse Team — The People Behind the Platform"
        description="Meet the Guardian Posse team: eight professionals spanning cybersecurity, nuclear operations, federal strategy, defense technology, software engineering, and finance."
        keywords="Guardian Posse team, Kojie Collins, Travis Taylor, Chris Grauel, Jeremy Millen, Greg Hyatt, nuclear decommissioning team, AI cyber team"
        path="/team"
      />
      <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: fg }}>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

        <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />

        {/* Ambient glows */}
        <div style={{ position: "fixed", top: 80, right: -120, width: 700, height: 440, background: "radial-gradient(ellipse, rgba(212,168,67,0.05) 0%, transparent 65%)", pointerEvents: "none" }} />
        <div style={{ position: "fixed", bottom: 80, left: -100, width: 580, height: 380, background: "radial-gradient(ellipse, rgba(0,200,160,0.05) 0%, transparent 65%)", pointerEvents: "none" }} />

        <div style={{ maxWidth: 1180, margin: "0 auto", padding: "44px 24px 72px", position: "relative" }}>

          {/* Header */}
          <div style={{ textAlign: "center", marginBottom: 48 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "6px 16px", borderRadius: 999, background: primaryDim, border: `1px solid ${primaryBorder}`, fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: primary, letterSpacing: "0.18em", fontWeight: 700, marginBottom: 22 }}>
              ◆ GUARDIAN POSSE, LLC · RUSSELLVILLE, AR
            </div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(38px, 6vw, 62px)", fontWeight: 700, lineHeight: 1.0, margin: "0 0 16px", letterSpacing: "-0.01em" }}>
              The Team
            </h1>
            <p style={{ fontSize: 16, color: mutedHi, lineHeight: 1.6, maxWidth: 620, margin: "0 auto" }}>
              Eight practitioners spanning cybersecurity, nuclear operations, federal strategy, defense technology, software engineering, and finance — building the platform that professionals stake their work on.
            </p>
          </div>

          {/* Roster grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 520px), 1fr))", gap: 18, marginBottom: 40 }}>
            {TEAM.map(member => {
              const ic = initialsColor(member.accentColor);
              return (
                <div
                  key={member.id}
                  style={{
                    background: card,
                    border: `1px solid ${border}`,
                    borderTop: `2px solid ${member.accentColor}`,
                    borderRadius: 14,
                    padding: "24px 24px 20px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 0,
                  }}
                >
                  {/* Top row: avatar + name block + basis badge */}
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 14 }}>
                    <div style={{
                      flexShrink: 0,
                      width: 52, height: 52, borderRadius: 12,
                      background: ic.bg, border: `1px solid ${ic.border}`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, fontSize: 17, color: ic.color,
                    }}>
                      {member.initials}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 3 }}>
                        <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg, lineHeight: 1.1 }}>
                          {member.name}
                        </span>
                        <span style={{
                          fontSize: 11, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700,
                          letterSpacing: "0.14em", padding: "2px 7px", borderRadius: 999,
                          background: member.basis === "resume" ? "rgba(0,200,160,0.10)" : "rgba(212,168,67,0.10)",
                          border: `1px solid ${member.basis === "resume" ? "rgba(0,200,160,0.25)" : "rgba(212,168,67,0.25)"}`,
                          color: member.basis === "resume" ? primary : gold,
                        }}>
                          {member.basis === "resume" ? "RÉSUMÉ-BACKED" : "SELF-REPORTED"}
                        </span>
                      </div>
                      <div style={{ fontSize: 12.5, color: member.accentColor, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.04em", lineHeight: 1.4 }}>
                        {member.role}
                      </div>
                      {member.location && (
                        <div style={{ fontSize: 12, color: muted, fontFamily: "'JetBrains Mono', monospace", marginTop: 2, letterSpacing: "0.04em" }}>
                          {member.location}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Clearance / PRP badges */}
                  {(member.clearance || member.personnelReliability) && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                      {member.clearance && (
                        <span style={{ fontSize: 11.5, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "rgba(167,139,250,0.10)", border: "1px solid rgba(167,139,250,0.30)", color: violet, letterSpacing: "0.08em" }}>
                          🔒 {member.clearance}
                        </span>
                      )}
                      {member.personnelReliability && (
                        <span style={{ fontSize: 11.5, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "rgba(96,165,250,0.10)", border: "1px solid rgba(96,165,250,0.25)", color: sky, letterSpacing: "0.06em" }}>
                          ☢ {member.personnelReliability}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Tagline */}
                  <p style={{ fontSize: 13.5, color: mutedHi, lineHeight: 1.6, margin: "0 0 16px" }}>
                    {member.tagline}
                  </p>

                  {/* Highlights */}
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${member.highlights.length}, 1fr)`, gap: 8, marginBottom: 16 }}>
                    {member.highlights.map(h => (
                      <div key={h.metric} style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, padding: "9px 10px" }}>
                        <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 18, fontWeight: 700, color: member.accentColor, lineHeight: 1 }}>{h.metric}</div>
                        <div style={{ fontSize: 11, color: muted, lineHeight: 1.4, marginTop: 3 }}>{h.detail}</div>
                      </div>
                    ))}
                  </div>

                  {/* Core skills */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: member.certifications.length > 0 ? 10 : 0 }}>
                    {member.coreSkills.slice(0, 7).map(skill => (
                      <span key={skill} style={{ fontSize: 11.5, fontFamily: "'JetBrains Mono', monospace", padding: "3px 8px", borderRadius: 6, background: "rgba(255,255,255,0.04)", border: `1px solid ${border}`, color: mutedHi, letterSpacing: "0.03em" }}>
                        {skill}
                      </span>
                    ))}
                  </div>

                  {/* Certifications */}
                  {member.certifications.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 5 }}>
                      {member.certifications.map(cert => (
                        <span key={cert.abbr} style={{ fontSize: 11.5, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, padding: "3px 8px", borderRadius: 6, background: primaryDim, border: `1px solid ${primaryBorder}`, color: primary, letterSpacing: "0.06em" }}>
                          {cert.abbr}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Provenance note */}
          <div style={{ padding: "18px 22px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 12, marginBottom: 32 }}>
            <div style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, lineHeight: 1.65 }}>
              <span style={{ color: primary, fontWeight: 700 }}>RÉSUMÉ-BACKED</span> — capability ratings grounded in a verifiable career record.{" "}
              <span style={{ color: gold, fontWeight: 700 }}>SELF-REPORTED</span> — ratings reflect the member's stated specialization; a detailed record is pending a résumé.
              All proficiency levels are self-assessments, not third-party certifications.
            </div>
          </div>

          {/* Footer */}
          <div style={{ paddingTop: 22, borderTop: `1px solid ${border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <p style={{ fontSize: 12.5, color: muted, fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.06em" }}>
              GUARDIAN POSSE, LLC · Russellville, AR 72802
            </p>
            <a href="https://gpcybersecurity.com" target="_blank" rel="noreferrer" style={{ fontSize: 12.5, color: gold, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.12em", textDecoration: "none" }}>
              gpcybersecurity.com ↗
            </a>
          </div>

        </div>
      </div>
    </>
  );
}
