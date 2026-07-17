/**
 * PhysicsInformedAi — FAM-PI: Physics-Informed AI Receipt hub.
 *
 * Four inventions (GP-#524–#527) binding first-principles physics constraints
 * to AI inference receipts in critical infrastructure. Adversarial inputs that
 * violate physics are detectable before the model runs.
 */
import { useState, useCallback, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Zap, Activity, Shield, TrendingDown, X } from "lucide-react";

const bg     = "#060a0c";
const card   = "#0c1014";
const border = "rgba(255,255,255,0.07)";
const VIOLET = "#a78bfa";
const BLUE   = "#60a5fa";
const GREEN  = "#34d399";
const ORANGE = "#f97316";
const CYAN   = "#22d3ee";
const RED    = "#f87171";
const GOLD   = "#fbbf24";
const fg     = "#eef2f6";
const muted  = "rgba(238,242,246,0.55)";
const mono   = "'JetBrains Mono', monospace";

interface Innovation {
  tag: string; gp: string; pcm: string; color: string;
  Icon: React.ElementType;
  title: string; oneLiner: string; body: string;
  steps: string[]; receiptPrefix: string;
  VisualFn: (p: number) => React.ReactNode;
}

const INNOVATIONS: Innovation[] = [
  {
    tag: "PFAI-CR", gp: "GP-#524", pcm: "PCM-CCCCXI", color: VIOLET,
    Icon: Activity,
    title: "Physics-Residual AI Receipt",
    oneLiner: "AI output + physics model residual sealed together — the gap between AI and physics IS the receipt.",
    body: "For every AI inference in a critical infrastructure system, a physics model runs in parallel. The residual — the difference between the AI prediction and the physics model output — is sealed into the PCM receipt alongside the AI output. Large residuals flag potential adversarial manipulation, model drift, or out-of-distribution inputs. The physics model is the reference; the AI is the candidate.",
    steps: ["Running AI inference model…", "Running physics model in parallel…", "Computing residual vector…", "Evaluating residual threshold…", "Sealing PFAI-CR receipt…"],
    receiptPrefix: "PFAI",
    VisualFn: (p) => {
      const vars = [
        { label: "Steam Temp",    ai: 0.78, phys: 0.82, unit: "302°C / 308°C", color: VIOLET },
        { label: "Feed Flow",     ai: 0.61, phys: 0.60, unit: "24.4 / 24.0 kg/s", color: BLUE },
        { label: "Reactor Power", ai: 0.91, phys: 0.89, unit: "91% / 89% FP",  color: CYAN },
      ];
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 2 }}>
            <span style={{ fontSize: 8, fontFamily: mono, color: VIOLET }}>■ AI Model</span>
            <span style={{ fontSize: 8, fontFamily: mono, color: GREEN }}>■ Physics Model</span>
          </div>
          {vars.map((v, i) => (
            <div key={v.label} style={{ opacity: p > i * 0.25 ? 1 : 0.2, transition: `opacity 0.4s ease ${i * 0.08}s` }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                <span style={{ fontSize: 9, fontFamily: mono, color: muted }}>{v.label}</span>
                <span style={{ fontSize: 8, fontFamily: mono, color: muted }}>{v.unit}</span>
              </div>
              <div style={{ position: "relative", height: 8, background: "rgba(255,255,255,0.04)", borderRadius: 4, overflow: "visible" }}>
                <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: `${v.phys * 100}%`, background: GREEN, borderRadius: 4, opacity: 0.4 }} />
                <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: `${v.ai * 100}%`, background: v.color, borderRadius: 4, opacity: 0.8 }} />
              </div>
            </div>
          ))}
          {p > 0.85 && (
            <div style={{ marginTop: 2, padding: "4px 8px", borderRadius: 6, background: "rgba(52,211,153,0.08)", border: "1px solid rgba(52,211,153,0.25)" }}>
              <span style={{ fontSize: 9, fontFamily: mono, color: GREEN }}>MAX RESIDUAL: 2.1% · WITHIN THRESHOLD · PFAI-CR PASS</span>
            </div>
          )}
        </div>
      );
    },
  },
  {
    tag: "CLAW-CR", gp: "GP-#525", pcm: "PCM-CCCCXII", color: GREEN,
    Icon: Shield,
    title: "Conservation Law Witness",
    oneLiner: "Energy, mass, and momentum conservation are the governance anchor — physics itself is the seal.",
    body: "Conservation laws are absolute: energy in = energy out + losses. An adversarial sensor injection that fabricates a temperature reading must also fabricate the energy balance. CLAW-CR binds the conservation residuals — energy, mass, momentum — to the PCM receipt. An adversarial input that violates a conservation law fails the CLAW-CR check before the AI model sees it. Physics enforces governance.",
    steps: ["Collecting system boundary measurements…", "Computing energy balance residual…", "Computing mass flow residual…", "Verifying momentum conservation…", "Sealing CLAW-CR receipt…"],
    receiptPrefix: "CLAW",
    VisualFn: (p) => {
      const laws = [
        { label: "Energy Balance",    lhs: "847.3 kW (in)", rhs: "831.2 + 16.1 kW (out+loss)", residual: "0.0 kW", pass: true,  color: GREEN },
        { label: "Mass Continuity",   lhs: "12.4 kg/s (in)", rhs: "12.4 kg/s (out)",            residual: "0.0 kg/s", pass: true,  color: CYAN },
        { label: "Momentum Balance",  lhs: "3.7 kN (in)",    rhs: "3.7 kN (out)",               residual: "0.0 kN", pass: true,  color: BLUE },
      ];
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {laws.map((law, i) => (
            <div key={law.label} style={{ opacity: p > i * 0.28 ? 1 : 0.15, transition: `opacity 0.4s ease ${i * 0.1}s`, padding: "7px 10px", borderRadius: 8, background: p > i * 0.28 ? `${law.color}09` : "rgba(255,255,255,0.02)", border: `1px solid ${p > i * 0.28 ? law.color + "30" : "rgba(255,255,255,0.05)"}` }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 3 }}>
                <span style={{ fontSize: 9, fontFamily: mono, color: law.color, fontWeight: 700 }}>{law.label}</span>
                <span style={{ fontSize: 8, padding: "1px 5px", borderRadius: 3, background: `${GREEN}20`, border: `1px solid ${GREEN}40`, color: GREEN, fontFamily: mono }}>Δ = {law.residual} ✓</span>
              </div>
              <span style={{ fontSize: 8, fontFamily: mono, color: muted }}>{law.lhs} = {law.rhs}</span>
            </div>
          ))}
        </div>
      );
    },
  },
  {
    tag: "PIAI-CR", gp: "GP-#526", pcm: "PCM-CCCCXIII", color: BLUE,
    Icon: Shield,
    title: "Physics-Invariant AI Integrity",
    oneLiner: "Invariants that must hold regardless of AI output — violated invariant IS the tamper evidence.",
    body: "Some physical constraints are invariants: temperature cannot exceed material limits, flow cannot be negative, pressure cannot exceed relief valve setpoints. These are not statistical bounds — they are engineering hard limits. PIAI-CR checks the AI output against the complete invariant set before the output reaches the control system. A violated invariant is a tamper indicator, immediately receipted as a PIAI-CR failure event.",
    steps: ["Loading engineering invariant set…", "Checking output against temperature limits…", "Checking flow sign constraints…", "Checking pressure against setpoints…", "Sealing PIAI-CR receipt…"],
    receiptPrefix: "PIAI",
    VisualFn: (p) => {
      const invariants = [
        { label: "T < T_max (343°C)",    state: "SATISFIED", ok: true  },
        { label: "Flow ≥ 0",              state: "SATISFIED", ok: true  },
        { label: "P < P_relief (16 MPa)", state: "SATISFIED", ok: true  },
        { label: "dP/dt < max_rate",      state: p > 0.7 ? "VIOLATED" : "CHECKING…", ok: p <= 0.7 },
      ];
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <p style={{ fontSize: 9, fontFamily: mono, color: muted, textTransform: "uppercase" as const, letterSpacing: "0.12em", margin: "0 0 6px" }}>Engineering Invariant Check</p>
          {invariants.map((inv, i) => (
            <div key={inv.label} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 9px", borderRadius: 7, background: p > i * 0.22 ? (inv.ok ? `${GREEN}09` : `${RED}12`) : "rgba(255,255,255,0.02)", border: `1px solid ${p > i * 0.22 ? (inv.ok ? GREEN + "30" : RED + "50") : "rgba(255,255,255,0.05)"}`, transition: "all 0.4s", opacity: p > i * 0.18 ? 1 : 0.2 }}>
              <span style={{ fontSize: 10, color: p > i * 0.22 ? (inv.ok ? GREEN : RED) : muted, flexShrink: 0 }}>{p > i * 0.22 ? (inv.ok ? "✓" : "✗") : "○"}</span>
              <span style={{ fontSize: 9, fontFamily: mono, color: fg, flex: 1 }}>{inv.label}</span>
              <span style={{ fontSize: 8, fontFamily: mono, color: p > i * 0.22 ? (inv.ok ? GREEN : RED) : muted, fontWeight: 700 }}>{p > i * 0.18 ? inv.state : ""}</span>
            </div>
          ))}
          {p > 0.75 && (
            <div style={{ marginTop: 2, padding: "5px 9px", borderRadius: 7, background: `${RED}10`, border: `1px solid ${RED}40` }}>
              <span style={{ fontSize: 9, fontFamily: mono, color: RED, fontWeight: 700 }}>PIAI-CR FAILURE EVENT MINTED · dP/dt invariant violated</span>
            </div>
          )}
        </div>
      );
    },
  },
  {
    tag: "PDAI-CR", gp: "GP-#527", pcm: "PCM-CCCCXIV", color: ORANGE,
    Icon: TrendingDown,
    title: "Physics-Drift Receipt",
    oneLiner: "Tracks when AI predictions diverge from physics model over time — drift IS the governance signal.",
    body: "A well-calibrated AI model and a physics model should agree within a narrow tolerance band. Over time, as operating conditions change or the AI model drifts, the residual between AI and physics predictions grows. PDAI-CR receipts the residual trend — epoch by epoch — and triggers a governance event when the divergence exceeds the calibrated tolerance. Model drift is no longer invisible; it is a receipted governance signal.",
    steps: ["Loading AI-physics residual history…", "Computing per-epoch residual trend…", "Fitting drift model…", "Checking divergence threshold…", "Sealing PDAI-CR receipt…"],
    receiptPrefix: "PDAI",
    VisualFn: (p) => {
      const epochs = [0.8, 1.2, 1.4, 1.9, 2.3, 3.1, 4.2, 5.8, 7.9, 9.2];
      const threshold = 5.0;
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <p style={{ fontSize: 9, fontFamily: mono, color: muted, textTransform: "uppercase" as const, letterSpacing: "0.12em", margin: 0 }}>AI-Physics Residual (% per epoch)</p>
            <span style={{ fontSize: 8, fontFamily: mono, color: GOLD }}>THRESHOLD: {threshold}%</span>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 52, position: "relative" }}>
            <div style={{ position: "absolute", bottom: `${(threshold / 10) * 52}px`, left: 0, right: 0, height: 1, background: `${GOLD}60`, borderStyle: "dashed" }} />
            {epochs.map((v, i) => {
              const shown = p > i * 0.09;
              const overThreshold = v > threshold;
              return (
                <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                  <div style={{ width: "100%", height: shown ? `${(v / 10) * 52}px` : "0px", background: overThreshold ? `${RED}88` : `${ORANGE}66`, borderRadius: "2px 2px 0 0", transition: `height 0.4s ease ${i * 0.04}s`, border: `1px solid ${overThreshold ? RED + "50" : ORANGE + "40"}` }} />
                  <span style={{ fontSize: 6, fontFamily: mono, color: i === epochs.length - 1 ? RED : muted }}>{i + 1}</span>
                </div>
              );
            })}
          </div>
          {p > 0.8 && (
            <div style={{ padding: "4px 8px", borderRadius: 6, background: `${RED}10`, border: `1px solid ${RED}35` }}>
              <span style={{ fontSize: 9, fontFamily: mono, color: RED }}>PDAI-CR: divergence exceeded threshold at epoch 7 → governance review triggered</span>
            </div>
          )}
        </div>
      );
    },
  },
];

