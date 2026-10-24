import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Server, ShieldAlert, Building2, Stamp, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_469, PATENT_470, PATENT_471, PATENT_472 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface Fc2Result {
  scenario: "clean" | "dc_anomaly_and_perimeter_breach";
  facility: string;
  dcHeads: { dcpr: string; dcir: string; dccr: string; dcrr: string };
  phyHeads: { phyr: string; phyi: string; phyc: string; phym: string };
  dcirEpochs: { event: string; changePresent: boolean; dccr: boolean; tag: string }[];
  dcddHead: string; dcddFlag: boolean;
  phyiEpochs: { zone: string; intrusionEvent: boolean; complianceVerified: boolean; responded: boolean; tag: string }[];
  phydHead: string; phydFlag: boolean;
  dcgrRoot: string; gcertRef: string;
  fc2sdSeal: string;
  ms: number;
}

async function runFullChainExtended(scenario: "clean" | "dc_anomaly_and_perimeter_breach"): Promise<Fc2Result> {
  const t0 = performance.now();
  const facility = "GOV-SECURE-FACILITY-BRAVO";

  const dcpr = await h(`dcpr:facility=${facility}:zones=3:access-points=12:period=2026-Q3`);
  const dcir = await h(`dcir:facility=${facility}:incidents=2:resolved=2:period=2026-Q3`);
  const dccr = await h(`dccr:facility=${facility}:changes=8:authorised=8:period=2026-Q3`);
  const dcrr = await h(`dcrr:facility=${facility}:resilience-test=pass:rpo=4h:rto=8h`);
  const dcHeads = { dcpr, dcir, dccr, dcrr };

  const phyr = await h(`phyr:facility=${facility}:perimeter-nodes=28:sensors=128:period=2026-Q3`);
  const phyi = await h(`phyi:facility=${facility}:intrusion-events=1:responded=1:period=2026-Q3`);
  const phyc = await h(`phyc:facility=${facility}:compliance-verified=28:gaps=0:standard=NIST-PE`);
  const phym = await h(`phym:facility=${facility}:maintenance-events=4:completed=4:period=2026-Q3`);
  const phyHeads = { phyr, phyi, phyc, phym };

  const dcirData = scenario === "dc_anomaly_and_perimeter_breach"
    ? [{ ev: "RACK-ACCESS-ANOMALY", change: true, dccr: false }, { ev: "POWER-FLUCTUATION", change: false, dccr: false }, { ev: "AUTH-OVERRIDE-ATTEMPT", change: true, dccr: false }]
    : [{ ev: "SCHEDULED-MAINTENANCE", change: true, dccr: true }, { ev: "FIRMWARE-UPDATE", change: true, dccr: true }, { ev: "ACCESS-REVIEW", change: false, dccr: false }];
  let prevDcir = dcir;
  const dcirEpochs = await Promise.all(dcirData.map(async (d, i) => {
    const tag = await h(`dcir-epoch:prev=${prevDcir}:ev=${d.ev}:change=${d.change}:dccr=${d.dccr}:ep=${i}`);
    prevDcir = tag;
    return { event: d.ev, changePresent: d.change, dccr: d.dccr, tag };
  }));
  const dcddFlag = dcirEpochs.some(e => e.changePresent && !e.dccr);
  const dcddHead = await h(`dcdd:dcir-head=${prevDcir}:flag=${dcddFlag}:facility=${facility}`);

  const phyiData = scenario === "dc_anomaly_and_perimeter_breach"
    ? [{ zone: "ZONE-A-NORTH", intrusion: false, verified: true, responded: true }, { zone: "ZONE-B-PERIMETER", intrusion: true, verified: false, responded: false }, { zone: "ZONE-C-VAULT", intrusion: true, verified: false, responded: false }]
    : [{ zone: "ZONE-A-NORTH", intrusion: false, verified: true, responded: true }, { zone: "ZONE-B-PERIMETER", intrusion: false, verified: true, responded: true }, { zone: "ZONE-C-VAULT", intrusion: false, verified: true, responded: true }];
  let prevPhyi = phyi;
  const phyiEpochs = await Promise.all(phyiData.map(async (d, i) => {
    const tag = await h(`phyi-epoch:prev=${prevPhyi}:zone=${d.zone}:intrusion=${d.intrusion}:verified=${d.verified}:ep=${i}`);
    prevPhyi = tag;
    return { zone: d.zone, intrusionEvent: d.intrusion, complianceVerified: d.verified, responded: d.responded, tag };
  }));
  const phydFlag = phyiEpochs.some(e => e.intrusionEvent && !e.complianceVerified);
  const phydHead = await h(`phyd:phyi-head=${prevPhyi}:flag=${phydFlag}:facility=${facility}`);

  const dcgrRoot = await h(`dcgr:facility=${facility}:dcpr=${dcpr}:dcir=${dcir}:dccr=${dccr}:dcrr=${dcrr}:phyr=${phyr}:phyi=${phyi}:phyc=${phyc}:phym=${phym}`);
  const gcertRef = await h(`gcert-evidence:dcgr=${dcgrRoot}:facility=${facility}`);
  const fc2sdSeal = await h(`fc2sd:dcgr=${dcgrRoot}:dcdd=${dcddHead}:phyd=${phydHead}:period=2026-Q3:standards=NIST800-53-PE-AC-ISO27001`);

  return { scenario, facility, dcHeads, phyHeads, dcirEpochs, dcddHead, dcddFlag, phyiEpochs, phydHead, phydFlag, dcgrRoot, gcertRef, fc2sdSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { fam: "FAM-DC", gp: "GP-#341–344", inv: "DCPR/DCIR/DCCR/DCRR", desc: "Data center access provision, incident, change control, and resilience receipts — four operational lifecycle phases of every governed data center facility." },
  { fam: "FAM-PHY", gp: "GP-#345–348", inv: "PHYR/PHYI/PHYC/PHYM", desc: "Physical perimeter posture, intrusion event, compliance verification, and maintenance receipts — four lifecycle phases of every physical security boundary." },
];

const FAM_FC2 = [
  { pcm: "PCM-CCCLVI", id: "DCGR-CR", gp: "GP-#469", patent: PATENT_469, icon: Server, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Data Center & Physical Chain Governance Root",
    subtitle: "Aggregates FAM-DC (4 data center lifecycle heads) + FAM-PHY (4 physical security heads) into a single GCERT-CR bridge — DC operations and physical perimeter enter the Nucleus governance chain",
    what: "FAM-DC (DCPR/DCIR/DCCR/DCRR, GP-#341–344) records data center access provisioning, incidents, change control, and resilience verification. FAM-PHY (PHYR/PHYI/PHYC/PHYM, GP-#345–348) records physical perimeter posture, intrusion events, compliance verification, and maintenance. All 8 receipts are isolated. DCGR-CR binds all 8 into a single GCERT-CR bridge, aligning data center operational integrity and physical boundary security into one continuous governance chain. DC access anomalies and perimeter intrusions without compliance verification are now provable governance deficiencies — not physical security findings.",
    claims: ["DCGR.1 — FAM-DC aggregation (data center lifecycle heads: DCPR/DCIR/DCCR/DCRR)", "DCGR.2 — FAM-PHY aggregation (physical security heads: PHYR/PHYI/PHYC/PHYM)", "DCGR.3 — zone boundary binding (DC zone + physical perimeter alignment)", "DCGR.4 — GCERT-CR reference path (DC + physical in governance chain)"],
    standards: ["NIST SP 800-53 PE-3/PE-6/AC-3 · CMMC L2 PE.3.136 · ISO 27001 A.11", "FedRAMP PE controls · DoD DISA STIG DC access controls"] },
  { pcm: "PCM-CCCLVII", id: "DCDD-CR", gp: "GP-#470", patent: PATENT_470, icon: ShieldAlert, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Data Center Domain Drift Receipt",
    subtitle: "Chains consecutive DCIR + DCCR epochs — changes without DCCR receipts feed BDRFT-CR; unresolved access incidents trigger EMRG-CR; DC operational integrity is continuously governed",
    what: "DCIR-CR records data center incidents. DCCR-CR records authorized change events. But across consecutive periods, no primitive chains these epochs into a drift verifier detecting unauthorized changes. DCDD-CR chains consecutive DCIR-CR + DCCR-CR epochs, detects change events without a corresponding DCCR-CR receipt — an unauthorized modification — and feeds into BDRFT-CR as a DC operational integrity dimension. Unresolved access incidents (DCIR-CR without resolution receipt) trigger EMRG-CR. A data center change without authorization is not a SOC finding — it is a BDRFT-CR governance event with a cryptographic receipt.",
    claims: ["DCDD.1 — DCIR + DCCR epoch binding (access incident + change coverage)", "DCDD.2 — unauthorized change detection (change without DCCR receipt → BDRFT-CR)", "DCDD.3 — EMRG-CR trigger on unresolved access incident", "DCDD.4 — FCGR-CR cross-chain alignment (DC drift + evidence chain binding)"],
    standards: ["NIST SP 800-53 AC-3/PE-3 · CMMC L2 AC.2.006/PE.3.136 · FedRAMP AC/PE", "ISO 27001 A.11.2 · DISA STIG DC change management"] },
  { pcm: "PCM-CCCLVIII", id: "PHYD-CR", gp: "GP-#471", patent: PATENT_471, icon: Building2, color: "text-red-400", border: "border-red-500/30", bg: "bg-red-500/5",
    title: "Physical Security Domain Drift Receipt",
    subtitle: "Chains consecutive PHYI epochs — perimeter intrusions without PHYC compliance verification trigger AUTH-CR; sustained unresponded perimeter events trigger EMRG-CR",
    what: "PHYI-CR records a physical intrusion event at a perimeter boundary. But an intrusion without a corresponding PHYC-CR compliance verification — proof that the incident was classified, investigated, and resolved per policy — is a policy compliance deficiency. No primitive chains consecutive PHYI-CR receipts into a drift verifier feeding BDRFT-CR. PHYD-CR chains consecutive PHYI-CR epochs, detects perimeter intrusion events without PHYC-CR verification receipts, and triggers AUTH-CR condition review. Sustained unresponded perimeter events — perimeter boundary failures — trigger EMRG-CR. Physical boundary integrity is now a first-class continuously governed dimension.",
    claims: ["PHYD.1 — PHYI epoch binding (consecutive intrusion-event coverage)", "PHYD.2 — PHYC compliance cross-check (intrusion without verification → AUTH-CR)", "PHYD.3 — AUTH-CR condition on unverified perimeter breach", "PHYD.4 — EMRG-CR on sustained perimeter failure (policy compliance cascade)"],
    standards: ["NIST SP 800-53 PE-3/PE-6 · CMMC L2 PE.3.136 · FedRAMP PE-3/PE-6", "ISO 27001 A.11.1 · DoD 5200.08-R physical security regs"] },
  { pcm: "PCM-CCCLIX", id: "FC2SD-CR", gp: "GP-#472", patent: PATENT_472, icon: Stamp, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Full Chain Extended Sovereignty Declaration",
    subtitle: "Annual full-chain audit extended governance seal: DCGR + DCDD + PHYD in one LONG-CR artifact — NIST 800-53 PE/AC annual evidence, FedRAMP annual PE review, ISO 27001 A.11 annual review",
    what: "DCGR-CR, DCDD-CR, and PHYD-CR together prove full-chain audit extended governance across DC operational integrity, domain drift, and physical boundary security. FC2SD-CR is the annual governance seal: chains all three heads into a single LONG-CR archival artifact. Combined with FC1SD-CR (FAM-EG/HW), the two seals together constitute a complete annual Full Chain Audit governance archive — one artifact per tier covering evidence + hardware and data center + physical security — satisfying NIST SP 800-53 PE/AC annual controls, FedRAMP annual PE review, and ISO 27001 A.11 annual assessment.",
    claims: ["FC2SD.1 — DCGR + DCDD + PHYD aggregation (full extended posture seal)", "FC2SD.2 — LONG-CR archival path (annual DC + physical governance archive)", "FC2SD.3 — NIST 800-53 PE/AC annual evidence mapping", "FC2SD.4 — FC1SD cross-reference (complete full-chain audit dual-tier archive)"],
    standards: ["NIST SP 800-53 PE/AC annual controls · FedRAMP annual PE review", "ISO 27001 A.11 annual assessment · CMMC L2 PE annual review"] },
];

type Tab = "heads" | "dc" | "physical" | "seal";

function FullChainExtendedDemo() {
  const [result, setResult] = useState<Fc2Result | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"clean" | "dc_anomaly_and_perimeter_breach">("clean");
  const [tab, setTab] = useState<Tab>("heads");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runFullChainExtended(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "heads", label: "FAM-DC/PHY Heads" }, { id: "dc", label: "DCDD Drift" },
    { id: "physical", label: "PHYD Drift" }, { id: "seal", label: "FC2SD Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["clean", "dc_anomaly_and_perimeter_breach"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "clean" ? "Clean (all authorized)" : "DC anomaly + perimeter breach"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run Full Chain Extended Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario !== "clean" ? "text-red-400 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario !== "clean" ? "⚠ DC ANOMALY + PERIMETER BREACH" : "✓ CLEAN"}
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
                <div className="text-muted-foreground mb-2">FAM-DC Data Center Heads:</div>
                {Object.entries(result.dcHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                ))}
                <div className="text-muted-foreground mt-3 mb-2">FAM-PHY Physical Security Heads:</div>
                {Object.entries(result.phyHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-red-400/70">{v}</span></div>
                ))}
              </>
            )}
            {tab === "dc" && (
              <>
                <div className="text-muted-foreground mb-2">DCDD-CR Data Center Epochs:</div>
                {result.dcirEpochs.map((e, i) => (
                  <div key={i} className={`flex items-center gap-3 ${e.changePresent && !e.dccr ? "text-amber-300" : "text-green-400"}`}>
                    <span className="w-36">{e.event}</span>
                    <span>{e.changePresent ? "change" : "no-change"}</span>
                    <span>{e.dccr ? "DCCR✓" : "NO-DCCR"}</span>
                    {e.changePresent && !e.dccr && <span className="font-semibold">UNAUTHORIZED → BDRFT-CR</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">DCDD flag</span><span className={result.dcddFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.dcddFlag ? "TRUE → BDRFT-CR + EMRG-CR" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">DCDD head</span><span className="text-primary/80">{result.dcddHead}</span></div>
                </div>
              </>
            )}
            {tab === "physical" && (
              <>
                <div className="text-muted-foreground mb-2">PHYD-CR Physical Security Epochs:</div>
                {result.phyiEpochs.map((e, i) => (
                  <div key={i} className={`flex items-center gap-3 ${e.intrusionEvent && !e.complianceVerified ? "text-red-400" : "text-green-400"}`}>
                    <span className="w-28">{e.zone}</span>
                    <span>{e.intrusionEvent ? "INTRUSION" : "clear"}</span>
                    <span>{e.complianceVerified ? "PHYC✓" : "NO-PHYC"}</span>
                    {e.intrusionEvent && !e.complianceVerified && <span className="font-semibold">→ AUTH-CR</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">PHYD flag</span><span className={result.phydFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.phydFlag ? "TRUE → AUTH-CR + EMRG-CR (PE-3/PE-6)" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">PHYD head</span><span className="text-red-400/70">{result.phydHead}</span></div>
                </div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">DCGR-CR → GCERT-CR → FC2SD-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">DCGR root</span><span className="text-primary/80">{result.dcgrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">FC2SD seal</span><span className="text-violet-400 font-semibold">{result.fc2sdSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Pair with</span><span className="text-green-400">FC1SD-CR (FAM-EG/HW) → complete dual-tier Full Chain Audit</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_469 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusFullChainExtended() {
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">
        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {["FAM-FC2", "GUARDIAN POSSE IP", "GP-#469–#472 · PREPARING", "PCM-CCCLVI–CCCLIX", "FAM-DC + FAM-PHY · GP-#341–348"].map((l, i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{l}</span>
          ))}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Full Chain Audit — Extended Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            FAM-DC (GP-#341–344) covers the four data center operational phases: access provisioning, incident, change control, and resilience. FAM-PHY (GP-#345–348) covers the four physical security phases: perimeter posture, intrusion, compliance verification, and maintenance. FAM-FC2 bridges both into the Nucleus governance chain — the second tier of the full-chain audit governance stack.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">FAM-DC and FAM-PHY receipts prove DC operational and physical security governance at the event level. Neither has a GCERT-CR reference path. Unauthorized DC changes and unverified perimeter breaches are SOC/physical security findings — not governance events.</p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-FC2:</span> DC change anomalies are SOC tickets. Perimeter breaches without PHYC are physical security write-ups. FedRAMP PE/AC findings surface at annual assessments.</div>
            <div><span className="text-primary">After FAM-FC2:</span> DCGR-CR → GCERT-CR → AUTH-CR. DC change without DCCR → BDRFT-CR. Perimeter breach without PHYC → AUTH-CR immediately (NIST PE-3/PE-6).</div>
          </div>
        </div>

        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-4 py-3 text-[13px] font-mono text-cyan-300/70 leading-relaxed">
          Pairs with FC1SD-CR (FAM-FC1, GP-#465–468) to form the complete Full Chain Audit dual-tier governance archive: FC1SD-CR covers evidence + hardware lifecycle; FC2SD-CR covers data center + physical security.
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-full-chain-core"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← Full Chain Core</span></Link>
          <Link href="/full-chain-audit"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">Full Chain Audit Root →</span></Link>
        </div>

        <div>
          <button onClick={() => setFoundOpen(v => !v)} className="w-full flex items-center justify-between py-3 text-left">
            <div><div className="font-semibold text-lg">FAM-DC + FAM-PHY Foundation · 8 inventions · GP-#341–348</div>
              <div className="text-xs text-muted-foreground font-mono">DCPR/DCIR/DCCR/DCRR · PHYR/PHYI/PHYC/PHYM</div></div>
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
          <h2 className="text-2xl font-bold">FAM-FC2 — Four Full Chain Extended Bridge Inventions</h2>
          {FAM_FC2.map(inv => {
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
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain in your browser. Switch to DC anomaly + perimeter breach to see FedRAMP PE/AC governance events surface immediately.</p>
          <FullChainExtendedDemo />
        </div>

        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-FC2</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_FC2.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} /><span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">4 bridge inventions · GP-#469–#472 · PCM-CCCLVI–CCCLIX · bridges FAM-DC + FAM-PHY (GP-#341–348) · next free GP-#473</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
