import { useState, useCallback } from "react";
import { Link } from "wouter";
import { GitMerge, BarChart2, Package, Stamp, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_449, PATENT_450, PATENT_451, PATENT_452 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface LsResult {
  scenario: "on_track" | "variance_and_gap";
  program: string;
  spineHeads: { les: string; cpr: string; wpr: string; pbc: string; ctr: string };
  cprEpochs: { period: string; cv: number; sv: number; pbcAmended: boolean; tag: string }[];
  cprdHead: string; cprdFlag: boolean;
  wprEpochs: { wbs: string; closed: boolean; wprPresent: boolean; cprEntry: boolean; tag: string }[];
  wprcHead: string; wprcGap: boolean;
  lsgrRoot: string; gcertRef: string;
  lssdSeal: string;
  ms: number;
}

async function runLifecycleSpine(scenario: "on_track" | "variance_and_gap"): Promise<LsResult> {
  const t0 = performance.now();
  const program = "PROGRAM-ALPHA-PHASE-2-2026";

  const les = await h(`les:program=${program}:wbs-root=0x3A9F:baseline-date=2026-01-01`);
  const cpr = await h(`cpr:program=${program}:period=2026-Q2:bcwp=1.2M:bcws=1.3M:acwp=1.35M`);
  const wpr = await h(`wpr:program=${program}:wbs-elements=48:completed=44:period=2026-Q2`);
  const pbc = await h(`pbc:program=${program}:baseline-version=2.1:approved=2026-04-15`);
  const ctr = await h(`ctr:program=${program}:prime=CONTRACTOR-A:sub=CONTRACTOR-B:effective=2026-07-01`);
  const spineHeads = { les, cpr, wpr, pbc, ctr };

  const cprData = scenario === "variance_and_gap"
    ? [{ period: "2026-Q1", cv: -0.05, sv: -0.08, pbc: true }, { period: "2026-Q2", cv: -0.12, sv: -0.15, pbc: false }, { period: "2026-Q3", cv: -0.18, sv: -0.21, pbc: false }]
    : [{ period: "2026-Q1", cv: 0.02, sv: 0.01, pbc: true }, { period: "2026-Q2", cv: -0.03, sv: -0.02, pbc: true }, { period: "2026-Q3", cv: 0.01, sv: 0.03, pbc: true }];
  let prevCpr = cpr;
  const cprEpochs = await Promise.all(cprData.map(async (d, i) => {
    const tag = await h(`cpr-epoch:prev=${prevCpr}:period=${d.period}:cv=${d.cv}:sv=${d.sv}:pbc=${d.pbc}:ep=${i}`);
    prevCpr = tag;
    return { period: d.period, cv: d.cv, sv: d.sv, pbcAmended: d.pbc, tag };
  }));
  const cprdFlag = cprEpochs.some(e => (e.cv < -0.10 || e.sv < -0.10) && !e.pbcAmended);
  const cprdHead = await h(`cprd:cpr-head=${prevCpr}:flag=${cprdFlag}:program=${program}`);

  const wprData = scenario === "variance_and_gap"
    ? [{ wbs: "WBS-1.2", closed: true, wprPresent: true, cprEntry: true },
       { wbs: "WBS-2.4", closed: true, wprPresent: false, cprEntry: false },
       { wbs: "WBS-3.1", closed: true, wprPresent: true, cprEntry: false }]
    : [{ wbs: "WBS-1.2", closed: true, wprPresent: true, cprEntry: true },
       { wbs: "WBS-2.4", closed: true, wprPresent: true, cprEntry: true },
       { wbs: "WBS-3.1", closed: true, wprPresent: true, cprEntry: true }];
  let prevWpr = wpr;
  const wprEpochs = await Promise.all(wprData.map(async (d, i) => {
    const tag = d.closed && !d.wprPresent ? "ORPHAN_CLOSURE" : await h(`wpr-epoch:prev=${prevWpr}:wbs=${d.wbs}:cpr=${d.cprEntry}:ep=${i}`);
    if (tag !== "ORPHAN_CLOSURE") prevWpr = tag;
    return { wbs: d.wbs, closed: d.closed, wprPresent: d.wprPresent, cprEntry: d.cprEntry, tag };
  }));
  const wprcGap = wprEpochs.some(e => (e.closed && !e.wprPresent) || (e.wprPresent && !e.cprEntry));
  const wprcHead = await h(`wprc:wpr-head=${prevWpr}:gap=${wprcGap}:program=${program}`);

  const lsgrRoot = await h(`lsgr:program=${program}:les=${les}:cpr=${cpr}:wpr=${wpr}:pbc=${pbc}:ctr=${ctr}`);
  const gcertRef = await h(`gcert-evidence:lsgr=${lsgrRoot}:program=${program}`);
  const lssdSeal = await h(`lssd:lsgr=${lsgrRoot}:cprd=${cprdHead}:wprc=${wprcHead}:period=2026-Q3:standards=ANSI-EIA-748-CMII`);

  return { scenario, program, spineHeads, cprEpochs, cprdHead, cprdFlag, wprEpochs, wprcHead, wprcGap, lsgrRoot, gcertRef, lssdSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { id: "LES-CR", pcm: "PCM-CCIX",  gp: "GP-#322", title: "Lifecycle Spine Anchor", desc: "WBS root anchor receipt — establishes the immutable baseline spine from which all lifecycle evidence is derived." },
  { id: "CPR-CR", pcm: "PCM-CCX",   gp: "GP-#323", title: "Cost/Schedule Performance Receipt", desc: "EVMS-aligned earned value receipt: BCWP, BCWS, ACWP, CV, SV per reporting period." },
  { id: "WPR-CR", pcm: "PCM-CCXI",  gp: "GP-#324", title: "Work Package Completion Receipt", desc: "Records work package closure evidence — WBS element completion with supporting artifact anchors." },
  { id: "PBC-CR", pcm: "PCM-CCXII", gp: "GP-#325", title: "Planned Baseline Change Receipt", desc: "Records baseline amendment approvals — version, authority, scope change, effective date." },
  { id: "CTR-CR", pcm: "PCM-CCXIII", gp: "GP-#326", title: "Contract Transition Receipt", desc: "Records prime-to-subcontractor transitions, novation events, and contract continuity anchors." },
];

const FAM_LS = [
  { pcm: "PCM-CCCXXXVI", id: "LSGR-CR", gp: "GP-#449", patent: PATENT_449, icon: GitMerge, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Lifecycle Spine Governance Root",
    subtitle: "Aggregates LES + CPR + WPR + PBC + CTR heads into a single GCERT-CR bridge — project lifecycle evidence enters the Nucleus governance chain",
    what: "The PCM Lifecycle Evidence Spine (LES/CPR/WPR/PBC/CTR, GP-#322–#326) provides EVMS-aligned project lifecycle receipts. No primitive aggregates the spine chain heads into a Nucleus governance root. LSGR-CR is that root: binds all five heads into a single GCERT-CR bridge. Project lifecycle evidence — baseline, earned value, work packages, baseline changes, contract transitions — is now a first-class dimension of the Nucleus governance chain, enabling lifecycle-aware AI governance for programmes developing or deploying AI systems.",
    claims: ["LSGR.1 — LES spine binding (lifecycle anchor in governance root)", "LSGR.2 — CPR/WPR aggregation (earned value + work package chain)", "LSGR.3 — PBC/CTR transition binding (baseline change + contract transition)", "LSGR.4 — GCERT-CR reference path (lifecycle evidence in governance chain)"],
    standards: ["ANSI EIA-748 EVMS · CMII process framework · FAR 52.234-4", "DFARS 252.234-7002 · DoD 5000.85 · DoD EVMIG"] },
  { pcm: "PCM-CCCXXXVII", id: "CPRD-CR", gp: "GP-#450", patent: PATENT_450, icon: BarChart2, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Cost/Schedule Performance Drift Receipt",
    subtitle: "Chains consecutive CPR-CR epochs — sustained CV/SV variance without PBC amendment triggers BDRFT-CR; budget overruns are governance events, not PMR findings",
    what: "CPR-CR records cost and schedule performance at a point in time. But project performance drifts — cost variance accumulates, schedule slippage compounds. No primitive chains consecutive CPR-CR receipts into a drift verifier feeding BDRFT-CR. CPRD-CR chains consecutive CPR-CR epochs, monitors CV and SV trends, and feeds into BDRFT-CR as a lifecycle performance dimension. Sustained negative variance without a corresponding PBC-CR baseline amendment becomes a provable governance event triggering EMRG-CR. Budget overruns are governance events, not findings discovered at the next Program Management Review.",
    claims: ["CPRD.1 — CPR epoch binding (consecutive earned value coverage)", "CPRD.2 — CV/SV trend detection (drift accumulation metric)", "CPRD.3 — BDRFT-CR integration (lifecycle performance as governance dimension)", "CPRD.4 — EMRG-CR trigger on PBC-unamended negative variance threshold"],
    standards: ["ANSI EIA-748 EVMS §6/9 · DFARS 252.234-7002 · DoD EVMIG", "FAR 52.234-4 · DoD 5000.85 Lifecycle"] },
  { pcm: "PCM-CCCXXXVIII", id: "WPRC-CR", gp: "GP-#451", patent: PATENT_451, icon: Package, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Work Package Receipt Chain Continuity",
    subtitle: "Chains consecutive WPR-CR epochs — WBS elements closed without WPR receipts and WPR receipts without CPR entries are provable earned-value integrity deficiencies",
    what: "WPR-CR records work package completion evidence. But work package chains can be gapped — a WBS element is closed without a WPR-CR, or a WPR-CR is produced without a corresponding CPR-CR entry. No primitive chains consecutive WPR-CR receipts into a continuity verifier. WPRC-CR chains consecutive WPR-CR epochs, detects WBS elements closed without WPR-CR receipts (orphaned completions), and WPR-CR receipts without CPR-CR entries (unrecorded earned value). Both are first-class governance events — earned value integrity is now provable, not dependent on quarterly PMO review.",
    claims: ["WPRC.1 — WPR epoch binding (consecutive work-package coverage)", "WPRC.2 — WBS orphan detection (closure without WPR receipt)", "WPRC.3 — CPR cross-check (WPR without CPR entry as governance event)", "WPRC.4 — EMRG-CR trigger on earned-value chain gap"],
    standards: ["ANSI EIA-748 EVMS §5 · DoD EVMIG §4.2 · FAR 52.234-4", "CMII Process Framework · DFARS 252.234-7002"] },
  { pcm: "PCM-CCCXXXIX", id: "LSSD-CR", gp: "GP-#452", patent: PATENT_452, icon: Stamp, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Lifecycle Spine Sovereignty Declaration",
    subtitle: "Annual lifecycle governance seal: LSGR + CPRD + WPRC in one LONG-CR artifact — EVMS annual surveillance, CMII compliance, DoD 5000.85 evidence bundle",
    what: "LSGR-CR, CPRD-CR, and WPRC-CR together prove lifecycle governance across spine continuity, performance drift, and earned-value integrity. LSSD-CR is the annual lifecycle governance seal: chains all three heads into a single LONG-CR archival artifact. For programme offices and prime contractors: LSSD-CR is the cryptographic proof that project lifecycle governance was maintained across the full reporting period. One artifact satisfies EVMS annual surveillance, CMII process compliance, and DoD 5000.85 lifecycle evidence requirements.",
    claims: ["LSSD.1 — LSGR + CPRD + WPRC aggregation (full lifecycle posture seal)", "LSSD.2 — LONG-CR archival path (annual lifecycle governance archive)", "LSSD.3 — EVMS surveillance mapping (ANSI EIA-748 compliance evidence bundle)", "LSSD.4 — ZKAG-CR tiered disclosure (programme posture without WBS reveal)"],
    standards: ["ANSI EIA-748 EVMS · DoD 5000.85 · CMII · FAR 52.234-4", "DFARS 252.234-7002 · DoD EVMIG annual surveillance"] },
];

type Tab = "spine" | "cpr" | "wpr" | "seal";

function LifecycleSpineDemo() {
  const [result, setResult] = useState<LsResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"on_track" | "variance_and_gap">("on_track");
  const [tab, setTab] = useState<Tab>("spine");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runLifecycleSpine(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "spine", label: "Spine Heads" }, { id: "cpr", label: "CPRD Variance" },
    { id: "wpr", label: "WPRC Chain" }, { id: "seal", label: "LSSD Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["on_track", "variance_and_gap"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "on_track" ? "On track (CV/SV healthy)" : "Variance + WPR gap"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run Lifecycle Spine Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario === "variance_and_gap" ? "text-amber-300 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario === "variance_and_gap" ? "⚠ VARIANCE + WPR GAP" : "✓ ON TRACK"}
            </span>
            <span>·</span><span>{result.program}</span>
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
            {tab === "spine" && (
              <>
                <div className="text-muted-foreground mb-2">LES Spine Heads (GP-#322–#326):</div>
                {Object.entries(result.spineHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                ))}
              </>
            )}
            {tab === "cpr" && (
              <>
                <div className="text-muted-foreground mb-2">CPRD-CR Cost/Schedule Variance Epochs:</div>
                {result.cprEpochs.map((e, i) => (
                  <div key={i} className={`flex items-center gap-3 ${(e.cv < -0.10 || e.sv < -0.10) && !e.pbcAmended ? "text-amber-300" : "text-green-400"}`}>
                    <span className="w-16">{e.period}</span>
                    <span>CV={e.cv >= 0 ? "+" : ""}{(e.cv * 100).toFixed(0)}%</span>
                    <span>SV={e.sv >= 0 ? "+" : ""}{(e.sv * 100).toFixed(0)}%</span>
                    {e.pbcAmended ? <span>PBC✓</span> : <span className="text-muted-foreground">no PBC</span>}
                    {(e.cv < -0.10 || e.sv < -0.10) && !e.pbcAmended && <span className="font-semibold">→ BDRFT-CR</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">CPRD flag</span><span className={result.cprdFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.cprdFlag ? "TRUE → BDRFT-CR + EMRG-CR" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">CPRD head</span><span className="text-primary/80">{result.cprdHead}</span></div>
                </div>
              </>
            )}
            {tab === "wpr" && (
              <>
                <div className="text-muted-foreground mb-2">WPRC-CR Work Package Continuity:</div>
                {result.wprEpochs.map((e, i) => (
                  <div key={i} className={`flex items-center gap-3 ${(!e.wprPresent || !e.cprEntry) ? "text-red-400" : "text-green-400"}`}>
                    <span className="w-16">{e.wbs}</span>
                    <span>{e.closed ? "closed" : "open"}</span>
                    <span>{e.wprPresent ? "WPR✓" : "WPR-MISSING"}</span>
                    <span>{e.cprEntry ? "CPR✓" : "CPR-MISSING"}</span>
                    {(!e.wprPresent || !e.cprEntry) && <span className="font-semibold">INTEGRITY GAP</span>}
                    <span className="text-muted-foreground">{e.tag.slice(0, 12)}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">WPRC gap</span><span className={result.wprcGap ? "text-red-400 font-semibold" : "text-green-400"}>{result.wprcGap ? "TRUE → EMRG-CR triggered" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">WPRC head</span><span className="text-cyan-300/80">{result.wprcHead}</span></div>
                </div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">LSGR-CR → GCERT-CR → LSSD-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">LSGR root</span><span className="text-primary/80">{result.lsgrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">LSSD seal</span><span className="text-violet-400 font-semibold">{result.lssdSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Standards</span><span className="text-green-400">ANSI EIA-748 · CMII → LONG-CR</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_449 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusLifecycleSpine() {
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">

        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {["FAM-LS", "GUARDIAN POSSE IP", "GP-#449–#452 · PREPARING", "PCM-CCCXXXVI–CCCXXXIX", "PCM LES BRIDGE · GP-#322–#326"].map((label, i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{label}</span>
          ))}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Lifecycle Evidence Spine Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            The PCM Lifecycle Evidence Spine (GP-#322–#326) produces EVMS-aligned receipts for every phase of a programme: WBS anchor, earned value, work packages, baseline changes, and contract transitions. FAM-LS bridges all five into the Nucleus governance chain — making lifecycle performance a first-class governance dimension.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">
            PCM lifecycle receipts prove earned value, work package completion, and baseline integrity at the event level. But a Nucleus GCERT-CR has no way to reference them — programme performance lives in PMO spreadsheets, not the governance chain.
          </p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-LS:</span> Budget overruns are PMR findings. Orphaned work package closures are discovered in annual EVMS surveillance. Neither is a governance event.</div>
            <div><span className="text-primary">After FAM-LS:</span> LSGR-CR → GCERT-CR → AUTH-CR. CV variance without PBC amendment triggers BDRFT-CR. WPR gaps trigger EMRG-CR immediately.</div>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-sap-bridge"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← SAP Bridge</span></Link>
          <Link href="/nucleus-recovery-supply"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">Recovery & Supply →</span></Link>
        </div>

        <div>
          <button onClick={() => setFoundOpen(v => !v)} className="w-full flex items-center justify-between py-3 text-left">
            <div className="space-y-0.5">
              <div className="font-semibold text-lg flex items-center gap-2">PCM Lifecycle Evidence Spine Foundation <span className="text-sm font-normal text-muted-foreground">· 5 inventions · GP-#322–#326</span></div>
              <div className="text-xs text-muted-foreground font-mono">LES-CR · CPR-CR · WPR-CR · PBC-CR · CTR-CR</div>
            </div>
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
          <h2 className="text-2xl font-bold">FAM-LS — Four Lifecycle Spine Bridge Inventions</h2>
          {FAM_LS.map(inv => {
            const Icon = inv.icon;
            const isOpen = open === inv.id;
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
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain in your browser. Switch to variance + gap to see cost overrun and orphaned work package governance events.</p>
          <LifecycleSpineDemo />
        </div>

        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-LS</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_LS.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} />
                <span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">
            4 bridge inventions · GP-#449–#452 · PCM-CCCXXXVI–CCCXXXIX · stage: preparing
          </div>
        </div>

      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
