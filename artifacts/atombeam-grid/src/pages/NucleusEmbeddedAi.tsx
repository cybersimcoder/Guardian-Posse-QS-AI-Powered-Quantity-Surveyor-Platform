import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Cpu, Activity, Thermometer, Package, CheckCircle2, ChevronRight, Play, AlertTriangle, ArrowRight, ExternalLink } from "lucide-react";
import { PATENT_421, PATENT_422, PATENT_423, PATENT_424 } from "@/lib/patent";
import { ScrollReveal } from "@/components/ScrollReveal";
import { LandingModal } from "@/components/LandingModal";
import { PageMeta } from "@/components/PageMeta";
import { PcmCellGrid } from "@/components/PcmCellGrid";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface RtosChainHeads { famS: string; famT: string; famU: string; famV: string; famW: string; famY: string }
interface TaskEpoch { epoch: number; taskId: string; rtcrTag: string; overrun: boolean; deadlineMs: number; actualMs: number }
interface PowerState { pbr: string; wcr: string; thr: string; ecr: string; exceeded: boolean }
interface EmResult {
  scenario: "healthy" | "degraded";
  deployment: string; device: string;
  chainHeads: RtosChainHeads;
  taskEpochs: TaskEpoch[];
  rtbrChain: string; rtbrGapFlag: boolean;
  power: PowerState;
  ewdcHead: string; ewdcExceeded: boolean;
  eagrRoot: string; gcertRef: string;
  sdkSvr: string; esigRoot: string;
  ms: number;
}

async function runEmbeddedAi(scenario: "healthy" | "degraded"): Promise<EmResult> {
  const t0 = performance.now();
  const deployment = "hermes3-autonomous-vehicle-2026-jul";
  const device = "EDGE-NODE-MCU-01";

  // FAM-S through FAM-Y chain heads (simulated hardware roots)
  const famS = await h(`fam-s:wear-oracle:device=${device}:epoch=1:cell-state=0x3A`);
  const famT = await h(`fam-t:crta-chain:device=${device}:prev=${famS}:seq=1247`);
  const famU = await h(`fam-u:verigate-anchor:device=${device}:prev=${famT}:hw-id=PUF-0x9F3A`);
  const famV = await h(`fam-v:production-bridge:device=${device}:hal-fw=v2.4.1:array-consensus=ok`);
  const famW = await h(`fam-w:lifecycle-compliance:device=${device}:prev=${famV}:scrub-cycles=142`);
  const famY = await h(`fam-y:sdk-self-verify:device=${device}:sdk-sha256=a3f9c1:vmr=2.4.1`);
  const chainHeads: RtosChainHeads = { famS, famT, famU, famV, famW, famY };

  // RTOS task epochs (scenario=degraded has an overrun)
  const taskData = scenario === "degraded"
    ? [{ deadline: 10, actual: 9 }, { deadline: 10, actual: 11 }, { deadline: 10, actual: 8 }, { deadline: 10, actual: 10 }]
    : [{ deadline: 10, actual: 9 }, { deadline: 10, actual: 8 }, { deadline: 10, actual: 9 }, { deadline: 10, actual: 7 }];
  let prevRtcr = "0000000000000000";
  const taskEpochs: TaskEpoch[] = await Promise.all(taskData.map(async (t, i) => {
    const taskId = `inference-task-${i}`;
    const overrun = t.actual > t.deadline;
    const rtcrTag = await h(`rtcr:prev=${prevRtcr}:task=${taskId}:deadline=${t.deadline}:actual=${t.actual}:overrun=${overrun}`);
    prevRtcr = rtcrTag;
    return { epoch: i + 1, taskId, rtcrTag, overrun, deadlineMs: t.deadline, actualMs: t.actual };
  }));
  const rtbrGapFlag = taskEpochs.some(t => t.overrun);
  const rtbrChain = await h(`rtbr:epoch-head=${prevRtcr}:gap=${rtbrGapFlag}:coverage=4/4`);

  // FAM-X power/wear/thermal (scenario=degraded: thermal exceeded)
  const thermalOk = scenario === "healthy";
  const pbr = await h(`pbr:budget=4.2W:actual=${scenario === "degraded" ? "4.1" : "3.8"}W:ok=true`);
  const wcr = await h(`wcr:wear-epoch=142:rated=200:ok=true`);
  const thr = await h(`thr:temp=${scenario === "degraded" ? "89" : "62"}C:limit=85C:ok=${thermalOk}`);
  const ecr = await h(`ecr:cascade=${thermalOk ? "ok" : "thermal-throttle"}:prev=${thr}`);
  const ewdcExceeded = !thermalOk;
  const ewdcHead = await h(`ewdc:pbr=${pbr}:wcr=${wcr}:thr=${thr}:ecr=${ecr}:exceeded=${ewdcExceeded}:delta-kww=0.9821`);

  // EAGR-CR
  const eagrRoot = await h(`eagr:deploy=${deployment}:device=${device}:fam-s=${famS}:fam-t=${famT}:fam-u=${famU}:fam-v=${famV}:fam-w=${famW}:fam-y=${famY}`);
  const gcertRef = await h(`gcert-evidence:eagr=${eagrRoot}:deploy=${deployment}`);

  // ESIG-CR
  const sdkSvr = await h(`svr:sdk-binary=0xa3f9c1:spa=sdk-anchor:vmr=v2.4.1:ucb=channel-signed`);
  const esigRoot = await h(`esig:svr=${sdkSvr}:eagr=${eagrRoot}:rtbr=${rtbrChain}:ewdc=${ewdcHead}:period=2026-Q3`);

  return { scenario, deployment, device, chainHeads, taskEpochs, rtbrChain, rtbrGapFlag, power: { pbr, wcr, thr, ecr, exceeded: ewdcExceeded }, ewdcHead, ewdcExceeded, eagrRoot, gcertRef, sdkSvr, esigRoot, ms: Math.round(performance.now() - t0) };
}

