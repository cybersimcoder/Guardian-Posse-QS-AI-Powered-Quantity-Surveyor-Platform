/**
 * /recovery-verification — FAM-RV: Recovery Verification Evidence
 * Guardian Posse, LLC · GP-#254–#257
 */
import { useState } from "react";
import { Link } from "wouter";
import { RotateCcw, CheckCircle2, XCircle, ChevronDown, ChevronRight, AlertTriangle, ExternalLink } from "lucide-react";
import { issueRemReceipt, issueRstReceipt, issueChkReceipt, issueRcvReceipt, type RemReceipt, type RstReceipt, type ChkReceipt, type RcvReceipt } from "@/lib/pcmRecoveryVerification";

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
          <span className="text-[11px] font-mono uppercase tracking-widest">{label}</span>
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

type RvScenario = "clean_recovery" | "paper_remediation" | "baseline_mismatch" | "fleet_straggler";
const RV_SCENARIOS: Record<RvScenario, { label: string; color: string; desc: string }> = {
  clean_recovery:      { label: "Clean full recovery",           color: "border-primary/40 text-primary",       desc: "All 4 receipts pass — fix applied, state matches baseline, chain re-anchored, fleet converged" },
  paper_remediation:   { label: "Paper remediation (no-op)",     color: "border-orange-500/40 text-orange-400", desc: "REM.2 fails — engineer declared fix complete but before/after state hash is identical (nothing changed)" },
  baseline_mismatch:   { label: "Partial restoration",           color: "border-red-500/40 text-red-400",       desc: "RST.3 fails — restored instance is running but state doesn't match original DPL-CR deployment baseline" },
  fleet_straggler:     { label: "Fleet straggler post-recovery", color: "border-violet-500/40 text-violet-400", desc: "RCV.3 fails — Site 3 recovered but Site 4 state still diverged from fleet baseline after recovery window" },
};

interface RvResult { rem: RemReceipt; rst: RstReceipt; chk: ChkReceipt; rcv: RcvReceipt; totalMs: number; }

const DPL_BASELINE = "dpl-config-hash-2026-07-14-ps03-deploy";

