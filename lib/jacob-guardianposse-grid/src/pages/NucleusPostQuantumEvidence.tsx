import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Key, Clock, AlertTriangle, Stamp, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_461, PATENT_462, PATENT_463, PATENT_464 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface PqbResult {
  scenario: "pq_compliant" | "overdue_key_and_deprecated_algo";
  system: string;
  famPqHeads: { krt: string; epo: string; alg: string; pqv: string };
  krtEpochs: { period: string; algo: string; rotationDue: string; overdue: boolean; tag: string }[];
  krtdHead: string; krtdFlag: boolean;
  algEpochs: { artifact: string; algo: string; deprecated: boolean; sunsetDate: string; tag: string }[];
  algdHead: string; algdFlag: boolean;
  pqgrRoot: string; gcertRef: string;
  pqsdSeal: string;
  ms: number;
}

async function runPqEvidence(scenario: "pq_compliant" | "overdue_key_and_deprecated_algo"): Promise<PqbResult> {
  const t0 = performance.now();
  const system = "GOV-PKI-MGMT-2026";

  const krt = await h(`krt:sys=${system}:algo=ML-DSA-65:rotation-due=2026-12:status=current`);
  const epo = await h(`epo:sys=${system}:epoch=CNSA2-2026:transition=complete:pq-ready=true`);
  const alg = await h(`alg:sys=${system}:algo=ML-DSA-65:nist-fips=204:status=approved`);
  const pqv = await h(`pqv:sys=${system}:verification=pass:suite=ML-DSA-65+FIPS204`);
  const famPqHeads = { krt, epo, alg, pqv };

  const krtData = scenario === "overdue_key_and_deprecated_algo"
    ? [{ period: "2025-Q4", algo: "ML-DSA-65", due: "2025-12", overdue: false }, { period: "2026-Q1", algo: "ECDSA-P256", due: "2025-12", overdue: true }, { period: "2026-Q2", algo: "ECDSA-P256", due: "2025-12", overdue: true }]
    : [{ period: "2025-Q4", algo: "ML-DSA-65", due: "2026-06", overdue: false }, { period: "2026-Q1", algo: "ML-DSA-65", due: "2026-06", overdue: false }, { period: "2026-Q2", algo: "ML-DSA-65", due: "2026-12", overdue: false }];
  let prevKrt = krt;
  const krtEpochs = await Promise.all(krtData.map(async (d, i) => {
    const tag = await h(`krt-epoch:prev=${prevKrt}:algo=${d.algo}:due=${d.due}:overdue=${d.overdue}:ep=${i}`);
    prevKrt = tag;
    return { period: d.period, algo: d.algo, rotationDue: d.due, overdue: d.overdue, tag };
  }));
  const krtdFlag = krtEpochs.some(e => e.overdue);
  const krtdHead = await h(`krtd:krt-head=${prevKrt}:flag=${krtdFlag}:sys=${system}`);

  const algData = scenario === "overdue_key_and_deprecated_algo"
    ? [{ artifact: "AUDIT-HMAC", algo: "ML-DSA-65", deprecated: false, sunset: "2035+" }, { artifact: "SIGNING-KEY", algo: "ECDSA-P256", deprecated: true, sunset: "2030-01" }, { artifact: "TLS-CERT", algo: "RSA-2048", deprecated: true, sunset: "2030-01" }]
    : [{ artifact: "AUDIT-HMAC", algo: "ML-DSA-65", deprecated: false, sunset: "2035+" }, { artifact: "SIGNING-KEY", algo: "ML-DSA-65", deprecated: false, sunset: "2035+" }, { artifact: "TLS-CERT", algo: "ML-KEM-768", deprecated: false, sunset: "2035+" }];
  let prevAlg = alg;
  const algEpochs = await Promise.all(algData.map(async (d, i) => {
    const tag = await h(`alg-epoch:prev=${prevAlg}:artifact=${d.artifact}:algo=${d.algo}:deprecated=${d.deprecated}:ep=${i}`);
    prevAlg = tag;
    return { artifact: d.artifact, algo: d.algo, deprecated: d.deprecated, sunsetDate: d.sunset, tag };
  }));
  const algdFlag = algEpochs.some(e => e.deprecated);
  const algdHead = await h(`algd:alg-head=${prevAlg}:flag=${algdFlag}:sys=${system}`);

  const pqgrRoot = await h(`pqgr:sys=${system}:krt=${krt}:epo=${epo}:alg=${alg}:pqv=${pqv}`);
  const gcertRef = await h(`gcert-evidence:pqgr=${pqgrRoot}:sys=${system}`);
  const pqsdSeal = await h(`pqsd:pqgr=${pqgrRoot}:krtd=${krtdHead}:algd=${algdHead}:period=2026-Q3:standards=CNSA20-NSM10-FIPS204`);

  return { scenario, system, famPqHeads, krtEpochs, krtdHead, krtdFlag, algEpochs, algdHead, algdFlag, pqgrRoot, gcertRef, pqsdSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { id: "KRT-CR", pcm: "PCM-CLXI",  gp: "GP-#266", title: "Key Rotation Timeline Receipt", desc: "Records key rotation events — algorithm, rotation schedule, rotation authority, and CNSA 2.0 epoch." },
  { id: "EPO-CR", pcm: "PCM-CLXII", gp: "GP-#267", title: "Epoch Transition Receipt", desc: "Records CNSA 2.0 epoch transitions — algorithm generation advance, migration completeness." },
  { id: "ALG-CR", pcm: "PCM-CLXIII", gp: "GP-#268", title: "Algorithm Selection Receipt", desc: "Records algorithm selection per governance artifact — NIST FIPS reference, CNSA 2.0 generation, approval authority." },
  { id: "PQV-CR", pcm: "PCM-CLXIV", gp: "GP-#269", title: "Post-Quantum Verification Receipt", desc: "Records PQ algorithm verification — test suite, implementation reference, verification authority." },
];

const FAM_PQB = [
  { pcm: "PCM-CCCXLVIII", id: "PQGR-CR", gp: "GP-#461", patent: PATENT_461, icon: Key, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Post-Quantum Evidence Governance Root",
    subtitle: "Aggregates KRT + EPO + ALG + PQV heads into a single GCERT-CR bridge — key rotation, epoch transitions, algorithm selection, and PQ verification enter the Nucleus governance chain",
    what: "FAM-PQ (KRT/EPO/ALG/PQV, GP-#266–269) produces post-quantum evidence receipts: key rotation timelines, CNSA 2.0 epoch transitions, algorithm selection records, and PQ verification receipts. No primitive aggregates their chain heads into a Nucleus governance root. PQGR-CR binds all four into a single GCERT-CR bridge. For federal agencies and contractors under NSM-10 PQ migration mandates, PQGR-CR is the first artifact that proves all four PQ evidence dimensions are governed — not just reported. Distinct from FAM-QG (GP-#393–396), which bridges the Nucleus-native PQ governance chain: PQGR-CR bridges the pre-Nucleus FAM-PQ evidence family.",
    claims: ["PQGR.1 — FAM-PQ aggregation (KRT/EPO/ALG/PQV heads)", "PQGR.2 — CNSA 2.0 epoch binding (algorithm generation in governance root)", "PQGR.3 — FAM-QG cross-reference (Nucleus PQ governance provenance bridge)", "PQGR.4 — GCERT-CR reference path (PQ evidence in governance chain)"],
    standards: ["CNSA 2.0 · NIST SP 800-208 · FIPS 203/204/205 (ML-KEM/ML-DSA/SLH-DSA)", "NSM-10 · NIST SP 800-131A r2 · FedRAMP SC-12/SC-13"] },
  { pcm: "PCM-CCCXLIX", id: "KRTD-CR", gp: "GP-#462", patent: PATENT_462, icon: Clock, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Key Rotation Timeline Drift Receipt",
    subtitle: "Chains consecutive KRT epochs — keys overdue for rotation by CNSA 2.0 schedule feed BDRFT-CR; sustained key-rotation delinquency triggers EMRG-CR",
    what: "KRT-CR records a key rotation event. But across consecutive periods, no primitive chains KRT-CR receipts into a drift verifier detecting schedule delinquency. KRTD-CR chains consecutive KRT-CR epochs, monitors key age against the CNSA 2.0 rotation schedule, and feeds into BDRFT-CR when a key is overdue for rotation. Sustained overdue rotation — a common finding in post-quantum migration assessments — triggers EMRG-CR. Key freshness is now a continuously governed dimension, not an annual crypto-officer checklist item reported at the next FISMA review.",
    claims: ["KRTD.1 — KRT epoch binding (consecutive key rotation coverage)", "KRTD.2 — schedule compliance check (overdue rotation by CNSA 2.0 calendar)", "KRTD.3 — BDRFT-CR integration (key freshness as drift metric)", "KRTD.4 — EMRG-CR trigger on sustained key-rotation delinquency"],
    standards: ["CNSA 2.0 §3 key rotation schedule · NIST SP 800-208 §5.2", "NSM-10 §4 migration timeline · FIPS 203 §9.3 key expiry"] },
  { pcm: "PCM-CCCL", id: "ALGD-CR", gp: "GP-#463", patent: PATENT_463, icon: AlertTriangle, color: "text-red-400", border: "border-red-500/30", bg: "bg-red-500/5",
    title: "Algorithm Deprecation Drift Receipt",
    subtitle: "Chains consecutive ALG epochs — any epoch citing a deprecated or sunset algorithm becomes an AUTH-CR condition; deprecated algorithm use in a governance artifact is provable",
    what: "ALG-CR records algorithm selection per governance artifact. But across consecutive epochs, no primitive chains ALG-CR receipts into a drift verifier detecting deprecated algorithm use. ALGD-CR chains consecutive ALG-CR epochs against the CNSA 2.0 deprecation calendar. Any epoch citing a deprecated algorithm — classical RSA, ECDSA, X25519 post-2030 — becomes an AUTH-CR condition immediately. Deprecated algorithm use in a signed governance artifact is not a finding in the next crypto inventory — it is a provable governance deficiency with a cryptographic receipt.",
    claims: ["ALGD.1 — ALG epoch binding (consecutive algorithm-selection coverage)", "ALGD.2 — deprecation registry cross-check (sunset flag by CNSA 2.0 calendar)", "ALGD.3 — AUTH-CR condition on deprecated-algo governance artifact", "ALGD.4 — BDRFT-CR integration (algorithm currency as governance dimension)"],
    standards: ["CNSA 2.0 migration timeline · NIST SP 800-131A r2 transition guidance", "NSM-10 §4 algorithm sunset schedule · FIPS 140-3 implementation"] },
  { pcm: "PCM-CCCLI", id: "PQSD-CR", gp: "GP-#464", patent: PATENT_464, icon: Stamp, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Post-Quantum Governance Sovereignty Declaration",
    subtitle: "Annual PQ governance seal: PQGR + KRTD + ALGD in one LONG-CR artifact — NSM-10 annual PQ migration reporting, CNSA 2.0 annual posture attestation, FedRAMP SC-12/SC-13 annual review",
    what: "PQGR-CR, KRTD-CR, and ALGD-CR together prove post-quantum governance across evidence continuity, key freshness, and algorithm currency. PQSD-CR is the annual PQ governance seal: chains all three heads into a single LONG-CR archival artifact. For federal agencies and contractors: PQSD-CR is the cryptographic proof that PQ migration governance was maintained across the full reporting period. One artifact satisfies NSM-10 annual migration reporting, CNSA 2.0 annual posture attestation, and FedRAMP SC-12/SC-13 cryptographic controls annual review.",
    claims: ["PQSD.1 — PQGR + KRTD + ALGD aggregation (full PQ posture seal)", "PQSD.2 — LONG-CR archival path (annual PQ governance archive)", "PQSD.3 — NSM-10 attestation mapping (CNSA 2.0 annual posture evidence bundle)", "PQSD.4 — ZKAG-CR tiered disclosure (algorithm posture without key-material reveal)"],
    standards: ["NSM-10 annual PQ migration reporting · CNSA 2.0 annual posture attestation", "NIST SP 800-208 · FedRAMP SC-12/SC-13 annual review · FIPS 140-3"] },
];

type Tab = "heads" | "krt" | "alg" | "seal";

function PqEvidenceDemo() {
  const [result, setResult] = useState<PqbResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"pq_compliant" | "overdue_key_and_deprecated_algo">("pq_compliant");
  const [tab, setTab] = useState<Tab>("heads");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runPqEvidence(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "heads", label: "FAM-PQ Heads" }, { id: "krt", label: "KRTD Rotation" },
    { id: "alg", label: "ALGD Deprecation" }, { id: "seal", label: "PQSD Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <p role="note" className="rounded border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
        Synthetic historical demonstration — not live PQC evidence. These fixed scenarios use a
        demonstration HMAC key, not an ML-DSA signature or production observation. Scenario dates,
        rotation flags and seals do not establish current freshness, signer authority or CNSA 2.0 conformance.
      </p>
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["pq_compliant", "overdue_key_and_deprecated_algo"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "pq_compliant" ? "Synthetic normal scenario" : "Synthetic overdue-key scenario"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run PQ Evidence Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario !== "pq_compliant" ? "text-red-400 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario !== "pq_compliant" ? "⚠ OVERDUE KEY + DEPRECATED ALGORITHM" : "✓ PQ COMPLIANT"}
            </span>
            <span>·</span><span>{result.system}</span><span>·</span><span>{result.ms}ms</span>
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
                <div className="text-muted-foreground mb-2">FAM-PQ Chain Heads (GP-#266–269):</div>
                {Object.entries(result.famPqHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                ))}
              </>
            )}
            {tab === "krt" && (
              <>
                <div className="text-muted-foreground mb-2">KRTD-CR Key Rotation Epochs:</div>
                {result.krtEpochs.map((e, i) => (
                  <div key={i} className={`flex items-center gap-3 ${e.overdue ? "text-amber-300" : "text-green-400"}`}>
                    <span className="w-16">{e.period}</span><span className="w-16">{e.algo}</span>
                    <span>due:{e.rotationDue}</span>
                    {e.overdue && <span className="font-semibold">OVERDUE → BDRFT-CR</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">KRTD flag</span><span className={result.krtdFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.krtdFlag ? "TRUE → BDRFT-CR + EMRG-CR" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">KRTD head</span><span className="text-primary/80">{result.krtdHead}</span></div>
                </div>
              </>
            )}
            {tab === "alg" && (
              <>
                <div className="text-muted-foreground mb-2">ALGD-CR Algorithm Deprecation Epochs:</div>
                {result.algEpochs.map((e, i) => (
                  <div key={i} className={`flex items-center gap-3 ${e.deprecated ? "text-red-400" : "text-green-400"}`}>
                    <span className="w-24">{e.artifact}</span><span className="w-20">{e.algo}</span>
                    <span>sunset:{e.sunsetDate}</span>
                    {e.deprecated && <span className="font-semibold">DEPRECATED → AUTH-CR</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">ALGD flag</span><span className={result.algdFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.algdFlag ? "TRUE → AUTH-CR CONDITION (CNSA 2.0)" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">ALGD head</span><span className="text-primary/80">{result.algdHead}</span></div>
                </div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">PQGR-CR → GCERT-CR → PQSD-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">PQGR root</span><span className="text-primary/80">{result.pqgrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">PQSD seal</span><span className="text-violet-400 font-semibold">{result.pqsdSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Standards</span><span className="text-green-400">NSM-10 · CNSA 2.0 · FIPS 204 → LONG-CR</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_461 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusPostQuantumEvidence() {
  const [open, setOpen] = useState<string | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">
        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {["FAM-PQB", "GUARDIAN POSSE IP", "GP-#461–#464 · PREPARING", "PCM-CCCXLVIII–CCCLI", "FAM-PQ BRIDGE · GP-#266–#269"].map((l, i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{l}</span>
          ))}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Post-Quantum Evidence Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            FAM-PQ (GP-#266–269) produces post-quantum evidence receipts: key rotation timelines, CNSA 2.0 epoch transitions, algorithm selection, and PQ verification. FAM-PQB bridges all four into the Nucleus governance chain — making PQ migration posture a first-class governance dimension under NSM-10 and CNSA 2.0.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">FAM-PQ receipts prove PQ evidence at the event level. But a Nucleus GCERT-CR has no way to reference them — overdue key rotation and deprecated algorithm use in a governance artifact are crypto-officer findings, not governance events.</p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-PQB:</span> PQ migration posture is an annual FISMA self-assessment. Deprecated algorithm use is discovered in the next inventory scan. NSM-10 reporting is a Word document.</div>
            <div><span className="text-primary">After FAM-PQB:</span> PQGR-CR → GCERT-CR → AUTH-CR. Overdue key → BDRFT-CR. Deprecated algo in governance artifact → AUTH-CR condition (CNSA 2.0 / NSM-10).</div>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-autonomous-update"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← Autonomous Update</span></Link>
          <Link href="/nucleus-full-chain-core"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">Full Chain Core →</span></Link>
        </div>

        <div>
          <button onClick={() => setFoundOpen(v => !v)} className="w-full flex items-center justify-between py-3 text-left">
            <div><div className="font-semibold text-lg">FAM-PQ Foundation · 4 inventions · GP-#266–269</div>
              <div className="text-xs text-muted-foreground font-mono">KRT-CR · EPO-CR · ALG-CR · PQV-CR</div></div>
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
                  <div><div className="font-medium text-sm mb-1">{f.title}</div><div className="text-xs text-muted-foreground">{f.desc}</div></div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-2xl font-bold">FAM-PQB — Four Post-Quantum Bridge Inventions</h2>
          {FAM_PQB.map(inv => {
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
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="space-y-3">
          <h2 className="text-2xl font-bold">Live Web Crypto Demo</h2>
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain in your browser. Switch to overdue key + deprecated algorithm to see CNSA 2.0 governance events surface immediately.</p>
          <PqEvidenceDemo />
        </div>

        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-PQB</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_PQB.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} /><span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">4 bridge inventions · GP-#461–#464 · PCM-CCCXLVIII–CCCLI · bridges FAM-PQ (GP-#266–269)</div>
        </div>
      </div>
    </div>
  );
}
