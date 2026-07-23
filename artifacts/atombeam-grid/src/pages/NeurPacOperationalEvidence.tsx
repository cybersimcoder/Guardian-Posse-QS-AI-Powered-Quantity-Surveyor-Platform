/**
 * /neurpac-operational — FAM-OP: NeurPac Operational Evidence
 * Guardian Posse, LLC · GP-#250–#253
 */

import { useState } from "react";
import { Link } from "wouter";
import {
  Activity, CheckCircle2, XCircle, ChevronDown, ChevronRight,
  AlertTriangle, BarChart3, BookOpen, Layers, ExternalLink, TrendingDown,
} from "lucide-react";
import {
  issueEncReceipt, issueCrdReceipt, issueCbkReceipt, issueFltReceipt,
  type EncReceipt, type CrdReceipt, type CbkReceipt, type FltReceipt,
} from "@/lib/pcmNeurPacOperational";

function ThBadge({ id, verdict, note }: { id: string; verdict: "PASS" | "FAIL"; note: string }) {
  return (
    <div className={`flex items-start gap-2 py-1 px-2 rounded text-[10px] font-mono ${verdict === "PASS" ? "bg-primary/10 text-primary" : "bg-red-500/10 text-red-400"}`}>
      {verdict === "PASS" ? <CheckCircle2 className="w-3 h-3 mt-0.5 shrink-0" /> : <XCircle className="w-3 h-3 mt-0.5 shrink-0" />}
      <span><span className="font-bold">{id}</span> — {note}</span>
    </div>
  );
}

function ReceiptCard({ label, tag, flagged, children }: { label: string; tag: string; flagged?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`border rounded ${flagged ? "border-red-500/40 bg-red-500/5" : "border-border bg-background/60"}`}>
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-primary/5 transition-colors">
        <div className="flex items-center gap-2">
          {flagged ? <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
          <span className="text-[11px] font-mono uppercase tracking-widest text-foreground">{label}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[9px] font-mono text-primary truncate max-w-[120px]">{tag}</span>
          {open ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />}
        </div>
      </button>
      {open && <div className="px-3 pb-3 space-y-1 border-t border-border/60 pt-2.5">{children}</div>}
    </div>
  );
}

function CrBar({ value, baseline, sigma }: { value: number; baseline: number; sigma: number }) {
  const pct = Math.min(Math.max(value, 0.6), 1.0);
  const baselinePct = Math.min(Math.max(baseline, 0.6), 1.0);
  const low = Math.min(Math.max(baseline - 2 * sigma, 0.6), 1.0);
  const high = Math.min(Math.max(baseline + 2 * sigma, 0.6), 1.0);
  const toPos = (v: number) => `${((v - 0.6) / 0.4) * 100}%`;
  const isDrift = Math.abs(value - baseline) / (sigma || 0.001) > 2.0;
  return (
    <div className="mt-2 mb-1">
      <div className="relative h-5 bg-background/80 border border-border/40 rounded overflow-hidden">
        <div className="absolute inset-y-0 bg-primary/10 rounded" style={{ left: toPos(low), width: `${((high - low) / 0.4) * 100}%` }} title="2σ baseline band" />
        <div className="absolute inset-y-0 w-px bg-primary/50" style={{ left: toPos(baselinePct) }} title={`baseline ${baseline.toFixed(4)}`} />
        <div className={`absolute inset-y-1 w-1.5 rounded-sm ${isDrift ? "bg-red-400" : "bg-emerald-400"}`} style={{ left: `calc(${toPos(pct)} - 3px)` }} title={`current ${value.toFixed(4)}`} />
      </div>
      <div className="flex justify-between text-[8px] font-mono text-muted-foreground mt-0.5">
        <span>0.60</span>
        <span className="text-primary/60">baseline {baseline.toFixed(3)}</span>
        <span>1.00</span>
      </div>
    </div>
  );
}

