import { useState, useCallback } from "react";
import { Link } from "wouter";
import { RefreshCw, RotateCcw, PackageCheck, Stamp, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_453, PATENT_454, PATENT_455, PATENT_456 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface RsResult {
  scenario: "clean" | "rto_miss_and_unsigned";
  system: string;
  rvHeads: { rem: string; rst: string; chk: string; rcv: string };
  scHeads: { sbm: string; bld: string; sig: string; del: string };
  rcvEpochs: { epoch: number; event: string; rtoMins: number; rtoTarget: number; chkPresent: boolean; tag: string }[];
  rcvdHead: string; rcvdFlag: boolean;
  buildEpochs: { release: string; bldPresent: boolean; sigPresent: boolean; sbmDelta: boolean; tag: string }[];
  sbmdHead: string; sbmdFlag: boolean;
  rsgrRoot: string; gcertRef: string;
  rssdSeal: string;
  ms: number;
}

async function runRecoverySupply(scenario: "clean" | "rto_miss_and_unsigned"): Promise<RsResult> {
  const t0 = performance.now();
  const system = "AI-INFERENCE-SVC-v2.4";

  const rem = await h(`rem:sys=${system}:remediation-epoch=1:actions=3:completed=3`);
  const rst = await h(`rst:sys=${system}:restored-epoch=1:rto-mins=18:rto-target=30`);
  const chk = await h(`chk:sys=${system}:checkpoint-verified=true:snapshot-sha=0x3F9A`);
  const rcv = await h(`rcv:sys=${system}:recovery-complete=true:period=2026-Q3`);
  const rvHeads = { rem, rst, chk, rcv };

  const sbm = await h(`sbm:sys=${system}:version=2.4.0:components=47:sbom-sha=0xA1B2`);
  const bld = await h(`bld:sys=${system}:version=2.4.0:build-sha=0xC3D4:pipeline=prod`);
  const sig = await h(`sig:sys=${system}:version=2.4.0:signer=release-key:algo=ML-DSA-65`);
  const del = await h(`del:sys=${system}:version=2.4.0:delivered=2026-07-01:channel=signed`);
  const scHeads = { sbm, bld, sig, del };

  const rcvData = scenario === "rto_miss_and_unsigned"
    ? [{ event: "DISK-FAILURE-01", rto: 18, target: 30, chk: true }, { event: "NETWORK-PARTITION-02", rto: 47, target: 30, chk: false }, { event: "CONFIG-ROLLBACK-03", rto: 22, target: 30, chk: true }]
    : [{ event: "DISK-FAILURE-01", rto: 18, target: 30, chk: true }, { event: "CONFIG-ROLLBACK-02", rto: 12, target: 30, chk: true }, { event: "SW-UPDATE-03", rto: 8, target: 30, chk: true }];
  let prevRcv = rcv;
  const rcvEpochs = await Promise.all(rcvData.map(async (d, i) => {
    const tag = await h(`rcv-epoch:prev=${prevRcv}:event=${d.event}:rto=${d.rto}:chk=${d.chk}:ep=${i}`);
    prevRcv = tag;
    return { epoch: i + 1, event: d.event, rtoMins: d.rto, rtoTarget: d.target, chkPresent: d.chk, tag };
  }));
  const rcvdFlag = rcvEpochs.some(e => e.rtoMins > e.rtoTarget || !e.chkPresent);
  const rcvdHead = await h(`rcvd:rcv-head=${prevRcv}:flag=${rcvdFlag}:sys=${system}`);

  const buildData = scenario === "rto_miss_and_unsigned"
    ? [{ release: "v2.3.8", bld: true, sig: true, sbmDelta: false }, { release: "v2.4.0-hotfix", bld: true, sig: false, sbmDelta: true }, { release: "v2.4.1", bld: true, sig: true, sbmDelta: false }]
    : [{ release: "v2.3.8", bld: true, sig: true, sbmDelta: false }, { release: "v2.4.0", bld: true, sig: true, sbmDelta: false }, { release: "v2.4.1", bld: true, sig: true, sbmDelta: false }];
  let prevBld = bld;
  const buildEpochs = await Promise.all(buildData.map(async (d, i) => {
    const tag = await h(`bld-epoch:prev=${prevBld}:rel=${d.release}:sig=${d.sig}:sbm-delta=${d.sbmDelta}:ep=${i}`);
    prevBld = tag;
    return { release: d.release, bldPresent: d.bld, sigPresent: d.sig, sbmDelta: d.sbmDelta, tag };
  }));
  const sbmdFlag = buildEpochs.some(e => !e.sigPresent || e.sbmDelta);
  const sbmdHead = await h(`sbmd:bld-head=${prevBld}:flag=${sbmdFlag}:sys=${system}`);

  const rsgrRoot = await h(`rsgr:sys=${system}:rem=${rem}:rst=${rst}:chk=${chk}:rcv=${rcv}:sbm=${sbm}:bld=${bld}:sig=${sig}:del=${del}`);
  const gcertRef = await h(`gcert-evidence:rsgr=${rsgrRoot}:sys=${system}`);
  const rssdSeal = await h(`rssd:rsgr=${rsgrRoot}:rcvd=${rcvdHead}:sbmd=${sbmdHead}:period=2026-Q3:standards=EO14028-NIST800218-FedRAMP`);

  return { scenario, system, rvHeads, scHeads, rcvEpochs, rcvdHead, rcvdFlag, buildEpochs, sbmdHead, sbmdFlag, rsgrRoot, gcertRef, rssdSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { fam: "FAM-RV", gp: "GP-#254–257", inventions: "REM/RST/CHK/RCV", desc: "Remediation receipt, restoration receipt, checkpoint verification receipt, recovery completion receipt — per-recovery-event CRTA chain." },
  { fam: "FAM-SC", gp: "GP-#262–265", inventions: "SBM/BLD/SIG/DEL", desc: "Software bill of materials receipt, build receipt, signature receipt, delivery receipt — per-release software supply chain evidence chain." },
];

const FAM_RS = [
  { pcm: "PCM-CCCXL", id: "RSGR-CR", gp: "GP-#453", patent: PATENT_453, icon: RefreshCw, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Recovery & Supply Chain Governance Root",
    subtitle: "Aggregates FAM-RV recovery heads + FAM-SC supply chain heads into a single GCERT-CR bridge — recovery posture and software provenance enter the Nucleus governance chain",
    what: "FAM-RV (REM/RST/CHK/RCV, GP-#254–#257) records recovery verification: remediation, restoration, checkpoint verification, and recovery receipt. FAM-SC (SBM/BLD/SIG/DEL, GP-#262–#265) records software supply chain: SBOM, build, signature, and delivery receipts. No primitive aggregates their chain heads into a Nucleus governance root. RSGR-CR binds FAM-RV recovery heads + FAM-SC supply chain heads into a single GCERT-CR bridge. Recovery posture and software supply chain integrity are now first-class dimensions of the Nucleus governance chain — critical for AI systems under EO 14028 software supply chain mandates.",
    claims: ["RSGR.1 — FAM-RV aggregation (recovery verification chain heads)", "RSGR.2 — FAM-SC aggregation (SBOM + build + sig + delivery heads)", "RSGR.3 — temporal alignment (supply chain delivery to recovery binding)", "RSGR.4 — GCERT-CR reference path (recovery + supply chain in governance chain)"],
    standards: ["EO 14028 §4 · NIST SP 800-161r1 · NIST SP 800-53 SA/SI/CP", "OMB M-22-18 · SLSA Level 3 · FedRAMP CP/SA controls"] },
  { pcm: "PCM-CCCXLI", id: "RCVD-CR", gp: "GP-#454", patent: PATENT_454, icon: RotateCcw, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Recovery Chain Drift Receipt",
    subtitle: "Chains consecutive RCV-CR epochs — RTO misses and untested recovery paths (no CHK-CR) feed BDRFT-CR; recovery posture degradation is a governance event",
    what: "RCV-CR records recovery event completion. But recovery posture drifts — RTO/RPO targets are missed, checkpoint verification gaps accumulate, restoration completeness degrades. No primitive chains consecutive RCV-CR receipts into a drift verifier feeding BDRFT-CR. RCVD-CR chains consecutive RCV-CR epochs, monitors RTO/RPO compliance trends, and detects recovery chains where CHK-CR (checkpoint verification) is absent — an untested recovery path is a provable governance deficiency. Sustained RTO miss or missing checkpoint verification triggers EMRG-CR. Recovery posture degradation is a governance event, not an IT finding.",
    claims: ["RCVD.1 — RCV epoch binding (consecutive recovery coverage)", "RCVD.2 — RTO/RPO trend monitoring (recovery performance drift metric)", "RCVD.3 — CHK-CR cross-check (recovery without checkpoint verification flag)", "RCVD.4 — BDRFT-CR + EMRG-CR integration (recovery drift as governance event)"],
    standards: ["NIST SP 800-53 CP-4/CP-9 · CMMC L2 CP practices · ISO 22301", "FedRAMP CP control family · DoD RMF CP controls"] },
  { pcm: "PCM-CCCXLII", id: "SBMD-CR", gp: "GP-#455", patent: PATENT_455, icon: PackageCheck, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Software Build Manifest Drift Receipt",
    subtitle: "Chains consecutive BLD + SIG epochs — unsigned artifacts and undocumented dependency changes become AUTH-CR conditions under EO 14028 §4(e)(vi) attestation requirements",
    what: "SBM-CR records the software bill of materials. BLD-CR records the build receipt. SIG-CR records the signature receipt. But across consecutive releases, no primitive chains consecutive build epochs into a drift verifier feeding BDRFT-CR. SBMD-CR chains consecutive BLD-CR + SIG-CR epochs, detects builds delivered without a SIG-CR (unsigned artifact in production), and detects SBM-CR drift — components added or removed without a new SBM-CR. Unsigned artifacts and undocumented dependency changes become AUTH-CR conditions under EO 14028 § 4(e)(vi) attestation requirements. Software supply chain drift is now a provable governance event.",
    claims: ["SBMD.1 — BLD epoch binding (consecutive build coverage)", "SBMD.2 — SIG cross-check (delivery without SIG-CR flag → AUTH-CR condition)", "SBMD.3 — SBM drift detection (component delta without SBM amendment)", "SBMD.4 — BDRFT-CR integration (supply chain drift as governance dimension)"],
    standards: ["EO 14028 §4(e)(vi) · OMB M-22-18 · NIST SP 800-161r1", "SSDF PW.7 · SLSA Level 3 · NIST SP 800-218"] },
  { pcm: "PCM-CCCXLIII", id: "RSSD-CR", gp: "GP-#456", patent: PATENT_456, icon: Stamp, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Recovery & Supply Chain Sovereignty Declaration",
    subtitle: "Annual governance seal: RSGR + RCVD + SBMD in one LONG-CR artifact — EO 14028 self-attestation, NIST SSDF annual evidence, FedRAMP CP/SA annual review satisfied",
    what: "RSGR-CR, RCVD-CR, and SBMD-CR together prove recovery and supply chain governance across posture continuity, recovery drift, and build integrity. RSSD-CR is the annual governance seal: chains all three heads into a single LONG-CR archival artifact. For AI system operators under EO 14028 attestation requirements: RSSD-CR is the cryptographic proof that software supply chain and recovery governance was maintained across the full reporting period. One artifact satisfies OMB M-22-18 self-attestation, NIST SP 800-218 SSDF annual evidence, and FedRAMP continuous monitoring CP/SA annual review.",
    claims: ["RSSD.1 — RSGR + RCVD + SBMD aggregation (full posture seal)", "RSSD.2 — LONG-CR archival path (annual recovery + supply chain archive)", "RSSD.3 — EO 14028 attestation mapping (OMB M-22-18 self-attestation evidence)", "RSSD.4 — ZKAG-CR tiered disclosure (supply chain posture without IP reveal)"],
    standards: ["EO 14028 · OMB M-22-18 · NIST SP 800-218 SSDF", "FedRAMP CP/SA annual review · CMMC L2 CP/SA practices"] },
];

type Tab = "heads" | "recovery" | "supply" | "seal";

function RecoverySupplyDemo() {
  const [result, setResult] = useState<RsResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"clean" | "rto_miss_and_unsigned">("clean");
  const [tab, setTab] = useState<Tab>("heads");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runRecoverySupply(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "heads", label: "FAM-RV/SC Heads" }, { id: "recovery", label: "RCVD Drift" },
    { id: "supply", label: "SBMD Drift" }, { id: "seal", label: "RSSD Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["clean", "rto_miss_and_unsigned"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "clean" ? "Clean (all signed, RTO met)" : "RTO miss + unsigned hotfix"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run Recovery & Supply Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario === "rto_miss_and_unsigned" ? "text-amber-300 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario === "rto_miss_and_unsigned" ? "⚠ RTO MISS + UNSIGNED ARTIFACT" : "✓ CLEAN"}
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
            {tab === "heads" && (
              <>
                <div className="text-muted-foreground mb-2">FAM-RV Recovery Heads:</div>
                {Object.entries(result.rvHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                ))}
                <div className="text-muted-foreground mb-1 mt-3">FAM-SC Supply Chain Heads:</div>
                {Object.entries(result.scHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-cyan-300/80">{v}</span></div>
                ))}
              </>
            )}
            {tab === "recovery" && (
              <>
                <div className="text-muted-foreground mb-2">RCVD-CR Recovery Epochs:</div>
                {result.rcvEpochs.map(e => (
                  <div key={e.epoch} className={`flex items-center gap-3 ${e.rtoMins > e.rtoTarget || !e.chkPresent ? "text-amber-300" : "text-green-400"}`}>
                    <span>ep{e.epoch}</span>
                    <span className="w-32">{e.event}</span>
                    <span>RTO={e.rtoMins}m/{e.rtoTarget}m</span>
                    <span>{e.chkPresent ? "CHK✓" : "CHK-MISSING"}</span>
                    {(e.rtoMins > e.rtoTarget || !e.chkPresent) && <span className="font-semibold">→ BDRFT-CR</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">RCVD flag</span><span className={result.rcvdFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.rcvdFlag ? "TRUE → BDRFT-CR + EMRG-CR" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">RCVD head</span><span className="text-primary/80">{result.rcvdHead}</span></div>
                </div>
              </>
            )}
            {tab === "supply" && (
              <>
                <div className="text-muted-foreground mb-2">SBMD-CR Build + Supply Chain Epochs:</div>
                {result.buildEpochs.map((e, i) => (
                  <div key={i} className={`flex items-center gap-3 ${!e.sigPresent || e.sbmDelta ? "text-amber-300" : "text-green-400"}`}>
                    <span className="w-24">{e.release}</span>
                    <span>{e.sigPresent ? "SIGNED✓" : "UNSIGNED"}</span>
                    <span>{e.sbmDelta ? "SBM-DELTA" : "SBM-ok"}</span>
                    {(!e.sigPresent || e.sbmDelta) && <span className="font-semibold">→ AUTH-CR CONDITION</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">SBMD flag</span><span className={result.sbmdFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.sbmdFlag ? "TRUE → BDRFT-CR + AUTH-CR (EO 14028)" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">SBMD head</span><span className="text-cyan-300/80">{result.sbmdHead}</span></div>
                </div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">RSGR-CR → GCERT-CR → RSSD-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">RSGR root</span><span className="text-primary/80">{result.rsgrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">RSSD seal</span><span className="text-violet-400 font-semibold">{result.rssdSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Standards</span><span className="text-green-400">EO 14028 · NIST SSDF · FedRAMP → LONG-CR</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_453 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusRecoverySupply() {
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">

        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {["FAM-RS", "GUARDIAN POSSE IP", "GP-#453–#456 · PREPARING", "PCM-CCCXL–CCCXLIII", "FAM-RV + FAM-SC BRIDGE · GP-#254–265"].map((label, i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{label}</span>
          ))}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Recovery & Supply Chain Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            FAM-RV (GP-#254–#257) records every recovery event. FAM-SC (GP-#262–#265) records every software release's SBOM, build, signature, and delivery. Both produce per-event receipts in isolation. FAM-RS bridges them both into the Nucleus governance chain — making recovery posture and software supply chain integrity first-class governance dimensions under EO 14028.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">
            FAM-RV receipts prove recovery posture. FAM-SC receipts prove software provenance. Both exist independently — an RTO miss and an unsigned production artifact are IT findings, not governance events. Neither has a GCERT-CR reference path.
          </p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-RS:</span> Recovery drift and unsigned artifacts are discovered in audits. EO 14028 attestations are paper self-declarations.</div>
            <div><span className="text-primary">After FAM-RS:</span> RSGR-CR → GCERT-CR → AUTH-CR. RTO miss → BDRFT-CR. Unsigned artifact → AUTH-CR condition (EO 14028 §4(e)(vi)).</div>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-lifecycle-spine"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← Lifecycle Spine</span></Link>
          <Link href="/nucleus-continuous-gov"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">Continuous Gov →</span></Link>
        </div>

        <div>
          <button onClick={() => setFoundOpen(v => !v)} className="w-full flex items-center justify-between py-3 text-left">
            <div className="space-y-0.5">
              <div className="font-semibold text-lg flex items-center gap-2">FAM-RV + FAM-SC Foundation <span className="text-sm font-normal text-muted-foreground">· 8 inventions · GP-#254–265</span></div>
              <div className="text-xs text-muted-foreground font-mono">REM/RST/CHK/RCV · SBM/BLD/SIG/DEL</div>
            </div>
            <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${foundOpen ? "rotate-90" : ""}`} />
          </button>
          {foundOpen && (
            <div className="grid gap-3 mt-2">
              {FOUNDATION.map(f => (
                <div key={f.fam} className="rounded-lg border border-border/30 bg-card/40 p-4 flex gap-4">
                  <div className="flex flex-col items-start gap-1 min-w-[100px]">
                    <span className="text-[13px] font-mono text-primary border border-primary/30 px-1.5 py-0.5 rounded">{f.fam}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.gp}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.inventions}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">{f.desc}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-2xl font-bold">FAM-RS — Four Recovery & Supply Chain Bridge Inventions</h2>
          {FAM_RS.map(inv => {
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
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain in your browser. Switch to RTO miss + unsigned hotfix to see supply chain and recovery governance violations surface as provable events.</p>
          <RecoverySupplyDemo />
        </div>

        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-RS</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_RS.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} />
                <span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">
            4 bridge inventions · GP-#453–#456 · PCM-CCCXL–CCCXLIII · stage: preparing · bridges FAM-RV + FAM-SC (GP-#254–265)
          </div>
        </div>

      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
