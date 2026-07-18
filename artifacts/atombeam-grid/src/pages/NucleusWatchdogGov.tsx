import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const INVENTIONS = [
  {
    code: "WDGR-CR",
    gp: "GP-#520",
    pcm: "PCM-CCCCVII",
    title: "Watchdog Governance Receipt",
    summary:
      "The RTOS hardware watchdog counter ticks continuously as a liveness mechanism. WDGR-CR turns each tick interval into a CRTA receipt node: WDGR[n] = HMAC(WDGR[n-1] || tick || taskStateHash). An attacker who silences the watchdog silences the CRTA chain — the absence of receipts is the evidence of compromise. Liveness and governance become the same property.",
    claims: [
      "WDGR.1 Tick-to-receipt binding — WDGR[n] = HMAC(WDGR[n-1] ∥ tick ∥ taskStateHash)",
      "WDGR.2 CRTA chain head update — each WDT service interval extends the liveness chain",
      "WDGR.3 Absence-as-evidence — missing tick receipts = governance gap, cryptographically provable",
      "WDGR.4 FAM-OC alignment — WDGR-CR is the RTOS liveness root for AICP-CR command chain",
    ],
    standards: "IEC 61508 SIL 3 § watchdog requirements · DO-178C DAL A § RTOS health monitoring · NERC CIP-007 § audit logging",
  },
  {
    code: "WDFI-CR",
    gp: "GP-#521",
    pcm: "PCM-CCCCVIII",
    title: "Failure Inception Receipt",
    summary:
      "Before a watchdog-triggered reset, the RTOS snapshots the complete task state table — every task name, execution state, stack watermark, and last-run timestamp — into a sealed WDFI-CR receipt. A watchdog reset is no longer an information loss event. It is a forensic artifact. Post-accident analyses in nuclear and safety-critical OT environments now have a machine-verifiable record of the exact system state at failure inception.",
    claims: [
      "WDFI.1 Task state snapshot — complete task table sealed before reset: name/state/stack/timestamp",
      "WDFI.2 Stack watermark binding — high-water-mark values identify task causing overflow",
      "WDFI.3 Last-run timestamp chain — identifies which task last ran before watchdog trip",
      "WDFI.4 WDGR-CR back-reference — WDFI-CR chains to the last valid watchdog governance receipt",
    ],
    standards: "IEC 61508 §7.4.4 § failure analysis · DO-178C § error handling · 10 CFR 50 App. B Criterion XVI · NRC NUREG-1778",
  },
  {
    code: "WDRC-CR",
    gp: "GP-#522",
    pcm: "PCM-CCCCIX",
    title: "Recovery Governance Receipt",
    summary:
      "Recovery from a watchdog reset must be as governed as the failure itself. WDRC-CR receipts each milestone in the recovery sequence: Boot → SelfTest → InitDrivers → SpawnTasks → Operational. Each step is bound to its completion timestamp, the health check result, and the prior WDFI-CR failure receipt. For safety-critical systems, recovery is now a tamper-evident governance chain, not a silent restart.",
    claims: [
      "WDRC.1 Recovery milestone binding — Boot/SelfTest/InitDrivers/SpawnTasks/Operational receipted",
      "WDRC.2 Health-check result sealing — each milestone's pass/fail result bound to receipt",
      "WDRC.3 WDFI-CR back-reference — WDRC-CR chains to originating failure receipt",
      "WDRC.4 Recovery latency attestation — timestamps bound to each milestone for timing analysis",
    ],
    standards: "IEC 61508 §7.4.6 § recovery · DO-178C § initialization · 10 CFR 50 App. B Criterion XI · IEEE 603 §5.1",
  },
  {
    code: "WDAG-CR",
    gp: "GP-#523",
    pcm: "PCM-CCCCX",
    title: "Watchdog Audit Genesis",
    summary:
      "A system with three watchdog resets over its operational lifetime currently has three isolated log entries across three maintenance records. WDAG-CR aggregates all WDFI-CR failure receipts and WDRC-CR recovery receipts into a single audit genesis chain. The genesis root is the evidence spine for every post-maintenance review, regulatory inspection, and CISA incident report. One artifact, all resets, continuous chain of custody.",
    claims: [
      "WDAG.1 Multi-failure aggregation — WDAG-CR roots all WDFI-CR + WDRC-CR pairs in one chain",
      "WDAG.2 Audit evidence spine — genesis root satisfies all post-maintenance review requirements",
      "WDAG.3 LONG-CR archival path — WDAG-CR feeds the 15-year evidence retention chain",
      "WDAG.4 CISA incident report alignment — genesis root as machine-verifiable incident evidence",
    ],
    standards: "10 CFR 50 App. B Criterion XVII · NERC CIP-007 § 6-year audit retention · CISA ICS-CERT reporting · IEC 61508 §7.4",
  },
];

