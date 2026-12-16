import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Settings, GitBranch, ShieldCheck, Scroll, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_433, PATENT_434, PATENT_435, PATENT_436 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface CiResult {
  scenario: "clean" | "drift_and_incident";
  system: string;
  cmHeads: { cfg: string; chg: string; dft: string; cab: string };
  irHeads: { inc: string; ctn: string; evd: string; rca: string };
  dftEpochs: { epoch: number; planned: boolean; cabApproved: boolean; tag: string }[];
  cgdvDrift: number; cgdvHead: string; cgdvFlag: boolean;
  incChain: { epoch: number; orphan: boolean; rcaTag: string }[];
  isgvHead: string; isgvGap: boolean;
  cigrRoot: string; gcertRef: string;
  ciclSeal: string;
  ms: number;
}

async function runCiGov(scenario: "clean" | "drift_and_incident"): Promise<CiResult> {
  const t0 = performance.now();
  const system = "AI-INFERENCE-SVC-PROD-01";

  const cfg = await h(`cfg:sys=${system}:baseline-sha=0x3f9a:epoch=1`);
  const chg = await h(`chg:sys=${system}:planned=2:cab-approved=2:period=2026-Q3`);
  const dft = await h(`dft:sys=${system}:unplanned=${scenario === "drift_and_incident" ? 1 : 0}:cab-bypass=${scenario === "drift_and_incident"}`);
  const cab = await h(`cab:sys=${system}:quorum=3:approved=true`);
  const cmHeads = { cfg, chg, dft, cab };

  const inc = await h(`inc:sys=${system}:detected=${scenario === "drift_and_incident"}:severity=${scenario === "drift_and_incident" ? "HIGH" : "NONE"}`);
  const ctn = await h(`ctn:sys=${system}:contained=${scenario === "drift_and_incident"}:isolation-time-min=12`);
  const evd = await h(`evd:sys=${system}:artifacts-preserved=true:chain-intact=true`);
  const rca = await h(`rca:sys=${system}:root-cause=${scenario === "drift_and_incident" ? "config-drift" : "none"}:remediation=patched`);
  const irHeads = { inc, ctn, evd, rca };

  // DFT epochs
  const dftData = scenario === "drift_and_incident"
    ? [{ planned: true, cab: true }, { planned: false, cab: false }, { planned: true, cab: true }, { planned: false, cab: false }]
    : [{ planned: true, cab: true }, { planned: true, cab: true }, { planned: true, cab: true }, { planned: true, cab: true }];
  let prevDft = dft;
  const dftEpochs = await Promise.all(dftData.map(async (d, i) => {
    const tag = await h(`dft-epoch:prev=${prevDft}:planned=${d.planned}:cab=${d.cab}:ep=${i}`);
    prevDft = tag;
    return { epoch: i + 1, planned: d.planned, cabApproved: d.cab, tag };
  }));
  const unplannedCount = dftEpochs.filter(e => !e.planned).length;
  const cgdvDrift = unplannedCount / dftEpochs.length;
  const cgdvFlag = cgdvDrift > 0.25;
  const cgdvHead = await h(`cgdv:dft-head=${prevDft}:unplanned=${unplannedCount}:ratio=${cgdvDrift.toFixed(2)}:flag=${cgdvFlag}`);

  // ISGV incident chain
  const incData = scenario === "drift_and_incident"
    ? [{ orphan: false }, { orphan: true }, { orphan: false }]
    : [{ orphan: false }, { orphan: false }];
  let prevRca = rca;
  const incChain = await Promise.all(incData.map(async (d, i) => {
    const rcaTag = d.orphan ? "ORPHAN_NO_RCA" : await h(`rca-epoch:prev=${prevRca}:ep=${i}:resolved=true`);
    if (!d.orphan) prevRca = rcaTag;
    return { epoch: i + 1, orphan: d.orphan, rcaTag };
  }));
  const isgvGap = incChain.some(e => e.orphan);
  const isgvHead = await h(`isgv:rca-head=${prevRca}:gap=${isgvGap}:incidents=${incChain.length}`);

  const cigrRoot = await h(`cigr:sys=${system}:cfg=${cfg}:chg=${chg}:dft=${dft}:cab=${cab}:inc=${inc}:ctn=${ctn}:evd=${evd}:rca=${rca}`);
  const gcertRef = await h(`gcert-evidence:cigr=${cigrRoot}:sys=${system}`);
  const ciclSeal = await h(`cicl:cigr=${cigrRoot}:cgdv=${cgdvHead}:isgv=${isgvHead}:period=2026-Q3:cmmc-l2=true`);

  return { scenario, system, cmHeads, irHeads, dftEpochs, cgdvDrift, cgdvHead, cgdvFlag, incChain, isgvHead, isgvGap, cigrRoot, gcertRef, ciclSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { fam: "FAM-CM", pcm: "PCM-CXXI–CXXIV", gp: "GP-#226–229", title: "Config Management", desc: "Configuration state receipt, planned change receipt, unplanned drift receipt, CAB approval receipt — CMII-aligned." },
  { fam: "FAM-IR", pcm: "PCM-CXXV–CXXVIII", gp: "GP-#230–233", title: "Incident Response", desc: "Incident detection, containment, evidence preservation, root cause analysis — per-incident CRTA chain." },
];

const FAM_CI = [
  { pcm: "PCM-CCCXX", id: "CIGR-CR", gp: "GP-#433", patent: PATENT_433, icon: Settings, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Config/Incident Governance Root",
    subtitle: "Aggregates FAM-CM config heads + FAM-IR incident heads into a single GCERT-CR bridge — config state and incident history become first-class governance dimensions",
    what: "FAM-CM (CFG/CHG/DFT/CAB, GP-#226–#229) captures configuration state, planned changes, unplanned drift, and CAB approvals. FAM-IR (INC/CTN/EVD/RCA, GP-#230–#233) captures incident detection, containment, evidence preservation, and root cause analysis. Both families produce receipts independently — but no primitive aggregates them into a Nucleus governance root. CIGR-CR binds FAM-CM config heads + FAM-IR incident heads into a single GCERT-CR bridge, with temporal alignment binding — incidents are cross-referenced to their nearest config change, closing the gap between the two evidence families.",
    claims: ["CIGR.1 — FAM-CM aggregation (config state + CAB approval chain)", "CIGR.2 — FAM-IR aggregation (incident + containment + RCA chain)", "CIGR.3 — temporal alignment (incident-to-config correlation binding)", "CIGR.4 — GCERT-CR reference path (config+incident in governance chain)"],
    standards: ["NIST SP 800-53 CM/IR · CMMC L2 CM.L2/IR.L2 practices", "ISO/IEC 27001 A.12 · EU AI Act Art. 9 · ITIL v4 change/incident"] },
  { pcm: "PCM-CCCXXI", id: "CGDV-CR", gp: "GP-#434", patent: PATENT_434, icon: GitBranch, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Config Governance Drift Verifier",
    subtitle: "Chains consecutive DFT-CR epochs — unplanned drift ratio and CAB bypass events feed BDRFT-CR, making config drift a provable governance event not a silent audit gap",
    what: "DFT-CR (PCM-CXXIII) records unplanned configuration drift events. CHG-CR (PCM-CXXII) records planned changes with CAB approval. But drift is currently an isolated event — there is no primitive that chains consecutive DFT-CR receipts into a continuous drift verifier feeding BDRFT-CR. CGDV-CR chains consecutive DFT-CR epochs, computes the planned-vs-unplanned change ratio, and feeds into BDRFT-CR as a configuration health dimension. High unplanned-drift frequency or CAB-bypass events trigger EMRG-CR, making config drift a provable governance event rather than a silent audit gap discovered in an annual review.",
    claims: ["CGDV.1 — DFT epoch binding (consecutive drift coverage)", "CGDV.2 — planned vs. unplanned ratio (change governance health metric)", "CGDV.3 — BDRFT-CR integration (config drift as governance dimension)", "CGDV.4 — EMRG-CR trigger on CAB-bypass or high-drift threshold"],
    standards: ["NIST SP 800-53 CM-3/CM-4 · CMMC L2 CM.L2-3.4.1", "ITIL v4 Change Enablement · ISO/IEC 27001 A.12.1.2"] },
  { pcm: "PCM-CCCXXII", id: "ISGV-CR", gp: "GP-#435", patent: PATENT_435, icon: ShieldCheck, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Incident Sovereignty Verifier",
    subtitle: "Chains consecutive RCA-CR heads — orphaned incidents (no containment or RCA receipt) trigger EMRG-CR; missing incident evidence is a provable governance deficiency",
    what: "INC-CR, CTN-CR, EVD-CR, and RCA-CR form a per-incident evidence chain. But across multiple incidents the chain is discontinuous — there is no primitive that proves the incident response program itself has maintained governance continuity. An incident without a containment receipt or an RCA without an evidence preservation receipt are silent audit gaps, not governance events. ISGV-CR chains consecutive RCA-CR heads, detects orphaned incidents (incidents without containment or RCA receipts), and feeds into EMRG-CR when the incident governance chain is gapped. Missing incident evidence is now a provable governance deficiency, not a finding discovered at the annual audit.",
    claims: ["ISGV.1 — RCA epoch binding (consecutive incident chain coverage)", "ISGV.2 — orphan detection (incident without containment/RCA receipt)", "ISGV.3 — EMRG-CR trigger on gapped incident chain", "ISGV.4 — CIGR-CR integration (incident sovereignty in governance root)"],
    standards: ["NIST SP 800-61r3 · CMMC L2 IR.L2-3.6.1/3.6.2", "ISO/IEC 27035 · EU AI Act Art. 9 incident management"] },
  { pcm: "PCM-CCCXXIII", id: "CICL-CR", gp: "GP-#436", patent: PATENT_436, icon: Scroll, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Config/Incident Compliance Lifecycle Receipt",
    subtitle: "Annual compliance seal: CIGR + CGDV + ISGV in one LONG-CR artifact — CMMC L2 CM/IR evidence bundle, one check for the whole period",
    what: "CIGR-CR, CGDV-CR, and ISGV-CR together prove config+incident governance across state, drift, and sovereignty. CICL-CR is the annual compliance lifecycle seal: chains CIGR-CR root + CGDV-CR drift head + ISGV-CR incident sovereignty head into a single LONG-CR archival artifact. Compliance lifecycle evidence maps CICL-CR into NIST 800-53 CM/IR control evidence bundles, satisfying CMMC L2 CM.L2/IR.L2 practices. For AI systems under continuous delivery: CICL-CR proves governance across the full change and incident history of the deployment period — one artifact, one cryptographic check, full compliance evidence.",
    claims: ["CICL.1 — CIGR + CGDV + ISGV aggregation (full posture seal)", "CICL.2 — CMMC L2 CM/IR evidence mapping (CM.L2-3.4.1 through IR.L2-3.6.2)", "CICL.3 — LONG-CR archival path (annual config/incident archive)", "CICL.4 — ZKAG-CR tiered disclosure (change history without IP reveal)"],
    standards: ["NIST SP 800-53 CM/IR · CMMC L2 CM.L2/IR.L2", "EU AI Act Art. 12/43 · ISO/IEC 27001 A.12/A.16"] },
];

type Tab = "cm" | "drift" | "incident" | "seal";

function CiGovDemo() {
  const [result, setResult] = useState<CiResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"clean" | "drift_and_incident">("clean");
  const [tab, setTab] = useState<Tab>("cm");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runCiGov(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "cm", label: "CM/IR Heads" }, { id: "drift", label: "CGDV Drift" },
    { id: "incident", label: "ISGV Chain" }, { id: "seal", label: "CICL Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["clean", "drift_and_incident"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "clean" ? "Clean (all CAB approved)" : "Drift + Incident (CAB bypass)"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run CI Gov Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario === "drift_and_incident" ? "text-amber-300 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario === "drift_and_incident" ? "⚠ DRIFT + INCIDENT" : "✓ CLEAN"}
            </span>
            <span>·</span><span>{result.system}</span>
            <span>·</span><span>{result.ms}ms</span>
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
            {tab === "cm" && (
              <>
                <div className="text-muted-foreground mb-2">FAM-CM Config Heads:</div>
                {Object.entries(result.cmHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                ))}
                <div className="text-muted-foreground mb-1 mt-3">FAM-IR Incident Heads:</div>
                {Object.entries(result.irHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-cyan-300/80">{v}</span></div>
                ))}
              </>
            )}
            {tab === "drift" && (
              <>
                <div className="text-muted-foreground mb-2">CGDV-CR Config Drift Epochs:</div>
                {result.dftEpochs.map(e => (
                  <div key={e.epoch} className={`flex items-center gap-3 ${!e.planned || !e.cabApproved ? "text-amber-300" : "text-green-400"}`}>
                    <span>ep{e.epoch}</span>
                    <span>{e.planned ? "planned" : "UNPLANNED"}</span>
                    <span>{e.cabApproved ? "CAB✓" : "CAB-BYPASS"}</span>
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">Unplanned ratio</span><span className={result.cgdvDrift > 0.25 ? "text-amber-300" : "text-green-400"}>{(result.cgdvDrift * 100).toFixed(0)}%</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">CGDV flag</span><span className={result.cgdvFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.cgdvFlag ? "TRUE → BDRFT-CR EVENT" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">CGDV head</span><span className="text-primary/80">{result.cgdvHead}</span></div>
                </div>
              </>
            )}
            {tab === "incident" && (
              <>
                <div className="text-muted-foreground mb-2">ISGV-CR Incident Chain:</div>
                {result.incChain.map(e => (
                  <div key={e.epoch} className={`flex items-center gap-3 ${e.orphan ? "text-red-400" : "text-green-400"}`}>
                    <span>inc{e.epoch}</span>
                    <span>{e.orphan ? "ORPHAN — no RCA receipt" : "resolved"}</span>
                    <span className="text-muted-foreground">{e.rcaTag.slice(0, 16)}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">Sovereignty gap</span><span className={result.isgvGap ? "text-red-400 font-semibold" : "text-green-400"}>{result.isgvGap ? "TRUE → EMRG-CR triggered" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">ISGV head</span><span className="text-cyan-300/80">{result.isgvHead}</span></div>
                </div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">CIGR-CR → GCERT-CR → CICL-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">CIGR root</span><span className="text-primary/80">{result.cigrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">CICL seal</span><span className="text-violet-400 font-semibold">{result.ciclSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">CMMC L2</span><span className="text-green-400">CM.L2 + IR.L2 evidence bundle → LONG-CR</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_433 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusCiGov() {
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">

        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {[["FAM-CI", null], ["GUARDIAN POSSE IP", null], ["GP-#433–#436 · PREPARING", null], ["PCM-CCCXX–CCCXXIII", null]].map(([label], i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{label}</span>
          ))}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Config/Incident Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            FAM-CM captures every configuration change. FAM-IR captures every incident. Both produce receipts independently — but they exist in parallel compliance silos, not in the governance chain. FAM-CI bridges them both into GCERT-CR, making config drift and incidents first-class governance events.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">
            FAM-CM and FAM-IR receipts prove config and incident compliance at the event level. But a Nucleus GCERT-CR has no way to reference them — config drift and incidents are parallel audit artifacts, not governance chain dimensions.
          </p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-CI:</span> "We have change management and incident response" is a process claim, not a cryptographic fact. CAB bypasses and orphaned incidents are silent audit gaps.</div>
            <div><span className="text-primary">After FAM-CI:</span> CIGR-CR → GCERT-CR → AUTH-CR. Config drift and incident sovereignty gaps trigger BDRFT-CR and EMRG-CR automatically.</div>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-codec-gov"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← Codec Gov</span></Link>
          <Link href="/nucleus-zeroclaw-gov"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">SpiderClaw Gov →</span></Link>
        </div>

        <div>
          <button onClick={() => setFoundOpen(v => !v)} className="w-full flex items-center justify-between py-3 text-left group">
            <div className="space-y-0.5">
              <div className="font-semibold text-lg flex items-center gap-2">Config Management & Incident Response Foundation <span className="text-sm font-normal text-muted-foreground">· 2 evidence families</span></div>
              <div className="text-xs text-muted-foreground font-mono">FAM-CM · FAM-IR</div>
            </div>
            <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${foundOpen ? "rotate-90" : ""}`} />
          </button>
          {foundOpen && (
            <div className="grid gap-3 mt-2">
              {FOUNDATION.map(f => (
                <div key={f.fam} className="rounded-lg border border-border/30 bg-card/40 p-4 flex gap-4">
                  <div className="flex flex-col items-start gap-1 min-w-[100px]">
                    <span className="text-[13px] font-mono text-primary border border-primary/30 px-1.5 py-0.5 rounded">{f.fam}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.pcm}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.gp}</span>
                  </div>
                  <div>
                    <div className="font-medium text-sm mb-1">{f.title}</div>
                    <div className="text-xs text-muted-foreground">{f.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-2xl font-bold">FAM-CI — Four Config/Incident Governance Bridge Inventions</h2>
          {FAM_CI.map(inv => {
            const Icon = inv.icon;
            const isOpen = open === inv.id;
            return (
              <div key={inv.id} className={`rounded-xl border ${inv.border} ${inv.bg} transition-colors`}>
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
                      <div>
                        <div className="text-xs font-semibold mb-2 text-foreground/70">Claims</div>
                        <ul className="space-y-1">{inv.claims.map((c, i) => <li key={i} className="text-xs text-muted-foreground flex gap-2"><ArrowRight className="w-3 h-3 mt-0.5 flex-shrink-0 text-primary/50" />{c}</li>)}</ul>
                      </div>
                      <div>
                        <div className="text-xs font-semibold mb-2 text-foreground/70">Standards</div>
                        <ul className="space-y-1">{inv.standards.map((s, i) => <li key={i} className="text-xs text-muted-foreground flex gap-2"><CheckCircle2 className="w-3 h-3 mt-0.5 flex-shrink-0 text-green-500/60" />{s}</li>)}</ul>
                      </div>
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
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain in your browser. Switch to drift + incident to see CAB bypass governance events and orphaned incident detection.</p>
          <CiGovDemo />
        </div>

        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-CI</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_CI.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} />
                <span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">
            4 bridge inventions · patents GP-#433–#436 · PCM-CCCXX–CCCXXIII · stage: preparing
          </div>
        </div>

      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
