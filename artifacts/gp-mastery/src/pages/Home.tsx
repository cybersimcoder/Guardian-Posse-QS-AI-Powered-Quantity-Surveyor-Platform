import { useState } from "react";
import { BookOpen, Download, ChevronRight, ExternalLink, Shield, Cpu, Network, DollarSign, CheckCircle, Zap, Terminal, Users, FileText, Target } from "lucide-react";

const BASE = import.meta.env.BASE_URL ?? "/gp-mastery/";
const GUIDE_URL = `${BASE}study-guide.html`;
const DOCX_URL  = `${BASE}GP_Mastery_Study_Guide.docx`;

// ── Module catalogue ──────────────────────────────────────────────────────────
const MODULES = [
  {
    num: "01",
    title: "The Problem GP Solves",
    icon: Shield,
    color: "#2563eb",
    bg: "#dbeafe",
    summary: "The governance gap every AI deployment has — and why most vendors cannot close it.",
    anchors: ["The Governance Gap", "What AI Governance Actually Is", "GP vs. Other Vendors"],
  },
  {
    num: "02",
    title: "The 14-Stage AI Governance Chain",
    icon: Zap,
    color: "#7c3aed",
    bg: "#ede9fe",
    summary: "All 14 sequential stages, each with its own cryptographic receipt — sealed into one tamper-evident chain. Stages 12–14 add PQ key binding, ARCS node certification, and the sovereign offline audit pack.",
    anchors: ["Gateway Receipt", "Nucleus Codec Lock", "VeriGate A + B", "AI Governer Auth", "Chain Seal", "PQ Key Binding (Stage 12)", "ARCS Cert Seal (Stage 13)", "Sovereign Export (Stage 14)"],
  },
  {
    num: "03",
    title: "Core Components Deep Dive",
    icon: Cpu,
    color: "#0891b2",
    bg: "#cffafe",
    summary: "PCM^RTOS · VeriGate (13 layers) · Gov^rnd · SpiderClaw · Pi³ · Evidence Vault · OTComply · Verified Legal AI · ARCS™.",
    anchors: ["PCM^RTOS / Nucleus", "VeriGate Gates A & B", "AI Governer", "SpiderClaw", "ARCS™ 7-Phase"],
  },
  {
    num: "04",
    title: "Infrastructure — Hub + Pi Mesh",
    icon: Network,
    color: "#059669",
    bg: "#d1fae5",
    summary: "A sovereign AI hub — silicon-chipped, no cloud required. Up to 16 primary Raspberry Pi nodes, expandable via router. One install command.",
    anchors: ["Hub Setup", "Pi Mesh Network", "System Architecture Flow"],
  },
  {
    num: "05",
    title: "ROI & Financial Value",
    icon: DollarSign,
    color: "#d97706",
    bg: "#fef3c7",
    summary: "$1.87M annual infrastructure savings on $1,280 hardware. ROI in under one business day.",
    anchors: ["$1.87M Savings Breakdown", "Three Value Tiers", "Executive Framing"],
  },
  {
    num: "06",
    title: "Compliance Coverage",
    icon: CheckCircle,
    color: "#16a34a",
    bg: "#dcfce7",
    summary: "95.5% CMMC Level 2 — auto-maintained. All 5 NIST CSF functions. POAM exported in one click.",
    anchors: ["CMMC L2 (110 practices)", "NIST CSF 5 Functions", "POAM Export"],
  },
  {
    num: "07",
    title: "Advanced Capabilities",
    icon: Target,
    color: "#dc2626",
    bg: "#fee2e2",
    summary: "Civic Visibility Sovereignty · Sovereign Recovery (NIST CSF Recover) · Schedule Pattern Intelligence.",
    anchors: ["Civic Visibility", "Sovereign Recovery", "Schedule Pattern Intelligence"],
  },
  {
    num: "08",
    title: "Demo Walkthrough",
    icon: Terminal,
    color: "#0f172a",
    bg: "#f1f5f9",
    summary: "7 steps with exact commands and talk tracks. Know what to say while each step runs.",
    anchors: ["Hub Start", "Pi Node Connect", "ARCS Certification", "Live Chain", "POAM Download"],
  },
  {
    num: "09",
    title: "Key Terminology Reference",
    icon: FileText,
    color: "#6d28d9",
    bg: "#ede9fe",
    summary: "22 precise definitions across platform core, cryptography, and regulatory terms.",
    anchors: ["Platform Core Terms", "Cryptography & Security", "Compliance & Regulatory"],
  },
  {
    num: "10",
    title: "Audience Playbook",
    icon: Users,
    color: "#0e7490",
    bg: "#cffafe",
    summary: "CISO · CFO · CTO · PM/CO · General/Admiral · Engineer. The right frame for each audience.",
    anchors: ["CISO Frame", "CFO Frame", "CTO Frame", "Executive Frame", "Universal Close"],
  },
  {
    num: "11",
    title: "Nucleus Codec — How the Math Works",
    icon: Cpu,
    color: "#0891b2",
    bg: "#cffafe",
    summary: "Codebook pre-training on your payload, sourceblocks → compressed codewords (64–200 bit → 4–12 bit), the mismatch handler fallback, and the PCM-I through PCM-XII pipeline.",
    anchors: ["Codebook Mechanics", "PCM Pipeline (I–XII)", "NCLA-CR Receipt", "Mismatch Handler"],
  },
  {
    num: "12",
    title: "PCM Bandwidth ROI Calculator",
    icon: DollarSign,
    color: "#d97706",
    bg: "#fef3c7",
    summary: "The formula behind every number. How to use the calculator live in a prospect meeting. Vertical ROI profiles — all 11 verticals with peak ratio, default scenario, and high-ROI network.",
    anchors: ["The Formula", "Benchmark Status Language", "Vertical ROI Profiles", "Live Demo Move"],
  },
  {
    num: "13",
    title: "Vertical Market Playbook",
    icon: Network,
    color: "#059669",
    bg: "#d1fae5",
    summary: "11 verticals — Grid, Nuclear/DOE, Defense, Space, Drone, Logistics, Legal, Automotive, Subsea, VR/Synthetic, Optical/Linac. One-line hook, compression proof point, compliance story, and what to say to the buyer.",
    anchors: ["Grid Energy", "Nuclear / DOE", "Defense Maritime", "Space / SpaceRTOS", "All Other Verticals"],
  },
  {
    num: "14",
    title: "The GP Journey",
    icon: Target,
    color: "#dc2626",
    bg: "#fee2e2",
    summary: "Origins and the four phases: Codec → Chain → Compliance Posture → Vertical Products. The invention family system (2,000+ inventions, 113+ provisionals). What's live today. What the convention represents in the GP arc.",
    anchors: ["Origins & Vision", "4 Phases of GP", "Patent Strategy", "What's Live Today", "The Convention Goal"],
  },
];

