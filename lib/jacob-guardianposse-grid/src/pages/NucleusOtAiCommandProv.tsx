import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "AICP-CR",
    gp: "GP-#516",
    pcm: "PCM-CCCCIII",
    title: "AI Command Provenance Receipt",
    summary:
      "Binds an AI system's inference output hash, input sensor hash, model weight hash, operator authorization token, and RTOS task context into one sealed PCM receipt. Every actuator command in a critical infrastructure system now traces to its originating AI inference — tamper-evident, chain-of-custody at the command level. No gap between the AI recommendation and the physical action.",
    claims: [
      "AICP.1 AI inference binding — model weight hash + input hash + output hash in one receipt",
      "AICP.2 RTOS task context — task ID, priority, stack state at command execution time",
      "AICP.3 Authorization token binding — operator ID, work order, RWP reference, timestamp",
      "AICP.4 Physical actuator state confirmation — post-command sensor reading sealed into receipt",
    ],
    standards: "NERC CIP-007 § audit logging · IEC 62443-3-3 SR 3.9 · 10 CFR 50 App. B Crit. XVII · NIST SP 800-82 Rev 3",
  },
  {
    code: "AIBP-CR",
    gp: "GP-#517",
    pcm: "PCM-CCCCIV",
    title: "Safety Function Bypass Authorization",
    summary:
      "Safety functions in nuclear and power plants are bypassed for maintenance daily — currently paper-based with no tamper-evident chain. AIBP-CR creates the first receipted bypass: technical specification basis, allowed outage time (AOT), compensatory measures, and a pre-committed restoration path are all sealed before the bypass begins. An AIBP-CR receipt is the machine-verifiable record of every safety function bypass.",
    claims: [
      "AIBP.1 Technical spec basis binding — IEEE 603 / TS section reference sealed at initiation",
      "AIBP.2 AOT duration bound — maximum allowed bypass duration, auto-escalation on overrun",
      "AIBP.3 Compensatory measures seal — specific measures active during bypass, identity-bound",
      "AIBP.4 Restoration commitment — pre-committed restoration steps sealed before bypass begins",
    ],
    standards: "10 CFR 50 App. B Criterion V · IEEE 603 §5.6.3 · NEI 96-07 Rev 1 · IEC 62443-3-3 SR 5.4",
  },
  {
    code: "AIRS-CR",
    gp: "GP-#518",
    pcm: "PCM-CCCCV",
    title: "Return-to-Service Receipt",
    summary:
      "Restoring a system to operational status after maintenance is governance-critical but currently unreceipted. AIRS-CR creates a receipted return path: isolation tags cleared → circuit continuity verified → interlock reset confirmed → mode restored. Each step is bound to the authorizing technician identity, timestamp, and instrument reading. The paper clearance log becomes a tamper-evident chain bound to the prior AIBP-CR bypass receipt.",
    claims: [
      "AIRS.1 Isolation removal receipt — tag clearance, verified-by identity, instrument reading",
      "AIRS.2 Interlock reset seal — interlock ID, test result, returning technician identity, timestamp",
      "AIRS.3 Operational mode restoration — pre/post mode state sealed with supervisory auth",
      "AIRS.4 AIBP-CR back-reference — AIRS-CR chains back to the originating bypass receipt",
    ],
    standards: "10 CFR 50 App. B Criterion XI · IEEE 338 §5.3 · NUREG-1780 §4 · IEC 62443-2-4 §8.2",
  },
  {
    code: "AIPH-CR",
    gp: "GP-#519",
    pcm: "PCM-CCCCVI",
    title: "Physical Consequence Boundary Receipt",
    summary:
      "Every AI-assisted command crossing a physical consequence boundary — valve open/close, breaker trip/restore, pump start/stop — must justify itself against the pre-action physical state. AIPH-CR seals the pre-action sensor readings, the AI recommendation confidence and model version, the consequence boundary classification (reversible / irreversible / safety-significant), and the post-action state confirmation. The physical action is self-evidencing.",
    claims: [
      "AIPH.1 Pre-action state binding — sensor readings sealed before command, tamper-evident snapshot",
      "AIPH.2 Consequence boundary classification — reversible/irreversible/safety-significant flag",
      "AIPH.3 AI recommendation basis — confidence score, model version hash, input feature hash",
      "AIPH.4 Post-action delta confirmation — post-command measurement sealed, delta from pre-action",
    ],
    standards: "10 CFR 50 App. B Criterion III · IEC 61513 §6.4 · IEC 62443-3-3 SR 3.9 · NUREG-0800 §7.1",
  },
];

