import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Upload, Gauge, RotateCcw, Stamp, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_457, PATENT_458, PATENT_459, PATENT_460 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface AubResult {
  scenario: "clean" | "pipeline_failure_and_blind_rollback";
  system: string;
  famAuHeads: { upd: string; dpu: string; val: string; rbk: string };
  pipelineEpochs: { release: string; deployed: boolean; validated: boolean; failReason: string; tag: string }[];
  dpldHead: string; dpldFlag: boolean;
  rollbackEpochs: { release: string; rolledBack: boolean; valPresent: boolean; tag: string }[];
  rbkvHead: string; rbkvFlag: boolean;
  augrRoot: string; gcertRef: string;
  ausdSeal: string;
  ms: number;
}

async function runAutonomousUpdate(scenario: "clean" | "pipeline_failure_and_blind_rollback"): Promise<AubResult> {
  const t0 = performance.now();
  const system = "AI-INFERENCE-SVC-EDGE";

  const upd = await h(`upd:sys=${system}:version=3.1.0:channel=signed:sha=0xA1B2`);
  const dpu = await h(`dpu:sys=${system}:version=3.1.0:pipeline=prod:steps=8:completed=8`);
  const val = await h(`val:sys=${system}:version=3.1.0:smoke=pass:integration=pass:rollout=canary`);
  const rbk = await h(`rbk:sys=${system}:version=3.0.8:reason=nil:validated-baseline=true`);
  const famAuHeads = { upd, dpu, val, rbk };

  const pipelineData = scenario === "pipeline_failure_and_blind_rollback"
    ? [{ rel: "v3.0.9", dep: true, val: true, fail: "" }, { rel: "v3.1.0-hotfix", dep: true, val: false, fail: "smoke test failed" }, { rel: "v3.1.1", dep: false, val: false, fail: "deploy aborted" }]
    : [{ rel: "v3.0.9", dep: true, val: true, fail: "" }, { rel: "v3.1.0", dep: true, val: true, fail: "" }, { rel: "v3.1.1", dep: true, val: true, fail: "" }];
  let prevDpu = dpu;
  const pipelineEpochs = await Promise.all(pipelineData.map(async (d, i) => {
    const tag = await h(`dpu-epoch:prev=${prevDpu}:rel=${d.rel}:dep=${d.dep}:val=${d.val}:ep=${i}`);
    prevDpu = tag;
    return { release: d.rel, deployed: d.dep, validated: d.val, failReason: d.fail, tag };
  }));
  const dpldFlag = pipelineEpochs.some(e => e.deployed && !e.validated);
  const dpldHead = await h(`dpld:dpu-head=${prevDpu}:flag=${dpldFlag}:sys=${system}`);

  const rollbackData = scenario === "pipeline_failure_and_blind_rollback"
    ? [{ rel: "v3.0.9", rb: false, val: true }, { rel: "v3.1.0-hotfix", rb: true, val: false }, { rel: "v3.1.1", rb: true, val: false }]
    : [{ rel: "v3.0.9", rb: false, val: true }, { rel: "v3.1.0", rb: false, val: true }, { rel: "v3.1.1", rb: false, val: true }];
  let prevRbk = rbk;
  const rollbackEpochs = await Promise.all(rollbackData.map(async (d, i) => {
    const tag = d.rb && !d.val ? "BLIND_ROLLBACK" : await h(`rbk-epoch:prev=${prevRbk}:rel=${d.rel}:rb=${d.rb}:val=${d.val}:ep=${i}`);
    if (tag !== "BLIND_ROLLBACK") prevRbk = tag;
    return { release: d.rel, rolledBack: d.rb, valPresent: d.val, tag };
  }));
  const rbkvFlag = rollbackEpochs.some(e => e.rolledBack && !e.valPresent);
  const rbkvHead = await h(`rbkv:rbk-head=${prevRbk}:flag=${rbkvFlag}:sys=${system}`);

  const augrRoot = await h(`augr:sys=${system}:upd=${upd}:dpu=${dpu}:val=${val}:rbk=${rbk}`);
  const gcertRef = await h(`gcert-evidence:augr=${augrRoot}:sys=${system}`);
  const ausdSeal = await h(`ausd:augr=${augrRoot}:dpld=${dpldHead}:rbkv=${rbkvHead}:period=2026-Q3:regs=EO14028-NIST800218-FedRAMP`);

  return { scenario, system, famAuHeads, pipelineEpochs, dpldHead, dpldFlag, rollbackEpochs, rbkvHead, rbkvFlag, augrRoot, gcertRef, ausdSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { id: "UPD-CR", pcm: "PCM-CXLIX", gp: "GP-#258", title: "Update Delivery Receipt", desc: "Records autonomous software update delivery — version, channel, signature, SBOM delta, delivery timestamp." },
  { id: "DPU-CR", pcm: "PCM-CL",    gp: "GP-#259", title: "Deployment Pipeline Receipt", desc: "Records pipeline execution — steps completed, health checks passed, deployment strategy (canary/blue-green)." },
  { id: "VAL-CR", pcm: "PCM-CLI",   gp: "GP-#260", title: "Validation Receipt", desc: "Records post-deployment validation — smoke tests, integration gates, canary metrics, rollout approval." },
  { id: "RBK-CR", pcm: "PCM-CLII",  gp: "GP-#261", title: "Rollback Receipt", desc: "Records rollback events — version rolled back to, initiating event, and validated baseline reference." },
];

const FAM_AUB = [
  { pcm: "PCM-CCCXLIV", id: "AUGR-CR", gp: "GP-#457", patent: PATENT_457, icon: Upload, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Autonomous Update Governance Root",
    subtitle: "Aggregates UPD + DPU + VAL + RBK heads into a single GCERT-CR bridge — autonomous update delivery, pipeline execution, validation, and rollback enter the Nucleus governance chain",
    what: "FAM-AU (UPD/DPU/VAL/RBK, GP-#258–261) records every phase of an autonomous software update: delivery receipt, pipeline execution, post-deployment validation, and rollback events. Each is an isolated receipt. No primitive aggregates the FAM-AU chain heads into a Nucleus governance root. AUGR-CR binds all four into a single GCERT-CR bridge. For AI systems subject to EO 14028 §4 software update attestation requirements, AUGR-CR is the first artifact that proves all four update phases are governed — not just delivered.",
    claims: ["AUGR.1 — FAM-AU aggregation (UPD/DPU/VAL/RBK heads)", "AUGR.2 — pipeline identity binding (update channel + signature in governance root)", "AUGR.3 — SBM cross-reference (update delta vs SBOM)", "AUGR.4 — GCERT-CR reference path (autonomous update in governance chain)"],
    standards: ["EO 14028 §4 · NIST SP 800-218 SSDF · OMB M-22-18", "SLSA Level 3 · FedRAMP SI-2 · CMMC L2 SI practices"] },
  { pcm: "PCM-CCCXLV", id: "DPLD-CR", gp: "GP-#458", patent: PATENT_458, icon: Gauge, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Deployment Pipeline Drift Receipt",
    subtitle: "Chains consecutive DPU + VAL epochs — deployments without VAL-CR completion feed BDRFT-CR; pipeline health is continuously governed, not retrospectively reviewed",
    what: "DPU-CR records pipeline execution. VAL-CR records post-deployment validation. But across consecutive releases, no primitive chains these epochs into a drift verifier feeding BDRFT-CR. DPLD-CR chains consecutive DPU-CR + VAL-CR epochs, detects deployments that reached production without a VAL-CR completion receipt, and feeds into BDRFT-CR as a pipeline health dimension. A deployed-but-unvalidated release is not a finding discovered at the next sprint retrospective — it is a BDRFT-CR governance event triggering EMRG-CR when sustained pipeline failures accumulate.",
    claims: ["DPLD.1 — DPU epoch binding (consecutive pipeline coverage)", "DPLD.2 — VAL cross-check (deployment without validation flag → BDRFT-CR)", "DPLD.3 — fail-rate accumulation (pipeline health as drift metric)", "DPLD.4 — EMRG-CR trigger on sustained pipeline failure"],
    standards: ["EO 14028 §4(e) · NIST SP 800-53 SI-2/SA-10 · SLSA L3", "FedRAMP SI-2 continuous monitoring · CMMC L2 SI.3.220"] },
  { pcm: "PCM-CCCXLVI", id: "RBKV-CR", gp: "GP-#459", patent: PATENT_459, icon: RotateCcw, color: "text-red-400", border: "border-red-500/30", bg: "bg-red-500/5",
    title: "Rollback Validation Chain Receipt",
    subtitle: "Chains consecutive RBK epochs — rollbacks executed without a preceding VAL-CR trigger EMRG-CR immediately; a blind rollback to an unvalidated baseline is a provable governance deficiency",
    what: "RBK-CR records a rollback event. But a rollback to an unvalidated baseline — one without a preceding VAL-CR — is an untested recovery path: the system may roll back to a version it has never proven is safe in the current environment. No primitive chains consecutive RBK-CR receipts into a continuity verifier detecting blind rollbacks. RBKV-CR chains consecutive RBK-CR epochs, detects rollbacks where no VAL-CR for the target baseline exists, and triggers EMRG-CR immediately. An unvalidated rollback in production is a provable governance deficiency, not a SRE observation.",
    claims: ["RBKV.1 — RBK epoch binding (consecutive rollback coverage)", "RBKV.2 — VAL precedence check (rollback without validated baseline flag)", "RBKV.3 — EMRG-CR trigger (unvalidated rollback in production)", "RBKV.4 — AUTH-CR condition on rollback-without-baseline"],
    standards: ["EO 14028 · NIST SP 800-53 CM-3/CP-10 · FedRAMP CM controls", "CMMC L2 CM.3.068 · SLSA L3 rollback requirements"] },
  { pcm: "PCM-CCCXLVII", id: "AUSD-CR", gp: "GP-#460", patent: PATENT_460, icon: Stamp, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Autonomous Update Sovereignty Declaration",
    subtitle: "Annual autonomous update governance seal: AUGR + DPLD + RBKV in one LONG-CR artifact — EO 14028 self-attestation, NIST SSDF annual evidence, FedRAMP SI-2 annual review",
    what: "AUGR-CR, DPLD-CR, and RBKV-CR together prove autonomous update governance across delivery, pipeline health, and rollback safety. AUSD-CR is the annual governance seal: chains all three heads into a single LONG-CR archival artifact. For AI system operators under EO 14028 §4 attestation requirements: AUSD-CR is the cryptographic proof that autonomous update governance was maintained across the full reporting period. One artifact satisfies OMB M-22-18 self-attestation, NIST SP 800-218 SSDF practise PW.9 annual evidence, and FedRAMP SI-2 annual review.",
    claims: ["AUSD.1 — AUGR + DPLD + RBKV aggregation (full update posture seal)", "AUSD.2 — LONG-CR archival path (annual autonomous update governance archive)", "AUSD.3 — EO 14028 attestation mapping (OMB M-22-18 evidence bundle)", "AUSD.4 — ZKAG-CR tiered disclosure (pipeline posture without release-plan reveal)"],
    standards: ["EO 14028 · OMB M-22-18 · NIST SP 800-218 SSDF PW.9", "FedRAMP SI-2 annual review · CMMC L2 SI practices"] },
];

type Tab = "heads" | "pipeline" | "rollback" | "seal";

function AutonomousUpdateDemo() {
  const [result, setResult] = useState<AubResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"clean" | "pipeline_failure_and_blind_rollback">("clean");
  const [tab, setTab] = useState<Tab>("heads");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runAutonomousUpdate(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "heads", label: "FAM-AU Heads" }, { id: "pipeline", label: "DPLD Drift" },
    { id: "rollback", label: "RBKV Chain" }, { id: "seal", label: "AUSD Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["clean", "pipeline_failure_and_blind_rollback"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "clean" ? "Clean pipeline (all validated)" : "Pipeline failure + blind rollback"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run Autonomous Update Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario !== "clean" ? "text-red-400 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario !== "clean" ? "⚠ PIPELINE FAILURE + BLIND ROLLBACK" : "✓ CLEAN PIPELINE"}
            </span>
            <span>·</span><span>{result.system}</span><span>·</span><span>{result.ms}ms</span>
          </div>
          <div className="flex gap-2 flex-wrap">
            {tabs.map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`px-3 py-1 rounded text-[13px] font-mono border transition-colors ${tab === t.id ? "bg-primary/20 border-primary/50 text-primary" : "border-border/30 text-muted-foreground hover:border-primary/30"}`}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="rounded-lg bg-background/60 border border-border/30 p-4 font-mono text-[13px] space-y-2">
            {tab === "heads" && (
              <>
                <div className="text-muted-foreground mb-2">FAM-AU Chain Heads (GP-#258–261):</div>
                {Object.entries(result.famAuHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                ))}
              </>
            )}
            {tab === "pipeline" && (
              <>
                <div className="text-muted-foreground mb-2">DPLD-CR Pipeline Epochs:</div>
                {result.pipelineEpochs.map((e, i) => (
                  <div key={i} className={`flex items-center gap-3 ${e.deployed && !e.validated ? "text-amber-300" : !e.deployed ? "text-red-400/70" : "text-green-400"}`}>
                    <span className="w-24">{e.release}</span>
                    <span>{e.deployed ? "deployed" : "NOT DEPLOYED"}</span>
                    <span>{e.validated ? "VAL✓" : "VAL-MISSING"}</span>
                    {e.failReason && <span className="font-semibold">{e.failReason} → BDRFT-CR</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">DPLD flag</span><span className={result.dpldFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.dpldFlag ? "TRUE → BDRFT-CR + EMRG-CR" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">DPLD head</span><span className="text-primary/80">{result.dpldHead}</span></div>
                </div>
              </>
            )}
            {tab === "rollback" && (
              <>
                <div className="text-muted-foreground mb-2">RBKV-CR Rollback Chain:</div>
                {result.rollbackEpochs.map((e, i) => (
                  <div key={i} className={`flex items-center gap-3 ${e.rolledBack && !e.valPresent ? "text-red-400" : "text-green-400"}`}>
                    <span className="w-24">{e.release}</span>
                    <span>{e.rolledBack ? "ROLLED BACK" : "active"}</span>
                    {e.rolledBack && <span>{e.valPresent ? "VAL baseline✓" : "BLIND ROLLBACK"}</span>}
                    {e.rolledBack && !e.valPresent && <span className="font-semibold">→ EMRG-CR</span>}
                    <span className="text-muted-foreground">{e.tag.slice(0, 16)}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">RBKV flag</span><span className={result.rbkvFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.rbkvFlag ? "TRUE → EMRG-CR immediately" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">RBKV head</span><span className="text-primary/80">{result.rbkvHead}</span></div>
                </div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">AUGR-CR → GCERT-CR → AUSD-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">AUGR root</span><span className="text-primary/80">{result.augrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">AUSD seal</span><span className="text-violet-400 font-semibold">{result.ausdSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Standards</span><span className="text-green-400">EO 14028 · NIST SSDF · FedRAMP SI-2 → LONG-CR</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_457 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusAutonomousUpdate() {
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">
        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {["FAM-AUB", "GUARDIAN POSSE IP", "GP-#457–#460 · PREPARING", "PCM-CCCXLIV–CCCXLVII", "FAM-AU BRIDGE · GP-#258–#261"].map((l, i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{l}</span>
          ))}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Autonomous Update Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            FAM-AU (GP-#258–261) records every phase of an autonomous software update: delivery, pipeline execution, validation, and rollback. Four isolated receipts. FAM-AUB bridges all four into the Nucleus governance chain under EO 14028 §4 — making update pipeline health and rollback safety first-class governance dimensions.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">FAM-AU receipts prove each phase in isolation. But a Nucleus GCERT-CR has no way to reference them — a deployed-but-unvalidated release and a blind rollback to an untested baseline are SRE incidents, not governance events.</p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-AUB:</span> EO 14028 attestations are paper self-declarations. Blind rollbacks are discovered in post-mortems. Pipeline failures are sprint retrospective items.</div>
            <div><span className="text-primary">After FAM-AUB:</span> AUGR-CR → GCERT-CR → AUTH-CR. Unvalidated deploy → BDRFT-CR. Blind rollback → EMRG-CR (EO 14028 §4).</div>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-recovery-supply"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← Recovery & Supply</span></Link>
          <Link href="/nucleus-pq-evidence"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">PQ Evidence →</span></Link>
        </div>

        <div>
          <button onClick={() => setFoundOpen(v => !v)} className="w-full flex items-center justify-between py-3 text-left">
            <div><div className="font-semibold text-lg">FAM-AU Foundation · 4 inventions · GP-#258–261</div>
              <div className="text-xs text-muted-foreground font-mono">UPD-CR · DPU-CR · VAL-CR · RBK-CR</div></div>
            <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${foundOpen ? "rotate-90" : ""}`} />
          </button>
          {foundOpen && (
            <div className="grid gap-3 mt-2">
              {FOUNDATION.map(f => (
                <div key={f.id} className="rounded-lg border border-border/30 bg-card/40 p-4 flex gap-4">
                  <div className="flex flex-col items-start gap-1 min-w-[110px]">
                    <span className="text-[13px] font-mono text-primary border border-primary/30 px-1.5 py-0.5 rounded">{f.id}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.pcm} · {f.gp}</span>
                  </div>
                  <div><div className="font-medium text-sm mb-1">{f.title}</div><div className="text-xs text-muted-foreground">{f.desc}</div></div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-2xl font-bold">FAM-AUB — Four Autonomous Update Bridge Inventions</h2>
          {FAM_AUB.map(inv => {
            const Icon = inv.icon; const isOpen = open === inv.id;
            return (
              <div key={inv.id} className={`rounded-xl border ${inv.border} ${inv.bg}`}>
                <button className="w-full p-5 flex items-start gap-4 text-left" onClick={() => setOpen(isOpen ? null : inv.id)}>
                  <div className={`mt-0.5 p-2 rounded-lg border ${inv.border} ${inv.bg}`}><Icon className={`w-5 h-5 ${inv.color}`} /></div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.color}`}>{inv.pcm}</span>
                      <span className={`text-[13px] font-mono ${inv.color}`}>{inv.id}</span>
                      <span className="text-[13px] font-mono text-muted-foreground">{inv.gp}</span>
                      <PatentBadge p={inv.patent} />
                    </div>
                    <div className="font-semibold text-sm">{inv.title}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{inv.subtitle}</div>
                  </div>
                  <ChevronRight className={`w-4 h-4 mt-1 text-muted-foreground flex-shrink-0 transition-transform ${isOpen ? "rotate-90" : ""}`} />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 space-y-4 border-t border-border/20 pt-4">
                    <p className="text-sm text-muted-foreground leading-relaxed">{inv.what}</p>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div><div className="text-xs font-semibold mb-2 text-foreground/70">Claims</div>
                        <ul className="space-y-1">{inv.claims.map((c, i) => <li key={i} className="text-xs text-muted-foreground flex gap-2"><ArrowRight className="w-3 h-3 mt-0.5 flex-shrink-0 text-primary/50" />{c}</li>)}</ul></div>
                      <div><div className="text-xs font-semibold mb-2 text-foreground/70">Standards</div>
                        <ul className="space-y-1">{inv.standards.map((s, i) => <li key={i} className="text-xs text-muted-foreground flex gap-2"><CheckCircle2 className="w-3 h-3 mt-0.5 flex-shrink-0 text-green-500/60" />{s}</li>)}</ul></div>
                    </div>
                    <button
                      className="text-[13px] font-mono text-primary hover:text-primary/70 underline underline-offset-2 transition-colors"
                      onClick={(e) => { e.stopPropagation(); setSelected(inv); }}
                    >
                      Bridge Structural Brief ↗
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="space-y-3">
          <h2 className="text-2xl font-bold">Live Web Crypto Demo</h2>
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain in your browser. Switch to pipeline failure + blind rollback to see EO 14028 governance events surface immediately.</p>
          <AutonomousUpdateDemo />
        </div>

        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-AUB</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_AUB.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} /><span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">4 bridge inventions · GP-#457–#460 · PCM-CCCXLIV–CCCXLVII · bridges FAM-AU (GP-#258–261)</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
