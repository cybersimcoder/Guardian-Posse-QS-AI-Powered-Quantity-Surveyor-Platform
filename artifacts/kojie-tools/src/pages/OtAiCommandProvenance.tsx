/**
 * OtAiCommandProvenance — FAM-OC: OT-AI Command Provenance hub.
 *
 * Four inventions (GP-#516–#519) creating the first tamper-evident chain
 * binding AI inference → authorization → physical actuator command → consequence.
 *
 * Zero external IP. Pure Guardian Posse PCM + RTOS governance architecture.
 */
import { useState, useCallback, useEffect, useRef } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Zap, GitBranch, ShieldCheck, Activity, X, Lock, CheckCircle2, AlertTriangle, Copy, CheckCheck } from "lucide-react";

const bg      = "#060a0c";
const card    = "#0c1014";
const border  = "rgba(255,255,255,0.07)";
const ORANGE  = "#f97316";
const AMBER   = "#fbbf24";
const GREEN   = "#34d399";
const CYAN    = "#22d3ee";
const VIOLET  = "#a78bfa";
const RED     = "#f87171";
const fg      = "#eef2f6";
const muted   = "rgba(238,242,246,0.55)";
const mono    = "'JetBrains Mono', monospace";

interface Innovation {
  tag: string; gp: string; pcm: string; color: string;
  Icon: React.ElementType;
  title: string; oneLiner: string; body: string;
  steps: string[]; receiptPrefix: string;
  VisualFn: (p: number) => React.ReactNode;
}

