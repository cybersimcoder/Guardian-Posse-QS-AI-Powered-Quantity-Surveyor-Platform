import { useState, useCallback } from "react";
import { Link } from "wouter";
import { FileSearch, FolderOpen, HardDrive, Stamp, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_465, PATENT_466, PATENT_467, PATENT_468 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface Fc1Result {
  scenario: "complete_chain" | "evidence_gap_and_hw_orphan";
  facility: string;
  egHeads: { egar: string; egvr: string; egsr: string; egmr: string };
  hwHeads: { hwpr: string; hwir: string; hwcr: string; hwrr: string };
  egvrEpochs: { event: string; collected: boolean; verified: boolean; tag: string }[];
  egdvHead: string; egdvFlag: boolean;
  hwirEpochs: { asset: string; provenancePresent: boolean; certified: boolean; tag: string }[];
  hwidHead: string; hwidFlag: boolean;
  fcgrRoot: string; gcertRef: string;
  fc1sdSeal: string;
  ms: number;
}

async function runFullChainCore(scenario: "complete_chain" | "evidence_gap_and_hw_orphan"): Promise<Fc1Result> {
  const t0 = performance.now();
  const facility = "DATA-CTR-ALPHA-ZONE-3";

  const egar = await h(`egar:facility=${facility}:events=47:collected=47:period=2026-Q3`);
  const egvr = await h(`egvr:facility=${facility}:verified=47:gaps=0:period=2026-Q3`);
  const egsr = await h(`egsr:facility=${facility}:stored=47:integrity=pass:store=WORM`);
  const egmr = await h(`egmr:facility=${facility}:managed=47:retention=7yr:period=2026-Q3`);
  const egHeads = { egar, egvr, egsr, egmr };

  const hwpr = await h(`hwpr:facility=${facility}:assets=120:provenanced=120:period=2026-Q3`);
  const hwir = await h(`hwir:facility=${facility}:assets=120:inventoried=120:matches=120`);
  const hwcr = await h(`hwcr:facility=${facility}:certified=118:pending=2:period=2026-Q3`);
  const hwrr = await h(`hwrr:facility=${facility}:replaced=3:disposed=3:chain=complete`);
  const hwHeads = { hwpr, hwir, hwcr, hwrr };

  const egvrData = scenario === "evidence_gap_and_hw_orphan"
    ? [{ ev: "ACCESS-LOG-07-01", coll: true, ver: true }, { ev: "CHANGE-LOG-07-15", coll: false, ver: false }, { ev: "INCIDENT-LOG-07-22", coll: true, ver: false }]
    : [{ ev: "ACCESS-LOG-07-01", coll: true, ver: true }, { ev: "CHANGE-LOG-07-15", coll: true, ver: true }, { ev: "INCIDENT-LOG-07-22", coll: true, ver: true }];
  let prevEgvr = egvr;
  const egvrEpochs = await Promise.all(egvrData.map(async (d, i) => {
    const tag = !d.coll ? "UNCOLLECTED_EVENT" : await h(`egvr-epoch:prev=${prevEgvr}:ev=${d.ev}:ver=${d.ver}:ep=${i}`);
    if (tag !== "UNCOLLECTED_EVENT") prevEgvr = tag;
    return { event: d.ev, collected: d.coll, verified: d.ver, tag };
  }));
  const egdvFlag = egvrEpochs.some(e => !e.collected || !e.verified);
  const egdvHead = await h(`egdv:egvr-head=${prevEgvr}:flag=${egdvFlag}:facility=${facility}`);

  const hwirData = scenario === "evidence_gap_and_hw_orphan"
    ? [{ asset: "SERVER-RACK-01", prov: true, cert: true }, { asset: "SWITCH-CORE-02", prov: false, cert: false }, { asset: "HSM-MODULE-03", prov: true, cert: true }]
    : [{ asset: "SERVER-RACK-01", prov: true, cert: true }, { asset: "SWITCH-CORE-02", prov: true, cert: true }, { asset: "HSM-MODULE-03", prov: true, cert: true }];
  let prevHwir = hwir;
  const hwirEpochs = await Promise.all(hwirData.map(async (d, i) => {
    const tag = await h(`hwir-epoch:prev=${prevHwir}:asset=${d.asset}:prov=${d.prov}:cert=${d.cert}:ep=${i}`);
    prevHwir = tag;
    return { asset: d.asset, provenancePresent: d.prov, certified: d.cert, tag };
  }));
  const hwidFlag = hwirEpochs.some(e => !e.provenancePresent);
  const hwidHead = await h(`hwid:hwir-head=${prevHwir}:flag=${hwidFlag}:facility=${facility}`);

  const fcgrRoot = await h(`fcgr:facility=${facility}:egar=${egar}:egvr=${egvr}:egsr=${egsr}:egmr=${egmr}:hwpr=${hwpr}:hwir=${hwir}:hwcr=${hwcr}:hwrr=${hwrr}`);
  const gcertRef = await h(`gcert-evidence:fcgr=${fcgrRoot}:facility=${facility}`);
  const fc1sdSeal = await h(`fc1sd:fcgr=${fcgrRoot}:egdv=${egdvHead}:hwid=${hwidHead}:period=2026-Q3:standards=NIST800-53-AU-SA-CMMC`);

  return { scenario, facility, egHeads, hwHeads, egvrEpochs, egdvHead, egdvFlag, hwirEpochs, hwidHead, hwidFlag, fcgrRoot, gcertRef, fc1sdSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { fam: "FAM-EG", gp: "GP-#333–336", inv: "EGAR/EGVR/EGSR/EGMR", desc: "Evidence collection, verification, storage, and management receipts — the four lifecycle phases of every auditable event record." },
  { fam: "FAM-HW", gp: "GP-#337–340", inv: "HWPR/HWIR/HWCR/HWRR", desc: "Hardware provenance, inventory, certification, and replacement receipts — the four lifecycle phases of every hardware asset." },
];

const FAM_FC1 = [
  { pcm: "PCM-CCCLII", id: "FCGR-CR", gp: "GP-#465", patent: PATENT_465, icon: FileSearch, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Full Chain Audit Core Governance Root",
    subtitle: "Aggregates FAM-EG (evidence lifecycle) + FAM-HW (hardware lifecycle) heads into a single GCERT-CR bridge — all 8 chain heads enter the Nucleus governance chain",
    what: "The Full Chain Audit families FAM-EG (EGAR/EGVR/EGSR/EGMR, GP-#333–336) and FAM-HW (HWPR/HWIR/HWCR/HWRR, GP-#337–340) produce receipts for every phase of evidence lifecycle and hardware lifecycle respectively. All 8 receipts are isolated. No primitive aggregates their chain heads into a Nucleus governance root. FCGR-CR binds all 8 heads into a single GCERT-CR bridge, aligning evidence completeness and hardware provenance into one continuous governance chain. Evidence collection gaps and unprovenanced hardware are now provable governance events — not findings discovered at the next CMMC or FedRAMP annual assessment.",
    claims: ["FCGR.1 — FAM-EG aggregation (evidence lifecycle heads: EGAR/EGVR/EGSR/EGMR)", "FCGR.2 — FAM-HW aggregation (hardware lifecycle heads: HWPR/HWIR/HWCR/HWRR)", "FCGR.3 — cross-chain temporal alignment (evidence + hardware period binding)", "FCGR.4 — GCERT-CR reference path (full-chain audit core in governance chain)"],
    standards: ["NIST SP 800-53 AU-3/AU-11/SA-18/CM-8 · CMMC L2 AU/SA practices", "FedRAMP AU/SA controls · DFARS 252.246-7007 · DoD SCRM"] },
  { pcm: "PCM-CCCLIII", id: "EGDV-CR", gp: "GP-#466", patent: PATENT_466, icon: FolderOpen, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Evidence Gap Drift Receipt",
    subtitle: "Chains consecutive EGVR epochs — uncollected or unverified auditable events feed BDRFT-CR; sustained evidence gaps trigger EMRG-CR; audit completeness is continuously governed",
    what: "EGVR-CR records evidence verification at a point in time. But audit completeness drifts — auditable events occur without EGAR-CR collection, or are collected but never verified with EGVR-CR. No primitive chains consecutive EGVR-CR receipts into a drift verifier feeding BDRFT-CR. EGDV-CR chains consecutive EGVR-CR epochs, detects auditable events that were never collected or collected but never verified, and feeds into BDRFT-CR as an audit completeness dimension. A missing audit record is not a gap discovered at the next CMMC C3PAO assessment — it is a BDRFT-CR governance event with a cryptographic receipt.",
    claims: ["EGDV.1 — EGVR epoch binding (consecutive evidence verification coverage)", "EGDV.2 — collection gap detection (uncollected auditable event periods)", "EGDV.3 — BDRFT-CR integration (evidence completeness as governance dimension)", "EGDV.4 — EMRG-CR trigger on sustained audit evidence gap"],
    standards: ["NIST SP 800-53 AU-3/AU-11 · CMMC L2 AU.3.045 · FedRAMP AU controls", "FISMA continuous monitoring · NIST SP 800-137 ISCM"] },
  { pcm: "PCM-CCCLIV", id: "HWID-CR", gp: "GP-#467", patent: PATENT_467, icon: HardDrive, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Hardware Inventory Drift Receipt",
    subtitle: "Chains consecutive HWIR epochs — inventory entries without HWPR provenance trigger AUTH-CR condition; unprovenanced hardware in a government facility is a provable governance deficiency",
    what: "HWIR-CR records hardware inventory. But inventory without provenance is unprovenanced inventory — a hardware asset in a classified or controlled facility without a HWPR-CR origin receipt is a serious supply chain deficiency. No primitive chains consecutive HWIR-CR receipts into a drift verifier detecting provenance gaps. HWID-CR chains consecutive HWIR-CR epochs, detects inventory entries produced without a preceding HWPR-CR, and triggers AUTH-CR condition review. Unprovenanced hardware expansion in a controlled facility is not a physical security finding — it is a provable governance deficiency triggering EMRG-CR.",
    claims: ["HWID.1 — HWIR epoch binding (consecutive inventory coverage)", "HWID.2 — HWPR precedence check (inventory without provenance → AUTH-CR)", "HWID.3 — BDRFT-CR integration (hardware posture as governance dimension)", "HWID.4 — EMRG-CR trigger on unprovenanced inventory expansion in controlled zone"],
    standards: ["NIST SP 800-53 SA-18/CM-8 · CMMC L2 SA practices · DFARS 252.246-7007", "DoD SCRM · EO 14028 §4(c) software/hardware transparency"] },
  { pcm: "PCM-CCCLV", id: "FC1SD-CR", gp: "GP-#468", patent: PATENT_468, icon: Stamp, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Full Chain Core Sovereignty Declaration",
    subtitle: "Annual full-chain audit core governance seal: FCGR + EGDV + HWID in one LONG-CR artifact — NIST 800-53 AU/SA annual evidence, FedRAMP annual assessment, CMMC L2 annual review",
    what: "FCGR-CR, EGDV-CR, and HWID-CR together prove full-chain audit core governance across evidence completeness, audit integrity, and hardware provenance. FC1SD-CR is the annual governance seal: chains all three heads into a single LONG-CR archival artifact. For government facilities and cleared contractors: FC1SD-CR is the cryptographic proof that evidence lifecycle and hardware lifecycle governance were maintained across the full reporting period — one artifact satisfying NIST SP 800-53 AU/SA annual evidence, FedRAMP annual assessment, and CMMC L2 AU/SA annual review.",
    claims: ["FC1SD.1 — FCGR + EGDV + HWID aggregation (full audit core posture seal)", "FC1SD.2 — LONG-CR archival path (annual full-chain audit governance archive)", "FC1SD.3 — NIST 800-53 AU/SA annual evidence mapping", "FC1SD.4 — ZKAG-CR tiered disclosure (audit posture without event-content reveal)"],
    standards: ["NIST SP 800-53 AU/SA annual controls · FedRAMP annual assessment", "CMMC L2 AU/SA practice annual review · FISMA annual ISCM"] },
];

type Tab = "heads" | "evidence" | "hardware" | "seal";

function FullChainCoreDemo() {
  const [result, setResult] = useState<Fc1Result | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"complete_chain" | "evidence_gap_and_hw_orphan">("complete_chain");
  const [tab, setTab] = useState<Tab>("heads");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runFullChainCore(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "heads", label: "FAM-EG/HW Heads" }, { id: "evidence", label: "EGDV Drift" },
    { id: "hardware", label: "HWID Drift" }, { id: "seal", label: "FC1SD Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["complete_chain", "evidence_gap_and_hw_orphan"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "complete_chain" ? "Complete audit chain" : "Evidence gap + unprovenanced HW"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run Full Chain Core Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario !== "complete_chain" ? "text-amber-300 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario !== "complete_chain" ? "⚠ EVIDENCE GAP + UNPROVENANCED HW" : "✓ COMPLETE CHAIN"}
            </span>
            <span>·</span><span>{result.facility}</span><span>·</span><span>{result.ms}ms</span>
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
                <div className="text-muted-foreground mb-2">FAM-EG Evidence Heads:</div>
                {Object.entries(result.egHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                ))}
                <div className="text-muted-foreground mt-3 mb-2">FAM-HW Hardware Heads:</div>
                {Object.entries(result.hwHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-cyan-300/80">{v}</span></div>
                ))}
              </>
            )}
            {tab === "evidence" && (
              <>
                <div className="text-muted-foreground mb-2">EGDV-CR Evidence Epochs:</div>
                {result.egvrEpochs.map((e, i) => (
                  <div key={i} className={`flex items-center gap-3 ${!e.collected || !e.verified ? "text-amber-300" : "text-green-400"}`}>
                    <span className="w-32">{e.event}</span>
                    <span>{e.collected ? "collected✓" : "NOT COLLECTED"}</span>
                    <span>{e.verified ? "verified✓" : "NOT VERIFIED"}</span>
                    {(!e.collected || !e.verified) && <span className="font-semibold">→ BDRFT-CR</span>}
                    <span className="text-muted-foreground">{e.tag.slice(0, 14)}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">EGDV flag</span><span className={result.egdvFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.egdvFlag ? "TRUE → BDRFT-CR + EMRG-CR" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">EGDV head</span><span className="text-primary/80">{result.egdvHead}</span></div>
                </div>
              </>
            )}
            {tab === "hardware" && (
              <>
                <div className="text-muted-foreground mb-2">HWID-CR Hardware Inventory Epochs:</div>
                {result.hwirEpochs.map((e, i) => (
                  <div key={i} className={`flex items-center gap-3 ${!e.provenancePresent ? "text-red-400" : "text-green-400"}`}>
                    <span className="w-28">{e.asset}</span>
                    <span>{e.provenancePresent ? "HWPR✓" : "NO PROVENANCE"}</span>
                    <span>{e.certified ? "cert✓" : "not-cert"}</span>
                    {!e.provenancePresent && <span className="font-semibold">→ AUTH-CR CONDITION</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">HWID flag</span><span className={result.hwidFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.hwidFlag ? "TRUE → AUTH-CR + EMRG-CR (DoD SCRM)" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">HWID head</span><span className="text-cyan-300/80">{result.hwidHead}</span></div>
                </div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">FCGR-CR → GCERT-CR → FC1SD-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">FCGR root</span><span className="text-primary/80">{result.fcgrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">FC1SD seal</span><span className="text-violet-400 font-semibold">{result.fc1sdSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Standards</span><span className="text-green-400">NIST 800-53 AU/SA · CMMC L2 → LONG-CR</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_465 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusFullChainCore() {
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">
        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {["FAM-FC1", "GUARDIAN POSSE IP", "GP-#465–#468 · PREPARING", "PCM-CCCLII–CCCLV", "FAM-EG + FAM-HW · GP-#333–340"].map((l, i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{l}</span>
          ))}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Full Chain Audit — Core Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            FAM-EG (GP-#333–336) covers the four evidence lifecycle phases: collection, verification, storage, and management. FAM-HW (GP-#337–340) covers the four hardware lifecycle phases: provenance, inventory, certification, and replacement. FAM-FC1 bridges both 4-family chains into the Nucleus governance chain as first-class continuous governance dimensions.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">FAM-EG and FAM-HW receipts prove evidence lifecycle and hardware lifecycle at the event level. Neither has a GCERT-CR reference path. Evidence gaps and unprovenanced hardware are compliance findings — not governance events.</p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-FC1:</span> Audit completeness is measured in annual CMMC/FedRAMP assessments. Unprovenanced hardware is a C3PAO finding. Neither triggers a governance response.</div>
            <div><span className="text-primary">After FAM-FC1:</span> FCGR-CR → GCERT-CR → AUTH-CR. Missing audit record → BDRFT-CR. Unprovenanced hardware → AUTH-CR condition (DoD SCRM / EO 14028 §4(c)).</div>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-pq-evidence"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← PQ Evidence</span></Link>
          <Link href="/nucleus-full-chain-extended"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">Full Chain Extended →</span></Link>
        </div>

        <div>
          <button onClick={() => setFoundOpen(v => !v)} className="w-full flex items-center justify-between py-3 text-left">
            <div><div className="font-semibold text-lg">FAM-EG + FAM-HW Foundation · 8 inventions · GP-#333–340</div>
              <div className="text-xs text-muted-foreground font-mono">EGAR/EGVR/EGSR/EGMR · HWPR/HWIR/HWCR/HWRR</div></div>
            <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${foundOpen ? "rotate-90" : ""}`} />
          </button>
          {foundOpen && (
            <div className="grid gap-3 mt-2">
              {FOUNDATION.map(f => (
                <div key={f.fam} className="rounded-lg border border-border/30 bg-card/40 p-4 flex gap-4">
                  <div className="flex flex-col items-start gap-1 min-w-[100px]">
                    <span className="text-[13px] font-mono text-primary border border-primary/30 px-1.5 py-0.5 rounded">{f.fam}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.gp}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.inv}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">{f.desc}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-2xl font-bold">FAM-FC1 — Four Full Chain Core Bridge Inventions</h2>
          {FAM_FC1.map(inv => {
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
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain in your browser. Switch to evidence gap + unprovenanced hardware to see CMMC/FedRAMP governance events surface immediately.</p>
          <FullChainCoreDemo />
        </div>

        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-FC1</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_FC1.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} /><span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">4 bridge inventions · GP-#465–#468 · PCM-CCCLII–CCCLV · bridges FAM-EG + FAM-HW (GP-#333–340)</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
