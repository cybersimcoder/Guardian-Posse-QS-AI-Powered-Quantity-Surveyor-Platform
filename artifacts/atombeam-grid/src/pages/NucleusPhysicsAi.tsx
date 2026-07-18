import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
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

export default function NucleusPhysicsAi() {
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning] = useState(false);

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
                      className="mt-1 text-[10px] font-mono border border-primary/30 text-primary/80 rounded px-2 py-1 hover:bg-primary/10 transition-colors"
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
          <div>FAM-PI · 4 bridge inventions · GP-#524–#527 · PCM-CCCCXI–CCCCXIV · stage: preparing</div>
          <div>Standards: NUREG-0800 · IEC 62443-3-3 · IEC 61513 · IEC 61508 · NIST AI RMF · IEEE 7010-2020 · contact: kojie@kojie.works</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