const RTOS_FAMILIES = [
  { fam: "FAM-S", pcm: "PCM-LXIX–LXXII",   gp: "GP-#69–72",   title: "rtosPCM Codec Core",          desc: "MLC cell-state encoder, wear entropy, RTOS write attestation, formal correctness predicate." },
  { fam: "FAM-T", pcm: "PCM-LXXIII–LXXVI",  gp: "GP-#73–76",   title: "rtosPCM CRTA Chains",         desc: "State-transition receipt, wear-epoch receipt, multi-level cell receipt, read-disturb attestation." },
  { fam: "FAM-U", pcm: "PCM-LXXVII–LXXX",   gp: "GP-#77–80",   title: "rtosPCM VeriGate",            desc: "Hardware anchor receipt, freshness gate, integrity seal, cross-protocol bridge." },
  { fam: "FAM-V", pcm: "PCM-LXXXI–LXXXIV",  gp: "GP-#81–84",   title: "rtosPCM Production Bridge",   desc: "HAL firmware attestation, array consensus, scrub-cycle receipt, cold-boot continuity." },
  { fam: "FAM-W", pcm: "PCM-LXXXV–LXXXVIII",gp: "GP-#85–88",   title: "rtosPCM Lifecycle",           desc: "Cell retirement, dual-time anchor, firmware update migration, compliance audit bundle." },
  { fam: "FAM-X", pcm: "PCM-LXXXIX–XCII",   gp: "GP-#89–92",   title: "rtosPCM Power-Adaptive",      desc: "Power budget receipt, wear-cost encoding, thermal headroom throttle, efficiency cascade." },
  { fam: "FAM-Y", pcm: "PCM-XCIII–XCVI",    gp: "GP-#93–96",   title: "rtosPCM SDK Integrity",       desc: "SDK binary anchor, version matrix receipt, update channel binding, self-verification." },
];