function LiveDemo() {
  const [result, setResult] = useState<RvResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<RvScenario>("clean_recovery");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-rv-demo-key-2026";
    const isPaper    = scenario === "paper_remediation";
    const isMismatch = scenario === "baseline_mismatch";
    const isStraggler= scenario === "fleet_straggler";

    const rem = await issueRemReceipt(key, {
      siteId: "PUMP-STATION-03", incidentId: "INC-2026-07-14-PS03",
      rcaReceiptTag: "fam-ir-rca-cr-tag-2026-07-14",
      actionType: "RECONFIG",
      engineerIamTag: "iam-cr-engineer-kojie-2026-07-14",
      beforeStateDescription: "NEURPAC-PS03|blockSize:512|quantMode:NEAR_LOSSLESS|dplConfigHash:MODIFIED-POST-DEPLOY",
      afterStateDescription:  isPaper
        ? "NEURPAC-PS03|blockSize:512|quantMode:NEAR_LOSSLESS|dplConfigHash:MODIFIED-POST-DEPLOY"
        : "NEURPAC-PS03|blockSize:256|quantMode:LOSSLESS|dplConfigHash:dpl-config-hash-2026-07-14-ps03-deploy",
      prevRemTag: "fam-ir-rca-cr-tag-2026-07-14",
    });

    const rst = await issueRstReceipt(key, {
      siteId: "PUMP-STATION-03", incidentId: "INC-2026-07-14-PS03",
      remReceiptTag: rem.remTag, dplBaselineHash: DPL_BASELINE,
      preIncidentStateDescription: "NEURPAC-PS03|blockSize:256|quantMode:LOSSLESS|pre-incident-clean-state",
      restoredStateDescription: isMismatch
        ? "NEURPAC-PS03|blockSize:256|quantMode:LOSSLESS|PARTIALLY-RESTORED-MISSING-CODEBOOK-v4"
        : DPL_BASELINE,
      restoredVersion: "neurpac-v1.4.2", canonicalVersion: "neurpac-v1.4.2",
      prevRstTag: rem.remTag,
    });

    const chk = await issueChkReceipt(key, {
      siteId: "PUMP-STATION-03", incidentId: "INC-2026-07-14-PS03",
      rstReceiptTag: rst.rstTag,
      lastCleanOpTag: "fam-op-enc-cr-clean-2026-07-14T13:47:22Z",
      firstCleanPostTag: rst.rstTag,
      gapStartTime: "2026-07-14T13:47:22Z",
      gapEndTime:   "2026-07-14T16:23:11Z",
      gapAcknowledged: true,
      prevChkTag: rst.rstTag,
    });

    const sites = ["PUMP-STATION-01","PUMP-STATION-02","PUMP-STATION-03","PUMP-STATION-04"];
    const rcv = await issueRcvReceipt(key, {
      collectorId: "CENTRAL-TELEMETRY-COLLECTOR",
      incidentSiteId: "PUMP-STATION-03",
      siteCoverage: sites.map((s, i) => ({
        siteId: s,
        chkReceiptTag: i === 2 ? chk.chkTag : `chk-tag-${s}-no-incident`,
        postRecoveryStateHash: (isStraggler && i === 3) ? "DIVERGED-STATE-PS04-NOT-YET-CONVERGED" : DPL_BASELINE,
        converged: isStraggler ? i !== 3 : true,
        divergenceReason: (isStraggler && i === 3) ? "post-recovery state hash diverges — site not yet re-converged" : undefined,
      })),
      fleetWindowStart: "2026-07-14T16:00:00Z",
      fleetWindowEnd:   "2026-07-14T17:00:00Z",
      prevRcvTag: chk.chkTag,
    });

    setResult({ rem, rst, chk, rcv, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const allThms = result ? [...result.rem.theorems, ...result.rst.theorems, ...result.chk.theorems, ...result.rcv.theorems] : [];
  const failCount = allThms.filter(t => t.verdict === "FAIL").length;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(RV_SCENARIOS) as [RvScenario, typeof RV_SCENARIOS[RvScenario]][]).map(([k, s]) => (
            <button key={k} onClick={() => { setScenario(k); setResult(null); }}
              className={`border rounded px-3 py-2 text-left transition-all ${scenario === k ? s.color + " bg-primary/5" : "border-border/40 text-muted-foreground hover:border-border"}`}>
              <div className="text-[9px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
              <div className="text-[9px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
            </button>
          ))}
        </div>
      </div>
      <button onClick={run} disabled={running} className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-sm px-6 py-3 rounded hover:bg-primary/10 transition-colors disabled:opacity-50">
        {running ? "Running 4-receipt recovery chain…" : "▶ Run FAM-RV Recovery Chain"}
      </button>
      {result && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 4 receipts</span>
            {failCount > 0 ? <span className="text-red-400">⚠ {failCount} THEOREM{failCount > 1 ? "S" : ""} FAILED</span> : <span className="text-primary">ALL THEOREMS PASS</span>}
          </div>
          <ReceiptCard label="REM-CR · Remediation" tag={result.rem.remTag} flagged={!result.rem.stateChanged}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Action: <span className="text-foreground">{result.rem.actionType}</span></div>
              <div>Engineer IAM: <span className="text-primary">{result.rem.engineerIamTag}</span></div>
              <div>Before: <span className="text-foreground">{result.rem.beforeStateHash}</span></div>
              <div>After: <span className={result.rem.stateChanged ? "text-primary" : "text-red-400 font-bold"}>{result.rem.afterStateHash}</span>{!result.rem.stateChanged && <span className="text-red-400 ml-1">⚠ IDENTICAL — no-op fix</span>}</div>
            </div>
            {result.rem.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="RST-CR · Restoration" tag={result.rst.rstTag} flagged={!result.rst.baselineMatch}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Restored state: <span className={result.rst.baselineMatch ? "text-primary" : "text-red-400 font-bold"}>{result.rst.restoredStateHash}</span></div>
              <div>DPL baseline: <span className="text-primary">{result.rst.dplBaselineHash.slice(0,32)}</span></div>
              <div>Match: <span className={result.rst.baselineMatch ? "text-primary" : "text-red-400 font-bold"}>{result.rst.baselineMatch ? "YES" : "NO — partial restoration"}</span></div>
              <div>Version: <span className={result.rst.versionMatch ? "text-primary" : "text-red-400"}>{result.rst.restoredVersion}</span></div>
            </div>
            {result.rst.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="CHK-CR · Chain Continuity" tag={result.chk.chkTag} flagged={!result.chk.gapAcknowledged}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Last clean tag: <span className="text-foreground">{result.chk.lastCleanOpTag.slice(0,32)}</span></div>
              <div>First post-recovery: <span className="text-primary">{result.chk.firstCleanPostTag.slice(0,16)}</span></div>
              <div>Gap: <span className="text-amber-400 font-bold">{Math.floor(result.chk.gapSeconds/3600)}h {Math.floor((result.chk.gapSeconds%3600)/60)}m ({result.chk.gapSeconds}s)</span></div>
              <div>Acknowledged: <span className={result.chk.gapAcknowledged ? "text-primary" : "text-red-400"}>{result.chk.gapAcknowledged ? "YES" : "NO"}</span></div>
            </div>
            {result.chk.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="RCV-CR · Fleet Re-convergence" tag={result.rcv.rcvTag} flagged={!result.rcv.fleetConverged}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Converged: <span className={result.rcv.fleetConverged ? "text-primary" : "text-red-400 font-bold"}>{result.rcv.convergentSiteCount}/{result.rcv.totalExpectedSites}</span></div>
              {result.rcv.divergentSites.length > 0 && result.rcv.divergentSites.map(d => <div key={d.siteId} className="text-red-400">⚠ {d.siteId}: {d.reason}</div>)}
              <div>Coverage hash: <span className="text-primary">{result.rcv.allSiteRecoveryHash}</span></div>
            </div>
            {result.rcv.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

const CHAIN_STEPS = [
  { code: "RCA-CR",  fam: "FAM-IR",    color: "text-rose-400 border-rose-500/40 bg-rose-500/5",          q: "Root cause identified — incident cause sealed in FAM-IR chain (anchor)", maps: "From FAM-IR" },
  { code: "REM-CR",  fam: "PCM-CXLIX", color: "text-amber-400 border-amber-500/40 bg-amber-500/5",       q: "Fix action sealed — action type, engineer identity, before/after state hash (REM.2: no-op fix flagged)", maps: "#254 · NERC CIP-010-3 R2 · CMMC IR.2.093" },
  { code: "RST-CR",  fam: "PCM-CL",    color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/5", q: "Restored state re-anchored to DPL-CR baseline — partial restoration detected by RST.3", maps: "#255 · NERC CIP-007-6 R3.3 · NIST CP-10" },
  { code: "CHK-CR",  fam: "PCM-CLI",   color: "text-sky-400 border-sky-500/40 bg-sky-500/5",             q: "Chain gap sealed — last clean tag, re-anchor, gap duration bound and acknowledged", maps: "#256 · NERC CIP-007-6 R4 · NIST AU-9" },
  { code: "RCV-CR",  fam: "PCM-CLII",  color: "text-violet-400 border-violet-500/40 bg-violet-500/5",    q: "Fleet re-convergence sealed — all sites' post-recovery state, divergent sites permanently flagged", maps: "#257 · NERC CIP-008-6 R2.3 · NIST IR-4" },
];

const INNOVATIONS = [
  { code: "REM-CR", pcm: "PCM-CXLIX", gp: "#254", color: "text-amber-400", title: "Remediation Receipt",
    math: "remTag = HMAC(key, siteId ∥ incidentId ∥ rcaReceiptTag ∥ actionType ∥ engineerIamTag ∥ beforeStateHash ∥ afterStateHash ∥ issuedAt ∥ prevRemTag)",
    ths: ["REM.1 incident chain binding","REM.2 state change binding (no-op fix detectable)","REM.3 action type binding","REM.4 engineer identity binding","REM.5 chain integrity"],
    regs: ["NERC CIP-010-3 R2","ISA/IEC 62443-2-4 SP.03.04","NIST SP 800-82 IR-4","CMMC IR.2.093"] },
  { code: "RST-CR", pcm: "PCM-CL",    gp: "#255", color: "text-emerald-400", title: "Restoration Receipt",
    math: "rstTag = HMAC(key, siteId ∥ incidentId ∥ remReceiptTag ∥ dplBaselineHash ∥ preIncidentStateHash ∥ restoredStateHash ∥ restoredVersion ∥ issuedAt ∥ prevRstTag)",
    ths: ["RST.1 remediation chain binding","RST.2 pre-incident state binding","RST.3 baseline match binding","RST.4 version binding","RST.5 chain integrity"],
    regs: ["NERC CIP-007-6 R3.3","ISA/IEC 62443-2-4 SP.09.04","NIST SP 800-82 CP-10","CMMC RE.2.137"] },
  { code: "CHK-CR", pcm: "PCM-CLI",   gp: "#256", color: "text-sky-400", title: "Chain Continuity Check",
    math: "chkTag = HMAC(key, siteId ∥ incidentId ∥ rstReceiptTag ∥ lastCleanOpTag ∥ firstCleanPostTag ∥ gapStartTime ∥ gapEndTime ∥ gapSeconds ∥ gapAcknowledged ∥ issuedAt ∥ prevChkTag)",
    ths: ["CHK.1 restoration chain binding","CHK.2 last clean tag binding","CHK.3 first post-recovery tag binding","CHK.4 gap duration binding","CHK.5 explicit gap acknowledgment","CHK.6 chain integrity"],
    regs: ["NERC CIP-007-6 R4","ISA/IEC 62443-3-3 SR 6.1","NIST SP 800-82 AU-9","CMMC AU.3.045"] },
  { code: "RCV-CR", pcm: "PCM-CLII",  gp: "#257", color: "text-violet-400", title: "Fleet Re-convergence Receipt",
    math: "rcvTag = HMAC(key, collectorId ∥ allSiteRecoveryHash ∥ incidentSiteId ∥ convergentSiteCount ∥ divergentSites ∥ fleetWindowStart ∥ fleetWindowEnd ∥ issuedAt ∥ prevRcvTag)",
    ths: ["RCV.1 fleet recovery hash binding","RCV.2 convergent site count binding","RCV.3 divergent site flag","RCV.4 incident site binding","RCV.5 chain integrity"],
    regs: ["NERC CIP-008-6 R2.3","ISA/IEC 62443-2-4 SP.09.07","NIST SP 800-82 IR-4","CMMC IR.3.098"] },
];

export default function RecoveryVerificationEvidence() {
  const [openInv, setOpenInv] = useState<string | null>(null);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">FAM-RV · GP-#254–#257 · GUARDIAN POSSE, LLC</span>
          <Link href="/neurpac-operational" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">← NeurPac Operational (FAM-OP)</Link>
        </div>
      </div>
      <div className="container mx-auto px-6 py-16 max-w-5xl">
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <RotateCcw className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FAM-RV · GP-#254–#257 · Proposed</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            Recovery Verification<br /><span className="text-primary">Evidence</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            FAM-IR declared the incident. FAM-OP's chain has a gap. The site is back online. FAM-RV closes the loop — four receipts that prove the fix actually worked, the restored state matches the deployment baseline, the chain gap is documented, and the fleet has fully re-converged.
          </p>
        </div>
        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40 mb-5">
            <p className="text-base leading-relaxed mb-3">Without FAM-RV, "the incident is resolved" is an assertion, not evidence. Four failure modes that incident resolution frameworks leave unsealed:</p>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              {[
                { label: "Paper remediation", desc: "Engineer marks ticket resolved. REM.2: before/after state hash is identical — the 'fix' changed nothing. Common in organizations where closing the ticket is the goal." },
                { label: "Partial restoration", desc: "Instance is running but RST.3: restored state hash ≠ DPL-CR baseline. A component was restored to a different version or config than what was deployed. It works but it's wrong." },
                { label: "Synthetic receipt injection", desc: "Adversary uses the FAM-OP gap window to backfill synthetic clean receipts. CHK.2 seals the last clean tag before the gap — any synthetic receipt would need to chain from it, which it cannot." },
                { label: "Fleet stragglers", desc: "Site 3 recovered. Site 4 was silently affected by the same attack but not declared in the incident. RCV.3: post-recovery state hash diverges from fleet baseline — Site 4 is permanently flagged." },
              ].map(item => (
                <div key={item.label} className="border border-border/40 rounded p-3">
                  <div className="text-xs font-mono uppercase tracking-widest text-primary font-bold mb-1.5">{item.label}</div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <div className="grid lg:grid-cols-2 gap-10 mb-14">
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Recovery chain (anchored to FAM-IR RCA-CR)</p>
            <div className="space-y-0">
              {CHAIN_STEPS.map((s, i) => (
                <div key={s.code} className="flex gap-3 items-stretch">
                  <div className="flex flex-col items-center w-5 shrink-0">
                    <div className={`w-2.5 h-2.5 rounded-full mt-3 shrink-0 ${s.color.split(" ")[0].replace("text-","bg-")}`} />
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
          </section>
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Live browser demo — 4 receipts · WebCrypto HMAC-SHA-256</p>
            <LiveDemo />
          </section>
        </div>
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-RV (4 receipts)</p>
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
        <section className="mb-14">
          <div className="border-t border-border/40 pt-8">
            <div className="flex items-center gap-2 mb-4">
              <a href="/kojie-tools/pcm-evidence-connector" className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-primary hover:text-primary/80 transition-colors">Kojie-Tools Engineering Calculators <ExternalLink className="w-3 h-3" /></a>
              <span className="text-[10px] font-mono text-muted-foreground">— Recovery baseline and gap analysis inputs</span>
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: "IEC 62443 SL Assessor",       href: "/kojie-tools/iec62443-sl-assessor",   receipt: "REM-CR", desc: "SL requirement drives remediation urgency and approved action types (SL 3 = engineering change required, not just reconfig)" },
                { label: "Loop Performance Log",         href: "/kojie-tools/loop-performance-log",   receipt: "RST-CR", desc: "Post-restoration loop baseline — used to verify restored codec is back at pre-incident process performance profile" },
                { label: "SCADA Tag Bandwidth",          href: "/kojie-tools/scada-tag-bandwidth",    receipt: "RST-CR", desc: "Post-restoration bandwidth profile — verifies network utilization matches DPL-CR deployment baseline after recovery" },
                { label: "MTBF / MTTR / Availability",   href: "/kojie-tools/mtbf-calculator",        receipt: "CHK-CR", desc: "MTTR baseline calibrates expected gap duration — gap exceeding 2×MTTR triggers escalated audit requirement" },
                { label: "Modbus RTU Timing",             href: "/kojie-tools/modbus-rtu-timing",      receipt: "RCV-CR", desc: "Fleet scan timing alignment verifies each site's encoder is re-synchronized to fleet scan schedule post-recovery" },
                { label: "Industrial Ethernet",           href: "/kojie-tools/industrial-ethernet",    receipt: "RCV-CR", desc: "Fleet topology verifies every site that could reach the collector has reported its post-recovery state hash" },
              ].map(t => (
                <a key={t.href} href={t.href} className="group border border-border/40 rounded-lg p-4 hover:border-amber-500/30 hover:bg-amber-500/5 transition-all block">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-foreground group-hover:text-amber-400 transition-colors">{t.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] font-mono border border-amber-500/40 text-amber-400 rounded px-1.5 py-0.5">{t.receipt}</span>
                      <ExternalLink className="w-3 h-3 text-muted-foreground" />
                    </div>
                  </div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{t.desc}</p>
                </a>
              ))}
            </div>
          </div>
        </section>
        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <Link href="/neurpac-operational" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">← NeurPac Operational (FAM-OP)</Link>
          <Link href="/autonomous-update" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Autonomous Update (FAM-AU) →</Link>
          <Link href="/supply-chain-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Supply Chain (FAM-SC) →</Link>
          <Link href="/pqc-migration-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PQC Migration (FAM-PQ) →</Link>
        </section>
      </div>
    </div>
  );
}
