import { Link } from "wouter";
import {
  Camera, Brain, Calculator, FileText, Lock, BookOpen,
  ArrowRight, ShieldCheck, Activity, CheckCircle2, Sparkles,
  Network, Shapes, GitBranch, KeySquare, Boxes, Cable, Cpu,
} from "lucide-react";
import { POSTS } from "./blogs";

// Single source of truth for the article count surfaced on the showcase.
const BLOG_COUNT = POSTS.length;

const teal = "#00c8a0";
const gold = "#d4a843";
const bg = "#080b0d";
const card = "#111618";
const border = "rgba(255,255,255,0.13)";
const muted = "rgba(255,255,255,0.80)";
const text = "rgba(255,255,255,0.96)";

// ── Headline counts (sourced from real fixtures elsewhere in the codebase) ──
const STATS = [
  { value: "263", label: "Engineering calculators",  sub: "across 22 disciplines" },
  { value: "30+",  label: "Regulations covered",       sub: "NRC · MARSSIM · NUREG · CFR" },
  { value: String(BLOG_COUNT), label: "Technical articles", sub: "MARSSIM · DCGL · ALARA · LLW" },
  { value: "24/7", label: "Verifiable monitoring",     sub: "sha256-receipted audit chain" },
];

// ── Circular flow nodes (6 stations) ────────────────────────────────────────
type Node = { id: string; label: string; icon: React.ElementType; color: string };
const NODES: Node[] = [
  { id: "capture",  label: "Capture",   icon: Camera,      color: teal },
  { id: "analyze",  label: "Analyze",   icon: Brain,       color: teal },
  { id: "calculate",label: "Calculate", icon: Calculator,  color: teal },
  { id: "report",   label: "Report",    icon: FileText,    color: gold },
  { id: "audit",    label: "Audit",     icon: Lock,        color: gold },
  { id: "regs",     label: "Regs",      icon: BookOpen,    color: gold },
];

const NODE_COPY: Record<string, string> = {
  capture:  "360° panoramas, drone passes, instrument logs — uploaded with chain-of-custody.",
  analyze:  "4× independent AI agents reach consensus (κ ≥ 0.75, CV ≤ 1.0%) on every measurement.",
  calculate:"DCGL, WRS, Sign Test, MDA, ALARA, sample size — 263 calculators run on consensus data.",
  report:   "MARSSIM FSS, License Termination, EVM, NCR — partner-grade PDFs with cited sources.",
  audit:    "Every calculation is sha256-receipted into a tamper-evident chain — re-derivable on demand.",
  regs:     "NRC NUREG-1757 / 1575, MARSSIM, 10 CFR 20.1402 / 61.55 — feeds back into 24/7 monitoring.",
};

// ── Sample regs strip (canonical list mirrored from RegAssist) ──────────────
const REGS = [
  "NRC NUREG-1757", "NRC NUREG-1575", "MARSSIM Ch. 4–9",
  "10 CFR 20.1402", "10 CFR 20.1201", "10 CFR 61.55",
  "NUREG/CR-5512", "NRC RG 1.86", "DOE-STD-1120",
  "EPA RML",
];

// ── Featured blogs (top 4 from blogs.tsx) ───────────────────────────────────
const FEATURED_BLOGS = [
  { slug: "marssim-software-2026",                title: "The Only Purpose-Built MARSSIM FSS Software in 2026", read: "8 min", tag: "Software" },
  { slug: "dcgl-calculator-guide",                title: "DCGL for C-14 and H-3: NRC Unrestricted Release Explained", read: "10 min", tag: "Technical" },
  { slug: "nrc-license-termination-checklist",    title: "NRC License Termination — the 14-Step Checklist (10 CFR 20.1402)", read: "9 min", tag: "Regulatory" },
  { slug: "photographic-evidence-nuclear-decommissioning", title: "Photographic Evidence: What NRC Expects, How AI Vision Quantifies It", read: "9 min", tag: "Documentation" },
];

// ── Sample reports the platform produces (links to demo project 1) ──────────
const SAMPLE_REPORTS = [
  { title: "MARSSIM Final Status Survey",     desc: "Class 1 / 2 / 3 unit pack with WRS · Sign Test · EMC verdicts", to: "/projects/1/marssim" },
  { title: "License Termination Report",      desc: "Full NRC submittal with DCGL, dose, and sha256 receipts",       to: "/license-termination-report" },
  { title: "Risk Register & EVM Snapshot",    desc: "BAC / EV / SPI / CPI with Monte Carlo schedule risk overlay",   to: "/projects/1/risk-report" },
  { title: "Photo Library → Measurement Log", desc: "Panorama atlas tied to 2,891 verified field measurements",      to: "/projects/1/photos" },
];