async function deriveReceipt(prefix: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`PI|${prefix}|${Date.now()}`));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 18);
}

export default function PhysicsInformedAi() {
  const [active, setActive] = useState<number | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [receipt, setReceipt] = useState("");
  const [done, setDone] = useState(false);
  const [sealTag, setSealTag] = useState("");
  const [sealing, setSealing] = useState(false);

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

  const closeModal = useCallback(() => setActive(null), []);
  const mintSeal = useCallback(async () => {
    setSealing(true);
    setSealTag(await deriveReceipt("PFAI-PI"));
    setSealing(false);
  }, []);

  useEffect(() => {
    document.body.style.overflow = active !== null ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [active]);

  const inv = active !== null ? INNOVATIONS[active] : null;

  return (
    <>
      <SiteMeta title="Physics-Informed AI Receipt — FAM-PI GP-#524–#527 · Kojie Tools" description="Four inventions binding first-principles physics constraints to AI inference receipts. Adversarial inputs that violate conservation laws are detectable before the model runs." />
      <div style={{ background: bg, minHeight: "100vh", color: fg, fontFamily: "'Inter', sans-serif" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px" }}>

          {/* Hero */}
          <div style={{ textAlign: "center", marginBottom: 52 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 16px", borderRadius: 99, background: `${VIOLET}12`, border: `1px solid ${VIOLET}33`, marginBottom: 18 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: VIOLET, display: "inline-block" }} />
              <span style={{ fontSize: 10, fontFamily: mono, color: VIOLET, textTransform: "uppercase" as const, letterSpacing: "0.18em", fontWeight: 700 }}>FAM-PI · GP-#524–#527 · Preparing</span>
            </div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(2.2rem,4.5vw,3.2rem)", fontWeight: 700, margin: "0 0 14px", lineHeight: 1.12 }}>
              Physics-Informed<br /><span style={{ color: VIOLET }}>AI Receipt</span>
            </h1>
            <p style={{ fontSize: "clamp(0.9rem,2vw,1.05rem)", color: muted, maxWidth: 640, margin: "0 auto 10px", lineHeight: 1.72 }}>
              An adversarial temperature reading must also fabricate the energy balance.
              FAM-PI binds first-principles conservation laws to every AI inference receipt — 
              physics enforces governance before the model runs.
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

          {/* The gap */}
          <div style={{ background: card, border: `1px solid rgba(255,255,255,0.09)`, borderRadius: 14, padding: "24px 26px", marginBottom: 44 }}>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 700, margin: "0 0 14px" }}>Why Statistical Bounds Aren't Enough</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
              {[
                { title: "Statistical anomaly detection", body: "Flags when sensor readings fall outside historical distribution. An adversary who understands the distribution can inject readings inside the 3σ band. Statistically normal. Physically impossible.", dim: true },
                { title: "Conservation law check (CLAW-CR)", body: "An adversarial temperature spike must also violate the energy balance. You cannot fabricate one sensor reading without breaking the conservation equations that connect all sensor readings.", dim: false },
                { title: "Model performance monitoring", body: "Tracks whether the AI is accurate on known test sets. Doesn't catch adversarial inputs designed to stay within the AI's training distribution while causing the control system to misoperate.", dim: true },
                { title: "Physics residual gate (PFAI-CR)", body: "The physics model is an independent, first-principles reference. An adversarial input that fools the AI must also fool the physics model. That is a much harder attack — and FAM-PI detects the discrepancy.", dim: false },
              ].map(box => (
                <div key={box.title} style={{ borderLeft: `2px solid ${box.dim ? "rgba(255,255,255,0.1)" : VIOLET + "50"}`, paddingLeft: 14 }}>
                  <p style={{ fontSize: 11, fontFamily: mono, color: box.dim ? muted : VIOLET, margin: "0 0 5px", fontWeight: 700 }}>{box.title}</p>
                  <p style={{ fontSize: 12, color: box.dim ? "rgba(238,242,246,0.30)" : muted, margin: 0, lineHeight: 1.6 }}>{box.body}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Seal */}
          <div style={{ background: card, border: `1px solid rgba(255,255,255,0.08)`, borderRadius: 14, padding: "22px 22px 18px", marginBottom: 40 }}>
            <p style={{ fontSize: 10, fontFamily: mono, color: VIOLET, textTransform: "uppercase" as const, letterSpacing: "0.16em", margin: "0 0 14px", fontWeight: 700 }}>FAM-PI Governance Seal</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 8, marginBottom: 14 }}>
              {[{ k: "Family", v: "FAM-PI · Physics-Informed AI Receipt" }, { k: "Claims", v: "GP-#524–#527 · 4 inventions" }, { k: "Physics", v: "Energy · Mass · Momentum · Invariants" }, { k: "Standards", v: "IEC 62443 · NUREG-0800 · NIST AI RMF" }].map(r => (
                <div key={r.k} style={{ padding: "7px 10px", background: "rgba(255,255,255,0.02)", borderRadius: 7, border: "1px solid rgba(255,255,255,0.05)" }}>
                  <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: "0 0 2px" }}>{r.k}</p>
                  <p style={{ fontSize: 10, fontFamily: mono, color: fg, margin: 0 }}>{r.v}</p>
                </div>
              ))}
            </div>
            {sealTag && (
              <div style={{ background: `${VIOLET}09`, border: `1px solid ${VIOLET}33`, borderRadius: 9, padding: "10px 14px", marginBottom: 10 }}>
                <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: "0 0 4px" }}>PFAI-CR Seal</p>
                <p style={{ fontSize: 12, fontFamily: mono, color: VIOLET, fontWeight: 700, margin: 0 }}>PFAI-{sealTag.slice(0, 16).toUpperCase()}</p>
              </div>
            )}
            <button onClick={mintSeal} disabled={sealing} style={{ padding: "8px 20px", borderRadius: 9, background: VIOLET, color: "#060a0c", fontSize: 11, fontFamily: mono, fontWeight: 700, border: "none", cursor: sealing ? "not-allowed" : "pointer", opacity: sealing ? 0.6 : 1 }}>
              {sealing ? "Sealing…" : "Mint PFAI-CR Seal"}
            </button>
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
                <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: 0 }}>FAM-PI · {inv.gp} · Nucleus-ready</p>
              </div>
            )}
            {done && <button onClick={closeModal} style={{ width: "100%", padding: "9px 14px", borderRadius: 8, background: inv.color, color: "#060a0c", fontWeight: 700, fontSize: 11, border: "none", cursor: "pointer", fontFamily: mono }}>View Governance Chain →</button>}
          </div>
        </div>
      )}
    </>
  );
}
