import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle, X, FlaskConical, Scale, Shield, TrendingDown, FileCheck } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "PFAI-CR",
    gp: "GP-#524",
    pcm: "PCM-CCCCXI",
    title: "Physics-Residual AI Receipt",
    summary:
      "For every AI inference in a critical infrastructure system, a physics model runs in parallel. The residual — the difference between AI prediction and physics model output — is sealed into the PCM receipt alongside the AI output. Large residuals flag adversarial manipulation, model drift, or out-of-distribution inputs. The physics model is the reference; the AI is the candidate. The receipt is the discrepancy.",
    claims: [
      "PFAI.1 Parallel physics model execution — AI and physics model run on identical inputs",
      "PFAI.2 Residual vector sealing — element-wise delta between AI and physics outputs in receipt",
      "PFAI.3 Threshold gate — residual exceeds calibrated tolerance → PFAI-CR failure event minted",
      "PFAI.4 Model version binding — physics model version hash co-sealed with AI model version hash",
    ],
    standards: "NUREG-0800 §7.1 AI design basis · IEC 62443-3-3 SR 3.9 · NIST AI RMF GOVERN 1.3 · IEEE 7010-2020",
  },
  {
    code: "CLAW-CR",
    gp: "GP-#525",
    pcm: "PCM-CCCCXII",
    title: "Conservation Law Witness",
    summary:
      "Conservation laws are absolute constraints: energy in = energy out + losses, mass is conserved, momentum is conserved. An adversarial sensor injection that fabricates a temperature reading must also fabricate the energy balance across the entire system boundary. CLAW-CR binds the conservation residuals to the PCM receipt. An input that violates a conservation law fails the CLAW-CR check before the AI model sees it.",
    claims: [
      "CLAW.1 Energy balance residual — net power in/out/losses sealed; non-zero residual = anomaly",
      "CLAW.2 Mass continuity check — boundary mass flow in vs out; imbalance = sensor injection candidate",
      "CLAW.3 Momentum conservation witness — force/momentum balance across system boundary",
      "CLAW.4 Conservation failure receipt — CLAW-CR failure event minted before AI model executes",
    ],
    standards: "NUREG-0800 §7.1 §10.3 · IEC 61513 § physics-based validation · IEC 62443-3-3 SR 3.1 · NIST SP 800-82 Rev 3",
  },
  {
    code: "PIAI-CR",
    gp: "GP-#526",
    pcm: "PCM-CCCCXIII",
    title: "Physics-Invariant AI Integrity",
    summary:
      "Some physical constraints are engineering hard limits, not statistical bounds: temperature cannot exceed material limits, flow cannot be negative, pressure cannot exceed relief valve setpoints. PIAI-CR checks AI output against the complete invariant set before the output reaches the control system. A violated invariant is a tamper indicator — the PIAI-CR failure event is minted and the command is blocked before execution.",
    claims: [
      "PIAI.1 Engineering invariant set — operator-defined hard limits encoded as formal predicates",
      "PIAI.2 Pre-execution gate — AI output checked before reaching control system or operator",
      "PIAI.3 Violated invariant receipt — specific invariant ID and violated value sealed in failure event",
      "PIAI.4 Command blocking — PIAI-CR failure event prevents command from reaching actuator",
    ],
    standards: "IEC 61513 §6.4 design constraints · IEC 61508 §7.2.2.8 safety function inhibit · 10 CFR 50 App. B Criterion III · IEEE 603 §5.6",
  },
  {
    code: "PDAI-CR",
    gp: "GP-#527",
    pcm: "PCM-CCCCXIV",
    title: "Physics-Drift Receipt",
    summary:
      "A well-calibrated AI model and a physics model should agree within a narrow tolerance band. Over time, model drift, operating regime changes, or deliberate adversarial conditioning cause the residual between AI and physics predictions to grow. PDAI-CR receipts the residual trend epoch by epoch and triggers a governance event when divergence exceeds the calibrated tolerance. Model drift is now a receipted, auditable governance signal — not a silent threat.",
    claims: [
      "PDAI.1 Per-epoch residual recording — PDAI-CR receipt seals the residual metric each epoch",
      "PDAI.2 Drift trend model — linear/exponential fit over residual history sealed in receipt",
      "PDAI.3 Divergence threshold gate — tolerance exceeded → PDAI-CR drift event, governance review",
      "PDAI.4 PFAI-CR chain reference — PDAI-CR drift event references originating PFAI-CR receipt",
    ],
    standards: "NIST AI RMF MEASURE 2.5 · IEC 62443-3-3 SR 3.9 · NUREG-0800 §7.1 AI monitoring · IEEE 7010-2020 §5.3",
  },
];

