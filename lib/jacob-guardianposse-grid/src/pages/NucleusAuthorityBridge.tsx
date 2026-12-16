import { useState, useCallback } from "react";
import { Link } from "wouter";
import { Crown, TrendingDown, Clock, Stamp, CheckCircle2, ChevronRight, Play, ArrowRight } from "lucide-react";
import { PATENT_441, PATENT_442, PATENT_443, PATENT_444 } from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";

const KEY = new Uint8Array(32);
async function h(d: string) {
  const k = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(d));
  return Array.from(new Uint8Array(b)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface AbResult {
  scenario: "stable" | "shrinkage_and_expiry";
  org: string;
  famAcHeads: { pac: string; dsb: string; eeb: string; acm: string };
  dsbEpochs: { epoch: number; authority: string; shrunk: boolean; authorised: boolean; tag: string }[];
  dsbdHead: string; dsbdFlag: boolean;
  eebEpochs: { epoch: number; evidence: string; expired: boolean; renewed: boolean; tag: string }[];
  eebdHead: string; eebdFlag: boolean;
  abgrRoot: string; gcertRef: string;
  absdSeal: string;
  ms: number;
}

async function runAuthorityBridge(scenario: "stable" | "shrinkage_and_expiry"): Promise<AbResult> {
  const t0 = performance.now();
  const org = "CLEARED-FACILITY-ALPHA-2026";

  const pac = await h(`pac:org=${org}:policy-epoch=2026-Q3:authority-chain=ok`);
  const dsb = await h(`dsb:org=${org}:delegation-level=3:authorised-principals=5`);
  const eeb = await h(`eeb:org=${org}:clearance-expiry=2027-01:cert-expiry=2026-12:status=${scenario === "shrinkage_and_expiry" ? "EXPIRING" : "valid"}`);
  const acm = await h(`acm:org=${org}:handshake=zero-protocol-change:external-gov-ref=ok`);
  const famAcHeads = { pac, dsb, eeb, acm };

  const dsbData = scenario === "shrinkage_and_expiry"
    ? [{ auth: "level-3", shrunk: false, authorised: true }, { auth: "level-2", shrunk: true, authorised: false }, { auth: "level-2", shrunk: false, authorised: true }]
    : [{ auth: "level-3", shrunk: false, authorised: true }, { auth: "level-3", shrunk: false, authorised: true }, { auth: "level-3", shrunk: false, authorised: true }];
  let prevDsb = dsb;
  const dsbEpochs = await Promise.all(dsbData.map(async (d, i) => {
    const tag = await h(`dsb-epoch:prev=${prevDsb}:auth=${d.auth}:shrunk=${d.shrunk}:authorised=${d.authorised}:ep=${i}`);
    prevDsb = tag;
    return { epoch: i + 1, authority: d.auth, shrunk: d.shrunk, authorised: d.authorised, tag };
  }));
  const dsbdFlag = dsbEpochs.some(e => e.shrunk && !e.authorised);
  const dsbdHead = await h(`dsbd:dsb-head=${prevDsb}:flag=${dsbdFlag}:org=${org}`);

  const eebData = scenario === "shrinkage_and_expiry"
    ? [{ evidence: "TOP-SECRET-SCI", expired: false, renewed: true }, { evidence: "SAP-ACCESS-CERT", expired: true, renewed: false }, { evidence: "POLY-CERT", expired: false, renewed: true }]
    : [{ evidence: "TOP-SECRET-SCI", expired: false, renewed: true }, { evidence: "SAP-ACCESS-CERT", expired: false, renewed: true }, { evidence: "POLY-CERT", expired: false, renewed: true }];
  let prevEeb = eeb;
  const eebEpochs = await Promise.all(eebData.map(async (d, i) => {
    const tag = await h(`eeb-epoch:prev=${prevEeb}:evidence=${d.evidence}:expired=${d.expired}:renewed=${d.renewed}:ep=${i}`);
    prevEeb = tag;
    return { epoch: i + 1, evidence: d.evidence, expired: d.expired, renewed: d.renewed, tag };
  }));
  const eebdFlag = eebEpochs.some(e => e.expired && !e.renewed);
  const eebdHead = await h(`eebd:eeb-head=${prevEeb}:flag=${eebdFlag}:org=${org}`);

  const abgrRoot = await h(`abgr:org=${org}:pac=${pac}:dsb=${dsb}:eeb=${eeb}:acm=${acm}`);
  const gcertRef = await h(`gcert-evidence:abgr=${abgrRoot}:org=${org}`);
  const absdSeal = await h(`absd:abgr=${abgrRoot}:dsbd=${dsbdHead}:eebd=${eebdHead}:period=2026-Q3:regs=EO13526-SEAD6-NIST`);

  return { scenario, org, famAcHeads, dsbEpochs, dsbdHead, dsbdFlag, eebEpochs, eebdHead, eebdFlag, abgrRoot, gcertRef, absdSeal, ms: Math.round(performance.now() - t0) };
}

const FOUNDATION = [
  { id: "PAC-CR", pcm: "PCM-XCVII", gp: "GP-#214", title: "Policy Authority Continuity Receipt", desc: "Records policy authority chain at a point in time — who holds decision authority and under what policy instrument.", stage: "submitted" },
  { id: "DSB-CR", pcm: "PCM-XCVIII", gp: "GP-#215", title: "Delegation Shrinkage Binding Receipt", desc: "Records when authority delegation has shrunk unexpectedly — a principal lost authority without a policy-authorised event.", stage: "submitted" },
  { id: "EEB-CR", pcm: "PCM-XCIX",  gp: "GP-#216", title: "Evidence Expiry Binding Receipt", desc: "Records when governing evidence (clearances, certifications, approvals) is approaching or has reached expiry.", stage: "submitted" },
  { id: "ACM-BR", pcm: "PCM-C",     gp: "GP-#217", title: "Authority Continuity Merkle Bridge", desc: "Zero-protocol-change handshake for any external governance layer — the foundational cross-domain authority bridge.", stage: "submitted" },
];

const FAM_AB = [
  { pcm: "PCM-CCCXXVIII", id: "ABGR-CR", gp: "GP-#441", patent: PATENT_441, icon: Crown, color: "text-primary", border: "border-primary/30", bg: "bg-primary/5",
    title: "Authority Bridge Governance Root",
    subtitle: "Aggregates PAC + DSB + EEB + ACM-BR heads into a single GCERT-CR bridge — 4 submitted FAM-AC patents enter the Nucleus governance chain",
    what: "FAM-AC (PAC/DSB/EEB/ACM-BR, GP-#214–#217) is the authority continuity family: Policy Authority Continuity Receipt, Delegation Shrinkage Binding, Evidence Expiry Binding, and ACM-BR — the zero-protocol-change handshake for any external governance layer. All four are submitted patents. Yet no primitive aggregates the FAM-AC chain heads into a Nucleus governance root. ABGR-CR is that root: binds all four into a single GCERT-CR bridge. Authority continuity — who holds decision authority, whether it has shrunk or expanded, whether governing evidence has expired — is now a first-class dimension of the Nucleus governance chain.",
    claims: ["ABGR.1 — FAM-AC aggregation (PAC/DSB/EEB/ACM-BR heads)", "ABGR.2 — temporal authority alignment (policy epoch binding)", "ABGR.3 — ACM-BR handshake integration (zero-protocol-change bridge)", "ABGR.4 — GCERT-CR reference path (authority continuity in governance chain)"],
    standards: ["EO 13526 · NIST SP 800-53 PM/PS/AC · CNSSI 1253", "EU AI Act Art. 22 (human authority chain) · SEAD 6"] },
  { pcm: "PCM-CCCXXIX", id: "DSBD-CR", gp: "GP-#442", patent: PATENT_442, icon: TrendingDown, color: "text-amber-300", border: "border-amber-500/30", bg: "bg-amber-500/5",
    title: "Delegation Shrinkage Drift Receipt",
    subtitle: "Chains consecutive DSB-CR epochs — unauthorised authority contraction feeds BDRFT-CR and triggers AUTH-CR condition when authority falls below operational minimums",
    what: "DSB-CR records when authority delegation has shrunk unexpectedly. But per-event shrinkage is not a continuous governance receipt — there is no primitive chaining consecutive DSB-CR receipts into a drift verifier feeding BDRFT-CR. DSBD-CR chains consecutive DSB-CR epochs, detects sustained authority contraction patterns, and feeds into BDRFT-CR as an authority health dimension. Unexpected shrinkage — loss of authority without an authorised delegation event — becomes an AUTH-CR condition and triggers EMRG-CR when authority falls below operational minimums. Governance of who is actually in charge is now cryptographically continuous, not point-in-time.",
    claims: ["DSBD.1 — DSB epoch binding (consecutive delegation coverage)", "DSBD.2 — contraction pattern detection (unauthorised shrinkage flag)", "DSBD.3 — BDRFT-CR integration (authority drift as governance dimension)", "DSBD.4 — AUTH-CR condition on below-minimum authority state"],
    standards: ["NIST SP 800-53 PS-2/AC-5 · EO 13526 §1.3", "CNSSI 1253 · DoD 5205.07 Vol 1 §3"] },
  { pcm: "PCM-CCCXXX", id: "EEBD-CR", gp: "GP-#443", patent: PATENT_443, icon: Clock, color: "text-red-400", border: "border-red-500/30", bg: "bg-red-500/5",
    title: "Evidence Expiry Binding Drift Receipt",
    subtitle: "Chains consecutive EEB-CR epochs — expired clearances or lapsed certifications feed BDRFT-CR and trigger EMRG-CR when governing evidence coverage falls to zero",
    what: "EEB-CR records when policy evidence — certifications, clearances, approvals — has expired or is approaching expiry. But per-expiry events are isolated; there is no primitive chaining consecutive EEB-CR receipts into a drift verifier feeding BDRFT-CR. EEBD-CR chains consecutive EEB-CR epochs, monitors evidence-expiry cadence, and feeds into BDRFT-CR as an evidence freshness dimension. An expired clearance or lapsed certification is not a silent finding discovered at audit — it is a BDRFT-CR governance event that triggers EMRG-CR when governing evidence coverage falls to zero. Evidence freshness is now a continuously governed dimension, not an annual HR check.",
    claims: ["EEBD.1 — EEB epoch binding (consecutive evidence-expiry coverage)", "EEBD.2 — expiry cadence monitoring (freshness rate as governance metric)", "EEBD.3 — BDRFT-CR integration (evidence freshness as governance dimension)", "EEBD.4 — EMRG-CR trigger on zero governing-evidence coverage"],
    standards: ["NIST SP 800-53 IA-5 · SEAD 6 · DoD 5205.07 Vol 1", "EO 13526 §4.3 · NISPOM §2-200"] },
  { pcm: "PCM-CCCXXXI", id: "ABSD-CR", gp: "GP-#444", patent: PATENT_444, icon: Stamp, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
    title: "Authority Bridge Sovereignty Declaration",
    subtitle: "Annual authority governance seal: ABGR + DSBD + EEBD in one LONG-CR artifact — EO 13526 / SEAD 6 / NIST annual authority review cryptographically satisfied",
    what: "ABGR-CR, DSBD-CR, and EEBD-CR together prove authority governance across continuity, delegation drift, and evidence freshness. ABSD-CR is the annual authority governance seal: chains ABGR-CR root + DSBD-CR delegation head + EEBD-CR evidence head into a single LONG-CR archival artifact. For organisations operating under hierarchical authority structures — cleared contractors, SAP programs, IC oversight chains — ABSD-CR is the cryptographic proof that authority continuity governance was maintained across the full reporting period. One artifact satisfies annual authority review under EO 13526 · SEAD 6 · NIST 800-53 annual assessment.",
    claims: ["ABSD.1 — ABGR + DSBD + EEBD aggregation (full authority posture seal)", "ABSD.2 — LONG-CR archival path (annual authority governance archive)", "ABSD.3 — regulatory evidence mapping (EO 13526 / NIST / SEAD 6 bundle)", "ABSD.4 — ZKAG-CR tiered disclosure (authority posture without structure reveal)"],
    standards: ["EO 13526 · SEAD 6 · NIST SP 800-53 PM/PS/AC", "CNSSI 1253 · IC ICD 704 · DoD 5205.07 Vol 4"] },
];

type Tab = "chain" | "dsb" | "eeb" | "seal";

function AuthorityBridgeDemo() {
  const [result, setResult] = useState<AbResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"stable" | "shrinkage_and_expiry">("stable");
  const [tab, setTab] = useState<Tab>("chain");

  const run = useCallback(async () => {
    setRunning(true);
    try { setResult(await runAuthorityBridge(scenario)); } finally { setRunning(false); }
  }, [scenario]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "chain", label: "FAM-AC Heads" }, { id: "dsb", label: "DSBD Drift" },
    { id: "eeb", label: "EEBD Expiry" }, { id: "seal", label: "ABSD Seal" },
  ];

  return (
    <div className="rounded-xl border border-border/40 bg-card/50 p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-mono text-muted-foreground">Scenario:</span>
        {(["stable", "shrinkage_and_expiry"] as const).map(s => (
          <button key={s} onClick={() => setScenario(s)}
            className={`px-3 py-1 rounded text-xs font-mono border transition-colors ${scenario === s ? "bg-primary text-primary-foreground border-primary" : "border-border/40 text-muted-foreground hover:border-primary/50"}`}>
            {s === "stable" ? "Stable authority" : "Shrinkage + cert expiry"}
          </button>
        ))}
        <button onClick={run} disabled={running}
          className="ml-auto flex items-center gap-2 px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 disabled:opacity-50 transition-colors">
          <Play className="w-3 h-3" />{running ? "Running…" : "Run Authority Bridge Demo"}
        </button>
      </div>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground">
            <span className={result.scenario === "shrinkage_and_expiry" ? "text-red-400 font-semibold" : "text-green-400 font-semibold"}>
              {result.scenario === "shrinkage_and_expiry" ? "⚠ SHRINKAGE + EXPIRY" : "✓ STABLE"}
            </span>
            <span>·</span><span>{result.org}</span>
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
                <div className="text-muted-foreground mb-2">FAM-AC Chain Heads (GP-#214–#217 · submitted):</div>
                {Object.entries(result.famAcHeads).map(([k, v]) => (
                  <div key={k} className="flex gap-3"><span className="text-muted-foreground w-8">{k}</span><span className="text-primary/80">{v}</span></div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2 text-muted-foreground text-[13px]">
                  ABGR-CR aggregates all 4 heads → single GCERT-CR bridge · ACM-BR zero-protocol-change handshake preserved
                </div>
              </>
            )}
            {tab === "dsb" && (
              <>
                <div className="text-muted-foreground mb-2">DSBD-CR Delegation Shrinkage Epochs:</div>
                {result.dsbEpochs.map(e => (
                  <div key={e.epoch} className={`flex items-center gap-3 ${e.shrunk && !e.authorised ? "text-red-400" : "text-green-400"}`}>
                    <span>ep{e.epoch}</span>
                    <span className="w-16">{e.authority}</span>
                    {e.shrunk && !e.authorised && <span className="font-semibold">UNAUTHORISED SHRINKAGE</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">DSBD flag</span><span className={result.dsbdFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.dsbdFlag ? "TRUE → BDRFT-CR + AUTH-CR CONDITION" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">DSBD head</span><span className="text-primary/80">{result.dsbdHead}</span></div>
                </div>
              </>
            )}
            {tab === "eeb" && (
              <>
                <div className="text-muted-foreground mb-2">EEBD-CR Evidence Expiry Epochs:</div>
                {result.eebEpochs.map(e => (
                  <div key={e.epoch} className={`flex items-center gap-3 ${e.expired && !e.renewed ? "text-red-400" : "text-green-400"}`}>
                    <span>ep{e.epoch}</span>
                    <span className="w-36">{e.evidence}</span>
                    {e.expired && !e.renewed && <span className="font-semibold">EXPIRED — NOT RENEWED</span>}
                    {!e.expired && <span>current</span>}
                    <span className="text-muted-foreground">{e.tag}</span>
                  </div>
                ))}
                <div className="border-t border-border/20 pt-2 mt-2">
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">EEBD flag</span><span className={result.eebdFlag ? "text-red-400 font-semibold" : "text-green-400"}>{result.eebdFlag ? "TRUE → BDRFT-CR EVENT → EMRG-CR if zero coverage" : "false"}</span></div>
                  <div className="flex gap-3"><span className="text-muted-foreground w-28">EEBD head</span><span className="text-primary/80">{result.eebdHead}</span></div>
                </div>
              </>
            )}
            {tab === "seal" && (
              <>
                <div className="text-muted-foreground mb-2">ABGR-CR → GCERT-CR → ABSD-CR:</div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">ABGR root</span><span className="text-primary/80">{result.abgrRoot}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">GCERT ref</span><span className="text-cyan-300">{result.gcertRef}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">ABSD seal</span><span className="text-violet-400 font-semibold">{result.absdSeal}</span></div>
                <div className="flex gap-3"><span className="text-muted-foreground w-28">Standards</span><span className="text-green-400">EO 13526 · SEAD 6 · NIST → LONG-CR</span></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PatentBadge({ p }: { p: typeof PATENT_441 }) {
  const color = p.stage === "submitted" ? "text-green-400 border-green-500/40" : p.stage === "pending" ? "text-cyan-300 border-cyan-500/40" : "text-muted-foreground border-border/40";
  return <span className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${color}`}>{p.stage.toUpperCase()}</span>;
}

export default function NucleusAuthorityBridge() {
  const [open, setOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);
  const [foundOpen, setFoundOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="max-w-4xl mx-auto px-6 py-12 space-y-10">

        <div className="flex items-center gap-2 text-[13px] font-mono flex-wrap">
          {["FAM-AB", "GUARDIAN POSSE IP", "GP-#441–#444 · PREPARING", "PCM-CCCXXVIII–CCCXXXI", "FAM-AC BRIDGE · GP-#214–#217 · SUBMITTED"].map((label, i) => (
            <span key={i} className="px-2 py-0.5 border border-border/30 rounded text-muted-foreground">{label}</span>
          ))}
        </div>

        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Authority Bridge Governance</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-2xl">
            FAM-AC (GP-#214–#217) is a fully-submitted four-patent family: policy authority continuity, delegation shrinkage binding, evidence expiry binding, and ACM-BR — the zero-protocol-change handshake for any external governance layer. FAM-AB bridges all four into the Nucleus chain, making authority continuity a cryptographically governed dimension.
          </p>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
          <div className="text-sm font-semibold text-primary">The integration gap</div>
          <p className="text-sm text-muted-foreground">
            FAM-AC receipts prove authority continuity, delegation shrinkage, and evidence expiry at the event level. All four are submitted patents. But a Nucleus GCERT-CR has no way to reference them — who holds authority and whether their governing credentials are current are parallel compliance artifacts, not governance chain dimensions.
          </p>
          <div className="font-mono text-[13px] space-y-1">
            <div><span className="text-muted-foreground">Before FAM-AB:</span> "We maintain authority continuity" is an assertion reviewed annually. Unauthorised shrinkage and lapsed certifications are silent findings.</div>
            <div><span className="text-primary">After FAM-AB:</span> ABGR-CR → GCERT-CR → AUTH-CR. Authority drift and evidence expiry trigger BDRFT-CR and EMRG-CR continuously.</div>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-zeroclaw-gov"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">← SpiderClaw Gov</span></Link>
          <Link href="/nucleus-sap-bridge"><span className="px-3 py-1.5 rounded border border-border/40 text-xs font-mono text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer">SAP Bridge →</span></Link>
        </div>

        <div>
          <button onClick={() => setFoundOpen(v => !v)} className="w-full flex items-center justify-between py-3 text-left">
            <div className="space-y-0.5">
              <div className="font-semibold text-lg flex items-center gap-2">FAM-AC Foundation <span className="text-sm font-normal text-muted-foreground">· 4 submitted inventions · GP-#214–#217</span></div>
              <div className="text-xs text-muted-foreground font-mono">PAC-CR · DSB-CR · EEB-CR · ACM-BR</div>
            </div>
            <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${foundOpen ? "rotate-90" : ""}`} />
          </button>
          {foundOpen && (
            <div className="grid gap-3 mt-2">
              {FOUNDATION.map(f => (
                <div key={f.id} className="rounded-lg border border-border/30 bg-card/40 p-4 flex gap-4">
                  <div className="flex flex-col items-start gap-1 min-w-[110px]">
                    <span className="text-[13px] font-mono text-green-400 border border-green-500/30 px-1.5 py-0.5 rounded">SUBMITTED</span>
                    <span className="text-[13px] font-mono text-primary">{f.id}</span>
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
          <h2 className="text-2xl font-bold">FAM-AB — Four Authority Bridge Inventions</h2>
          {FAM_AB.map(inv => {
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
          <p className="text-sm text-muted-foreground">HMAC-SHA-256 chain in your browser. Switch to shrinkage + expiry to see authority drift and evidence expiry governance events.</p>
          <AuthorityBridgeDemo />
        </div>

        <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
          <div className="text-sm font-semibold">Patent Summary — FAM-AB</div>
          <div className="grid sm:grid-cols-2 gap-2">
            {FAM_AB.map(inv => (
              <div key={inv.id} className="flex items-center gap-3 text-xs font-mono">
                <PatentBadge p={inv.patent} />
                <span className={inv.color}>{inv.id}</span>
                <span className="text-muted-foreground truncate">{inv.pcm} · {inv.gp}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-border/20 text-[13px] font-mono text-muted-foreground">
            4 bridge inventions · GP-#441–#444 · PCM-CCCXXVIII–CCCXXXI · bridges 4 submitted FAM-AC patents (GP-#214–#217)
          </div>
        </div>

      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
