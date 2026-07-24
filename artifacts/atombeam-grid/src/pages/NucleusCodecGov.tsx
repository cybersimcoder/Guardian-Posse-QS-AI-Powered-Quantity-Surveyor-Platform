import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Radio, TrendingDown, Layers, Stamp, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_429, PATENT_430, PATENT_431, PATENT_432 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface CodecGovResult {
  scenario: "healthy" | "degraded";
  deployment: string; version: string;
  famNpHeads: { ins: string; prv: string; hlt: string; dpl: string };
  famOpHeads: { enc: string; crd: string; cbk: string; flt: string };
  driftEpochs: { epoch: number; zScore: number; cbkFallback: boolean; tag: string }[];
  dcdrDrift: number; dcdrHead: string; dcdrFlag: boolean;
  aggEpochs: { epoch: number; root: string; forged: boolean }[];
  tlagHead: string; tlagGap: boolean;
  ncgrRoot: string; gcertRef: string;
  ncsdSeal: string;
  ms: number;
}

async function runCodecGov(scenario: "healthy" | "degraded"): Promise<CodecGovResult> {
  const t0 = performance.now();
  const deployment = "neurpac-gcq-v2.4-substation-2026-Q3";
  const version = "GCQ-v2.4.1-APWR-r17";

  // FAM-NP heads
  const ins = await h(`ins:deploy=${deployment}:ver=${version}:sig=ok`);
  const prv = await h(`prv:deploy=${deployment}:sbom-root=0xf3a1:chain=ok`);
  const hlt = await h(`hlt:deploy=${deployment}:health-score=${scenario === "degraded" ? "0.61" : "0.97"}:ok=${scenario === "healthy"}`);
  const dpl = await h(`dpl:deploy=${deployment}:activated=2026-07-01:operator=kojie`);
  const famNpHeads = { ins, prv, hlt, dpl };

  // FAM-OP heads
  const enc = await h(`enc:ver=${version}:crta=ok:ratio=4.21`);
  const crd = await h(`crd:ver=${version}:zscore=${scenario === "degraded" ? "2.41" : "0.82"}:flag=${scenario === "degraded"}`);
  const cbk = await h(`cbk:ver=${version}:fallback=${scenario === "degraded" ? "3" : "0"}:ok=${scenario === "healthy"}`);
  const flt = await h(`flt:ver=${version}:fault=none:recovery=n/a`);
  const famOpHeads = { enc, crd, cbk, flt };

  // DCDR-CR drift epochs
  const driftData = scenario === "degraded"
    ? [{ z: 0.9, cbk: false }, { z: 1.7, cbk: false }, { z: 2.4, cbk: true }, { z: 2.8, cbk: true }]
    : [{ z: 0.8, cbk: false }, { z: 0.9, cbk: false }, { z: 0.7, cbk: false }, { z: 1.0, cbk: false }];
  let prevCrd = "0000000000000000";
  const driftEpochs = await Promise.all(driftData.map(async (d, i) => {
    const tag = await h(`crd-epoch:prev=${prevCrd}:z=${d.z}:cbk=${d.cbk}:ep=${i}`);
    prevCrd = tag;
    return { epoch: i + 1, zScore: d.z, cbkFallback: d.cbk, tag };
  }));
  const dcdrDrift = driftEpochs.reduce((s, e) => s + e.zScore, 0) / driftEpochs.length;
  const dcdrFlag = scenario === "degraded";
  const dcdrHead = await h(`dcdr:epoch-head=${prevCrd}:drift-avg=${dcdrDrift.toFixed(2)}:cbk-freq=${driftEpochs.filter(e => e.cbkFallback).length}:flag=${dcdrFlag}`);

  // TLAG-CR telemetry lineage
  const aggData = scenario === "degraded"
    ? [{ ok: true }, { ok: true }, { ok: false }, { ok: true }]
    : [{ ok: true }, { ok: true }, { ok: true }, { ok: true }];
  const aggEpochs = await Promise.all(aggData.map(async (a, i) => {
    const root = a.ok ? await h(`agg:ep=${i}:ver=${version}:ok=true`) : "MISSING_EPOCH";
    return { epoch: i + 1, root, forged: !a.ok };
  }));
  const tlagGap = aggEpochs.some(e => e.forged);
  const tlagHead = await h(`tlag:epochs=4:gap=${tlagGap}:last=${aggEpochs[3].root}:deploy=${deployment}`);

  // NCGR-CR + GCERT + NCSD
  const ncgrRoot = await h(`ncgr:deploy=${deployment}:ver=${version}:ins=${ins}:prv=${prv}:hlt=${hlt}:dpl=${dpl}:enc=${enc}:crd=${crd}:cbk=${cbk}:flt=${flt}`);
  const gcertRef = await h(`gcert-evidence:ncgr=${ncgrRoot}:deploy=${deployment}`);
  const ncsdSeal = await h(`ncsd:ncgr=${ncgrRoot}:dcdr=${dcdrHead}:tlag=${tlagHead}:ver=${version}:period=2026-Q3`);

  return { scenario, deployment, version, famNpHeads, famOpHeads, driftEpochs, dcdrDrift, dcdrHead, dcdrFlag, aggEpochs, tlagHead, tlagGap, ncgrRoot, gcertRef, ncsdSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { fam: "FAM-NP", pcm: "PCM-CXXXVII–CXL", gp: "GP-#242–245", title: "Nucleus Deployment", desc: "Secure install, deployment provenance, health gate, and deployment receipt for Nucleus codec field installations." },
  { fam: "FAM-NP Telemetry", pcm: "PCM-CXLI–CXLIV", gp: "GP-#246–249", title: "Nucleus Telemetry Channel", desc: "Metric telemetry, bundle delivery, verifier chain, and aggregation receipt for the codec's edge-to-governance channel." },
  { fam: "FAM-OP", pcm: "PCM-CXLV–CXLVIII", gp: "GP-#250–253", title: "Nucleus Operational", desc: "Encode CRTA, drift correlation (z-score >2.0), codebook fallback receipt, fault tolerance receipt." },
];

const FAM_NC = [
  { pcm: "PCM-CCCXVI", id: "NCGR-CR", gp: "GP-#429", patent: PATENT_429, icon: Radio, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Nucleus Codec Governance Root",
    subtitle: "Aggregates FAM-NP deployment + FAM-OP operational heads into a single GCERT-CR bridge — the codec's own operation becomes a governance chain dimension",
    what: "FAM-NP (INS/PRV/HLT/DPL, GP-#242–#245) records secure deployment provenance. FAM-OP (ENC/CRD/CBK/FLT, GP-#250–#253) records codec operational receipts: encode CRTA, drift correlation, codebook fallback, fault tolerance. No primitive aggregates these into a Nucleus governance root. NCGR-CR is that root: binds FAM-NP deployment heads + FAM-OP operational heads into a single GCERT-CR bridge. The codec that produces all other Nucleus receipts has never itself been part of a governance chain — NCGR-CR closes that foundational gap.",
    claims: ["NCGR.1 — FAM-NP aggregation (deployment provenance + health)", "NCGR.2 — FAM-OP aggregation (operational encode + drift + fallback)", "NCGR.3 — codec version binding (GCQ/APWR version in governance root)", "NCGR.4 — GCERT-CR reference path (codec operation in governance chain)"],
    standards: ["EO 14028 §4 · NIST AI RMF GOVERN · SBOM/CoSWID", "EU AI Act Art. 13 (transparency) · ISO/IEC 42001"] },
  { pcm: "PCM-CCCXVII", id: "DCDR-CR", gp: "GP-#430", patent: PATENT_430, icon: TrendingDown, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Drift-Correlation Drift Root",
    subtitle: "Chains consecutive CRD-CR drift epochs + CBK fallback frequency into a drift trend feeding BDRFT-CR — codec degradation is a governance event, not a silent regression",
    what: "CRD-CR (PCM-CXLVI) models per-session codec drift using z-score analysis (>2.0 flag). CBK-CR (PCM-CXLVII) records codebook fallback events. But per-session drift is not a continuous governance receipt — there is no primitive that chains consecutive CRD receipts into a drift trend feeding BDRFT-CR. DCDR-CR chains consecutive CRD-CR epochs, weights CBK-CR fallback frequency, and produces a codec drift trend receipt. Sustained z-score elevation + codebook fallback accumulation triggers EMRG-CR as a model degradation event, not a silent performance regression that accumulates until a field failure.",
    claims: ["DCDR.1 — CRD epoch binding (consecutive drift coverage)", "DCDR.2 — CBK fallback weighting (quality-degradation accumulation)", "DCDR.3 — BDRFT-CR integration (codec drift as governance dimension)", "DCDR.4 — EMRG-CR trigger on sustained degradation threshold"],
    standards: ["NIST AI RMF Measure 2.5 · EU AI Act Art. 9 ongoing risk", "ISO/IEC 42001 § 9.1 · EO 14110 § 4(b)"] },
  { pcm: "PCM-CCCXVIII", id: "TLAG-CR", gp: "GP-#431", patent: PATENT_431, icon: Layers, color: "text-cyan-300", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
    title: "Telemetry Lineage Aggregation Receipt",
    subtitle: "Chains consecutive AGG aggregation epochs — forged or missing bundles are provable governance events escalating to AUTH-CR condition review",
    what: "FAM-NP telemetry receipts (MTL/BDL/VFY/AGG, GP-#246–#249) create a telemetry channel from edge to governance. But the bundle receipt chain exists in isolation — there is no primitive that chains consecutive AGG epochs into a lineage receipt proving that telemetry has been continuous, gap-free, and unforged across the deployment lifetime. TLAG-CR chains consecutive AGG aggregation heads, detects forged bundles via root mismatch, and proves telemetry lineage for the full deployment period. A forged or missing AGG epoch is a first-class governance event escalating to AUTH-CR condition review — telemetry silence is now a provable governance deficiency.",
    claims: ["TLAG.1 — AGG epoch binding (consecutive telemetry coverage)", "TLAG.2 — bundle root mismatch detection (anti-forgery lineage check)", "TLAG.3 — gap detection (missing AGG epoch as governance event)", "TLAG.4 — AUTH-CR condition on forged/missing telemetry"],
    standards: ["NIST SP 800-92 · EO 14028 §4 · EU AI Act Art. 12", "NIST AI RMF Measure 2.6 · FedRAMP continuous monitoring"] },
  { pcm: "PCM-CCCXIX", id: "NCSD-CR", gp: "GP-#432", patent: PATENT_432, icon: Stamp, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Nucleus Codec Sovereignty Declaration",
    subtitle: "Annual codec governance seal: NCGR + DCDR + TLAG + codec version in one LONG-CR artifact — the cryptographic proof the codec maintained governance across the reporting period",
    what: "NCGR-CR, DCDR-CR, and TLAG-CR together prove codec governance across deployment provenance, drift monitoring, and telemetry lineage. NCSD-CR is the annual codec governance seal: chains NCGR-CR root + DCDR-CR drift head + TLAG-CR lineage head + current codec version hash into a single LONG-CR archival artifact. For codec operators: NCSD-CR is the cryptographic proof that the Nucleus deployment maintained governance — deployment provenance, operational integrity, drift bounds, telemetry continuity — across the full reporting period. One artifact, one check, one verification.",
    claims: ["NCSD.1 — NCGR + DCDR + TLAG aggregation (full codec posture seal)", "NCSD.2 — codec version binding (GCQ/APWR/CRTA version in annual seal)", "NCSD.3 — LONG-CR archival path (annual codec governance archive)", "NCSD.4 — ZKAG-CR tiered disclosure (codec posture without IP reveal)"],
    standards: ["EO 14028 · NIST AI RMF GOVERN · EU AI Act Art. 12/43", "SBOM annual review · ISO/IEC 42001 § 9.3"] },
];

type Tab = "deployment" | "drift" | "telemetry" | "seal";

function CodecGovDemo() {
  const [result, setResult] = useState<CodecGovResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"healthy" | "degraded">("healthy");
  const [tab, setTab] = useState<Tab>("deployment");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runCodecGov(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "deployment", label: "FAM-NP/OP Heads" }, { id: "drift", label: "DCDR Drift" },
    { id: "telemetry", label: "TLAG Lineage" }, { id: "seal", label: "NCSD Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["healthy", "degraded"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "healthy" ? "Healthy (z < 2.0)" : "Degraded (z > 2.0 + CBK fallbacks)"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run Codec Gov Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario === "degraded" ? "text-amber-300 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario === "degraded" ? "⚠ CODEC DRIFT" : "✓ HEALTHY"}
            </span>
            <span>·</span><span>{result.version}</span>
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
            {tab === "deployment" && (
              <>
                <div className="text-muted-foreground mb-2">FAM-NP Deployment Heads:</div>
                {Object.entries(result.famNpHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                ))}
                <div className="text-muted-foreground mb-1 mt-3">FAM-OP Operational Heads:</div>
                {Object.entries(result.famOpHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-cyan-300/80">{v}</span></div>
                ))}
              </>
            )}
            {tab === "drift" && (
              <>
                <div className="text-muted-foreground mb-2">DCDR-CR Drift Epochs:</div>
                {result.driftEpochs.map(e => (
                  <div key={e.epoch} className={`flex items-center gap-3 ${e.zScore > 2.0 ? "text-amber-300" : "text-green-400"}`}>
                    <span>ep{e.epoch}</span>
                    <span>z={e.zScore.toFixed(1)}</span>
                    {e.cbkFallback && <span className="text-red-400">CBK-FALLBACK</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">Drift avg</span><span className={result.dcdrDrift > 1.5 ? "text-amber-300" : "text-green-400"}>{result.dcdrDrift.toFixed(2)}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">DCDR flag</span><span className={result.dcdrFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.dcdrFlag ? "TRUE → BDRFT-CR EVENT" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">DCDR head</span><span className="text-primary/80">{result.dcdrHead}</span></div>
                </div>
              </>
            )}
            {tab === "telemetry" && (
              <>
                <div className="text-muted-foreground mb-2">TLAG-CR Telemetry AGG Epochs:</div>
                {result.aggEpochs.map(e => (
                  <div key={e.epoch} className={`flex items-center gap-3 ${e.forged ? "text-red-400" : "text-green-400"}`}>
                    <span>ep{e.epoch}</span>
                    <span>{e.forged ? "MISSING/FORGED" : "ok"}</span>
                    <span className="text-muted-foreground">{e.root.slice(0, 16)}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-20">Gap</span><span className={result.tlagGap ? "text-red-400 font-semibold" : "text-green-400"}>{result.tlagGap ? "TRUE → AUTH-CR CONDITION" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-20">TLAG head</span><span className="text-cyan-300/80">{result.tlagHead}</span></div>
                </div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">NCGR-CR → GCERT-CR → NCSD-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">NCGR root</span><span className="text-primary/80">{result.ncgrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">NCSD seal</span><span className="text-violet-400 font-semibold">{result.ncsdSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Period</span><span className="text-green-400">2026-Q3 → LONG-CR archive</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_429 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusCodecGov() {
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">

        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {[["FAM-NC", null], ["GUARDIAN POSSE IP", null], ["GP-#429–#432 · PREPARING", null], ["PCM-CCCXVI–CCCXIX", null]].map(([label], i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{label}</span>
          ))}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Nucleus Codec Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            The codec that produces all Nucleus receipts has never itself been part of a governance chain. FAM-NP and FAM-OP produce deployment provenance and operational receipts — FAM-NC bridges them all into GCERT-CR, making the codec's own operation a first-class governance dimension.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">
            FAM-NP receipts prove deployment provenance. FAM-OP receipts prove operational integrity. But the Nucleus governance chain has no way to reference them — the codec that generates all Nucleus receipts has no GCERT-CR reference path of its own.
          </p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-NC:</span> The codec's deployment and operation are trusted by assumption, not by proof. Codec drift accumulates silently until a field failure.</div>
            <div><span className="text-primary">After FAM-NC:</span> NCGR-CR → GCERT-CR → AUTH-CR. Codec deployment, drift, and telemetry are governed and sealed annually in NCSD-CR.</div>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-ot-gov"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← OT/ICS Gov</span></Link>
          <Link href="/nucleus-ci-gov"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">Config/Incident Gov →</span></Link>
        </div>

        <div>
          <button onClick={() => setFoundOpen(v => !v)} className="w-full flex items-center justify-between py-3 text-left group">
            <div className="space-y-0.5">
              <div className="font-semibold text-lg flex items-center gap-2">Nucleus Deployment & Operational Foundation <span className="text-sm font-normal text-muted-foreground">· 3 evidence families</span></div>
              <div className="text-xs text-muted-foreground font-mono">FAM-NP · FAM-NP Telemetry · FAM-OP</div>
            </div>
            <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${foundOpen ? "rotate-90" : ""}`} />
          </button>
          {foundOpen && (
            <div className="grid gap-3 mt-2">
              {FOUNDATION.map(f => (
                <div key={f.fam} className="rounded-lg border border-border/30 bg-card/40 p-4 flex gap-4">
                  <div className="flex flex-col items-start gap-1 min-w-[120px]">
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
          <h2 className="text-2xl font-bold">FAM-NC — Four Nucleus Codec Governance Bridge Inventions</h2>
          {FAM_NC.map(inv => {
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
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain in your browser. Switch to degraded to see drift escalation and telemetry gap detection.</p>
          <CodecGovDemo />
        </div>

        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-NC</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_NC.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} />
                <span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">
            4 bridge inventions · patents GP-#429–#432 · PCM-CCCXVI–CCCXIX · stage: preparing
          </div>
        </div>

      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