// ── Key stats ─────────────────────────────────────────────────────────────────
const STATS = [
  { num: "14", label: "Chain Stages", sub: "Each receipted" },
  { num: "13", label: "Verification Layers", sub: "Gate A + Gate B" },
  { num: "95.5%", label: "CMMC L2 Coverage", sub: "Auto-maintained" },
  { num: "$1.87M", label: "Annual Savings", sub: "< 1 day ROI" },
];

export default function Home() {
  const [activeModule, setActiveModule] = useState<number | null>(null);

  return (
    <div style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", minHeight: "100vh", background: "#f8fafc", color: "#0f172a" }}>

      {/* ── Top bar ── */}
      <div style={{ background: "#0a1628", padding: "10px 32px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#2563eb", animation: "pulse 2s infinite" }} />
          <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 11, fontWeight: 700, letterSpacing: "2px", textTransform: "uppercase", color: "rgba(255,255,255,0.5)" }}>
            Guardian Posse
          </span>
          <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 11, color: "rgba(255,255,255,0.25)" }}>·</span>
          <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 11, fontWeight: 600, color: "rgba(255,255,255,0.4)", letterSpacing: "1px" }}>
            President / CIO Certification
          </span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <a
            href={GUIDE_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "6px 14px", borderRadius: 6,
              border: "1px solid rgba(37,99,235,0.5)", color: "#60a5fa",
              fontFamily: "ui-monospace, monospace", fontSize: 11, fontWeight: 700, letterSpacing: "1px",
              textDecoration: "none", textTransform: "uppercase",
            }}
          >
            <ExternalLink size={11} /> Open Guide
          </a>
          <a
            href={GUIDE_URL}
            download="GP_Mastery_Study_Guide.html"
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "6px 14px", borderRadius: 6,
              background: "#2563eb", color: "#fff",
              fontFamily: "ui-monospace, monospace", fontSize: 11, fontWeight: 700, letterSpacing: "1px",
              textDecoration: "none", textTransform: "uppercase",
            }}
          >
            <Download size={11} /> HTML
          </a>
          <a
            href={DOCX_URL}
            download="GP_Mastery_Study_Guide.docx"
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "6px 14px", borderRadius: 6,
              background: "#166534", color: "#fff",
              fontFamily: "ui-monospace, monospace", fontSize: 11, fontWeight: 700, letterSpacing: "1px",
              textDecoration: "none", textTransform: "uppercase",
            }}
          >
            <Download size={11} /> DOCX
          </a>
        </div>
      </div>

      {/* ── Hero ── */}
      <div style={{
        background: "linear-gradient(135deg, #0a1628 0%, #0f2040 60%, #1a2f58 100%)",
        padding: "72px 48px 64px",
        color: "#fff",
      }}>
        <div style={{ maxWidth: 860, margin: "0 auto" }}>
          <div style={{
            display: "inline-block", fontFamily: "ui-monospace, monospace",
            fontSize: 10, fontWeight: 700, letterSpacing: "3px", textTransform: "uppercase",
            color: "#2563eb", background: "rgba(37,99,235,0.15)", border: "1px solid rgba(37,99,235,0.35)",
            borderRadius: 3, padding: "4px 12px", marginBottom: 28,
          }}>
            Technical Mastery Study Guide — 2026
          </div>

          <h1 style={{ fontSize: 52, fontWeight: 900, lineHeight: 1.08, letterSpacing: "-1.5px", marginBottom: 20 }}>
            Guardian Posse<br />
            <span style={{ color: "#60a5fa" }}>GP Mastery</span>
          </h1>

          <p style={{ fontSize: 18, color: "rgba(255,255,255,0.6)", lineHeight: 1.7, maxWidth: 580, marginBottom: 44 }}>
            The complete working reference: technology stack, architecture, compliance posture, financial value, and how to explain all of it — to engineers and executives alike.
          </p>

          {/* Stat row */}
          <div style={{ display: "flex", gap: 40, marginBottom: 48 }}>
            {STATS.map(s => (
              <div key={s.label}>
                <div style={{ fontSize: 28, fontWeight: 900, color: "#60a5fa", letterSpacing: "-0.5px", lineHeight: 1 }}>{s.num}</div>
                <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.7)", marginTop: 4, letterSpacing: "0.5px" }}>{s.label}</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginTop: 2 }}>{s.sub}</div>
              </div>
            ))}
          </div>

          {/* CTA buttons */}
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            <a
              href={GUIDE_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "flex", alignItems: "center", gap: 10,
                padding: "16px 32px", borderRadius: 10,
                background: "#2563eb", color: "#fff",
                fontSize: 15, fontWeight: 700,
                textDecoration: "none",
                boxShadow: "0 4px 20px rgba(37,99,235,0.4)",
              }}
            >
              <BookOpen size={18} />
              Open Study Guide
            </a>
            <a
              href={GUIDE_URL}
              download="GP_Mastery_Study_Guide.html"
              style={{
                display: "flex", alignItems: "center", gap: 10,
                padding: "16px 32px", borderRadius: 10,
                background: "rgba(255,255,255,0.08)",
                border: "1px solid rgba(255,255,255,0.2)",
                color: "#fff", fontSize: 15, fontWeight: 600,
                textDecoration: "none",
              }}
            >
              <Download size={18} />
              Download (HTML — offline ready)
            </a>
            <a
              href={DOCX_URL}
              download="GP_Mastery_Study_Guide.docx"
              style={{
                display: "flex", alignItems: "center", gap: 10,
                padding: "16px 32px", borderRadius: 10,
                background: "rgba(34,197,94,0.15)",
                border: "1px solid rgba(34,197,94,0.4)",
                color: "#4ade80", fontSize: 15, fontWeight: 600,
                textDecoration: "none",
              }}
            >
              <Download size={18} />
              Download (DOCX — Word)
            </a>
          </div>
        </div>
      </div>

      {/* ── Module grid ── */}
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "56px 32px 80px" }}>
        <div style={{ marginBottom: 36 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: "3px", textTransform: "uppercase", color: "#2563eb", marginBottom: 10 }}>
            Study Guide Contents
          </div>
          <h2 style={{ fontSize: 28, fontWeight: 800, color: "#0a1628", letterSpacing: "-0.5px" }}>14 Modules — Everything You Need</h2>
          <p style={{ fontSize: 14, color: "#64748b", marginTop: 8, lineHeight: 1.65 }}>
            Click any module to see what's inside. Each section deep-links directly into the study guide.
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 14 }}>
          {MODULES.map((mod, i) => {
            const Icon = mod.icon;
            const open = activeModule === i;
            return (
              <div
                key={mod.num}
                style={{
                  background: "#fff",
                  border: `1px solid ${open ? mod.color : "#e2e8f0"}`,
                  borderLeft: `4px solid ${mod.color}`,
                  borderRadius: 10,
                  overflow: "hidden",
                  cursor: "pointer",
                  boxShadow: open ? `0 4px 20px ${mod.color}20` : "0 1px 3px rgba(0,0,0,0.05)",
                  transition: "all 0.18s ease",
                }}
                onClick={() => setActiveModule(open ? null : i)}
              >
                <div style={{ padding: "18px 20px", display: "flex", alignItems: "flex-start", gap: 14 }}>
                  <div style={{
                    flexShrink: 0, width: 36, height: 36, borderRadius: 8,
                    background: mod.bg, display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <Icon size={18} color={mod.color} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <span style={{
                        fontFamily: "ui-monospace, monospace", fontSize: 10, fontWeight: 700,
                        color: mod.color, background: mod.bg, borderRadius: 3, padding: "1px 6px",
                      }}>
                        {mod.num}
                      </span>
                      <span style={{ fontSize: 13.5, fontWeight: 700, color: "#0f172a" }}>{mod.title}</span>
                    </div>
                    <p style={{ fontSize: 12.5, color: "#64748b", lineHeight: 1.6, margin: 0 }}>{mod.summary}</p>
                  </div>
                  <ChevronRight
                    size={16}
                    color="#94a3b8"
                    style={{ flexShrink: 0, marginTop: 2, transform: open ? "rotate(90deg)" : "none", transition: "transform 0.18s" }}
                  />
                </div>

                {/* Expanded anchors */}
                {open && (
                  <div style={{ borderTop: `1px solid ${mod.color}20`, padding: "14px 20px", background: mod.bg + "44" }}>
                    <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "1.5px", textTransform: "uppercase", color: mod.color, marginBottom: 10 }}>
                      Sections in this module
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                      {mod.anchors.map(anchor => (
                        <a
                          key={anchor}
                          href={GUIDE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={e => e.stopPropagation()}
                          style={{
                            fontSize: 12, fontWeight: 600,
                            color: mod.color, background: "#fff",
                            border: `1px solid ${mod.color}40`,
                            borderRadius: 20, padding: "4px 12px",
                            textDecoration: "none",
                            display: "flex", alignItems: "center", gap: 5,
                          }}
                        >
                          {anchor}
                          <ExternalLink size={10} />
                        </a>
                      ))}
                    </div>
                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${mod.color}15` }}>
                      <a
                        href={GUIDE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={e => e.stopPropagation()}
                        style={{
                          display: "inline-flex", alignItems: "center", gap: 6,
                          fontSize: 12, fontWeight: 700, color: mod.color,
                          textDecoration: "none",
                        }}
                      >
                        <BookOpen size={12} />
                        Open study guide at Module {mod.num}
                        <ChevronRight size={12} />
                      </a>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ── Quick reference bar ── */}
        <div style={{
          marginTop: 48,
          background: "#0a1628", borderRadius: 12, padding: "32px 36px",
          display: "grid", gridTemplateColumns: "1fr 1fr", gap: 32,
        }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "2px", textTransform: "uppercase", color: "#2563eb", marginBottom: 14 }}>
              Key Numbers to Know
            </div>
            {[
              { v: "82%", l: "Nucleus compression — governed data streams (video + telemetry, data center / enterprise)" },
              { v: "≥80%", l: "Bandwidth reduction — residential / surveillance video on Pi (GHVC-CR · GP-#1727)" },
              { v: "40–65%", l: "Server count reduction — operational outcome of running Nucleus across active streams" },
              { v: "$1,280", l: "Full 16-Pi mesh hardware cost" },
              { v: "$1.87M", l: "Annual infrastructure savings (bandwidth + storage + compute)" },
              { v: "95.5%", l: "CMMC Level 2 live auto-maintained coverage" },
              { v: "110", l: "Total CMMC L2 practices — 14 domains, auto-receipted" },
              { v: "< 1 day", l: "Return on investment on hardware" },
            ].map(r => (
              <div key={r.v} style={{ display: "flex", gap: 14, padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                <span style={{ fontFamily: "ui-monospace, monospace", fontSize: 15, fontWeight: 900, color: "#4ade80", minWidth: 72 }}>{r.v}</span>
                <span style={{ fontSize: 12.5, color: "rgba(255,255,255,0.55)", lineHeight: 1.5, paddingTop: 2 }}>{r.l}</span>
              </div>
            ))}
          </div>

          <div>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "2px", textTransform: "uppercase", color: "#2563eb", marginBottom: 14 }}>
              The Universal Close
            </div>
            <blockquote style={{
              background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)",
              borderLeft: "3px solid #2563eb", borderRadius: "0 8px 8px 0",
              padding: "18px 20px", margin: 0,
              fontSize: 14, fontStyle: "italic", color: "rgba(255,255,255,0.8)", lineHeight: 1.75,
            }}>
              "We don't ask you to trust us. We give you a mathematical proof. You can verify it yourself, offline, right now, without our servers. That's the difference between governance theater and actual governance."
            </blockquote>

            <div style={{ marginTop: 20 }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "2px", textTransform: "uppercase", color: "rgba(255,255,255,0.35)", marginBottom: 10 }}>
                Demo commands
              </div>
              {[
                "bash scripts/offline/install-mac-hub.sh",
                "bash install-field-agent.sh --hub-url=...",
                "HUB_URL=... bash scripts/arc/certify-pi-node.sh",
              ].map(cmd => (
                <div key={cmd} style={{
                  fontFamily: "ui-monospace, monospace", fontSize: 11.5,
                  color: "#7dd3fc", background: "rgba(0,0,0,0.3)", borderRadius: 5,
                  padding: "7px 12px", marginBottom: 6,
                }}>
                  {cmd}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Bottom actions ── */}
        <div style={{
          marginTop: 36,
          background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12,
          padding: "28px 32px", display: "flex", alignItems: "center", justifyContent: "space-between",
          flexWrap: "wrap", gap: 20,
        }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#0a1628", marginBottom: 4 }}>Ready to study?</div>
            <div style={{ fontSize: 13, color: "#64748b" }}>
              The guide is a single self-contained HTML file — no internet needed once downloaded. Works offline, prints cleanly.
            </div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <a
              href={GUIDE_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "12px 24px", borderRadius: 8,
                border: "1px solid #2563eb", color: "#2563eb",
                fontSize: 13.5, fontWeight: 700,
                textDecoration: "none",
              }}
            >
              <BookOpen size={15} /> Open in Browser
            </a>
            <a
              href={GUIDE_URL}
              download="GP_Mastery_Study_Guide.html"
              style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "12px 24px", borderRadius: 8,
                background: "#0a1628", color: "#fff",
                fontSize: 13.5, fontWeight: 700,
                textDecoration: "none",
              }}
            >
              <Download size={15} /> Download HTML
            </a>
            <a
              href={DOCX_URL}
              download="GP_Mastery_Study_Guide.docx"
              style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "12px 24px", borderRadius: 8,
                background: "#166534", color: "#fff",
                fontSize: 13.5, fontWeight: 700,
                textDecoration: "none",
              }}
            >
              <Download size={15} /> Download DOCX
            </a>
          </div>
        </div>
      </div>

    </div>
  );
}