const VALUE_GAPS = [
  {
    icon: <FlaskConical className="w-5 h-5" />,
    gap: "Adversarial inputs designed to stay within the 3σ band are undetectable",
    gp: "PFAI-CR: physics residual gate catches physically impossible inputs",
    detail: "A sensor injection that stays inside the learned statistical distribution defeats every anomaly detection system trained on historical data. Physics doesn't care about distributions — PFAI-CR runs the physics model in parallel and seals the residual. An adversary must now defeat both the AI and the physics equations simultaneously.",
    color: "text-violet-400",
    border: "border-violet-500/20",
    bg: "bg-violet-500/5",
  },
  {
    icon: <Scale className="w-5 h-5" />,
    gap: "Conservation laws are never checked before AI inference",
    gp: "CLAW-CR: energy, mass, and momentum witness before inference runs",
    detail: "A fabricated temperature reading must also fabricate the energy balance across the entire system boundary. Conservation laws connect every sensor at once — you cannot spoof one without breaking the equations that relate it to all others. CLAW-CR seals the conservation residuals and mints a failure receipt before the AI model even executes.",
    color: "text-purple-400",
    border: "border-purple-500/20",
    bg: "bg-purple-500/5",
  },
  {
    icon: <Shield className="w-5 h-5" />,
    gap: "AI output reaches the control system before engineering limits are checked",
    gp: "PIAI-CR: invariant gate blocks command before it reaches the actuator",
    detail: "Temperature cannot exceed material limits. Flow cannot be negative. Pressure cannot exceed relief valve setpoints. These are not statistical bounds — they are physical facts. PIAI-CR checks AI output against the complete engineering invariant set before the control system sees it. A violated invariant blocks the command and mints a tamper receipt.",
    color: "text-fuchsia-400",
    border: "border-fuchsia-500/20",
    bg: "bg-fuchsia-500/5",
  },
  {
    icon: <TrendingDown className="w-5 h-5" />,
    gap: "Model drift is silent — no governance event, no audit trail",
    gp: "PDAI-CR: drift trend receipted epoch by epoch",
    detail: "Deliberate adversarial conditioning causes the residual between AI and physics predictions to grow slowly — below any single-inference threshold. PDAI-CR receipts the residual trend epoch by epoch and fires a governance event when the divergence trajectory crosses the calibrated tolerance. Drift is now a receipted, auditable signal — not a silent threat.",
    color: "text-pink-400",
    border: "border-pink-500/20",
    bg: "bg-pink-500/5",
  },
];

const OUTCOMES = [
  {
    label: "NUREG-0800 §7.1 AI design basis compliance",
    body: "PFAI-CR physics residual receipts satisfy the NRC I&C design basis documentation requirement for AI systems in nuclear facilities. Each inference has a verifiable, tamper-evident record of its agreement with the physics model.",
    standard: "NUREG-0800 §7.1 · NRC DI&C-ISG-06",
    color: "text-violet-400",
  },
  {
    label: "NIST AI RMF GOVERN 1.3 / MEASURE 2.5",
    body: "PDAI-CR drift receipts and PFAI-CR residual records are the machine-verifiable audit artifacts for NIST AI RMF continuous monitoring obligations. Governance is not a policy statement — it is a per-inference chain.",
    standard: "NIST AI RMF GOVERN 1.3 · NIST AI RMF MEASURE 2.5",
    color: "text-purple-400",
  },
  {
    label: "IEC 62443-3-3 SR 3.9 anomaly detection evidence",
    body: "CLAW-CR conservation law witnesses are the verifiable anomaly detection records required by IEC 62443-3-3 SR 3.9 for OT AI systems. Conservation-grounded detection is more robust than statistical detection for adversarial inputs.",
    standard: "IEC 62443-3-3 SR 3.9 · IEC 61513 § physics-based validation",
    color: "text-fuchsia-400",
  },
  {
    label: "NRC 10 CFR 50 App. B Criterion III — design control",
    body: "PIAI-CR command blocking and invariant violation receipts satisfy NRC Criterion III design control documentation for AI-commanded actuators. Every blocked command is machine-verifiable — not a software log that can be altered.",
    standard: "10 CFR 50 App. B Criterion III · IEEE 603 §5.6",
    color: "text-pink-400",
  },
  {
    label: "First-mover — physics-bound AI receipts are a new category",
    body: "No competitor system binds conservation laws, engineering invariants, and drift trends to AI inference receipts in a tamper-evident chain. FAM-PI is a new governance category — the only system that cryptographically anchors digital AI output to the physical laws it must obey.",
    standard: "GP-#524–#527 filed 2026-07-07 · preparing stage",
    color: "text-violet-400",
  },
];