export default function NucleusOtAiCommandProv() {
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
      commandId: "CMD-2026-0714-0847",
      modelHash: "sha256:a3f7c2e1b84d09f6" + (scenario === "fail" ? "-TAMPERED" : ""),
      inputHash: "sha256:8b2e4d6f1c7a3e09",
      operatorId: scenario === "clean" ? "J.Smith-RWP-2026-0847" : "UNAUTH",
      rtosTask: "TASK_CTRL-PRI-4",
      preActionState: { temp: 287.3, pressure: 2.14, flow: 42.3 },
      postActionState: scenario === "clean" ? { temp: 291.1, pressure: 2.19, flow: 41.8 } : null,
      timestamp: new Date().toISOString(),
    };
    const msg = new TextEncoder().encode(JSON.stringify(record));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, msg);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "AICP-CR REJECTED: model hash mismatch (tampered weight detected) + unauthorized operator ID — command provenance chain broken, AIBP-CR escalation triggered", tag });
    } else {
      setDemoResult({ ok: true, msg: "AICP-CR ACCEPTED: model v2.1.4 hash verified + operator authorized (RWP-2026-0847) + RTOS task context bound + post-action state confirmed (Δtemp +3.8°C, Δpressure +0.05 MPa)", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-orange-400 font-semibold">FAM-OC</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#516–#519 · PREPARING</span>
        <span>PCM-CCCCIII–CCCCVI</span>
        <span>OT-AI COMMAND PROVENANCE · CRITICAL INFRASTRUCTURE</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">OT-AI Command Provenance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            FAM-OC creates the first tamper-evident chain binding an AI inference to a physical actuator
            command in a critical infrastructure environment. Every nuclear plant, power grid, and
            water utility now using AI-assisted operations has zero chain-of-custody between the AI
            recommendation and the physical action. Four inventions close that gap: AICP-CR (command
            provenance), AIBP-CR (safety function bypass authorization), AIRS-CR (return-to-service
            receipt), and AIPH-CR (physical consequence boundary receipt).
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-orange-400">The governance gap</h2>
          <p className="text-sm text-muted-foreground">
            NERC CIP-007 requires audit records. 10 CFR 50 Appendix B Criterion XVII requires maintenance records.
            IEC 62443-3-3 SR 3.9 requires audit trails for control system actions. None of these standards
            require a tamper-evident chain from the AI reasoning to the physical outcome.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-OC: AI recommendation logged as text. Operator approval logged separately.
            Actuator command logged by the DCS. Physical confirmation logged by the historian.
            Four separate systems, zero chain-of-custody. No tamper-evidence linking them.
            <br />
            <span className="text-orange-400">After FAM-OC:</span>{" "}
            AICP-CR binds all four into one sealed receipt. AIBP-CR receipts every safety function bypass before it begins.
            AIRS-CR chains every return-to-service step. AIPH-CR seals the pre/post physical state around every consequence event.
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <a href="/kojie-tools/ot-ai-command" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            Experience FAM-OC →
          </a>
          <Link href="/nucleus-watchdog-gov" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            FAM-WG Watchdog Governance →
          </Link>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-OC Bridge Inventions · GP-#516–#519
          </h2>
          <div className="space-y-2">
            {INVENTIONS.map((inv, i) => (
              <div key={inv.code} className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-card/60 transition-colors"
                  onClick={() => setOpen(open === i ? null : i)}
                >
                  <div>
                    <span className="font-mono text-xs text-orange-400 mr-3">{inv.code}</span>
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
                          <span className="text-orange-400/60">›</span>{c}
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

        <div className="rounded-xl border border-orange-500/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — AICP-CR Command Provenance</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates AI-to-actuator command chain verification — clean chain vs tampered model + unauthorized operator.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Authorized operator + verified model + confirmed physical state"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Tampered model hash + unauthorized operator"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">AICP-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-OC · 4 bridge inventions · GP-#516–#519 · PCM-CCCCIII–CCCCVI · stage: preparing</div>
          <div>Regulatory anchors: NERC CIP-007 · 10 CFR 50 App. B · IEC 62443-3-3 · NIST SP 800-82 · contact: kojie@guardianposse.com</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