const INNOVATIONS: Innovation[] = [
  {
    tag: "AICP-CR", gp: "GP-#516", pcm: "PCM-CCCCIII", color: ORANGE,
    Icon: GitBranch,
    title: "AI Command Provenance Receipt",
    oneLiner: "Every actuator command traces to its originating AI inference — sealed, unforgeable.",
    body: "Binds the AI model weight hash, input sensor hash, output recommendation hash, operator authorization token, and RTOS task context into one sealed PCM receipt. There is now a cryptographically-verifiable chain from AI inference to physical actuator command. No gap. No 'the AI said so.'",
    steps: ["Loading AI inference record…", "Binding model weight hash…", "Sealing input sensor hash…", "Binding RTOS task context…", "Sealing AICP-CR receipt…"],
    receiptPrefix: "AICP",
    VisualFn: (p) => {
      const nodes = [
        { label: "AI Inference", sub: "model v2.1.4 · SHA-256 bound", color: VIOLET },
        { label: "Auth Check",   sub: "Op: J.Smith · RWP-2026-0847", color: AMBER },
        { label: "Command Issued", sub: "OPEN V-14 · RTOS-TASK-CTRL",  color: ORANGE },
        { label: "Confirmed",    sub: "T=291.1°C · P=2.19 MPa",       color: GREEN },
      ];
      return (
        <div style={{ display: "flex", alignItems: "center", gap: 4, overflowX: "auto" }}>
          {nodes.map((n, i) => (
            <div key={n.label} style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
              <div style={{ background: p > i * 0.22 ? `${n.color}15` : "rgba(255,255,255,0.02)", border: `1px solid ${p > i * 0.22 ? n.color + "50" : "rgba(255,255,255,0.07)"}`, borderRadius: 8, padding: "8px 10px", transition: "all 0.4s ease", minWidth: 90 }}>
                <p style={{ fontSize: 9, fontFamily: mono, color: p > i * 0.22 ? n.color : "rgba(255,255,255,0.15)", fontWeight: 700, margin: "0 0 3px" }}>{n.label}</p>
                <p style={{ fontSize: 8, color: p > i * 0.22 ? muted : "transparent", margin: 0, fontFamily: mono, lineHeight: 1.4 }}>{n.sub}</p>
              </div>
              {i < 3 && <span style={{ fontSize: 14, color: p > i * 0.22 ? n.color : "rgba(255,255,255,0.1)", transition: "color 0.4s" }}>→</span>}
            </div>
          ))}
        </div>
      );
    },
  },
  {
    tag: "AIBP-CR", gp: "GP-#517", pcm: "PCM-CCCCIV", color: AMBER,
    Icon: ShieldCheck,
    title: "Safety Function Bypass Authorization",
    oneLiner: "The bypass authorization chain — technical basis, duration, compensatory measures — sealed at initiation.",
    body: "Safety functions are bypassed for maintenance in every nuclear and power plant, every day. Currently paper-based, with no tamper-evident chain. AIBP-CR creates the first receipted bypass: technical spec basis, allowed outage time, compensatory measures, and a pre-committed restoration path — all sealed before the bypass begins.",
    steps: ["Validating technical specification basis…", "Binding allowed outage time (AOT)…", "Sealing compensatory measures…", "Committing restoration path…", "Sealing AIBP-CR receipt…"],
    receiptPrefix: "AIBP",
    VisualFn: (p) => {
      const items = [
        { label: "Safety Basis", value: "IEEE 603 §5.6.3 · TS 3.3.1", color: CYAN },
        { label: "Allowed AOT",  value: "72:00:00 remaining",          color: GREEN },
        { label: "Comp. Measure",value: "Operator rounds q2h",         color: AMBER },
        { label: "Restoration",  value: "RWP-2026-0847 committed",     color: ORANGE },
      ];
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {items.map((it, i) => (
            <div key={it.label} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", borderRadius: 7, background: p > i * 0.22 ? `${it.color}10` : "rgba(255,255,255,0.02)", border: `1px solid ${p > i * 0.22 ? it.color + "40" : "rgba(255,255,255,0.05)"}`, transition: "all 0.4s" }}>
              <span style={{ fontSize: 10, color: p > i * 0.22 ? GREEN : "rgba(255,255,255,0.1)", transition: "color 0.4s" }}>{p > i * 0.22 ? "✓" : "○"}</span>
              <span style={{ fontSize: 9, fontFamily: mono, color: muted, flex: 1 }}>{it.label}</span>
              <span style={{ fontSize: 9, fontFamily: mono, color: p > i * 0.22 ? it.color : "transparent", fontWeight: 700, transition: "color 0.3s" }}>{it.value}</span>
            </div>
          ))}
        </div>
      );
    },
  },
  {
    tag: "AIRS-CR", gp: "GP-#518", pcm: "PCM-CCCCV", color: GREEN,
    Icon: CheckCircle2,
    title: "Return-to-Service Receipt",
    oneLiner: "Restoration from maintenance is receipted step-by-step — isolation, interlock reset, mode restored.",
    body: "Returning a system to operational status after maintenance is governance-critical but currently unreceipted. AIRS-CR seals each restoration step: isolation tags cleared, circuit continuity verified, interlock reset confirmed, mode restored — each bound to the authorizing technician, timestamp, and instrument reading. The paper clearance log becomes a tamper-evident chain.",
    steps: ["Verifying isolation tag clearance…", "Checking circuit continuity…", "Confirming interlock reset…", "Binding supervisory authorization…", "Sealing AIRS-CR receipt…"],
    receiptPrefix: "AIRS",
    VisualFn: (p) => {
      const steps = [
        { label: "Isolation Tags Cleared", detail: "2 tags · verified: J.Smith", color: CYAN },
        { label: "Circuit Verified",       detail: "18.2 Ω measured",           color: VIOLET },
        { label: "Interlock Reset",         detail: "SIS-INT-047 → ARMED",       color: AMBER },
        { label: "Mode Restored",           detail: "STANDBY → OPERATIONAL",     color: GREEN },
      ];
      return (
        <div style={{ position: "relative", paddingLeft: 20 }}>
          <div style={{ position: "absolute", left: 6, top: 6, bottom: 6, width: 2, background: "rgba(255,255,255,0.06)", borderRadius: 1 }} />
          <div style={{ position: "absolute", left: 6, top: 6, width: 2, height: `${Math.min(p, 0.95) * 100}%`, background: GREEN, borderRadius: 1, transition: "height 0.6s ease" }} />
          {steps.map((s, i) => (
            <div key={s.label} style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: p > i * 0.22 ? s.color : "rgba(255,255,255,0.1)", border: `1px solid ${p > i * 0.22 ? s.color : "rgba(255,255,255,0.15)"}`, flexShrink: 0, marginTop: 2, transition: "all 0.4s" }} />
              <div>
                <p style={{ fontSize: 10, fontFamily: mono, color: p > i * 0.22 ? fg : muted, margin: 0, fontWeight: 700 }}>{s.label}</p>
                <p style={{ fontSize: 9, color: p > i * 0.22 ? muted : "transparent", margin: 0, fontFamily: mono }}>{s.detail}</p>
              </div>
            </div>
          ))}
        </div>
      );
    },
  },
  {
    tag: "AIPH-CR", gp: "GP-#519", pcm: "PCM-CCCCVI", color: VIOLET,
    Icon: Activity,
    title: "Physical Consequence Boundary Receipt",
    oneLiner: "Pre-action physical state sealed before the AI command executes — post-action delta confirms consequence.",
    body: "Every AI-assisted command crossing a physical consequence boundary (open valve, trip breaker, start pump) must justify itself against the pre-action physical state. AIPH-CR seals the pre-action sensor readings, the AI recommendation basis, the consequence boundary classification (reversible/irreversible/safety-significant), and the post-action confirmation. The physical action is self-evidencing.",
    steps: ["Sampling pre-action physical state…", "Classifying consequence boundary…", "Binding AI recommendation basis…", "Measuring post-action delta…", "Sealing AIPH-CR receipt…"],
    receiptPrefix: "AIPH",
    VisualFn: (p) => {
      const metrics = [
        { label: "Temperature", pre: 287.3, post: 291.1, unit: "°C",   color: ORANGE, delta: "+3.8" },
        { label: "Pressure",    pre: 2.14,  post: 2.19,  unit: " MPa", color: CYAN,   delta: "+0.05" },
        { label: "Flow",        pre: 42.3,  post: 41.8,  unit: " L/m", color: VIOLET, delta: "−0.5" },
      ];
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {metrics.map((m, i) => (
            <div key={m.label} style={{ opacity: p > i * 0.25 ? 1 : 0.2, transition: `opacity 0.4s ease ${i*0.1}s` }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                <span style={{ fontSize: 9, fontFamily: mono, color: muted }}>{m.label}</span>
                <span style={{ fontSize: 9, fontFamily: mono, color: p > 0.7 ? m.color : muted }}>{p > 0.7 ? `${m.pre} → ${m.post}${m.unit} (Δ ${m.delta})` : `${m.pre}${m.unit}`}</span>
              </div>
              <div style={{ height: 4, background: "rgba(255,255,255,0.05)", borderRadius: 2, overflow: "hidden" }}>
                <div style={{ height: "100%", width: "65%", background: p > 0.7 ? m.color : "rgba(255,255,255,0.15)", borderRadius: 2, transition: "background 0.4s" }} />
              </div>
            </div>
          ))}
          {p > 0.8 && (
            <div style={{ marginTop: 4, padding: "5px 8px", borderRadius: 6, background: "rgba(52,211,153,0.08)", border: "1px solid rgba(52,211,153,0.25)" }}>
              <span style={{ fontSize: 9, fontFamily: mono, color: GREEN }}>CONSEQUENCE CLASS: REVERSIBLE · CONFIRMED</span>
            </div>
          )}
        </div>
      );
    },
  },
];