export default function NucleusWatchdogGov() {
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
      wdtTick: 4892,
      prevReceiptHash: "a3f7c2e1b84d09f6",
      taskStateHash: scenario === "clean" ? "8b2e4d6f1c7a3e09" : "CHAIN-BROKEN",
      failureDetected: scenario === "fail",
      taskTable: scenario === "fail" ? [
        { name: "TASK_IO", state: "RUNNING", stackWM: "1024/2048", lastRun: "14:23:07.442" },
      ] : [],
      timestamp: new Date().toISOString(),
    };
    const msg = new TextEncoder().encode(JSON.stringify(record));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, msg);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");

    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "WDFI-CR MINTED: WDT trip at tick-4892 · TASK_IO RUNNING (stack 1024/2048) identified as failure origin · WDGR-CR chain head broken · WDRC-CR recovery sequence initiated", tag });
    } else {
      setDemoResult({ ok: true, msg: "WDGR-CR ACCEPTED: tick-4892 → CRTA[4892] = HMAC(CRTA[4891] ∥ 4892 ∥ taskStateHash) · all tasks nominal · liveness chain extended", tag });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-yellow-400 font-semibold">FAM-WG</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#520–#523 · PREPARING</span>
        <span>PCM-CCCCVII–CCCCX</span>
        <span>WATCHDOG GOVERNANCE ORACLE · RTOS SAFETY</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">Watchdog Governance Oracle</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            The hardware watchdog timer has produced one bit of information — reset or no reset — since 1980.
            FAM-WG turns it into a governance oracle. WDGR-CR makes every WDT tick a liveness proof via CRTA chain.
            WDFI-CR snapshots the complete task state at the exact moment of failure inception. WDRC-CR receipts
            every recovery milestone. WDAG-CR aggregates all resets into a single audit evidence spine.
            For safety-critical RTOS environments, watchdog governance is now a certifiable, auditable property.
          </p>
        </div>

        <div className="rounded-xl border border-border/40 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-semibold text-yellow-400">What safety certification misses</h2>
          <p className="text-sm text-muted-foreground">
            IEC 61508 SIL 3 certifies that the RTOS scheduler is correct. DO-178C Level A certifies that the
            software logic is verified. ISO 26262 ASIL D certifies that the hardware fault model is covered.
            None certify that a watchdog reset is a governed event with a tamper-evident record.
          </p>
          <p className="font-mono text-xs text-muted-foreground/70 bg-muted/20 rounded p-3 leading-relaxed">
            Before FAM-WG: WDT reset logged as a single timestamp in the maintenance log. Task state at failure
            unknown. Recovery path unverified. Three resets produce three isolated entries. No chain of custody.
            <br />
            <span className="text-yellow-400">After FAM-WG:</span>{" "}
            WDGR-CR makes every tick a CRTA receipt. WDFI-CR freezes the exact failure state. WDRC-CR receipts every recovery step.
            WDAG-CR creates the audit genesis root binding all events into one evidence spine.
          </p>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-ot-ai-command" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← FAM-OC OT-AI Command Provenance
          </Link>
          <Link href="/nucleus-physics-ai" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            FAM-PI Physics-Informed AI →
          </Link>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            FAM-WG Bridge Inventions · GP-#520–#523
          </h2>
          <div className="space-y-2">
            {INVENTIONS.map((inv, i) => (
              <div key={inv.code} className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
                <button
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-card/60 transition-colors"
                  onClick={() => setOpen(open === i ? null : i)}
                >
                  <div>
                    <span className="font-mono text-xs text-yellow-400 mr-3">{inv.code}</span>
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
                          <span className="text-yellow-400/60">›</span>{c}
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

        <div className="rounded-xl border border-yellow-500/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — WDGR-CR &amp; WDFI-CR</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates WDT tick governance receipt (nominal) vs WDT trip with failure inception snapshot.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ WDT tick nominal — CRTA chain extended"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ WDT trip — WDFI-CR failure inception snapshot"}
            </button>
          </div>
          {demoResult && (
            <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
              <div className="flex items-start gap-2">
                {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                <div className="space-y-1">
                  <div>{demoResult.msg}</div>
                  <div className="text-muted-foreground/60">WDGR-CR tag: {demoResult.tag}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-WG · 4 bridge inventions · GP-#520–#523 · PCM-CCCCVII–CCCCX · stage: preparing</div>
          <div>RTOS basis: SafeRTOS · FreeRTOS · VxWorks · QNX · Standards: IEC 61508 · DO-178C · ISO 26262 · NERC CIP-007 · contact: kojie@kojie.works</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
