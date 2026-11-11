import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Lock, Eye, UserCheck, Stamp, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_445, PATENT_446, PATENT_447, PATENT_448 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface SapResult {
  scenario: "compliant" | "ntk_creep_and_missing_debrief";
  program: string;
  famSpHeads: { par: string; ind: string; ntk: string; deb: string };
  ntkEpochs: { epoch: number; compartment: string; scope: string; expanded: boolean; parAmended: boolean; tag: string }[];
  ntkdHead: string; ntkdFlag: boolean;
  debEpochs: { epoch: number; personnel: string; terminated: boolean; debriefed: boolean; tag: string }[];
  debdHead: string; debdFlag: boolean;
  sbgrRoot: string; gcertRef: string;
  sbsdSeal: string;
  ms: number;
}

async function runSapBridge(scenario: "compliant" | "ntk_creep_and_missing_debrief"): Promise<SapResult> {
  const t0 = performance.now();
  const program = "SAP-PROGRAM-BRAVO-2026";

  const par = await h(`par:program=${program}:compartments=3:access-count=12:par-version=2.1`);
  const ind = await h(`ind:program=${program}:indoc-sessions=12:all-completed=true`);
  const ntk = await h(`ntk:program=${program}:compartment=ALPHA:scope=SENSOR-DATA:assertion=ok`);
  const deb = await h(`deb:program=${program}:debrief-sessions=8:completeness=100pct`);
  const famSpHeads = { par, ind, ntk, deb };

  const ntkData = scenario === "ntk_creep_and_missing_debrief"
    ? [{ comp: "ALPHA", scope: "SENSOR-DATA", expanded: false, par: true },
       { comp: "ALPHA", scope: "SENSOR-DATA+COMMS", expanded: true, par: false },
       { comp: "BRAVO", scope: "ANALYSIS", expanded: true, par: false }]
    : [{ comp: "ALPHA", scope: "SENSOR-DATA", expanded: false, par: true },
       { comp: "ALPHA", scope: "SENSOR-DATA", expanded: false, par: true },
       { comp: "ALPHA", scope: "SENSOR-DATA", expanded: false, par: true }];
  let prevNtk = ntk;
  const ntkEpochs = await Promise.all(ntkData.map(async (d, i) => {
    const tag = await h(`ntk-epoch:prev=${prevNtk}:comp=${d.comp}:scope=${d.scope}:expanded=${d.expanded}:par=${d.par}:ep=${i}`);
    prevNtk = tag;
    return { epoch: i + 1, compartment: d.comp, scope: d.scope, expanded: d.expanded, parAmended: d.par, tag };
  }));
  const ntkdFlag = ntkEpochs.some(e => e.expanded && !e.parAmended);
  const ntkdHead = await h(`ntkd:ntk-head=${prevNtk}:flag=${ntkdFlag}:program=${program}`);

  const debData = scenario === "ntk_creep_and_missing_debrief"
    ? [{ personnel: "ANALYST-01", terminated: true, debriefed: true },
       { personnel: "ANALYST-02", terminated: true, debriefed: false },
       { personnel: "ANALYST-03", terminated: false, debriefed: false }]
    : [{ personnel: "ANALYST-01", terminated: true, debriefed: true },
       { personnel: "ANALYST-02", terminated: true, debriefed: true },
       { personnel: "ANALYST-03", terminated: true, debriefed: true }];
  let prevDeb = deb;
  const debEpochs = await Promise.all(debData.map(async (d, i) => {
    const tag = d.terminated && !d.debriefed ? "MISSING_DEBRIEF" : await h(`deb-epoch:prev=${prevDeb}:personnel=${d.personnel}:ep=${i}`);
    if (tag !== "MISSING_DEBRIEF") prevDeb = tag;
    return { epoch: i + 1, personnel: d.personnel, terminated: d.terminated, debriefed: d.debriefed, tag };
  }));
  const debdFlag = debEpochs.some(e => e.terminated && !e.debriefed);
  const debdHead = await h(`debd:deb-head=${prevDeb}:gap=${debdFlag}:program=${program}`);

  const sbgrRoot = await h(`sbgr:program=${program}:par=${par}:ind=${ind}:ntk=${ntk}:deb=${deb}`);
  const gcertRef = await h(`gcert-evidence:sbgr=${sbgrRoot}:program=${program}`);
  const sbsdSeal = await h(`sbsd:sbgr=${sbgrRoot}:ntkd=${ntkdHead}:debd=${debdHead}:period=2026-Q3:regs=DoD5205-SEAD6-EO13526`);

  return { scenario, program, famSpHeads, ntkEpochs, ntkdHead, ntkdFlag, debEpochs, debdHead, debdFlag, sbgrRoot, gcertRef, sbsdSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { id: "PAR-CR", pcm: "PCM-CLXV", gp: "GP-#270", title: "Program Access Requirement Receipt", desc: "Records Program Access Requirements: compartment definitions, access levels, approved personnel list, PAR version." },
  { id: "IND-CR", pcm: "PCM-CLXVI", gp: "GP-#271", title: "Indoctrination Receipt", desc: "Records SAP indoctrination completion — personnel acknowledged compartment rules and classification guidance." },
  { id: "NTK-CR", pcm: "PCM-CLXVII", gp: "GP-#272", title: "Need-to-Know Assertion Receipt", desc: "Records need-to-know assertion at access grant — compartment scope, duty assignment, authorising official." },
  { id: "DEB-CR", pcm: "PCM-CLXVIII", gp: "GP-#273", title: "Debriefing Chain Receipt", desc: "Records SAP debriefing completion at access termination — personnel debriefed, date, authorising official." },
];

const FAM_SB = [
  { pcm: "PCM-CCCXXXII", id: "SBGR-CR", gp: "GP-#445", patent: PATENT_445, icon: Lock, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "SAP Bridge Governance Root",
    subtitle: "Aggregates PAR + IND + NTK + DEB heads into a single GCERT-CR bridge — SAP program access, indoctrination, NTK, and debriefing enter the Nucleus governance chain",
    what: "FAM-SP (PAR/IND/NTK/DEB, GP-#270–#273) produces Special Access Program receipts under DoD 5205.07 Vol 1–4. No primitive aggregates the FAM-SP chain heads into a Nucleus governance root. SBGR-CR is that root: binds PAR-CR + IND-CR + NTK-CR + DEB-CR into a single GCERT-CR bridge. SAP program access, indoctrination status, need-to-know assertions, and debriefing completeness are now first-class dimensions of the Nucleus governance chain — the first SAP governance artifact with a cryptographic reference path to GCERT-CR, AUTH-CR, and LONG-CR.",
    claims: ["SBGR.1 — FAM-SP aggregation (PAR/IND/NTK/DEB heads)", "SBGR.2 — program compartment binding (compartment identity in governance root)", "SBGR.3 — FIPS 140-3 envelope (SAP receipt integrity under cleared-facility key)", "SBGR.4 — GCERT-CR reference path (SAP governance in Nucleus chain)"],
    standards: ["DoD 5205.07 Vol 1–4 · EO 13526 · SEAD 6 · CNSSI 1253", "NISPOM · DoD 5220.22-M · IC ICD 704"] },
  { pcm: "PCM-CCCXXXIII", id: "NTKD-CR", gp: "GP-#446", patent: PATENT_446, icon: Eye, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Need-to-Know Drift Receipt",
    subtitle: "Chains consecutive NTK-CR epochs — compartment scope expansion without PAR amendment triggers AUTH-CR condition; NTK creep is a provable governance event",
    what: "NTK-CR records a need-to-know assertion at access grant time. But need-to-know evolves — compartment scope widens, duty assignments change, personnel rotate. No primitive chains consecutive NTK-CR receipts into a drift verifier feeding BDRFT-CR. NTKD-CR chains consecutive NTK-CR epochs, detects access expansion without a corresponding PAR-CR amendment, and feeds into BDRFT-CR as a SAP access posture dimension. Undocumented need-to-know expansion triggers AUTH-CR condition review — compartment scope creep is a provable governance event, not a silent security finding.",
    claims: ["NTKD.1 — NTK epoch binding (consecutive need-to-know coverage)", "NTKD.2 — PAR amendment cross-check (access expansion without PAR flag)", "NTKD.3 — BDRFT-CR integration (NTK drift as governance dimension)", "NTKD.4 — AUTH-CR condition on undocumented scope expansion"],
    standards: ["DoD 5205.07 Vol 2 §4 · EO 13526 §4.1 · SEAD 6", "NISPOM §4-100 · IC ICD 704 §5"] },
  { pcm: "PCM-CCCXXXIV", id: "DEBD-CR", gp: "GP-#447", patent: PATENT_447, icon: UserCheck, color: "text-red-400", border: "border-red-500/30", bg: "bg-red-500/5",
    title: "Debriefing Chain Continuity Receipt",
    subtitle: "Chains consecutive DEB-CR epochs — access-termination events without a debriefing receipt trigger EMRG-CR; a missing debrief is a provable security deficiency",
    what: "DEB-CR records a single debriefing event. But SAP governance requires proof that debriefing has been completed for every access-termination event — a missing or delayed debrief is a reportable security incident. No primitive chains consecutive DEB-CR receipts into a continuity verifier detecting gaps. DEBD-CR chains consecutive DEB-CR epochs, detects access-termination events without a corresponding DEB-CR receipt, and feeds into EMRG-CR when debriefing completeness falls below 100%. A missing debrief is a provable governance event, not a finding discovered in the next PSR.",
    claims: ["DEBD.1 — DEB epoch binding (consecutive debriefing coverage)", "DEBD.2 — access-termination cross-check (termination without debrief flag)", "DEBD.3 — EMRG-CR trigger on debriefing gap (100% completeness required)", "DEBD.4 — SBGR-CR integration (debriefing completeness in SAP governance root)"],
    standards: ["DoD 5205.07 Vol 3 §3.6 · EO 13526 §4.4 · SEAD 6", "NISPOM §6-305 · IC ICD 704 §6"] },
  { pcm: "PCM-CCCXXXV", id: "SBSD-CR", gp: "GP-#448", patent: PATENT_448, icon: Stamp, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "SAP Bridge Sovereignty Declaration",
    subtitle: "Annual SAP governance seal: SBGR + NTKD + DEBD in one LONG-CR artifact — DoD 5205.07 Vol 4 / SEAD 6 annual program review cryptographically satisfied",
    what: "SBGR-CR, NTKD-CR, and DEBD-CR together prove SAP governance across program access, need-to-know drift, and debriefing completeness. SBSD-CR is the annual SAP governance seal: chains SBGR-CR root + NTKD-CR access-drift head + DEBD-CR debriefing head into a single LONG-CR archival artifact. For cleared facilities and SAP program offices: SBSD-CR is the cryptographic proof that SAP access governance was maintained across the full reporting period — one artifact satisfying DoD 5205.07 Vol 4 annual review, SEAD 6 annual review, and SSBI renewal evidence requirements.",
    claims: ["SBSD.1 — SBGR + NTKD + DEBD aggregation (full SAP posture seal)", "SBSD.2 — LONG-CR archival path (annual SAP governance archive)", "SBSD.3 — regulatory mapping (DoD 5205.07 Vol 4 / SEAD 6 evidence bundle)", "SBSD.4 — ZKAG-CR disclosure gating (program posture without compartment reveal)"],
    standards: ["DoD 5205.07 Vol 1–4 · EO 13526 · SEAD 6 · NISPOM 6-305", "IC ICD 704 · TS/SCI annual review · SSBI renewal evidence"] },
];

type Tab = "chain" | "ntk" | "debrief" | "seal";

function SapBridgeDemo() {
  const [result, setResult] = useState<SapResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"compliant" | "ntk_creep_and_missing_debrief">("compliant");
  const [tab, setTab] = useState<Tab>("chain");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runSapBridge(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "chain", label: "FAM-SP Heads" }, { id: "ntk", label: "NTKD Drift" },
    { id: "debrief", label: "DEBD Chain" }, { id: "seal", label: "SBSD Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["compliant", "ntk_creep_and_missing_debrief"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "compliant" ? "Compliant (full governance)" : "NTK creep + missing debrief"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run SAP Bridge Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario !== "compliant" ? "text-red-400 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario !== "compliant" ? "⚠ NTK CREEP + MISSING DEBRIEF" : "✓ COMPLIANT"}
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
            {tab === "chain" && (
              <>
                <div className="text-muted-foreground mb-2">FAM-SP Chain Heads (GP-#270–#273):</div>
                {Object.entries(result.famSpHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                ))}
              </>
            )}
            {tab === "ntk" && (
              <>
                <div className="text-muted-foreground mb-2">NTKD-CR Need-to-Know Epochs:</div>
                {result.ntkEpochs.map(e => (
                  <div key={e.epoch} className={`flex items-center gap-3 ${e.expanded && !e.parAmended ? "text-amber-300" : "text-green-400"}`}>
                    <span>ep{e.epoch}</span>
                    <span className="w-12">{e.compartment}</span>
                    <span className="w-32 truncate">{e.scope}</span>
                    {e.expanded && !e.parAmended && <span className="font-semibold">NTK CREEP — NO PAR AMENDMENT</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">NTKD flag</span><span className={result.ntkdFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.ntkdFlag ? "TRUE → BDRFT-CR + AUTH-CR CONDITION" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">NTKD head</span><span className="text-primary/80">{result.ntkdHead}</span></div>
                </div>
              </>
            )}
            {tab === "debrief" && (
              <>
                <div className="text-muted-foreground mb-2">DEBD-CR Debriefing Chain:</div>
                {result.debEpochs.map(e => (
                  <div key={e.epoch} className={`flex items-center gap-3 ${e.terminated && !e.debriefed ? "text-red-400" : "text-green-400"}`}>
                    <span>ep{e.epoch}</span>
                    <span className="w-24">{e.personnel}</span>
                    <span>{e.terminated ? "terminated" : "active"}</span>
                    {e.terminated && !e.debriefed && <span className="font-semibold">MISSING DEBRIEF</span>}
                    {(!e.terminated || e.debriefed) && <span>{e.debriefed ? "debriefed✓" : "—"}</span>}
                    <span className="text-muted-foreground">{e.tag.slice(0, 16)}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">DEBD gap</span><span className={result.debdFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.debdFlag ? "TRUE → EMRG-CR triggered" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">DEBD head</span><span className="text-primary/80">{result.debdHead}</span></div>
                </div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">SBGR-CR → GCERT-CR → SBSD-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">SBGR root</span><span className="text-primary/80">{result.sbgrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">SBSD seal</span><span className="text-violet-400 font-semibold">{result.sbsdSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Standards</span><span className="text-green-400">DoD 5205.07 Vol 4 · SEAD 6 → LONG-CR</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_445 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusSapBridge() {
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">

        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {["FAM-SB", "GUARDIAN POSSE IP", "GP-#445–#448 · PREPARING", "PCM-CCCXXXII–CCCXXXV", "FAM-SP BRIDGE · GP-#270–#273"].map((label, i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{label}</span>
          ))}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">SAP Bridge Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            FAM-SP (GP-#270–#273) produces Special Access Program receipts under DoD 5205.07 Vol 1–4: Program Access Requirements, indoctrination, need-to-know assertions, and debriefing chain. FAM-SB bridges all four into the Nucleus governance chain — making SAP access governance a first-class cryptographically governed dimension.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">
            FAM-SP receipts prove SAP access governance at the event level. But a Nucleus GCERT-CR has no way to reference them — program access, NTK assertions, and debriefing completeness are parallel security artifacts, not governance chain dimensions.
          </p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-SB:</span> SAP access governance is a paper trail. NTK creep and missing debriefs are findings discovered in the next Program Security Review.</div>
            <div><span className="text-primary">After FAM-SB:</span> SBGR-CR → GCERT-CR → AUTH-CR. NTK scope creep triggers AUTH-CR condition. Missing debrief triggers EMRG-CR immediately.</div>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-authority-bridge"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← Authority Bridge</span></Link>
          <Link href="/nucleus-lifecycle-spine"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">Lifecycle Spine →</span></Link>
        </div>

        <div>
          <button onClick={() => setFoundOpen(v => !v)} className="w-full flex items-center justify-between py-3 text-left">
            <div className="space-y-0.5">
              <div className="font-semibold text-lg flex items-center gap-2">FAM-SP Foundation <span className="text-sm font-normal text-muted-foreground">· 4 inventions · GP-#270–#273</span></div>
              <div className="text-xs text-muted-foreground font-mono">PAR-CR · IND-CR · NTK-CR · DEB-CR</div>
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
          <h2 className="text-2xl font-bold">FAM-SB — Four SAP Bridge Inventions</h2>
          {FAM_SB.map(inv => {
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
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain in your browser. Switch to NTK creep + missing debrief to see SAP governance violations surface as provable events.</p>
          <SapBridgeDemo />
        </div>

        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-SB</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_SB.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} />
                <span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">
            4 bridge inventions · GP-#445–#448 · PCM-CCCXXXII–CCCXXXV · stage: preparing
          </div>
        </div>

      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