const FAM_EM = [
  { pcm: "PCM-CCCVIII", id: "EAGR-CR", gp: "GP-#421", patent: PATENT_421, icon: Cpu,         color: "text-primary",    border: "border-primary/30",   bg: "bg-primary/5",
    title: "Embedded AI Governance Root",
    subtitle: "Aggregates 48 rtosPCM receipts (FAM-S through FAM-Y) into a single Nucleus governance root — the bridge from hardware-rooted RTOS receipts to GCERT-CR",
    what: "48 rtosPCM inventions (FAM-S through FAM-Y, GP-#69–#116) produce hardware-rooted receipts: wear oracle, CRTA chains, VeriGate hardware anchor, production bridge, lifecycle compliance, power-adaptive encoding, SDK integrity. No mechanism aggregates these into a Nucleus governance root. EAGR-CR is that root: binds FAM-S/T/U chain heads (codec + CRTA + VeriGate hardware anchor) + FAM-V/W lifecycle state + FAM-Y SDK self-verification hash into a single Nucleus governance artifact. For autonomous vehicles, surgical robots, and industrial AI: the first primitive that makes hardware-rooted RTOS receipts part of a Nucleus governance chain, authorisable by AUTH-CR and archivable in LONG-CR.",
    claims: ["EAGR.1 — FAM-S/T/U aggregation (codec + CRTA + VeriGate anchor)", "EAGR.2 — FAM-V/W lifecycle binding (production + compliance state)", "EAGR.3 — FAM-Y SDK verification binding (software identity)", "EAGR.4 — GCERT-CR reference path (embedded AI in governance chain)"],
    standards: ["EO 14110 · IEC 62443 · ISO 26262 (automotive AI) · DO-178C (avionics AI)", "FDA SaMD · NIST AI RMF Measure 2.5 · EU AI Act Annex III (high-risk embedded AI)"] },
  { pcm: "PCM-CCCIX",   id: "RTBR-CR", gp: "GP-#422", patent: PATENT_422, icon: Activity,    color: "text-cyan-300",  border: "border-cyan-500/30",  bg: "bg-cyan-500/5",
    title: "RTOS Task-Bound Receipt",
    subtitle: "Chains consecutive RTCR receipts across a scheduling epoch — deadline overruns and task gaps are first-class governance events feeding EAGR-CR",
    what: "The RTOS Task-Bound CRTA Receipt (RTCR, PCM-LXVI) proves that a specific task ran within its deadline and produced a valid CRTA tag. But governance requires proof that the entire task schedule — every scheduled inference task across every epoch — was deadline-compliant and receipt-producing. RTBR-CR chains consecutive RTCR receipts and produces a governance receipt that proves: every task slot had a RTCR, no task overran its deadline, and the epoch's CRTA chain is gapless. For safety-critical embedded AI: missed tasks or deadline overruns are now first-class governance events feeding into EAGR-CR.",
    claims: ["RTBR.1 — consecutive RTCR binding (epoch coverage, gaps detectable)", "RTBR.2 — deadline compliance flag (overrun → governance event)", "RTBR.3 — CRTA chain continuity (gapless epoch proof)", "RTBR.4 — EAGR-CR integration (task schedule in embedded governance root)"],
    standards: ["DO-178C DAL A-C · IEC 61508 SIL 1-4 · ISO 26262 ASIL A-D", "FDA SaMD TIR · EU AI Act Annex III (real-time AI scheduling)"] },
  { pcm: "PCM-CCCX",    id: "EWDC-CR", gp: "GP-#423", patent: PATENT_423, icon: Thermometer, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Embedded Watchdog & Drift Continuity Receipt",
    subtitle: "Aggregates FAM-X power+wear+thermal receipts into a continuous health delta — KWW-weighted, feeds BDRFT-CR, triggers EMRG-CR on envelope violation",
    what: "Embedded AI deployments run for months or years in isolation. The power-adaptive receipts (FAM-X: PBR/WCR/THR/ECR) monitor resource constraints. The wear oracle (PCM-I) monitors storage wear. But no primitive combines these into a continuous governance receipt that monitors whether the deployed embedded AI has drifted from its authorized operating envelope — power, wear, thermal, task schedule. EWDC-CR aggregates FAM-X receipts into a deployment health delta, applies KWW decay for idle-time weighting, and feeds into BDRFT-CR as an embedded deployment health dimension. Exceeding AUTH-CR thresholds triggers EMRG-CR.",
    claims: ["EWDC.1 — FAM-X aggregation (power + wear + thermal receipts)", "EWDC.2 — KWW-weighted health decay (idle-time amplification)", "EWDC.3 — BDRFT-CR integration (embedded health as continuous governance dimension)", "EWDC.4 — EMRG-CR trigger on authorized envelope violation"],
    standards: ["IEC 61508 SIL · ISO 26262 ASIL · DO-178C DAL", "EU AI Act Art. 9 (ongoing risk management) · NIST AI RMF Measure 2.5"] },
  { pcm: "PCM-CCCXI",   id: "ESIG-CR", gp: "GP-#424", patent: PATENT_424, icon: Package,     color: "text-violet-400",border: "border-violet-500/30",bg: "bg-violet-500/5",
    title: "Embedded SDK Integrity & Governance Seal",
    subtitle: "Annual embedded AI governance seal: FAM-Y SDK identity + EAGR + RTBR + EWDC in one cryptographic posture artifact — the COMP-CR for embedded deployments",
    what: "The SDK integrity family (FAM-Y: SPA/VMR/UCB/SVR) proves the embedded SDK binary is the authorised version. But SDK integrity is one dimension. ESIG-CR is the embedded governance seal: chains FAM-Y SVR self-verification hash + EAGR-CR root + RTBR-CR epoch proof + EWDC-CR health state into a single per-deployment governance artifact covering the full embedded AI posture — software identity, task scheduling compliance, hardware health, and Nucleus chain root. For LONG-CR annual archival: ESIG-CR is the embedded AI equivalent of COMP-CR — a cryptographic proof that the edge device maintained governance across the full reporting period.",
    claims: ["ESIG.1 — FAM-Y SVR binding (SDK identity + self-verification)", "ESIG.2 — EAGR + RTBR + EWDC aggregation (full embedded posture seal)", "ESIG.3 — LONG-CR archival path (annual embedded governance archive)", "ESIG.4 — ZKAG-CR tiered disclosure (firmware posture without revealing IP)"],
    standards: ["IEC 62443 · ISO 26262 · DO-178C · FDA SaMD", "EU AI Act Art. 12/43 · NIST AI RMF GOVERN · OMB M-24-10"] },
];