type OpScenario = "clean" | "param_drift" | "cr_anomaly" | "codebook_swap";
const OP_SCENARIOS: Record<OpScenario, { label: string; color: string; desc: string }> = {
  clean:        { label: "Clean operational state",       color: "border-primary/40 text-primary",        desc: "All 4 receipts pass — codec parameters stable, CR within baseline, codebook fresh, fleet consistent" },
  param_drift:  { label: "Post-deploy parameter change",  color: "border-orange-500/40 text-orange-400",  desc: "Block size changed from 256→512 post-deployment — ENC.2 flags, FLT.3 flags Site 3 as fleet outlier" },
  cr_anomaly:   { label: "CR anomaly — possible injection", color: "border-red-500/40 text-red-400",      desc: "Compression ratio drops from 0.918 to 0.735 — possible pre-injection of incompressible adversarial data" },
  codebook_swap:{ label: "Codebook swapped from Site 1",  color: "border-violet-500/40 text-violet-400",  desc: "Site-01 codebook loaded at Site-03 — CBK.1 codebook ID mismatch, entropy check bound" },
};

interface OpResult {
  enc: EncReceipt; crd: CrdReceipt; cbk: CbkReceipt; flt: FltReceipt;
  totalMs: number;
}

const BASELINE_DPL_CONFIG_HASH = "dpl-config-hash-2026-07-14-ps03-deploy";