async function deriveReceipt(prefix: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`OC|${prefix}|${Date.now()}`));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 18);
}

export default function OtAiCommandProvenance() {
  const [active, setActive] = useState<number | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [receipt, setReceipt] = useState("");
  const [done, setDone] = useState(false);
  const [sealTag, setSealTag] = useState("");
  const [sealing, setSealing] = useState(false);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openModal = useCallback(async (idx: number) => {
    setActive(idx); setStepIdx(0); setProgress(0); setReceipt(""); setDone(false);
    const inv = INNOVATIONS[idx];
    for (let i = 0; i < inv.steps.length; i++) {
      await new Promise(r => setTimeout(r, 750));
      setStepIdx(i + 1);
      setProgress((i + 1) / inv.steps.length);
    }
    setReceipt(await deriveReceipt(inv.receiptPrefix));
    setDone(true);
  }, []);

  const closeModal = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setActive(null);
  }, []);

  const mintSeal = useCallback(async () => {
    setSealing(true);
    const tag = await deriveReceipt("AICP-OC");
    setSealTag(tag);
    setSealing(false);
  }, []);

  const copySeal = useCallback(() => {
    navigator.clipboard.writeText(`FAM-OC · GP-#516–#519 · AICP/AIBP/AIRS/AIPH · ${sealTag}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [sealTag]);

  useEffect(() => {
    document.body.style.overflow = active !== null ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [active]);

  const inv = active !== null ? INNOVATIONS[active] : null;

  return (
    <>
      <SiteMeta title="OT-AI Command Provenance — FAM-OC GP-#516–#519 · Kojie Tools" description="First tamper-evident chain binding AI inference to physical actuator command in critical infrastructure. Four Guardian Posse PCM innovations — AICP, AIBP, AIRS, AIPH." />
      <div style={{ background: bg, minHeight: "100vh", color: fg, fontFamily: "'Inter', sans-serif" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px" }}>

          {/* Hero */}
          <div style={{ textAlign: "center", marginBottom: 52 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 16px", borderRadius: 99, background: `${ORANGE}12`, border: `1px solid ${ORANGE}33`, marginBottom: 18 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: ORANGE, display: "inline-block" }} />
              <span style={{ fontSize: 10, fontFamily: mono, color: ORANGE, textTransform: "uppercase" as const, letterSpacing: "0.18em", fontWeight: 700 }}>FAM-OC · GP-#516–#519 · Preparing</span>
            </div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(2.2rem,4.5vw,3.2rem)", fontWeight: 700, margin: "0 0 14px", lineHeight: 1.12 }}>
              OT-AI Command<br /><span style={{ color: ORANGE }}>Provenance</span>
            </h1>
            <p style={{ fontSize: "clamp(0.9rem,2vw,1.05rem)", color: muted, maxWidth: 640, margin: "0 auto 10px", lineHeight: 1.72 }}>
              Every nuclear plant, power grid, and water utility has AI-assisted operations.
              None of them have a tamper-evident chain from the AI inference to the physical actuator command.
              FAM-OC closes that gap.
            </p>
          </div>

          {/* Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%,250px),1fr))", gap: 12, marginBottom: 44 }}>
            {INNOVATIONS.map((inv, i) => (
              <div key={inv.tag} style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "18px 18px 14px", display: "flex", flexDirection: "column" }}
                onMouseEnter={e => (e.currentTarget.style.borderColor = `${inv.color}40`)}
                onMouseLeave={e => (e.currentTarget.style.borderColor = border)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <div style={{ width: 28, height: 28, borderRadius: 8, background: `${inv.color}14`, border: `1px solid ${inv.color}30`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <inv.Icon style={{ width: 13, height: 13, color: inv.color }} />
                  </div>
                  <span style={{ fontSize: 9, fontFamily: mono, color: inv.color, fontWeight: 700, background: `${inv.color}14`, border: `1px solid ${inv.color}30`, padding: "2px 6px", borderRadius: 4 }}>{inv.tag}</span>
                  <span style={{ fontSize: 9, fontFamily: mono, color: muted, marginLeft: "auto" }}>{inv.gp}</span>
                </div>
                <h3 style={{ fontSize: 12, fontWeight: 700, color: fg, margin: "0 0 5px", lineHeight: 1.35 }}>{inv.title}</h3>
                <p style={{ fontSize: 11, color: muted, margin: "0 0 12px", lineHeight: 1.55, flex: 1 }}>{inv.oneLiner}</p>
                <button onClick={() => openModal(i)} style={{ width: "100%", padding: "7px 12px", borderRadius: 8, background: `${inv.color}16`, border: `1px solid ${inv.color}40`, color: inv.color, fontSize: 10, fontFamily: mono, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
                  <Zap style={{ width: 10, height: 10 }} /> Experience {inv.tag}
                </button>
              </div>
            ))}
          </div>

          {/* Why this matters */}
          <div style={{ background: card, border: `1px solid rgba(255,255,255,0.09)`, borderRadius: 14, padding: "24px 26px", marginBottom: 44 }}>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 700, margin: "0 0 14px" }}>The Regulatory Mandate Waiting to Happen</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
              {[
                { title: "NERC CIP-007 / IEC 62443-3-3 SR 3.9", body: "Require audit records for control system actions. Neither standard requires tamper-evidence on the AI reasoning that produced the action. FAM-OC fills that gap ahead of the inevitable amendment." },
                { title: "10 CFR 50 Appendix B Criterion III", body: "Design control measures must document the basis for design decisions. An AI system generating control room recommendations is making design decisions. AICP-CR is the evidence artifact." },
                { title: "NUREG-0800 Chapter 7 / IEEE 603", body: "Safety system qualification requires a documented and auditable design basis. Safety function bypasses under AIBP-CR are the only class of nuclear plant action with no equivalent tamper-evident record today." },
                { title: "NIST SP 800-82 Rev 3 / ICS-CERT", body: "OT cybersecurity guidance requires logging. None require chain-of-custody from AI inference to physical command. AIPH-CR is the first receipt that makes physical consequence governance provable." },
              ].map(box => (
                <div key={box.title} style={{ borderLeft: `2px solid ${ORANGE}40`, paddingLeft: 14 }}>
                  <p style={{ fontSize: 11, fontFamily: mono, color: ORANGE, margin: "0 0 5px", fontWeight: 700 }}>{box.title}</p>
                  <p style={{ fontSize: 12, color: muted, margin: 0, lineHeight: 1.6 }}>{box.body}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Seal */}
          <div style={{ background: card, border: `1px solid rgba(255,255,255,0.08)`, borderRadius: 14, padding: "22px 22px 18px", marginBottom: 40 }}>
            <p style={{ fontSize: 10, fontFamily: mono, color: ORANGE, textTransform: "uppercase" as const, letterSpacing: "0.16em", margin: "0 0 14px", fontWeight: 700 }}>FAM-OC Governance Seal</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 8, marginBottom: 14 }}>
              {[{ k: "Family", v: "FAM-OC · OT-AI Command Provenance" }, { k: "Claims", v: "GP-#516–#519 · 4 inventions" }, { k: "Regulatory", v: "NERC CIP · 10 CFR 50 · IEC 62443" }, { k: "Status", v: "Preparing for Filing" }].map(r => (
                <div key={r.k} style={{ padding: "7px 10px", background: "rgba(255,255,255,0.02)", borderRadius: 7, border: "1px solid rgba(255,255,255,0.05)" }}>
                  <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: "0 0 2px" }}>{r.k}</p>
                  <p style={{ fontSize: 10, fontFamily: mono, color: fg, margin: 0 }}>{r.v}</p>
                </div>
              ))}
            </div>
            {sealTag && (
              <div style={{ background: `${ORANGE}09`, border: `1px solid ${ORANGE}33`, borderRadius: 9, padding: "10px 14px", marginBottom: 10 }}>
                <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: "0 0 4px" }}>AICP-CR Seal</p>
                <p style={{ fontSize: 12, fontFamily: mono, color: ORANGE, fontWeight: 700, margin: 0 }}>AICP-{sealTag.slice(0, 16).toUpperCase()}</p>
              </div>
            )}
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={mintSeal} disabled={sealing} style={{ flex: 1, padding: "8px 14px", borderRadius: 9, background: ORANGE, color: "#060a0c", fontSize: 11, fontFamily: mono, fontWeight: 700, border: "none", cursor: sealing ? "not-allowed" : "pointer", opacity: sealing ? 0.6 : 1 }}>
                {sealing ? "Sealing…" : "Mint AICP-CR Seal"}
              </button>
              {sealTag && <button onClick={copySeal} style={{ padding: "8px 12px", borderRadius: 9, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: copied ? GREEN : muted, cursor: "pointer" }}>
                {copied ? <CheckCheck style={{ width: 13, height: 13 }} /> : <Copy style={{ width: 13, height: 13 }} />}
              </button>}
            </div>
          </div>

          {/* Patent table */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,210px),1fr))", gap: 10 }}>
            {INNOVATIONS.map(p => (
              <div key={p.tag} style={{ background: card, border: `1px solid ${border}`, borderRadius: 11, padding: "13px 15px" }}>
                <div style={{ display: "flex", gap: 6, marginBottom: 7, alignItems: "center" }}>
                  <span style={{ fontSize: 9, fontFamily: mono, color: p.color, background: `${p.color}14`, border: `1px solid ${p.color}30`, padding: "2px 5px", borderRadius: 4 }}>{p.tag}</span>
                  <span style={{ fontSize: 9, fontFamily: mono, color: muted, marginLeft: "auto" }}>{p.gp}</span>
                </div>
                <p style={{ fontSize: 11, fontWeight: 700, color: fg, margin: "0 0 3px", lineHeight: 1.35 }}>{p.title}</p>
                <p style={{ fontSize: 9, fontFamily: mono, color: "rgba(255,255,255,0.22)", margin: 0 }}>{p.pcm}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Modal */}
      {active !== null && inv && (
        <div onClick={e => { if (e.target === e.currentTarget) closeModal(); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.82)", backdropFilter: "blur(10px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ background: "#0a0e12", border: `1px solid ${inv.color}40`, borderRadius: 18, padding: "28px 28px 24px", width: "100%", maxWidth: 500, position: "relative" }}>
            <button onClick={closeModal} style={{ position: "absolute", top: 12, right: 12, background: "transparent", border: "none", color: muted, cursor: "pointer" }}><X style={{ width: 15, height: 15 }} /></button>
            <div style={{ marginBottom: 18 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 7 }}>
                <span style={{ fontSize: 9, fontFamily: mono, color: inv.color, fontWeight: 700, background: `${inv.color}14`, border: `1px solid ${inv.color}30`, padding: "2px 8px", borderRadius: 4 }}>{inv.tag}</span>
                <span style={{ fontSize: 9, fontFamily: mono, color: muted }}>{inv.gp} · {inv.pcm}</span>
              </div>
              <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 18, fontWeight: 700, color: fg, margin: "0 0 6px" }}>{inv.title}</h2>
              <p style={{ fontSize: 11, color: muted, margin: 0, lineHeight: 1.6 }}>{inv.body}</p>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 16 }}>
              {inv.steps.map((step, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, opacity: stepIdx > i ? 1 : 0.2, transition: "opacity 0.4s" }}>
                  <span style={{ width: 14, height: 14, borderRadius: "50%", background: stepIdx > i ? `${inv.color}20` : "rgba(255,255,255,0.03)", border: `1px solid ${stepIdx > i ? inv.color : "rgba(255,255,255,0.08)"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 7, color: stepIdx > i ? inv.color : muted, flexShrink: 0 }}>{stepIdx > i ? "✓" : i + 1}</span>
                  <span style={{ fontSize: 10, fontFamily: mono, color: stepIdx > i ? fg : muted }}>{step}</span>
                </div>
              ))}
            </div>
            <div style={{ background: "rgba(255,255,255,0.02)", borderRadius: 9, padding: "12px", border: "1px solid rgba(255,255,255,0.05)", marginBottom: 14 }}>
              {inv.VisualFn(progress)}
            </div>
            {done && receipt && (
              <div style={{ background: `${inv.color}09`, border: `1px solid ${inv.color}33`, borderRadius: 9, padding: "10px 14px", marginBottom: 10 }}>
                <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: "0 0 4px", textTransform: "uppercase" as const, letterSpacing: "0.12em" }}>{inv.tag} Receipt</p>
                <p style={{ fontSize: 12, fontFamily: mono, color: inv.color, fontWeight: 700, margin: "0 0 2px" }}>{inv.receiptPrefix}-{receipt.slice(0, 16).toUpperCase()}</p>
                <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: 0 }}>FAM-OC · {inv.gp} · Nucleus-ready</p>
              </div>
            )}
            {done && <button onClick={closeModal} style={{ width: "100%", padding: "9px 14px", borderRadius: 8, background: inv.color, color: "#060a0c", fontWeight: 700, fontSize: 11, border: "none", cursor: "pointer", fontFamily: mono }}>View Governance Chain →</button>}
          </div>
        </div>
      )}
    </>
  );
}