type Tab = "rtos" | "tasks" | "power" | "seal";

function EmbeddedAiDemo() {
  const [result, setResult] = useState<EmResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"healthy" | "degraded">("healthy");
  const [tab, setTab] = useState<Tab>("rtos");

  const run = useCallback(async (s: "healthy" | "degraded") => {
    setRunning(true); setResult(null); setTab("rtos");
    setResult(await runEmbeddedAi(s));
    setRunning(false);
  }, []);

  const TABS: { id: Tab; label: string }[] = [
    { id: "rtos",  label: "FAM-S→Y chains + EAGR-CR" },
    { id: "tasks", label: "RTBR-CR task epochs" },
    { id: "power", label: "EWDC-CR health" },
    { id: "seal",  label: "ESIG-CR governance seal" },
  ];

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/30">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className="text-xs font-mono text-primary uppercase tracking-widest">Live Demo</span>
          <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/60 bg-primary/5">Hermes 3 Autonomous Vehicle · Edge Node MCU-01</span>
        </div>
        <div className="text-sm text-muted-foreground">Embedded AI governance chain — rtosPCM FAM-S→Y → EAGR-CR + RTBR-CR + EWDC-CR → ESIG-CR → GCERT-CR</div>
      </div>
      <div className="px-5 py-3 border-b border-border/20 flex flex-wrap gap-2 items-center">
        {(["healthy", "degraded"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`text-xs font-mono px-3 py-1.5 rounded border transition-colors ${scenario === s ? (s === "healthy" ? "text-primary border-primary/40 bg-primary/10" : "text-amber-300 border-amber-500/40 bg-amber-500/10") : "text-muted-foreground border-border/40 hover:border-border"}`}>
            {s === "healthy" ? "Nominal deployment" : "Task overrun + thermal breach"}
          </button>
        ))}
        <button onClick={() => run(scenario)} disabled={running}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono border border-primary/40 text-primary bg-primary/8 hover:bg-primary/15 transition-colors disabled:opacity-50">
          <Play className="w-3 h-3" />{running ? "Computing…" : "Run chain"}
        </button>
      </div>
      {!result && !running && <div className="px-5 py-8 text-center text-sm text-muted-foreground">Press <span className="text-primary font-mono">Run chain</span> to generate the embedded AI governance receipt chain.</div>}
      {running && <div className="px-5 py-8 text-center text-sm text-primary font-mono animate-pulse">Building embedded AI governance chain…</div>}
      {result && (
        <div>
          <div className="flex overflow-x-auto border-b border-border/30">
            {TABS.map(t => <button key={t.id} onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 text-xs font-mono whitespace-nowrap transition-colors border-b-2 ${tab === t.id ? "border-primary text-primary bg-primary/5" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{t.label}</button>)}
          </div>
          <div className="p-5 space-y-4">
            {tab === "rtos" && (
              <>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider">rtosPCM FAM-S through FAM-Y — hardware chain heads</div>
                <div className="space-y-1.5">
                  {(Object.entries(result.chainHeads) as [string, string][]).map(([k, v]) => (
                    <div key={k} className="rounded border border-border/30 bg-background/40 px-3 py-2 text-xs flex gap-3">
                      <span className={`font-mono font-semibold w-16 shrink-0 ${k === "famS" ? "text-primary" : k === "famT" ? "text-cyan-300" : k === "famU" ? "text-amber-300" : k === "famV" ? "text-green-400" : k === "famW" ? "text-violet-400" : "text-orange-400"}`}>{k.replace("fam", "FAM-").toUpperCase()}</span>
                      <span className="font-mono text-foreground/70">{v}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2 text-xs">
                  <div className="text-[13px] font-mono text-primary uppercase tracking-wider">EAGR-CR — Embedded AI Governance Root</div>
                  <div className="rounded border border-primary/30 bg-background/60 px-3 py-2 font-mono">
                    <span className="text-muted-foreground/50">EAGR-CR: </span><span className="text-primary">{result.eagrRoot}</span>
                  </div>
                  <div className="rounded border border-primary/20 bg-background/40 px-3 py-2 font-mono">
                    <span className="text-muted-foreground/50">GCERT-CR ref: </span><span className="text-primary/70">{result.gcertRef}</span>
                  </div>
                  <div className="text-muted-foreground/50 text-[13px]">EAGR-CR makes all 48 rtosPCM receipts part of the Nucleus governance chain — one receipt that any auditor can verify against the GCERT-CR.</div>
                </div>
              </>
            )}
            {tab === "tasks" && (
              <>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider">RTBR-CR — RTOS inference task epoch coverage</div>
                {result.taskEpochs.map(e => (
                  <div key={e.epoch} className={`rounded border p-3 text-xs space-y-1 ${e.overrun ? "border-red-500/30 bg-red-500/8" : "border-green-500/20 bg-green-500/5"}`}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold">Epoch {e.epoch}</span>
                      <span className={`font-mono font-semibold ${e.overrun ? "text-red-400" : "text-green-400"}`}>
                        {e.actualMs}ms / {e.deadlineMs}ms deadline {e.overrun ? "⚠ OVERRUN" : "✓"}
                      </span>
                    </div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-20">RTCR tag</span><span className="font-mono text-foreground/70">{e.rtcrTag}</span></div>
                    {e.overrun && <div className="text-red-400 text-[13px]">→ RTBR gap flag → EAGR-CR governance event → BDRFT-CR (embedded health dimension)</div>}
                  </div>
                ))}
                <div className={`rounded border p-3 text-xs ${result.rtbrGapFlag ? "border-amber-500/20 bg-amber-500/5" : "border-green-500/20 bg-green-500/5"}`}>
                  <div className="flex gap-2"><span className="text-muted-foreground/50 w-20">RTBR chain</span><span className={`font-mono ${result.rtbrGapFlag ? "text-amber-300" : "text-green-400"}`}>{result.rtbrChain}</span></div>
                  <div className={`text-[13px] mt-1 ${result.rtbrGapFlag ? "text-amber-300" : "text-green-400"}`}>{result.rtbrGapFlag ? "Gap flag: true — task overrun detected" : "Gap flag: false — all tasks within deadline"}</div>
                </div>
              </>
            )}
            {tab === "power" && (
              <>
                <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-wider">EWDC-CR — FAM-X power + wear + thermal health</div>
                {[
                  { k: "PBR (power budget)", tag: result.power.pbr, ok: true },
                  { k: "WCR (wear cost)", tag: result.power.wcr, ok: true },
                  { k: "THR (thermal)", tag: result.power.thr, ok: !result.power.exceeded },
                  { k: "ECR (efficiency cascade)", tag: result.power.ecr, ok: !result.power.exceeded },
                ].map(item => (
                  <div key={item.k} className={`rounded border p-3 text-xs space-y-1 ${item.ok ? "border-green-500/20 bg-green-500/5" : "border-red-500/20 bg-red-500/8"}`}>
                    <div className={`font-mono font-semibold ${item.ok ? "text-green-400" : "text-red-400"}`}>{item.k} {item.ok ? "✓" : "⚠ EXCEEDED"}</div>
                    <div className="flex gap-2"><span className="text-muted-foreground/50 w-12">Tag</span><span className="font-mono text-foreground/70">{item.tag}</span></div>
                  </div>
                ))}
                <div className={`rounded border p-3 text-xs ${result.ewdcExceeded ? "border-red-500/20 bg-red-500/8" : "border-green-500/20 bg-green-500/5"}`}>
                  <div className="flex gap-2"><span className="text-muted-foreground/50 w-20">EWDC head</span><span className={`font-mono ${result.ewdcExceeded ? "text-red-400" : "text-green-400"}`}>{result.ewdcHead}</span></div>
                  {result.ewdcExceeded && (
                    <div className="mt-2 space-y-1">
                      {["EWDC-CR threshold crossed → BDRFT-CR updated (embedded health dimension)", "BDRFT-CR > COND-CR condition → EMRG-CR evaluation", "EMRG-CR flags thermal breach → REVK-CR evaluation begins"].map(s => (
                        <div key={s} className="flex items-center gap-2 text-muted-foreground text-[13px]"><ArrowRight className="w-3 h-3 text-red-400 shrink-0" />{s}</div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 space-y-2 text-xs">
                  <div className="text-[13px] font-mono text-primary uppercase tracking-wider">EAGR-CR + RTBR-CR + EWDC-CR inputs</div>
                  {[["EAGR-CR", result.eagrRoot], ["RTBR-CR", result.rtbrChain], ["EWDC-CR", result.ewdcHead], ["FAM-Y SVR", result.sdkSvr]].map(([k, v]) => (
                    <div key={k} className="flex gap-2"><span className="text-muted-foreground/50 w-24 shrink-0 font-mono text-[13px]">{k}</span><span className="font-mono text-foreground/70 text-[13px] break-all">{v}</span></div>
                  ))}
                </div>
                <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-4 space-y-2 text-xs">
                  <div className="text-[13px] font-mono text-violet-400 uppercase tracking-wider">ESIG-CR — Embedded AI Governance Seal (Q3 2026)</div>
                  <div className="text-muted-foreground">EAGR-CR + RTBR-CR epoch proof + EWDC-CR health state + FAM-Y SDK self-verification — the full embedded AI governance posture for this reporting period.</div>
                  <div className="rounded border border-violet-500/20 bg-background/40 px-3 py-2 font-mono">
                    <span className="text-muted-foreground/50">ESIG-CR: </span><span className="text-violet-300">{result.esigRoot}</span>
                  </div>
                  <div className="text-xs text-muted-foreground border-t border-border/20 pt-2 space-y-1">
                    {["LONG-CR archivable — ESIG-CR ready for annual governance archive", "ZKAG-CR compatible — firmware posture without revealing embedded IP", result.rtbrGapFlag || result.ewdcExceeded ? "⚠ Seal includes governance deficiencies — BDRFT-CR updated" : "✓ No governance deficiencies — full compliance posture"].map((s, i) => (
                      <div key={i} className="flex items-center gap-2">
                        {s.startsWith("⚠") ? <AlertTriangle className="w-3 h-3 text-amber-300 shrink-0" /> : <CheckCircle2 className="w-3 h-3 text-green-400 shrink-0" />}
                        <span className={s.startsWith("⚠") ? "text-amber-300" : ""}>{s.replace(/^[⚠✓] /, "")}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
            <div className="text-[13px] font-mono text-muted-foreground/40">Generated in {result.ms}ms · Web Crypto HMAC-SHA-256</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function NucleusEmbeddedAi() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [showFoundation, setShowFoundation] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <PageMeta title="Embedded AI Governance — FAM-EM · Guardian Posse" description="48 rtosPCM hardware-rooted receipts bridged into the Nucleus governance chain — making autonomous vehicles, surgical robots, and avionics AI governable, authorizable, and archivable for the first time." path="/nucleus-embedded-ai" />
        <div>
          <div className="flex flex-wrap gap-2 mb-5">
            {["FAM-EM", "GUARDIAN POSSE IP"].map(t => <span key={t} className="text-[13px] font-mono border border-border/60 rounded px-1.5 py-0.5 text-muted-foreground">{t}</span>)}
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">GP-#421–#424 · PREPARING</span>
            <span className="text-[13px] font-mono border border-primary/20 rounded px-1.5 py-0.5 text-primary/70 bg-primary/5">PCM-CCCVIII–CCCXI</span>
            <span className="text-[13px] font-mono border border-green-500/30 rounded px-1.5 py-0.5 text-green-400/70 bg-green-500/5">rtosPCM FAM-S→Y · 48 inventions · SUBMITTED</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold mb-3">Embedded AI Governance</h1>
          <p className="text-lg text-muted-foreground max-w-3xl mb-4">48 rtosPCM inventions across FAM-S through FAM-Y (GP-#69–#116) produce hardware-rooted receipts for wear, CRTA chains, VeriGate anchors, power, lifecycle, and SDK integrity. FAM-EM bridges all 48 into the Nucleus governance chain — making embedded RTOS AI deployments governable, authorisable, and archivable for the first time.</p>
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-5 py-4 max-w-3xl mb-6">
            <div className="text-sm font-semibold text-primary mb-2">The integration gap — the highest-stakes AI deployments are the least governed</div>
            <div className="text-sm text-muted-foreground space-y-1">
              <div>Autonomous vehicles, surgical robots, and avionics AI run on RTOS with 48 hardware-rooted receipts. But none of those receipts connect to a Nucleus governance chain — there is no GCERT-CR for embedded AI.</div>
              <div className="font-mono text-xs mt-2 space-y-0.5">
                <div><span className="text-muted-foreground/50">Before FAM-EM:</span> 48 hardware receipts exist. Governance chain has zero visibility into embedded AI.</div>
                <div><span className="text-primary">After FAM-EM:</span> EAGR-CR → GCERT-CR → AUTH-CR. Embedded AI is governed, authorised, and sealed.</div>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/nucleus-human-oversight" className="text-xs font-mono text-primary border border-primary/30 rounded px-3 py-1.5 hover:bg-primary/8 transition-colors">← Human Oversight Gov</Link>
            <Link href="/nucleus-federated-gov" className="text-xs font-mono text-muted-foreground border border-border/50 rounded px-3 py-1.5 hover:border-border transition-colors">Federated Gov →</Link>
            <button onClick={() => setModalOpen(true)} className="flex items-center gap-1.5 text-xs font-mono text-lime-400 border border-lime-500/30 rounded px-3 py-1.5 hover:bg-lime-500/8 transition-colors ml-auto">
              <ExternalLink className="w-3.5 h-3.5" /> Embedded AI Brief ↗
            </button>
          </div>
        </div>

        <ScrollReveal>
        <div>
          <button onClick={() => setShowFoundation(v => !v)} className="w-full flex items-center justify-between py-2 text-left">
            <h2 className="text-xl font-bold">rtosPCM Foundation <span className="text-sm font-normal text-green-400 ml-2">· 48 inventions · FAM-S through FAM-Y · GP-#69–116 · submitted</span></h2>
            <ChevronRight className={`w-5 h-5 text-muted-foreground transition-transform ${showFoundation ? "rotate-90" : ""}`} />
          </button>
          {showFoundation && (
            <div className="mt-3 grid sm:grid-cols-2 gap-3">
              {RTOS_FAMILIES.map(f => (
                <div key={f.fam} className="rounded-lg border border-border/40 bg-background/40 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono font-bold text-primary">{f.fam}</span>
                    <span className="text-[13px] font-mono text-muted-foreground">{f.pcm} · {f.gp}</span>
                    <span className="text-[13px] font-mono border border-green-500/30 rounded px-1 py-0.5 text-green-400 bg-green-500/5">SUBMITTED</span>
                  </div>
                  <div className="text-sm font-semibold">{f.title}</div>
                  <div className="text-xs text-muted-foreground">{f.desc}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        </ScrollReveal>

        <ScrollReveal delay={60}>
        <div>
          <h2 className="text-xl font-bold mb-5">FAM-EM — Four Embedded AI Governance Bridge Inventions</h2>
          <div className="space-y-3">
            {FAM_EM.map((inv, i) => {
              const Icon = inv.icon; const open = openIdx === i;
              return (
                <div key={inv.id} className={`rounded-xl border ${inv.border} overflow-hidden`}>
                  <button onClick={() => setOpenIdx(open ? null : i)} className="w-full flex items-start gap-4 px-5 py-4 hover:bg-muted/5 transition-colors text-left">
                    <div className={`p-2 rounded-lg border ${inv.border} ${inv.bg} mt-0.5 shrink-0`}><Icon className={`w-4 h-4 ${inv.color}`} /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${inv.border} ${inv.bg} ${inv.color}`}>{inv.pcm}</span>
                        <span className={`text-[13px] font-mono ${inv.color}`}>{inv.id}</span>
                        <span className="text-[13px] font-mono text-muted-foreground">{inv.gp}</span>
                        <span className="text-[13px] font-mono border rounded px-1.5 py-0.5 text-primary/70 border-primary/20 bg-primary/5">PREPARING</span>
                      </div>
                      <div className="font-semibold">{inv.title}</div>
                      <div className="text-sm text-muted-foreground">{inv.subtitle}</div>
                    </div>
                    <ChevronRight className={`w-4 h-4 text-muted-foreground mt-1 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
                  </button>
                  {open && (
                    <div className="px-5 pb-5 border-t border-border/20 space-y-4 pt-4">
                      <p className="text-sm text-muted-foreground">{inv.what}</p>
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="space-y-1">{inv.claims.map(c => <div key={c} className="text-xs font-mono text-foreground/80 flex gap-2"><span className={inv.color}>·</span>{c}</div>)}</div>
                        <div className="space-y-1">{inv.standards.map(s => <div key={s} className="text-xs text-muted-foreground flex gap-2"><span className={inv.color}>·</span>{s}</div>)}</div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <h2 className="text-xl font-bold mb-2">Live Embedded AI Governance Demo</h2>
          <p className="text-sm text-muted-foreground mb-5">Autonomous vehicle edge node. Four tabs: FAM-S→Y hardware chain heads + EAGR-CR, RTBR-CR task epoch coverage, EWDC-CR power/thermal health, and ESIG-CR governance seal. Switch to "Task overrun + thermal breach" to see safety governance cascade.</p>
          <EmbeddedAiDemo />
        </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
        <div className="rounded-xl border border-border/40 bg-card/40 px-6 py-5">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">FAM-EM Patent Record</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_EM.map(inv => (
              <div key={inv.id} className="flex items-center gap-2 text-[13px]">
                <span className={`font-mono w-16 shrink-0 ${inv.color}`}>{inv.id}</span>
                <span className="font-mono text-muted-foreground/50 text-[13px] w-24 shrink-0">{inv.pcm}</span>
                <span className="text-foreground/70 truncate">{inv.title}</span>
                <span className="font-mono text-primary/50 border border-primary/15 bg-primary/4 rounded px-1 py-0.5 text-[13px] shrink-0">PREPARING</span>
              </div>
            ))}
          </div>
          <div className="mt-3 text-xs text-muted-foreground border-t border-border/20 pt-3">Next free: <span className="font-mono text-primary/70">GP-#425 · PCM-CCCXII</span></div>
        </div>
        </ScrollReveal>

        <div className="flex flex-wrap gap-3 pt-2 border-t border-border/20">
          <Link href="/nucleus-human-oversight" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">← Human Oversight Gov</Link>
          <Link href="/nucleus-federated-gov" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">Federated Gov →</Link>
          <Link href="/neurpac-how-it-works" className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors ml-auto">Full PCM Portfolio →</Link>
        </div>

        <LandingModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Embedded AI Governance"
          subtitle="FAM-EM · GP-#421–#424 · Nucleus AI Governance Chain"
          accent="volt"
          items={[
            { label: "EAGR-CR", desc: "Embedded AI Governance Root — aggregates all 48 rtosPCM FAM-S→Y hardware receipts into a single GCERT-CR-compatible anchor for RTOS-governed AI deployments." },
            { label: "RTBR-CR", desc: "RTOS Task Boundary Receipt — cryptographically seals task epoch boundaries in a real-time scheduler context for autonomous vehicles, surgical robots, and avionics AI." },
            { label: "EWDC-CR", desc: "Embedded Wear-Delta Continuity Receipt — aggregates FAM-X power/wear/thermal receipts into a deployment health delta with KWW decay weighting for BDRFT-CR input." },
            { label: "ESIG-CR", desc: "Embedded AI Governance Seal — final governance seal covering identity, task, wear, and supply chain in one AUTH-CR-ready artifact for the embedded AI lifecycle." },
          ]}
        />
      </div>
    </div>
  );
}