// ── Circular Flow SVG component ─────────────────────────────────────────────
// data artifacts that flow between adjacent stations (clockwise)
const FLOW_LABELS = ["pano.json", "consensus.csv", "calc.out", "report.pdf", "sha256.chain", "reg.diff"];

function CircularFlow() {
  const size = 680;
  const cx = size / 2;
  const cy = size / 2;
  const r  = 200;          // node ring
  const nodeR = 42;
  const compassR = 290;    // outer instrument ring
  const arcLabelR = r + 30;
  const nodeLabelR = r + 70;

  // place 6 nodes evenly, starting at top
  const positions = NODES.map((n, i) => {
    const angle = (-90 + i * 60) * (Math.PI / 180);
    return {
      ...n,
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
      angle,
      num: String(i + 1).padStart(2, "0"),
    };
  });

  return (
    <div style={{ display: "flex", justifyContent: "center", padding: "16px 0" }}>
      <svg viewBox={`0 0 ${size} ${size}`} style={{ width: "100%", maxWidth: 600, height: "auto" }}>
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%"  stopColor={teal} stopOpacity="0.45" />
            <stop offset="100%" stopColor={gold} stopOpacity="0.45" />
          </linearGradient>
          <radialGradient id="hubGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%"  stopColor={teal} stopOpacity="0.16" />
            <stop offset="55%" stopColor={teal} stopOpacity="0.04" />
            <stop offset="100%" stopColor={teal} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="nodeFill" cx="50%" cy="40%" r="60%">
            <stop offset="0%"  stopColor="#171c20" />
            <stop offset="100%" stopColor={card} />
          </radialGradient>
          <marker id="arrowGold" viewBox="0 0 10 10" refX="9" refY="5"
                  markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0,0 L10,5 L0,10 Z" fill={gold} />
          </marker>
        </defs>

        {/* outer compass ring + tick marks */}
        <circle cx={cx} cy={cy} r={compassR} fill="none" stroke={`${gold}26`} strokeWidth="0.75" />
        {Array.from({ length: 60 }).map((_, i) => {
          // align majors with stations: stations at i*10 (i.e. every 60°), starting at top
          const a = (-90 + i * 6) * (Math.PI / 180);
          const isMajor = i % 10 === 0;
          const len = isMajor ? 10 : 4;
          const x1 = cx + compassR * Math.cos(a);
          const y1 = cy + compassR * Math.sin(a);
          const x2 = cx + (compassR - len) * Math.cos(a);
          const y2 = cy + (compassR - len) * Math.sin(a);
          return (
            <line key={`t-${i}`} x1={x1} y1={y1} x2={x2} y2={y2}
                  stroke={isMajor ? `${gold}aa` : `${gold}33`}
                  strokeWidth={isMajor ? 1 : 0.5} />
          );
        })}

        {/* INTELLIGENCE / VERIFIABLE PROOF labels (top + bottom of compass) */}
        <text x={cx} y={cy - compassR - 14} textAnchor="middle"
              fill={`${teal}cc`} fontSize="11" letterSpacing="6" fontFamily="ui-monospace, monospace">
          ◆ INTELLIGENCE ◆
        </text>
        <text x={cx} y={cy + compassR + 24} textAnchor="middle"
              fill={`${gold}cc`} fontSize="11" letterSpacing="6" fontFamily="ui-monospace, monospace">
          ◆ VERIFIABLE PROOF ◆
        </text>

        {/* inner ring (where nodes sit) */}
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="url(#ringGrad)" strokeWidth="1" strokeDasharray="2 8" />

        {/* center hub glow + concentric rings */}
        <circle cx={cx} cy={cy} r="130" fill="url(#hubGlow)" />
        <circle cx={cx} cy={cy} r="92" fill="none" stroke={`${teal}1f`} strokeWidth="0.75" />
        <circle cx={cx} cy={cy} r="78" fill={card} stroke={`${teal}66`} strokeWidth="1.25" />
        <text x={cx} y={cy - 22} textAnchor="middle" fill={gold}
              fontSize="22" fontFamily="'Cormorant Garamond', serif" fontStyle="italic">verify,</text>
        <text x={cx} y={cy + 4} textAnchor="middle" fill={text}
              fontSize="14" letterSpacing="3.5" fontWeight={700}>ZERO TRUST</text>
        <line x1={cx - 32} y1={cy + 14} x2={cx + 32} y2={cy + 14} stroke={`${teal}55`} strokeWidth="0.75" />
        <text x={cx} y={cy + 29} textAnchor="middle" fill={teal}
              fontSize="10.5" letterSpacing="1.5" fontFamily="ui-monospace, monospace">4× CONSENSUS</text>
        <text x={cx} y={cy + 44} textAnchor="middle" fill={muted}
              fontSize="10" letterSpacing="1.2" fontFamily="ui-monospace, monospace">κ ≥ 0.75 · CV ≤ 1.0%</text>

        {/* Arcs between nodes (clockwise) with data-artifact labels */}
        {positions.map((p, i) => {
          const next = positions[(i + 1) % positions.length];
          const a1 = Math.atan2(p.y - cy, p.x - cx);
          let a2 = Math.atan2(next.y - cy, next.x - cx);
          // unwrap to keep the short arc (fixes the 150° → -150° wrap)
          if (a2 - a1 >  Math.PI) a2 -= 2 * Math.PI;
          if (a2 - a1 < -Math.PI) a2 += 2 * Math.PI;
          // shrink arc start/end so it doesn't enter the node body
          const inset = (nodeR + 8) / r;
          const sa = a1 + inset;
          const ea = a2 - inset;
          const sx = cx + r * Math.cos(sa);
          const sy = cy + r * Math.sin(sa);
          const ex = cx + r * Math.cos(ea);
          const ey = cy + r * Math.sin(ea);
          // bulge bezier control point outward, label sits a bit further out
          const mid = (sa + ea) / 2;
          const bulge = r + 22;
          const bx = cx + bulge * Math.cos(mid);
          const by = cy + bulge * Math.sin(mid);
          const lx = cx + arcLabelR * Math.cos(mid);
          const ly = cy + arcLabelR * Math.sin(mid);
          const gradId = `arcGrad-${i}`;
          return (
            <g key={`arc-${i}`}>
              <defs>
                <linearGradient id={gradId} x1={sx} y1={sy} x2={ex} y2={ey}
                                gradientUnits="userSpaceOnUse">
                  <stop offset="0%"   stopColor={teal} stopOpacity="0.85" />
                  <stop offset="100%" stopColor={gold} stopOpacity="0.95" />
                </linearGradient>
              </defs>
              <path d={`M ${sx} ${sy} Q ${bx} ${by} ${ex} ${ey}`}
                    fill="none" stroke={`url(#${gradId})`} strokeWidth="1.75"
                    markerEnd="url(#arrowGold)" />
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle"
                    fill={`${gold}d9`} fontSize="11.5" fontFamily="ui-monospace, monospace"
                    letterSpacing="0.5">
                {FLOW_LABELS[i]}
              </text>
            </g>
          );
        })}

        {/* Nodes */}
        {positions.map((p) => {
          const Ico = p.icon;
          const lx = cx + nodeLabelR * Math.cos(p.angle);
          const ly = cy + nodeLabelR * Math.sin(p.angle);
          return (
            <g key={p.id}>
              {/* outer halo */}
              <circle cx={p.x} cy={p.y} r={nodeR + 7} fill="none"
                      stroke={p.color} strokeOpacity="0.16" strokeWidth="1" />
              {/* node body */}
              <circle cx={p.x} cy={p.y} r={nodeR} fill="url(#nodeFill)"
                      stroke={p.color} strokeWidth="1.75" />
              {/* icon */}
              <foreignObject x={p.x - 16} y={p.y - 18} width="32" height="32">
                <div style={{
                  display: "flex", alignItems: "center", justifyContent: "center",
                  width: 32, height: 32, color: p.color,
                }}>
                  <Ico size={26} />
                </div>
              </foreignObject>
              {/* station number badge inside node */}
              <text x={p.x} y={p.y + 30} textAnchor="middle"
                    fill={`${p.color}cc`} fontSize="10"
                    fontFamily="ui-monospace, monospace" letterSpacing="2">
                {p.num}
              </text>
              {/* label outside */}
              <text x={lx} y={ly} textAnchor="middle" fill={text} fontSize="17"
                    fontFamily="'Cormorant Garamond', serif" fontWeight={600}>
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function IntelligenceShowcase() {
  return (
    <div style={{ background: bg, minHeight: "100vh", color: text, fontFamily: "system-ui, -apple-system, sans-serif" }}>
      {/* ── Hero ───────────────────────────────────────────────────────── */}
      <section style={{ position: "relative", overflow: "hidden", paddingBottom: 0 }}>
        {/* Top spectrum bar */}
        <div style={{
          position: "absolute", top: 0, left: 0, right: 0, height: 3,
          background: `linear-gradient(90deg, ${teal}, ${gold}, ${teal})`,
        }} />
        {/* Ambient radial glow behind the hero text */}
        <div style={{
          position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)",
          width: 900, height: 400, pointerEvents: "none",
          background: `radial-gradient(ellipse 70% 60% at 50% -10%, ${teal}1a 0%, transparent 65%)`,
        }} />
        <div style={{ position: "relative", zIndex: 1, padding: "72px 32px 44px", maxWidth: 1180, margin: "0 auto" }}>
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 10,
          padding: "6px 14px", borderRadius: 999,
          border: `1px solid ${gold}55`, background: `${gold}12`,
          fontSize: 11, letterSpacing: "0.18em", color: gold, marginBottom: 28,
        }}>
          <span style={{ width: 6, height: 6, borderRadius: 999, background: gold, boxShadow: `0 0 8px ${gold}` }} />
          GUARDIAN POSSE™ · NUCLEAR D&D INTELLIGENCE LAYER
        </div>

        <h1 style={{
          fontFamily: "'Cormorant Garamond', 'Times New Roman', serif",
          fontSize: "clamp(40px, 6vw, 72px)", lineHeight: 1.05,
          fontWeight: 500, margin: "0 0 24px", letterSpacing: "-0.01em",
        }}>
          Engineering reports you can{" "}
          <em style={{ color: gold, fontStyle: "italic" }}>prove</em>,
          <br />not just print.
        </h1>

        <p style={{ fontSize: 18, lineHeight: 1.55, color: muted, maxWidth: 740, margin: "0 0 36px" }}>
          Guardian Posse™ is a nuclear decommissioning platform built on an
          <strong style={{ color: text }}> ontology-aligned typed model</strong> of the regs and instruments,
          gated by <strong style={{ color: text }}>SHACL-style constraint shapes</strong>, anchored in
          <strong style={{ color: text }}> 4× AI consensus</strong>, and sealed with a
          <strong style={{ color: text }}> SHA-256 Merkle root</strong> — so any auditor can
          re-derive the proof from the evidence bundle that ships with the report.
        </p>

        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 56 }}>
          <Link href="/projects/1" style={{
            padding: "14px 26px", borderRadius: 12, background: teal, color: bg,
            fontWeight: 700, fontSize: 14, textDecoration: "none",
            display: "inline-flex", alignItems: "center", gap: 10,
            letterSpacing: "0.03em",
          }}>
            Open a live project <ArrowRight size={16} />
          </Link>
          <Link href="/command-log" style={{
            padding: "14px 26px", borderRadius: 12, background: "transparent",
            color: text, fontWeight: 600, fontSize: 14, textDecoration: "none",
            display: "inline-flex", alignItems: "center", gap: 10,
            border: `1px solid ${border}`,
          }}>
            View the math <ArrowRight size={16} />
          </Link>
        </div>

        {/* Stat block */}
        <div style={{
          display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 24, padding: "28px 0", borderTop: `1px solid ${border}`, borderBottom: `1px solid ${border}`,
        }}>
          {STATS.map((s) => (
            <div key={s.label} style={{ textAlign: "left" }}>
              <div style={{
                fontFamily: "'Cormorant Garamond', serif", fontSize: 52,
                fontWeight: 500, color: gold, lineHeight: 1, marginBottom: 8,
              }}>{s.value}</div>
              <div style={{ fontSize: 11, letterSpacing: "0.16em", color: muted, textTransform: "uppercase", marginBottom: 4 }}>{s.label}</div>
              <div style={{ fontSize: 12, color: muted, opacity: 0.75 }}>{s.sub}</div>
            </div>
          ))}
        </div>
        </div>{/* /inner hero wrapper */}
      </section>

      {/* ── Circular flow diagram ─────────────────────────────────────── */}
      <section style={{ padding: "56px 32px", maxWidth: 1180, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 12 }}>HOW IT WORKS</div>
          <h2 style={{
            fontFamily: "'Cormorant Garamond', serif", fontSize: 40, fontWeight: 500,
            margin: "0 0 12px",
          }}>
            One closed loop. <em style={{ color: gold }}>Six stations.</em>
          </h2>
          <p style={{ color: muted, maxWidth: 580, margin: "0 auto", fontSize: 15 }}>
            Field capture flows into AI consensus, then into calculators, then into reports — every step
            sha256-receipted into the audit chain, then fed back into the regulatory monitor.
          </p>
        </div>

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))",
          gap: 32, alignItems: "center",
        }}>
          <CircularFlow />
          <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {NODES.map((n, i) => {
              const Ico = n.icon;
              return (
                <li key={n.id} style={{
                  display: "flex", gap: 16, padding: "14px 0",
                  borderBottom: i < NODES.length - 1 ? `1px solid ${border}` : "none",
                }}>
                  <div style={{
                    flex: "0 0 44px", width: 44, height: 44, borderRadius: 12,
                    background: card, border: `1px solid ${n.color}`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: n.color,
                  }}>
                    <Ico size={22} />
                  </div>
                  <div>
                    <div style={{
                      fontFamily: "'Cormorant Garamond', serif", fontSize: 22,
                      fontWeight: 600, marginBottom: 4, color: text,
                    }}>
                      {String(i + 1).padStart(2, "0")} · {n.label}
                    </div>
                    <div style={{ fontSize: 14, color: muted, lineHeight: 1.5 }}>
                      {NODE_COPY[n.id]}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* ── Knowledge layer (ontology + SHACL + provenance + receipts) ─── */}
      <section style={{ padding: "56px 32px", maxWidth: 1180, margin: "0 auto" }}>
        <div style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 10 }}>
            THE KNOWLEDGE LAYER
          </div>
          <h2 style={{
            fontFamily: "'Cormorant Garamond', serif", fontSize: 36, fontWeight: 500,
            margin: "0 0 14px", lineHeight: 1.15,
          }}>
            Why the math is <em style={{ color: gold }}>verifiable</em>, not just persuasive.
          </h2>
          <p style={{ color: muted, maxWidth: 760, fontSize: 15, lineHeight: 1.55 }}>
            Underneath every chart and PDF is a typed schema modeled on the same vocabulary the regs
            already use. Measurements, calculators, instruments and regulation clauses are each declared
            objects with units and ranges — and before a value can be cited downstream, it has to pass
            a constraint shape, the way a structural engineer stamps a calc, only at every single data
            point.
          </p>
        </div>

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 320px))",
          justifyContent: "center",
          gap: 16,
        }}>
          {[
            {
              icon: Network, color: teal, std: "OWL · RDF aligned",
              title: "Domain Ontology",
              body: "NUREG, MARSSIM, 10 CFR, instrument families, isotopes and survey units are modeled as typed concepts in a queryable schema. Same vocabulary across every project — no more terms-of-art collisions between teams.",
            },
            {
              icon: Shapes, color: teal, std: "W3C SHACL-style",
              title: "Constraint Shapes",
              body: "Every value passes shape rules (units, range, instrument-class fit, MDA threshold) before it can be cited in a calculation. Failures are surfaced and logged — never silently coerced into the next step.",
            },
            {
              icon: GitBranch, color: gold, std: "W3C PROV-O-style",
              title: "Provenance Graph",
              body: "Every report value carries a provenance edge: which measurement → which calculator version → which cited regulation clause. Re-derivation isn't a feature; it's a graph traversal.",
            },
            {
              icon: KeySquare, color: gold, std: "SHA-256 · Merkle root",
              title: "Tamper-Evident Receipts",
              body: "Each shape-validated value is hashed into a Merkle tree, and the root accompanies the report. Auditors verify the root against the evidence bundle and re-derive any branch on their own machine.",
            },
            {
              icon: Boxes, color: gold, std: "Map · Reduce · Verify",
              title: "Sharded Analysis",
              body: "No single LLM call is trusted with a whole document, panorama or calc set. Inputs are split into clause- or tile-level shards; each shard runs its own SHACL-gated 4× consensus and emits its own receipt. Failed shards are quarantined and surfaced — they cannot silently fold into the Merkle root that seals the report.",
            },
          ].map((c) => {
            const Ico = c.icon;
            return (
              <div key={c.title} style={{
                padding: 22, borderRadius: 14,
                background: card, border: `1px solid ${border}`,
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                  <div style={{
                    width: 38, height: 38, borderRadius: 10,
                    background: `${c.color}10`, border: `1px solid ${c.color}55`,
                    display: "flex", alignItems: "center", justifyContent: "center", color: c.color,
                  }}>
                    <Ico size={20} />
                  </div>
                  <span style={{
                    fontFamily: "ui-monospace, monospace", fontSize: 9, letterSpacing: "1.5px",
                    color: c.color, opacity: 0.85, marginTop: 4,
                  }}>{c.std}</span>
                </div>
                <div style={{
                  fontFamily: "'Cormorant Garamond', serif", fontSize: 21,
                  fontWeight: 600, marginBottom: 8, lineHeight: 1.2, color: text,
                }}>{c.title}</div>
                <div style={{ fontSize: 13, color: muted, lineHeight: 1.55 }}>{c.body}</div>
              </div>
            );
          })}
        </div>

        <div style={{
          marginTop: 22, padding: "14px 18px", borderRadius: 12,
          background: `${gold}08`, border: `1px solid ${gold}26`,
          display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center",
          fontSize: 12.5, color: muted, lineHeight: 1.5,
        }}>
          <ShieldCheck size={16} color={gold} style={{ flex: "0 0 auto" }} />
          <span>
            <strong style={{ color: text }}>What this means in a partner conversation:</strong>{" "}
            when an auditor asks <em>"how do you know that number is right?"</em> the answer isn't a
            screenshot — it's the constraint shape that gated it, the provenance chain that produced
            it, and the SHA-256 root that seals it.{" "}
            <strong style={{ color: text }}>And no single LLM call is trusted with the whole answer</strong>
            {" "}— every claim is one verifiable shard inside the Merkle tree, shipped in the evidence
            bundle alongside the report.
          </span>
        </div>
      </section>

      {/* ── What "4× consensus" actually means (calibration) ─────────── */}
      <section style={{ padding: "8px 32px 32px", maxWidth: 1180, margin: "0 auto" }}>
        <div style={{
          background: card, border: `1px solid ${border}`, borderRadius: 18,
          padding: "32px 32px 28px",
        }}>
          <div style={{ marginBottom: 22, textAlign: "center" }}>
            <div style={{ fontSize: 11, letterSpacing: "0.2em", color: gold, marginBottom: 10 }}>
              WHAT "4× CONSENSUS" ACTUALLY MEANS
            </div>
            <h3 style={{
              fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 500,
              margin: "0 0 8px", lineHeight: 1.2,
            }}>
              Three mechanisms working together — <em style={{ color: gold }}>not LLMs nodding at each other.</em>
            </h3>
            <p style={{ color: muted, maxWidth: 680, margin: "0 auto", fontSize: 13.5, lineHeight: 1.55 }}>
              Auditors and partner due-diligence teams reasonably ask <em>which kind</em> of "verification" we
              mean. Here is the honest answer, line by line.
            </p>
          </div>

          <div style={{ display: "grid", gap: 10, maxWidth: 880, margin: "0 auto" }}>
            {[
              {
                ok: false, color: "#ef4444",
                label: "Agents reviewing each other's answers",
                body: "We do not count this as verification on its own. It comes free with any LLM tool and tells you nothing the model didn't already believe.",
              },
              {
                ok: true, color: teal,
                label: "Closed-form formulas coded directly from the cited NUREG / MARSSIM clause",
                body: "Each regulated calculation (WRS, Sign Test, DCGL_W, EMC, MDA) is implemented from the source standard and unit-tested against the worked examples in the standard itself. The math is deterministic; what we add is making the inputs and the clause-fit verifiable.",
              },
              {
                ok: true, color: teal,
                label: "Shape-validated inputs and outputs against the cited 10 CFR / NUREG / MARSSIM clause",
                body: "Each value is checked for required units, range, method and clause-fit before it can be cited downstream. Failures are surfaced and never reach the receipt that seals the report.",
              },
            ].map((row) => (
              <div key={row.label} style={{
                display: "flex", gap: 14, alignItems: "flex-start",
                padding: "14px 18px", borderRadius: 12,
                background: bg, border: `1px solid ${border}`,
              }}>
                <div style={{
                  flex: "0 0 auto", marginTop: 2,
                  width: 28, height: 28, borderRadius: 8,
                  background: `${row.color}12`, border: `1px solid ${row.color}55`,
                  display: "flex", alignItems: "center", justifyContent: "center", color: row.color,
                }}>
                  {row.ok ? <CheckCircle2 size={15} /> : <span style={{ fontSize: 16, lineHeight: 1, fontWeight: 700 }}>✕</span>}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: text, fontSize: 14, fontWeight: 600, marginBottom: 3 }}>{row.label}</div>
                  <div style={{ color: muted, fontSize: 12.5, lineHeight: 1.55 }}>{row.body}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{
            marginTop: 18, padding: "12px 16px", borderRadius: 10,
            background: `${gold}08`, border: `1px solid ${gold}26`,
            maxWidth: 880, marginLeft: "auto", marginRight: "auto",
            fontSize: 12.5, color: muted, lineHeight: 1.55, textAlign: "center",
          }}>
            The four-LLM agent layer rides on top of all three — used to cross-check inputs and interpret
            free-text fields (operator notes, ADAMS narrative). It is <strong style={{ color: text }}>never</strong> the
            generator of a regulated number.
          </div>
        </div>
      </section>

      {/* ── Integrity at every layer (Wire / Compute / Records) ─────── */}
      <section style={{ padding: "32px 32px 56px", maxWidth: 1180, margin: "0 auto" }}>
        <div style={{
          background: card, border: `1px solid ${border}`, borderRadius: 18,
          padding: "32px 32px 28px",
        }}>
          <div style={{ marginBottom: 24, textAlign: "center" }}>
            <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 10 }}>
              INTEGRITY AT EVERY LAYER
            </div>
            <h3 style={{
              fontFamily: "'Cormorant Garamond', serif", fontSize: 28, fontWeight: 500,
              margin: "0 0 8px", lineHeight: 1.2,
            }}>
              Same defensive instinct, <em style={{ color: gold }}>three layers deep.</em>
            </h3>
            <p style={{ color: muted, maxWidth: 640, margin: "0 auto", fontSize: 13.5, lineHeight: 1.55 }}>
              Verification only works if the data path is honest end-to-end. The same "no single point
              holds the whole truth" pattern shows up at the wire, the compute and the records — and
              they have to agree.
            </p>
          </div>

          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 14, alignItems: "stretch",
          }}>
            {[
              {
                icon: Cable, color: teal, layer: "01 · WIRE",
                std: "RDMA · RoCE · GPUDirect",
                title: "Transport integrity",
                body: "Kernel-bypass, reliable-ordered transport with explicit queue-pair binding between endpoints, and per-frame error detection. Higher-level signing is layered on top so application-level integrity isn't left to the NIC.",
              },
              {
                icon: Cpu, color: teal, layer: "02 · COMPUTE",
                std: "Tensor + pipeline parallelism",
                title: "No single GPU holds the model",
                body: "For frontier-class deployments, the model is partitioned across many GPUs with tensor and pipeline parallelism — no single chip holds the full working state. The same partitioning discipline carries up into how we reason about evidence.",
              },
              {
                icon: ShieldCheck, color: gold, layer: "03 · RECORDS",
                std: "SHACL · PROV-O · Merkle",
                title: "Verifiable up the stack",
                body: "Wire-level integrity is necessary but not sufficient — partners and regulators need integrity at the meaning layer too. Constraint shapes, provenance edges and a published Merkle root carry the same defensive instinct from the NIC all the way to the cited regulation clause.",
              },
            ].map((c) => {
              const Ico = c.icon;
              return (
                <div key={c.layer} style={{
                  padding: "18px 18px 20px",
                  borderRadius: 12,
                  background: bg,
                  border: `1px solid ${border}`,
                  display: "flex", flexDirection: "column", gap: 10,
                }}>
                  <div style={{
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                  }}>
                    <div style={{
                      display: "flex", alignItems: "center", gap: 10,
                    }}>
                      <div style={{
                        width: 32, height: 32, borderRadius: 8,
                        background: `${c.color}10`, border: `1px solid ${c.color}55`,
                        display: "flex", alignItems: "center", justifyContent: "center", color: c.color,
                      }}>
                        <Ico size={16} />
                      </div>
                      <span style={{
                        fontFamily: "ui-monospace, monospace", fontSize: 10,
                        letterSpacing: "1.5px", color: c.color,
                      }}>{c.layer}</span>
                    </div>
                    <span style={{
                      fontFamily: "ui-monospace, monospace", fontSize: 9,
                      letterSpacing: "1.2px", color: muted, opacity: 0.85,
                    }}>{c.std}</span>
                  </div>
                  <div style={{
                    fontFamily: "'Cormorant Garamond', serif", fontSize: 18,
                    fontWeight: 600, lineHeight: 1.2, color: text,
                  }}>{c.title}</div>
                  <div style={{ fontSize: 12.5, color: muted, lineHeight: 1.55 }}>{c.body}</div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Sample reports the platform produces ──────────────────────── */}
      <section style={{ padding: "56px 32px", maxWidth: 1180, margin: "0 auto" }}>
        <div style={{ marginBottom: 28 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 10 }}>WHAT IT PRODUCES</div>
          <h2 style={{
            fontFamily: "'Cormorant Garamond', serif", fontSize: 36, fontWeight: 500,
            margin: 0,
          }}>
            From <em style={{ color: gold }}>panorama</em> to partner-grade report.
          </h2>
        </div>

        <div style={{
          display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 16,
        }}>
          {SAMPLE_REPORTS.map((r) => (
            <Link key={r.to} href={r.to}
              style={{
                display: "block", padding: 20, borderRadius: 14,
                background: card, border: `1px solid ${border}`,
                textDecoration: "none", color: text,
                transition: "border-color 120ms, transform 120ms",
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = `${teal}66`; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = border; }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                <FileText size={20} color={teal} />
                <ArrowRight size={16} color={muted} />
              </div>
              <div style={{
                fontFamily: "'Cormorant Garamond', serif", fontSize: 20,
                fontWeight: 600, marginBottom: 8, lineHeight: 1.2,
              }}>{r.title}</div>
              <div style={{ fontSize: 13, color: muted, lineHeight: 1.45 }}>{r.desc}</div>
            </Link>
          ))}
        </div>
      </section>

      {/* ── 24/7 monitoring + regs strip ───────────────────────────────── */}
      <section style={{ padding: "56px 32px", maxWidth: 1180, margin: "0 auto" }}>
        <div style={{
          background: card, border: `1px solid ${border}`,
          borderRadius: 18, padding: 36, position: "relative", overflow: "hidden",
        }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 20 }}>
            <span style={{
              display: "inline-flex", width: 10, height: 10, borderRadius: 999,
              background: teal, boxShadow: `0 0 10px ${teal}`,
            }} />
            <span style={{ fontSize: 11, letterSpacing: "0.18em", color: teal }}>
              24/7 REGULATORY MONITOR · ACTIVE
            </span>
          </div>

          <h3 style={{
            fontFamily: "'Cormorant Garamond', serif", fontSize: 32, fontWeight: 500,
            margin: "0 0 14px",
          }}>
            Compliance you can <em style={{ color: gold }}>re-derive on demand.</em>
          </h3>

          <p style={{ color: muted, maxWidth: 720, fontSize: 15, lineHeight: 1.55, marginBottom: 26 }}>
            Each regulation we track has a live monitor. When the NRC publishes a revision to a NUREG or
            CFR section, the affected reports are flagged automatically and the dependent values are
            queued for re-derivation against the new clause — with a diff the responsible engineer can
            review before re-stamping.
          </p>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 28 }}>
            {REGS.map((r) => (
              <span key={r} style={{
                display: "inline-flex", alignItems: "center", gap: 6,
                padding: "6px 12px", borderRadius: 999,
                border: `1px solid ${teal}33`, background: `${teal}08`,
                fontSize: 12, color: text, letterSpacing: "0.04em",
              }}>
                <CheckCircle2 size={12} color={teal} /> {r}
              </span>
            ))}
          </div>

          <div style={{
            display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 16, paddingTop: 24, borderTop: `1px solid ${border}`,
          }}>
            <div>
              <ShieldCheck size={20} color={gold} />
              <div style={{ fontSize: 13, marginTop: 8, color: text, fontWeight: 600 }}>Tamper-evident chain</div>
              <div style={{ fontSize: 12, color: muted, marginTop: 4 }}>Every receipt linked to the prior block.</div>
            </div>
            <div>
              <Activity size={20} color={gold} />
              <div style={{ fontSize: 13, marginTop: 8, color: text, fontWeight: 600 }}>Continuous re-derivation</div>
              <div style={{ fontSize: 12, color: muted, marginTop: 4 }}>Calculations re-run on every reg update.</div>
            </div>
            <div>
              <Sparkles size={20} color={gold} />
              <div style={{ fontSize: 13, marginTop: 8, color: text, fontWeight: 600 }}>4× agent consensus</div>
              <div style={{ fontSize: 12, color: muted, marginTop: 4 }}>CV ≤ 1.0% · Fleiss' κ ≥ 0.75.</div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Featured blogs ─────────────────────────────────────────────── */}
      <section style={{ padding: "56px 32px 80px", maxWidth: 1180, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", marginBottom: 24, flexWrap: "wrap", gap: 16 }}>
          <div>
            <div style={{ fontSize: 11, letterSpacing: "0.2em", color: teal, marginBottom: 10 }}>FIELD NOTES</div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 32, fontWeight: 500, margin: 0 }}>
              Featured technical writing
            </h2>
          </div>
          <Link href="/blogs" style={{ color: teal, fontSize: 14, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}>
            All {BLOG_COUNT} articles <ArrowRight size={14} />
          </Link>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
          {FEATURED_BLOGS.map((b) => (
            <Link key={b.slug} href={`/blogs#${b.slug}`}
              style={{
                display: "block", padding: 18, borderRadius: 14,
                background: card, border: `1px solid ${border}`,
                textDecoration: "none", color: text, minHeight: 160,
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = `${teal}66`; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.borderColor = border; }}
            >
              <div style={{ fontSize: 10, letterSpacing: "0.15em", color: gold, marginBottom: 10 }}>
                {b.tag.toUpperCase()} · {b.read.toUpperCase()}
              </div>
              <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 19, fontWeight: 600, lineHeight: 1.25 }}>
                {b.title}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ── Closing CTA ────────────────────────────────────────────────── */}
      <section style={{ padding: "0 32px 80px", maxWidth: 1180, margin: "0 auto" }}>
        <div style={{
          padding: "48px 32px", borderRadius: 18, textAlign: "center",
          background: `linear-gradient(135deg, ${teal}0a, ${gold}0a)`,
          border: `1px solid ${border}`,
        }}>
          <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 32, fontWeight: 500, margin: "0 0 12px" }}>
            Ready to see your <em style={{ color: gold }}>own audit chain</em>?
          </h3>
          <p style={{ color: muted, fontSize: 15, maxWidth: 540, margin: "0 auto 24px" }}>
            We'll stand up a live project against your NRC docket in under 14 days.
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/projects/1" style={{
              padding: "14px 26px", borderRadius: 12, background: teal, color: bg,
              fontWeight: 700, fontSize: 14, textDecoration: "none",
            }}>Tour Elk Creek</Link>
            <Link href="/about" style={{
              padding: "14px 26px", borderRadius: 12, background: "transparent",
              color: text, fontWeight: 600, fontSize: 14, textDecoration: "none",
              border: `1px solid ${border}`,
            }}>About Guardian Posse™</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