export default function NucleusPhysicsAi() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);
  const [valueModal, setValueModal] = useState(false);
  const [valueTab, setValueTab] = useState<"gaps" | "outcomes">("gaps");

  async function runDemo(scenario: "clean" | "fail") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const record = {
      inferenceId: "INF-2026-0714-1423",
      aiOutput: { temp: 302.4, flow: 24.1, power: 0.91 },
      physicsOutput: { temp: 308.1, flow: 24.0, power: 0.89 },
      residual: scenario === "clean"
        ? { temp: 5.7, flow: 0.1, power: 0.02, maxPct: 1.85 }
        : { temp: 38.2, flow: 12.4, power: 0.18, maxPct: 12.4 },
      clawCheck: {
        energyBalance: scenario === "clean" ? 0.0 : 41.7,
        massBalance: scenario === "clean" ? 0.0 : 8.3,
        pass: scenario === "clean",
      },
      invariants: scenario === "clean"
        ? { tempLimit: true, flowPositive: true, pressureLimit: true }
        : { tempLimit: true, flowPositive: true, pressureLimit: false },
      timestamp: new Date().toISOString(),
    };
    const msg = new TextEncoder().encode(JSON.stringify(record));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, msg);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "PFAI-CR FAILURE: residual 12.4% exceeds 5% threshold · CLAW-CR FAILURE: energy imbalance 41.7 kW + mass imbalance 8.3 kg/s → adversarial sensor injection candidate · PIAI-CR FAILURE: pressure limit invariant violated → command blocked", tag });
    } else {
      setDemoResult({ ok: true, msg: "PFAI-CR ACCEPTED: max residual 1.85% within 5% threshold · CLAW-CR PASS: energy balance 0.0 kW, mass balance 0.0 kg/s · PIAI-CR PASS: all 3 invariants satisfied · AI output cleared for control system", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />

      {/* ── Value-showcase modal ────────────────────────────────────────── */}
      <AnimatePresence>
        {valueModal && (
          <motion.div
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto py-8 px-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              onClick={() => setValueModal(false)}
            />
            <motion.div
              className="relative z-10 w-full max-w-3xl bg-card border border-violet-500/20 rounded-2xl shadow-2xl overflow-hidden"
              initial={{ opacity: 0, y: 32, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 300, damping: 28 }}
            >
              {/* Header */}
              <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-border/40">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <ShieldCheck className="w-5 h-5 text-violet-400" />
                    <span className="font-mono text-xs text-violet-400 font-semibold">FAM-PI · GP-#524–#527</span>
                  </div>
                  <h2 className="text-xl font-bold text-foreground">How Guardian Posse Adds Value</h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    Physics-informed AI governance — the only chain that binds digital AI output to physical law.
                  </p>
                </div>
                <button
                  onClick={() => setValueModal(false)}
                  className="p-2 rounded-lg hover:bg-muted/40 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex border-b border-border/40 px-6">
                {(["gaps", "outcomes"] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setValueTab(tab)}
                    className={`py-3 px-4 text-sm font-semibold border-b-2 transition-colors ${
                      valueTab === tab
                        ? "border-violet-400 text-violet-400"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab === "gaps" ? "4 Gaps → GP Solutions" : "Business Outcomes"}
                  </button>
                ))}
              </div>

              {/* Tab content */}
              <div className="p-6 space-y-3 max-h-[60vh] overflow-y-auto">
                <AnimatePresence mode="wait">
                  {valueTab === "gaps" ? (
                    <motion.div
                      key="gaps"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 10 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-3"
                    >
                      <p className="text-xs text-muted-foreground/70 font-mono pb-1">
                        Statistical anomaly detection fails against adversaries who understand the distribution. Physics doesn't. FAM-PI closes 4 gaps that statistical AI monitoring leaves permanently open.
                      </p>
                      {VALUE_GAPS.map((item) => (
                        <div
                          key={item.gap}
                          className={`rounded-xl border ${item.border} ${item.bg} p-4 space-y-2`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`${item.color} mt-0.5 shrink-0`}>{item.icon}</div>
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className="text-xs text-muted-foreground/60 line-through">{item.gap}</span>
                                <span className={`font-mono text-xs font-semibold ${item.color}`}>→ {item.gp}</span>
                              </div>
                              <p className="text-xs text-muted-foreground leading-relaxed">{item.detail}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </motion.div>
                  ) : (
                    <motion.div
                      key="outcomes"
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-3"
                    >
                      <p className="text-xs text-muted-foreground/70 font-mono pb-1">
                        PFAI-CR + CLAW-CR + PIAI-CR + PDAI-CR together are the per-inference evidence package for every AI regulatory obligation in critical infrastructure.
                      </p>
                      {OUTCOMES.map((item) => (
                        <div key={item.label} className="rounded-xl border border-border/30 bg-card/40 p-4 space-y-1.5">
                          <div className={`text-sm font-semibold ${item.color}`}>{item.label}</div>
                          <p className="text-xs text-muted-foreground leading-relaxed">{item.body}</p>
                          <p className="font-mono text-[13px] text-muted-foreground/50">{item.standard}</p>
                        </div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-border/40 bg-muted/10 flex items-center justify-between">
                <span className="font-mono text-xs text-muted-foreground/50">FAM-PI · 4 inventions · Guardian Posse IP · stage: preparing</span>
                <button
                  onClick={() => setValueModal(false)}
                  className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-violet-400 font-semibold">FAM-PI</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#524–#527 · PREPARING</span>
        <span>PCM-CCCCXI–CCCCXIV</span>
        <span>PHYSICS-INFORMED AI RECEIPT · CRITICAL INFRASTRUCTURE</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">Physics-Informed AI Receipt</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            FAM-PI binds first-principles physics constraints to AI inference receipts in critical
            infrastructure. An adversarial temperature reading must also violate the energy balance — an
            attack that is physically much harder to execute and cryptographically impossible to hide.
            Four inventions: PFAI-CR (physics residual gate), CLAW-CR (conservation law witness),
            PIAI-CR (invariant integrity check), and PDAI-CR (drift detection receipt).
          </p>
          <div className="flex flex-wrap gap-3 mt-5">
            <button
              onClick={() => setValueModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-500/10 border border-violet-500/30 text-violet-400 text-sm font-semibold hover:bg-violet-500/20 transition-colors"
            >
              <FileCheck className="w-4 h-4" />
              See how GP adds value →
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-violet-400">Why statistical bounds aren't enough</h2>
          <p className="text-sm text-muted-foreground">
            An adversary who understands the statistical distribution of a sensor can inject readings
            inside the 3σ band — statistically normal, but physically impossible. Conservation laws
            connect all sensor readings. You cannot fabricate one without breaking the equations that
            relate it to every other measurement at the system boundary.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-PI: AI anomaly detection uses learned statistical bounds over historical data.
            Adversarial inputs designed to stay within the learned distribution are undetectable.
            Physics model runs separately, if at all. No tamper-evident binding.
            <br />
            <span className="text-violet-400">After FAM-PI:</span>{" "}
            PFAI-CR runs physics model in parallel, seals residual in receipt. CLAW-CR checks conservation laws before inference.
            PIAI-CR gates engineering hard limits. PDAI-CR receipts drift trend epoch-by-epoch.
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-watchdog-gov" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← FAM-WG Watchdog Governance
          </Link>
          <a href="/kojie-tools/physics-informed-ai" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            Experience FAM-PI →
          </a>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-PI Bridge Inventions · GP-#524–#527
          </h2>
          <div className="space-y-2">
            {INVENTIONS.map((inv, i) => (
              <div key={inv.code} className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-card/60 transition-colors"
                  onClick={() => setOpen(open === i ? null : i)}
                >
                  <div>
                    <span className="font-mono text-xs text-violet-400 mr-3">{inv.code}</span>
                    <span className="font-semibold text-sm">{inv.title}</span>
                    <span className="ml-3 font-mono text-xs text-muted-foreground/60">{inv.gp} · {inv.pcm}</span>
                  </div>
                  {open === i ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </button>
                {open === i && (
                  <div className="px-5 pb-5 space-y-3 border-t border-border/30">
                    <p className="text-sm text-muted-foreground mt-3">{inv.summary}</p>
                    <ul className="space-y-1">
                      {inv.claims.map(c => (
                        <li key={c} className="font-mono text-xs text-muted-foreground/80 flex gap-2">
                          <span className="text-violet-400/60">›</span>{c}
                        </li>
                      ))}
                    </ul>
                    <p className="font-mono text-xs text-muted-foreground/50">{inv.standards}</p>
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelected(inv); }}
                      className="mt-1 text-[13px] font-mono border border-primary/30 text-primary/80 rounded px-2 py-1 hover:bg-primary/10 transition-colors"
                    >
                      Bridge Structural Brief ↗
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-violet-500/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — PFAI-CR, CLAW-CR &amp; PIAI-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates normal AI inference (physics residual within threshold) vs adversarial sensor injection (conservation law violation + invariant breach).</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Normal inference — residual 1.85%, conservation balanced, invariants satisfied"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Adversarial injection — conservation violated + invariant breach"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">PFAI-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-PI · 4 bridge inventions · GP-#524–#527 · PCM-CCCCXI–CCCCXIV · stage: preparing · Guardian Posse IP</div>
          <div>Standards: NUREG-0800 · IEC 62443-3-3 · IEC 61513 · IEC 61508 · NIST AI RMF · IEEE 7010-2020 · contact: kojie@guardianposse.com</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