function LiveDemo() {
  const [result, setResult] = useState<OpResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<OpScenario>("clean");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-op-demo-key-2026";

    const isParamDrift   = scenario === "param_drift";
    const isCrAnomaly    = scenario === "cr_anomaly";
    const isCodebookSwap = scenario === "codebook_swap";

    const blockSize       = isParamDrift ? 512 : 256;
    const currentCrMean   = isCrAnomaly  ? 0.7351 : 0.9183;
    const codebookId      = isCodebookSwap ? "CBK-PUMP-STATION-01-v4.3.1" : "CBK-PUMP-STATION-03-v4.3.1";
    const codebookContent = isCodebookSwap
      ? "CODEBOOK-CONTENT|PUMP-STATION-01|v4.3.1|entries:8192|model:historian-gas-distribution"
      : "CODEBOOK-CONTENT|PUMP-STATION-03|v4.3.1|entries:8192|model:historian-gas-distribution";
    const dplConfigHash   = isParamDrift ? "MODIFIED-CONFIG-block512-changed-post-deploy" : BASELINE_DPL_CONFIG_HASH;

    const enc = await issueEncReceipt(key, {
      siteId: "PUMP-STATION-03",
      encoderId: "NP-ENCODER-PS03-001",
      algoVersion: "neurpac-v1.4.2",
      blockSizeBytes: blockSize,
      codebookId,
      quantMode: "LOSSLESS",
      timestampAlignMs: 100,
      dplConfigHash,
      prevEncTag: "fam-np-dpl-cr-tag-2026-07-14",
    }, BASELINE_DPL_CONFIG_HASH);

    const crd = await issueCrdReceipt(key, {
      siteId: "PUMP-STATION-03",
      encoderId: "NP-ENCODER-PS03-001",
      encReceiptTag: enc.encTag,
      windowStart: "2026-07-14T14:00:00Z",
      windowEnd:   "2026-07-14T15:00:00Z",
      rollingMean:    currentCrMean,
      rollingSigma:   0.0042,
      baselineMean:   0.9187,
      baselineSigma:  0.0038,
      prevCrdTag: enc.encTag,
    });

    const cbk = await issueCbkReceipt(key, {
      siteId: "PUMP-STATION-03",
      codebookId,
      codebookContent,
      ageSeconds: 187200,
      entryCount: 8192,
      entropyScore: isCodebookSwap ? 0.7812 : 0.9241,
      refreshPolicyMaxHours: 720,
      encReceiptTag: enc.encTag,
      prevCbkTag: crd.crdTag,
    });

    const sites = ["PUMP-STATION-01","PUMP-STATION-02","PUMP-STATION-03","PUMP-STATION-04"];
    const flt = await issueFltReceipt(key, {
      collectorId: "CENTRAL-TELEMETRY-COLLECTOR",
      siteCoverage: sites.map((s, i) => ({
        siteId: s,
        encReceiptTag: i === 2 ? enc.encTag : `enc-cr-${s}-2026-07-14-clean`,
        crdRollingMean: i === 2 ? currentCrMean : 0.9185 + (i * 0.0003),
        blockSizeBytes: i === 2 ? blockSize : 256,
        algoVersion: "neurpac-v1.4.2",
        present: true,
      })),
      fleetWindowStart: "2026-07-14T14:00:00Z",
      fleetWindowEnd:   "2026-07-14T15:00:00Z",
      prevFltTag: cbk.cbkTag,
    });

    setResult({ enc, crd, cbk, flt, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const allThms = result ? [
    ...result.enc.theorems, ...result.crd.theorems,
    ...result.cbk.theorems, ...result.flt.theorems,
  ] : [];
  const failCount = allThms.filter(t => t.verdict === "FAIL").length;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(OP_SCENARIOS) as [OpScenario, typeof OP_SCENARIOS[OpScenario]][]).map(([k, s]) => (
            <button key={k} onClick={() => { setScenario(k); setResult(null); }}
              className={`border rounded px-3 py-2 text-left transition-all ${scenario === k ? s.color + " bg-primary/5" : "border-border/40 text-muted-foreground hover:border-border"}`}>
              <div className="text-[9px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
              <div className="text-[9px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <button onClick={run} disabled={running}
        className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-sm px-6 py-3 rounded hover:bg-primary/10 transition-colors disabled:opacity-50">
        {running ? "Running 4-receipt operational chain…" : "▶ Run FAM-OP Operational Chain"}
      </button>

      {result && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 4 receipts</span>
            {failCount > 0 ? <span className="text-red-400">⚠ {failCount} THEOREM{failCount > 1 ? "S" : ""} FAILED</span> : <span className="text-primary">ALL THEOREMS PASS</span>}
          </div>

          <ReceiptCard label="ENC-CR · Encode Parameters"
            tag={result.enc.encTag}
            flagged={result.enc.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Algo: <span className="text-foreground">{result.enc.algoVersion}</span></div>
              <div>Block size: <span className={result.enc.blockSizeBytes === 256 ? "text-primary" : "text-red-400 font-bold"}>{result.enc.blockSizeBytes}B</span>{result.enc.blockSizeBytes !== 256 && <span className="text-red-400 ml-1">⚠ baseline=256</span>}</div>
              <div>Codebook: <span className="text-foreground">{result.enc.codebookId}</span></div>
              <div>Mode: <span className={result.enc.quantMode === "LOSSLESS" ? "text-primary" : "text-red-400 font-bold"}>{result.enc.quantMode}</span></div>
              <div>Config hash: <span className={result.enc.dplConfigHash === BASELINE_DPL_CONFIG_HASH ? "text-primary" : "text-red-400 font-bold"}>{result.enc.dplConfigHash.slice(0,36)}</span></div>
            </div>
            {result.enc.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="CRD-CR · Compression Ratio Drift"
            tag={result.crd.crdTag}
            flagged={result.crd.driftFlag}>
            <CrBar value={result.crd.rollingMean} baseline={result.crd.baselineMean} sigma={result.crd.baselineSigma} />
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Rolling mean: <span className={result.crd.driftFlag ? "text-red-400 font-bold" : "text-primary"}>{result.crd.rollingMean.toFixed(4)}</span></div>
              <div>Baseline: <span className="text-primary">{result.crd.baselineMean.toFixed(4)} ± σ={result.crd.baselineSigma.toFixed(4)}</span></div>
              <div>Z-score: <span className={result.crd.driftZScore > 2 ? "text-red-400 font-bold" : "text-foreground"}>{result.crd.driftZScore.toFixed(2)}</span></div>
              <div>Severity: <span className={result.crd.driftSeverity === "NONE" || result.crd.driftSeverity === "MILD" ? "text-primary" : "text-red-400 font-bold"}>{result.crd.driftSeverity}</span></div>
            </div>
            {result.crd.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="CBK-CR · Codebook Integrity"
            tag={result.cbk.cbkTag}
            flagged={result.cbk.isStale || result.cbk.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Codebook: <span className={result.cbk.codebookId.includes("PS03") ? "text-primary" : "text-red-400 font-bold"}>{result.cbk.codebookId}</span></div>
              <div>Hash: <span className="text-foreground">{result.cbk.codebookHash}</span></div>
              <div>Age: <span className={result.cbk.isStale ? "text-red-400" : "text-primary"}>{result.cbk.ageHours}h</span> / policy max {result.cbk.refreshPolicyMaxHours}h</div>
              <div>Entries: <span className="text-foreground">{result.cbk.entryCount.toLocaleString()}</span> · Entropy: <span className={result.cbk.entropyScore >= 0.85 ? "text-primary" : "text-red-400 font-bold"}>{result.cbk.entropyScore.toFixed(4)}</span></div>
            </div>
            {result.cbk.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="FLT-CR · Fleet Encoder Consistency"
            tag={result.flt.fltTag}
            flagged={!result.flt.fleetConsistent}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Fleet CR: <span className="text-primary">{result.flt.fleetCrMean.toFixed(4)} ± σ={result.flt.fleetCrSigma.toFixed(4)}</span></div>
              <div>Sites: <span className="text-foreground">{result.flt.presentSiteCount}/{result.flt.totalExpectedSites}</span></div>
              {result.flt.outlierSites.length === 0
                ? <div className="text-primary">Fleet consistent — no outliers</div>
                : result.flt.outlierSites.map(o => (
                    <div key={o.siteId} className="text-red-400 font-bold">⚠ {o.siteId}: {o.reason}</div>
                  ))
              }
              <div>Coverage hash: <span className="text-primary">{result.flt.allSiteEncHash}</span></div>
            </div>
            {result.flt.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

const CHAIN_STEPS = [
  { code: "DPL-CR",  fam: "FAM-NP",      color: "text-rose-400 border-rose-500/40 bg-rose-500/5",           q: "Deployment audit receipt — config hash sealed at install time (anchor)", maps: "From FAM-NP Phase 1" },
  { code: "ENC-CR",  fam: "PCM-CXLV",    color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/5",  q: "Encode parameters sealed — algo version, block size, codebook ID, quant mode vs. DPL config hash", maps: "#250 · NERC CIP-010-3 R1.1 · NIST SP 800-82 CM-6" },
  { code: "CRD-CR",  fam: "PCM-CXLVI",   color: "text-amber-400 border-amber-500/40 bg-amber-500/5",         q: "Rolling CR statistics sealed — mean/sigma vs. deployment baseline, z-score drift flag", maps: "#251 · NERC CIP-007-6 R3 · NIST SP 800-82 SI-7" },
  { code: "CBK-CR",  fam: "PCM-CXLVII",  color: "text-sky-400 border-sky-500/40 bg-sky-500/5",              q: "Codebook state sealed — ID, content hash, age vs. refresh policy, entropy score", maps: "#252 · NERC CIP-010-3 R1.2 · NIST SP 800-82 RA-5" },
  { code: "FLT-CR",  fam: "PCM-CXLVIII", color: "text-violet-400 border-violet-500/40 bg-violet-500/5",     q: "Fleet consistency sealed — all-site ENC-CR hash, fleet CR mean/sigma, outlier sites flagged", maps: "#253 · NERC CIP-007-6 R4 · NIST SP 800-82 CA-7" },
];

const INNOVATIONS = [
  { code: "ENC-CR", pcm: "PCM-CXLV",    gp: "#250", color: "text-emerald-400", title: "Encode Parameter Receipt",
    math: "encTag = HMAC(key, siteId ∥ encoderId ∥ algoVersion ∥ blockSizeBytes ∥ codebookId ∥ quantMode ∥ timestampAlignMs ∥ dplConfigHash ∥ issuedAt ∥ prevEncTag)",
    ths:  ["ENC.1 algo version binding","ENC.2 block size binding","ENC.3 codebook ID binding","ENC.4 quantization mode binding","ENC.5 deployment config binding","ENC.6 chain integrity"],
    regs: ["NERC CIP-010-3 R1.1 (baseline config — software versions)","ISA/IEC 62443-3-3 SR 7.7","NIST SP 800-82 CM-6/CM-7","CMMC CM.2.062"],
  },
  { code: "CRD-CR", pcm: "PCM-CXLVI",   gp: "#251", color: "text-amber-400",   title: "Compression Ratio Drift Receipt",
    math: "crdTag = HMAC(key, siteId ∥ encoderId ∥ encReceiptTag ∥ windowStart ∥ windowEnd ∥ rollingMean ∥ rollingSigma ∥ baselineMean ∥ baselineSigma ∥ driftFlag ∥ issuedAt ∥ prevCrdTag)",
    ths:  ["CRD.1 encoder chain binding","CRD.2 rolling mean binding","CRD.3 baseline binding","CRD.4 drift flag binding","CRD.5 chain integrity"],
    regs: ["NERC CIP-007-6 R3 (security patch + change detection)","ISA/IEC 62443-3-3 SR 3.4","NIST SP 800-82 SI-7 (ongoing integrity)","CMMC SI.1.211"],
  },
  { code: "CBK-CR", pcm: "PCM-CXLVII",  gp: "#252", color: "text-sky-400",     title: "Codebook Integrity Receipt",
    math: "cbkTag = HMAC(key, siteId ∥ codebookId ∥ codebookHash ∥ ageSeconds ∥ entryCount ∥ entropyScore ∥ refreshPolicyMaxHours ∥ encReceiptTag ∥ issuedAt ∥ prevCbkTag)",
    ths:  ["CBK.1 codebook ID binding","CBK.2 content hash binding","CBK.3 age policy binding","CBK.4 entropy binding","CBK.5 encoder chain binding","CBK.6 chain integrity"],
    regs: ["NERC CIP-010-3 R1.2 (baseline config — patch level)","ISA/IEC 62443-3-3 SR 3.3","NIST SP 800-82 RA-5 (vulnerability scanning)","CMMC CM.2.064"],
  },
  { code: "FLT-CR", pcm: "PCM-CXLVIII", gp: "#253", color: "text-violet-400",  title: "Fleet Encoder Consistency Receipt",
    math: "fltTag = HMAC(key, collectorId ∥ allSiteEncHash ∥ fleetCrMean ∥ fleetCrSigma ∥ outlierSites ∥ fleetWindowStart ∥ fleetWindowEnd ∥ issuedAt ∥ prevFltTag)",
    ths:  ["FLT.1 fleet encoder hash binding","FLT.2 fleet CR mean binding","FLT.3 outlier site binding","FLT.4 window binding","FLT.5 chain integrity"],
    regs: ["NERC CIP-007-6 R4 (log event management — fleet-wide)","ISA/IEC 62443-3-3 SR 6.2","NIST SP 800-82 CA-7 (continuous monitoring)","CMMC AU.2.042"],
  },
];

export default function NeurPacOperationalEvidence() {
  const [openInv, setOpenInv] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">FAM-OP · GP-#250–#253 · GUARDIAN POSSE, LLC</span>
          <Link href="/neurpac-deployment" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">← Nucleus Deployment (FAM-NP)</Link>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-5xl">
        {/* Hero */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Activity className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FAM-OP · GP-#250–#253 · Proposed</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            Nucleus Operational<br /><span className="text-primary">Evidence</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            FAM-NP proved the installation was clean. FAM-OP proves it stays clean — four receipts that continuously re-seal the codec's operating parameters, compression ratio, codebook health, and fleet-wide consistency against the deployment baseline.
          </p>
        </div>

        {/* Gap statement */}
        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40 mb-5">
            <p className="text-base leading-relaxed mb-3">
              INS-CR proves the binary was clean at install time. That receipt is static. The adversary doesn't need to replace the binary — they need only change one parameter after the deployment receipt is issued.
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              {[
                { icon: <Layers className="w-4 h-4" />, label: "Parameter drift",
                  desc: "A remote maintenance session changes the Nucleus block size from 256 to 512. DPL-CR doesn't re-issue. INS-CR still passes. Only ENC.2 catches this — the deployment config hash diverges from the current running config." },
                { icon: <TrendingDown className="w-4 h-4" />, label: "Pre-injection",
                  desc: "An adversary injects adversarially-crafted tag values before encoding — values designed to be maximally incompressible. The binary is untouched. The CR drops from 0.918 to 0.735. CRD.2 flags the z-score at 47σ." },
                { icon: <BookOpen className="w-4 h-4" />, label: "Codebook swap",
                  desc: "Site-01's codebook is loaded at Site-03, either by a mis-provisioned update or deliberately. The codebook ID diverges from ENC-CR's committed codebook ID. CBK.1 flags it. The entropy score also drops — Site-01's model is a poor fit for Site-03's tag distribution." },
                { icon: <BarChart3 className="w-4 h-4" />, label: "Silent fleet divergence",
                  desc: "Site-03's encoder is running a different block size than the other three sites. Each site's individual ENC-CR passes its own baseline. FLT.3 catches the fleet inconsistency — outlier sites are enumerated, not silently missed." },
              ].map(item => (
                <div key={item.label} className="border border-border/40 rounded p-3">
                  <div className="flex items-center gap-2 text-primary mb-1.5">{item.icon}<span className="text-xs font-mono uppercase tracking-widest font-bold">{item.label}</span></div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Two column: chain + demo */}
        <div className="grid lg:grid-cols-2 gap-10 mb-14">
          {/* Chain flow */}
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Operational chain (anchored to DPL-CR)</p>
            <div className="space-y-0">
              {CHAIN_STEPS.map((s, i) => (
                <div key={s.code} className="flex gap-3 items-stretch">
                  <div className="flex flex-col items-center w-5 shrink-0">
                    <div className={`w-2.5 h-2.5 rounded-full mt-3 shrink-0 ${s.color.split(" ")[0].replace("text-", "bg-")}`} />
                    {i < CHAIN_STEPS.length - 1 && <div className="w-px flex-1 bg-border/40 mt-1" />}
                  </div>
                  <div className={`flex-1 border rounded p-2.5 mb-1.5 ${s.color}`}>
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-[9px] font-mono uppercase tracking-widest font-bold">{s.code}</span>
                      <span className="text-[8px] font-mono opacity-70">{s.fam}</span>
                    </div>
                    <p className="text-[10px] font-medium leading-snug mb-0.5">{s.q}</p>
                    <p className="text-[9px] font-mono opacity-60 leading-snug">{s.maps}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* CR visualization explainer */}
            <div className="mt-5 border border-border/40 rounded-lg p-4 bg-background/40">
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">CRD-CR — compression ratio drift model</p>
              <div className="text-[9px] font-mono text-muted-foreground space-y-1.5">
                <p>Nucleus is lossless. For a given class of OT telemetry (SCADA historian, tag streams), its compression ratio follows a stable distribution around a deployment-time baseline.</p>
                <p>The drift z-score = |μ_current − μ_baseline| / σ_baseline.</p>
                <p>Z &gt; 2.0 → drift flag. Z &gt; 3.5 → CRITICAL. The flag is bound into CRD-CR and cannot be retroactively cleared.</p>
                <div className="grid grid-cols-3 gap-2 mt-2">
                  {[["NONE","z ≤ 1.0","text-primary"],["MILD","1.0 < z ≤ 2.0","text-yellow-400"],["SIGNIFICANT","2.0 < z ≤ 3.5","text-orange-400"],["CRITICAL","z > 3.5","text-red-400"]].map(([s,r,c]) => (
                    <div key={s} className="border border-border/40 rounded px-2 py-1">
                      <span className={`text-[9px] font-mono font-bold ${c}`}>{s}</span>
                      <p className="text-[8px] font-mono text-muted-foreground">{r}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Live demo */}
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Live browser demo — 4 receipts · WebCrypto HMAC-SHA-256</p>
            <LiveDemo />
          </section>
        </div>

        {/* Innovations */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-OP (4 receipts)</p>
          <div className="space-y-2">
            {INNOVATIONS.map(inv => (
              <div key={inv.code} className="border border-border/60 rounded-lg overflow-hidden">
                <button onClick={() => setOpenInv(openInv === inv.code ? null : inv.code)}
                  className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-primary/5 transition-colors">
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono text-muted-foreground">{inv.pcm}</span>
                    <span className={`text-sm font-mono uppercase tracking-widest font-bold ${inv.color}`}>{inv.code}</span>
                    <span className="text-sm text-foreground">{inv.title}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono text-muted-foreground">GP-{inv.gp} · Proposed</span>
                    {openInv === inv.code ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </div>
                </button>
                {openInv === inv.code && (
                  <div className="px-5 pb-4 border-t border-border/60 pt-3 space-y-3">
                    <pre className="bg-background/60 border border-border/40 rounded p-3 text-[11px] font-mono text-primary whitespace-pre-wrap leading-relaxed">{inv.math}</pre>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div>{inv.ths.map(th => <div key={th} className="flex items-center gap-2 text-[10px] font-mono text-primary mb-1"><CheckCircle2 className="w-3 h-3 shrink-0" />{th}</div>)}</div>
                      <div>{inv.regs.map(s => <div key={s} className="text-[10px] font-mono text-muted-foreground mb-1">{s}</div>)}</div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Kojie-Tools bridge */}
        <section className="mb-14">
          <div className="border-t border-border/40 pt-8">
            <div className="flex items-center gap-3 mb-2">
              <a href="/kojie-tools/pcm-evidence-connector" className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-primary hover:text-primary/80 transition-colors">
                Kojie-Tools Engineering Calculators <ExternalLink className="w-3 h-3" />
              </a>
              <span className="text-[10px] font-mono text-muted-foreground">— Operational baseline and drift threshold inputs</span>
            </div>
            <p className="text-xs text-muted-foreground mb-5 leading-relaxed max-w-2xl">
              CR baseline parameters come from measured SCADA tag bandwidth profiles. Codebook refresh intervals are driven by process equipment replacement cycles (MTBF). Fleet consistency thresholds are calibrated from IEC 62443 SL requirements per site zone.
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: "SCADA Tag Bandwidth",       href: "/kojie-tools/scada-tag-bandwidth",   receipt: "CRD-CR", desc: "Historian tag rate and protocol → baseline CR profile; data density drives the expected compression ratio range" },
                { label: "Loop Performance Log",      href: "/kojie-tools/loop-performance-log",  receipt: "CRD-CR", desc: "PID process baseline values per tag → process stability drives CR sigma bounds (high-variance process = wider bounds)" },
                { label: "MTBF / MTTR / Availability",href: "/kojie-tools/mtbf-calculator",       receipt: "CBK-CR", desc: "Equipment replacement cycle → codebook refresh policy max hours (replace codebook before hardware replacement)" },
                { label: "Modbus RTU Timing",         href: "/kojie-tools/modbus-rtu-timing",     receipt: "ENC-CR", desc: "Scan cycle timing → timestamp alignment parameter (timestampAlignMs) in ENC-CR codec configuration" },
                { label: "IEC 62443 SL Assessor",     href: "/kojie-tools/iec62443-sl-assessor",  receipt: "FLT-CR", desc: "Per-site zone SL requirement → fleet consistency threshold (higher SL = tighter σ for outlier detection)" },
                { label: "Industrial Ethernet",       href: "/kojie-tools/industrial-ethernet",   receipt: "FLT-CR", desc: "Fleet network topology → FLT-CR site coverage map; sites that can't reach the collector are expected-absent vs. outlier" },
              ].map(t => (
                <a key={t.href} href={t.href} className="group border border-border/40 rounded-lg p-4 hover:border-emerald-500/30 hover:bg-emerald-500/5 transition-all block">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-foreground group-hover:text-emerald-400 transition-colors">{t.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] font-mono border border-emerald-500/40 text-emerald-400 rounded px-1.5 py-0.5">{t.receipt}</span>
                      <ExternalLink className="w-3 h-3 text-muted-foreground" />
                    </div>
                  </div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{t.desc}</p>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* CTA footer */}
        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <Link href="/neurpac-deployment" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">Nucleus Deployment (FAM-NP) →</Link>
          <Link href="/distributed-arch" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Distributed Architecture (FAM-DA) →</Link>
          <Link href="/incident-response-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Incident Response (FAM-IR) →</Link>
          <Link href="/neurpac-testbed" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PCM Testbed →</Link>
        </section>
      </div>
    </div>
  );
}
