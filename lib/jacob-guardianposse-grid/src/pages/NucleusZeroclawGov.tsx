import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Swords, Target, Globe, Shield, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_437, PATENT_438, PATENT_439, PATENT_440 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface ZcResult {
  scenario: "steady" | "roe_delta";
  mission: string; operator: string;
  famZcHeads: { c2p: string; zcr: string; tia: string; roe: string; zta: string; gpc: string };
  roeEpochs: { epoch: number; geoFence: string; threshold: string; delta: boolean; tag: string }[];
  roedHead: string; roedFlag: boolean;
  xdgrHead: string;
  zcgrRoot: string; gcertRef: string;
  czsdSeal: string;
  ms: number;
}

async function runZcGov(scenario: "steady" | "roe_delta"): Promise<ZcResult> {
  const t0 = performance.now();
  const mission = "MISSION-ALPHA-2026-Q3";
  const operator = "ZC-OPS-NODE-01";

  // FAM-ZC chain heads (simulated — these are real GP-#138–#143 inventions)
  const c2p = await h(`c2p:mission=${mission}:c2-identity=node-01:chain-root=ok`);
  const zcr = await h(`zcr:mission=${mission}:zero-claw-assert=ok:posture-score=0.97`);
  const tia = await h(`tia:mission=${mission}:intel-epoch=2026-07-16:anchor=ok`);
  const roe = await h(`roe:mission=${mission}:geo-fence=GRID-A:threshold=escalate-only:authority=OPS-01`);
  const zta = await h(`zta:mission=${mission}:micro-seg=active:lateral-move=blocked`);
  const gpc = await h(`gpc:fam-nw=${await h("fam-nw:nuclear-water:site=alpha")}:fam-zc=${zcr}:verigate=${await h("verigate:image-anchor:ok")}`);
  const famZcHeads = { c2p, zcr, tia, roe, zta, gpc };

  // ROED-CR RoE epochs
  const roeData = scenario === "roe_delta"
    ? [{ geo: "GRID-A", threshold: "escalate-only", delta: false },
       { geo: "GRID-B", threshold: "engage-authorized", delta: true },
       { geo: "GRID-B", threshold: "escalate-only", delta: false }]
    : [{ geo: "GRID-A", threshold: "escalate-only", delta: false },
       { geo: "GRID-A", threshold: "escalate-only", delta: false },
       { geo: "GRID-A", threshold: "escalate-only", delta: false }];
  let prevRoe = roe;
  const roeEpochs = await Promise.all(roeData.map(async (r, i) => {
    const tag = await h(`roe-epoch:prev=${prevRoe}:geo=${r.geo}:threshold=${r.threshold}:delta=${r.delta}:ep=${i}`);
    prevRoe = tag;
    return { epoch: i + 1, geoFence: r.geo, threshold: r.threshold, delta: r.delta, tag };
  }));
  const roedFlag = roeEpochs.some(e => e.delta);
  const roedHead = await h(`roed:roe-head=${prevRoe}:delta=${roedFlag}:mission=${mission}`);

  // XDGR-CR (cross-domain governance root wrapping GPC-CR)
  const xdgrHead = await h(`xdgr:gpc=${gpc}:zcgr-preview=${await h(`zcgr:${c2p}:${zcr}:${tia}`)}:fgov-peer=ok:bilateral=active`);

  // ZCGR-CR + GCERT-CR + CZSD-CR
  const zcgrRoot = await h(`zcgr:c2p=${c2p}:zcr=${zcr}:tia=${tia}:roe=${roe}:zta=${zta}:gpc=${gpc}:mission=${mission}`);
  const gcertRef = await h(`gcert-evidence:zcgr=${zcgrRoot}:mission=${mission}`);
  const czsdSeal = await h(`czsd:zcgr=${zcgrRoot}:roed=${roedHead}:xdgr=${xdgrHead}:period=2026-Q3:standards=SEAD6-EO14028-NIST-ZTA`);

  return { scenario, mission, operator, famZcHeads, roeEpochs, roedHead, roedFlag, xdgrHead, zcgrRoot, gcertRef, czsdSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { fam: "C2P-CR · ZCR-SR", pcm: "PCM-CXLVIII–CXLIX", gp: "GP-#138–139", title: "C2 Provenance + SpiderClaw Receipt", desc: "Command & control identity chain root and zero-claw posture receipt — the first two links in the FAM-ZC evidence chain." },
  { fam: "TIA-CR · RoE-BR", pcm: "PCM-CL–CLI", gp: "GP-#140–141", title: "Threat Intel + Rules of Engagement", desc: "Threat intelligence anchor and mission Rules of Engagement CRTA binding at mission start." },
  { fam: "ZTA-SR · GPC-CR", pcm: "PCM-CLII–CLIII", gp: "GP-#142–143", title: "Zero-Trust Assert + Cross-Domain Root", desc: "Micro-segmentation assertion and GPC-CR — the cross-domain root bridging FAM-NW nuclear wells + FAM-ZC cybersecurity + VeriGate into one receipt." },
];

const FAM_ZG = [
  { pcm: "PCM-CCCXXIV", id: "ZCGR-CR", gp: "GP-#437", patent: PATENT_437, icon: Swords, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "SpiderClaw Governance Root",
    subtitle: "Aggregates C2P + ZCR + TIA + RoE-BR + ZTA + GPC-CR chain heads into a single GCERT-CR bridge — 6 submitted cybersecurity receipts enter the governance chain",
    what: "FAM-ZC (C2P/ZCR/TIA/RoE-BR/ZTA/GPC, GP-#138–#143) produces a multi-receipt cybersecurity chain: C2 provenance, zero-claw posture, threat intelligence anchors, Rules of Engagement binding, zero-trust assertions, and the GPC-CR cross-domain root (which already bridges FAM-NW nuclear water wells + FAM-ZC + VeriGate). All six are submitted patents. No primitive aggregates the FAM-ZC heads into a Nucleus governance root. ZCGR-CR is that root: binds all six chain heads into a single GCERT-CR bridge, making cybersecurity posture a first-class dimension of the Nucleus governance chain for the first time.",
    claims: ["ZCGR.1 — FAM-ZC aggregation (C2P/ZCR/TIA/RoE/ZTA/GPC heads)", "ZCGR.2 — GPC-CR cross-domain binding (nuclear+cyber+VeriGate in governance)", "ZCGR.3 — temporal alignment (threat intelligence epoch binding)", "ZCGR.4 — GCERT-CR reference path (cybersecurity posture in governance chain)"],
    standards: ["EO 14028 · NIST SP 800-207 (Zero Trust Architecture) · CNSSI 1253", "SEAD 6 · DoD ZTA Reference Architecture · EU NIS2 Art. 21"] },
  { pcm: "PCM-CCCXXV", id: "ROED-CR", gp: "GP-#438", patent: PATENT_438, icon: Target, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Rules of Engagement Drift Receipt",
    subtitle: "Chains consecutive RoE-BR epochs — parameter deltas (geo-fence shifts, threshold changes, authority redelegation) become AUTH-CR conditions, not silent revisions",
    what: "RoE-BR (PCM-CLI, GP-#141) binds mission Rules of Engagement parameters into a CRTA receipt at mission start. But mission parameters drift — geo-fences shift, engagement thresholds change, escalation authority is redelegated. No primitive chains consecutive RoE-BR receipts into a drift verifier feeding BDRFT-CR. ROED-CR chains consecutive RoE-BR epochs, detects parameter deltas (geo-fence changes, threshold modifications, authority redelegation), and feeds into BDRFT-CR as an engagement posture dimension. Unauthorized or undocumented RoE changes become AUTH-CR conditions — the mission parameter change is a provable governance event, not a silent revision to a shared document.",
    claims: ["ROED.1 — RoE-BR epoch binding (consecutive mission coverage)", "ROED.2 — parameter delta detection (geo-fence + threshold + authority)", "ROED.3 — BDRFT-CR integration (engagement drift as governance dimension)", "ROED.4 — AUTH-CR condition on unauthorized RoE delta"],
    standards: ["DoD 5240.01 · EO 12333 · SEAD 6", "CJCSI 3121.01B · DoD Directive 3000.09 (autonomous weapons LOAC)"] },
  { pcm: "PCM-CCCXXVI", id: "XDGR-CR", gp: "GP-#439", patent: PATENT_439, icon: Globe, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Cross-Domain Governance Root",
    subtitle: "Wraps GPC-CR (nuclear+cyber+VeriGate cross-domain root) + ZCGR-CR into a FGOV-CR bilateral peer attestation — partners prove cross-domain authority without revealing domain-specific posture",
    what: "GPC-CR (PCM-CLIII, GP-#143) is already the cross-domain root bridging FAM-NW (nuclear water wells), FAM-ZC (cybersecurity), and VeriGate (image/video anchor) into one receipt. But GPC-CR exists outside the Nucleus chain — there is no primitive that surfaces the cross-domain authority boundary as a FGOV-CR peer attestation. XDGR-CR wraps GPC-CR + ZCGR-CR into a cross-domain Nucleus authority artifact, registers it as a FGOV-CR bilateral peer, and enables cross-org governance validation: a partner organisation can prove it holds a valid XDGR-CR without disclosing any domain-specific operational posture.",
    claims: ["XDGR.1 — GPC-CR binding (nuclear+cyber+VeriGate in cross-domain authority)", "XDGR.2 — ZCGR-CR binding (full SpiderClaw posture in cross-domain root)", "XDGR.3 — FGOV-CR peer attestation (cross-domain bilateral governance)", "XDGR.4 — ZKAG-CR disclosure gating (authority proof without domain reveal)"],
    standards: ["DoD 5220.22-M · CNSSI 1253 · NIST SP 800-47", "EO 13526 · IC ICD 503 · NATO STANAG 5066 (cross-domain info sharing)"] },
  { pcm: "PCM-CCCXXVII", id: "CZSD-CR", gp: "GP-#440", patent: PATENT_440, icon: Shield, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Cyber-Zero Sovereignty Declaration",
    subtitle: "Annual cybersecurity governance seal: ZCGR + ROED + XDGR in one LONG-CR artifact — SEAD 6 / EO 14028 / NIST ZTA annual review cryptographically satisfied",
    what: "ZCGR-CR, ROED-CR, and XDGR-CR together prove cybersecurity governance across posture, engagement drift, and cross-domain authority. CZSD-CR is the annual cybersecurity governance seal: chains ZCGR-CR root + ROED-CR engagement head + XDGR-CR cross-domain head into a single LONG-CR archival artifact. For organisations operating under RoE, zero-trust mandates, and cross-domain agreements: CZSD-CR is the cryptographic proof that the cybersecurity posture maintained governance across the full reporting period, satisfying annual SEAD 6 · EO 14028 · NIST ZTA review requirements in a single verifiable artifact.",
    claims: ["CZSD.1 — ZCGR + ROED + XDGR aggregation (full cyber posture seal)", "CZSD.2 — LONG-CR archival path (annual cybersecurity governance archive)", "CZSD.3 — regulatory evidence mapping (SEAD 6 / EO 14028 / NIST ZTA)", "CZSD.4 — ZKAG-CR tiered disclosure (cyber posture without intel reveal)"],
    standards: ["EO 14028 · SEAD 6 · NIST SP 800-207 (ZTA) · CNSSI 1253", "DoD Zero Trust Strategy · NIS2 Art. 21 · IC Annual Cyber Review"] },
];

type Tab = "chain" | "roe" | "xdomain" | "seal";

function ZcGovDemo() {
  const [result, setResult] = useState<ZcResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"steady" | "roe_delta">("steady");
  const [tab, setTab] = useState<Tab>("chain");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runZcGov(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "chain", label: "FAM-ZC Heads" }, { id: "roe", label: "ROED Drift" },
    { id: "xdomain", label: "XDGR Cross-Domain" }, { id: "seal", label: "CZSD Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["steady", "roe_delta"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "steady" ? "Steady (no RoE changes)" : "RoE Delta (geo-fence shift)"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run SpiderClaw Gov Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario === "roe_delta" ? "text-amber-300 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario === "roe_delta" ? "⚠ ROE DELTA DETECTED" : "✓ STEADY STATE"}
            </span>
            <span>·</span><span>{result.mission}</span>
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
                <div className="text-muted-foreground mb-2">FAM-ZC Chain Heads (GP-#138–#143 · submitted):</div>
                {Object.entries(result.famZcHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2 text-muted-foreground">
                  <div>ZCGR-CR aggregates all 6 heads → single GCERT-CR bridge</div>
                </div>
              </>
            )}
            {tab === "roe" && (
              <>
                <div className="text-muted-foreground mb-2">ROED-CR RoE Epochs:</div>
                {result.roeEpochs.map(e => (
                  <div key={e.epoch} className={`flex items-center gap-3 ${e.delta ? "text-amber-300" : "text-green-400"}`}>
                    <span>ep{e.epoch}</span>
                    <span className="w-14">{e.geoFence}</span>
                    <span className="w-28">{e.threshold}</span>
                    {e.delta && <span className="text-red-400 font-semibold">DELTA → AUTH-CR CONDITION</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-20">ROED flag</span><span className={result.roedFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.roedFlag ? "TRUE → BDRFT-CR EVENT + AUTH-CR CONDITION" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-20">ROED head</span><span className="text-primary/80">{result.roedHead}</span></div>
                </div>
              </>
            )}
            {tab === "xdomain" && (
              <>
                <div className="text-muted-foreground mb-2">XDGR-CR Cross-Domain Governance Root:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GPC-CR bound</span><span className="text-primary/80">{result.famZcHeads.gpc}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">FGOV peer</span><span className="text-cyan-300">bilateral-active</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">XDGR head</span><span className="text-cyan-300/80">{result.xdgrHead}</span></div>
                <div className="text-muted-foreground mt-2">ZKAG-CR disclosure: partner proves XDGR-CR valid without revealing nuclear/cyber domain posture</div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">ZCGR-CR → GCERT-CR → CZSD-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">ZCGR root</span><span className="text-primary/80">{result.zcgrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">CZSD seal</span><span className="text-violet-400 font-semibold">{result.czsdSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Standards</span><span className="text-green-400">SEAD 6 · EO 14028 · NIST ZTA → LONG-CR</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_437 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusZeroclawGov() {
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">

        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {[["FAM-ZG", null], ["GUARDIAN POSSE IP", null], ["GP-#437–#440 · PREPARING", null], ["PCM-CCCXXIV–CCCXXVII", null], ["FAM-ZC BRIDGE · GP-#138–#143 · SUBMITTED", null]].map(([label], i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{label}</span>
          ))}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">SpiderClaw Governance Bridge</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            FAM-ZC (GP-#138–#143) is a fully-submitted six-patent cybersecurity chain: C2 provenance, zero-claw posture, threat intelligence anchors, Rules of Engagement binding, zero-trust assertions, and a cross-domain root that already bridges nuclear, cyber, and VeriGate. FAM-ZG bridges all six into the Nucleus governance chain — making cybersecurity posture a first-class governance dimension.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">
            FAM-ZC receipts prove cybersecurity posture, mission Rules of Engagement, and cross-domain authority. All six are submitted patents. But a Nucleus GCERT-CR has no way to reference them — 6 submitted cybersecurity receipts exist completely outside the governance chain.
          </p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-ZG:</span> SpiderClaw receipts prove cyber posture independently. "We have zero-trust and RoE compliance" is not a governance chain fact — it's a parallel audit artifact.</div>
            <div><span className="text-primary">After FAM-ZG:</span> ZCGR-CR → GCERT-CR → AUTH-CR. Cybersecurity posture, engagement drift, and cross-domain authority are governed and sealed annually in CZSD-CR.</div>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-ci-gov"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← Config/Incident Gov</span></Link>
          <Link href="/nucleus-continuous-gov"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">Continuous Gov →</span></Link>
        </div>

        <div>
          <button onClick={() => setFoundOpen(v => !v)} className="w-full flex items-center justify-between py-3 text-left group">
            <div className="space-y-0.5">
              <div className="font-semibold text-lg flex items-center gap-2">SpiderClaw FAM-ZC Foundation <span className="text-sm font-normal text-muted-foreground">· 6 submitted inventions · GP-#138–#143</span></div>
              <div className="text-xs text-muted-foreground font-mono">C2P-CR · ZCR-SR · TIA-CR · RoE-BR · ZTA-SR · GPC-CR</div>
            </div>
            <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${foundOpen ? "rotate-90" : ""}`} />
          </button>
          {foundOpen && (
            <div className="grid gap-3 mt-2">
              {FOUNDATION.map(f => (
                <div key={f.fam} className="rounded-lg border border-border/30 bg-card/40 p-4 flex gap-4">
                  <div className="flex flex-col items-start gap-1 min-w-[140px]">
                    <span className="text-[13px] font-mono text-green-400 border border-green-500/30 px-1.5 py-0.5 rounded">SUBMITTED</span>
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
          <h2 className="text-2xl font-bold">FAM-ZG — Four SpiderClaw Governance Bridge Inventions</h2>
          {FAM_ZG.map(inv => {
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
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain in your browser. Switch to RoE Delta to see engagement drift detection and cross-domain authority verification.</p>
          <ZcGovDemo />
        </div>

        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-ZG</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_ZG.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} />
                <span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">
            4 bridge inventions · patents GP-#437–#440 · PCM-CCCXXIV–CCCXXVII · stage: preparing · bridges 6 submitted FAM-ZC patents (GP-#138–#143)
          </div>
        </div>

      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
