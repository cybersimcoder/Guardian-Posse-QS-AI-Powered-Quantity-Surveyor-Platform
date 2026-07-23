/**
 * /autonomous-update — FAM-AU: Autonomous Update Evidence
 * Guardian Posse, LLC · GP-#258–#261
 */
import { useState } from "react";
import { Link } from "wouter";
import { RefreshCw, CheckCircle2, XCircle, ChevronDown, ChevronRight, AlertTriangle, ExternalLink } from "lucide-react";
import { issueUpdReceipt, issueDpuReceipt, issueValReceipt, issueRbkReceipt, type UpdReceipt, type DpuReceipt, type ValReceipt, type RbkReceipt } from "@/lib/pcmAutonomousUpdate";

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

type AuScenario = "clean_update" | "unauthorized_signer" | "canary_bypass" | "validation_failure";
const AU_SCENARIOS: Record<AuScenario, { label: string; color: string; desc: string }> = {
  clean_update:         { label: "Clean staged update",           color: "border-primary/40 text-primary",       desc: "All 4 receipts pass — authorized package, canary first, validation passes, no rollback needed" },
  unauthorized_signer:  { label: "Unauthorized signing key",      color: "border-red-500/40 text-red-400",       desc: "UPD.2 fails — package signed with a key not in the authorized set (adversarial supply chain injection)" },
  canary_bypass:        { label: "Canary bypass (all sites hit)", color: "border-orange-500/40 text-orange-400", desc: "DPU.3 fails — all 4 sites updated simultaneously (seq=1/1) bypassing the canary staged rollout requirement" },
  validation_failure:   { label: "Validation failure + rollback", color: "border-violet-500/40 text-violet-400", desc: "VAL.3 fails — post-update state doesn't match expected profile, triggering RBK-CR rollback receipt" },
};

interface AuResult { upd: UpdReceipt; dpu: DpuReceipt; val: ValReceipt; rbk: RbkReceipt | null; totalMs: number; }

function LiveDemo() {
  const [result, setResult] = useState<AuResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<AuScenario>("clean_update");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-au-demo-key-2026";
    const isUnauthorized  = scenario === "unauthorized_signer";
    const isCanaryBypass  = scenario === "canary_bypass";
    const isValFailure    = scenario === "validation_failure";

    const upd = await issueUpdReceipt(key, {
      updateId: "UPD-2026-07-14-CBK-REFRESH-v4.4.0",
      packageContent: "NEURPAC-CODEBOOK|v4.4.0|PUMP-STATION-FLEET|8192-entries|model:historian-gas-distribution-updated",
      signingKeyFingerprint: isUnauthorized ? "ADVERSARY-KEY-SHA256:deadbeef" : "NEURPAC-RELEASE-KEY-SHA256:a1b2c3d4",
      sourceRepoUri: "https://releases.atombeam.com/neurpac/codebooks",
      packageType: "CODEBOOK",
      sbomDelta: "SBOM-DELTA|codebook-update|no-new-deps|license:Apache-2.0|vuln-scan:clean",
      triggeringCbkTag: "cbk-cr-stale-flag-2026-07-14-ps03",
      solicited: true,
      prevUpdTag: "cbk-cr-stale-flag-2026-07-14-ps03",
    },
    "NEURPAC-RELEASE-KEY-SHA256:a1b2c3d4",
    ["https://releases.atombeam.com/neurpac/codebooks","https://releases.atombeam.com/neurpac/firmware"]);

    const dpu = await issueDpuReceipt(key, {
      updateId: "UPD-2026-07-14-CBK-REFRESH-v4.4.0",
      siteId: "PUMP-STATION-03",
      updReceiptTag: upd.updTag,
      deploySequenceNumber: isCanaryBypass ? 1 : 2,
      totalSitesInRollout: isCanaryBypass ? 1 : 4,
      preUpdateStateDescription: "NEURPAC-PS03|codebook:CBK-PUMP-STATION-03-v4.3.1|ageSeconds:187200",
      sitCrAnchor: "sit-cr-anchor-pump-station-03-2026-07-14",
      prevDpuTag: upd.updTag,
    });

    const val = await issueValReceipt(key, {
      updateId: "UPD-2026-07-14-CBK-REFRESH-v4.4.0",
      siteId: "PUMP-STATION-03",
      dpuReceiptTag: dpu.dpuTag,
      postUpdateVersion: isValFailure ? "CORRUPT-v4.4.0-PARTIAL-APPLY" : "neurpac-codebook-v4.4.0",
      expectedVersion: "neurpac-codebook-v4.4.0",
      postUpdateStateDescription: isValFailure
        ? "NEURPAC-PS03|codebook:CORRUPT-PARTIAL-APPLY|ageSeconds:0|MISSING-ENTRIES:2048"
        : "NEURPAC-PS03|codebook:CBK-PUMP-STATION-03-v4.4.0|ageSeconds:0|entries:8192|entropy:0.9312",
      expectedUpdateProfile: "NEURPAC-PS03|codebook:CBK-PUMP-STATION-03-v4.4.0|ageSeconds:0|entries:8192|entropy:0.9312",
      prevValTag: dpu.dpuTag,
    });

    let rbk: RbkReceipt | null = null;
    if (!val.validationPassed) {
      rbk = await issueRbkReceipt(key, {
        updateId: "UPD-2026-07-14-CBK-REFRESH-v4.4.0",
        siteId: "PUMP-STATION-03",
        valFailureTag: val.valTag,
        valActuallyFailed: true,
        rollbackTargetDescription: "NEURPAC-PS03|codebook:CBK-PUMP-STATION-03-v4.3.1|ageSeconds:187200",
        postRollbackStateDescription: "NEURPAC-PS03|codebook:CBK-PUMP-STATION-03-v4.3.1|ageSeconds:187200",
        rollbackReason: "VAL-CR failed: post-update codebook state does not match expected profile v4.4.0 — partial apply detected",
        prevRbkTag: val.valTag,
      });
    }

    setResult({ upd, dpu, val, rbk, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const allThms = result ? [
    ...result.upd.theorems, ...result.dpu.theorems, ...result.val.theorems,
    ...(result.rbk?.theorems ?? []),
  ] : [];
  const failCount = allThms.filter(t => t.verdict === "FAIL").length;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(AU_SCENARIOS) as [AuScenario, typeof AU_SCENARIOS[AuScenario]][]).map(([k, s]) => (
            <button key={k} onClick={() => { setScenario(k); setResult(null); }}
              className={`border rounded px-3 py-2 text-left transition-all ${scenario === k ? s.color + " bg-primary/5" : "border-border/40 text-muted-foreground hover:border-border"}`}>
              <div className="text-[9px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
              <div className="text-[9px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
            </button>
          ))}
        </div>
      </div>
      <button onClick={run} disabled={running} className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-sm px-6 py-3 rounded hover:bg-primary/10 transition-colors disabled:opacity-50">
        {running ? "Running update pipeline chain…" : "▶ Run FAM-AU Update Chain"}
      </button>
      {result && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · {result.rbk ? "4" : "3"} receipts</span>
            {failCount > 0 ? <span className="text-red-400">⚠ {failCount} THEOREM{failCount > 1 ? "S" : ""} FAILED</span> : <span className="text-primary">ALL THEOREMS PASS</span>}
          </div>
          <ReceiptCard label="UPD-CR · Update Package" tag={result.upd.updTag} flagged={result.upd.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Update: <span className="text-foreground">{result.upd.updateId}</span></div>
              <div>Signer: <span className={result.upd.theorems.find(t => t.id === "UPD.2")?.verdict === "PASS" ? "text-primary" : "text-red-400 font-bold"}>{result.upd.signingKeyFingerprint}</span></div>
              <div>Source: <span className="text-foreground">{result.upd.sourceRepoUri}</span></div>
              <div>Solicited: <span className={result.upd.solicited ? "text-primary" : "text-red-400"}>{result.upd.solicited ? "YES (triggered by CBK-CR stale flag)" : "NO — unsolicited"}</span></div>
              <div>Package hash: <span className="text-primary">{result.upd.packageHash}</span></div>
            </div>
            {result.upd.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="DPU-CR · Deploy Update" tag={result.dpu.dpuTag} flagged={result.dpu.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Site: <span className="text-foreground">{result.dpu.siteId}</span></div>
              <div>Sequence: <span className={result.dpu.theorems.find(t => t.id === "DPU.3")?.verdict === "PASS" ? "text-primary" : "text-red-400 font-bold"}>{result.dpu.deploySequenceNumber}/{result.dpu.totalSitesInRollout}</span>{result.dpu.totalSitesInRollout === 1 && <span className="text-red-400 ml-1">⚠ canary bypassed</span>}</div>
              <div>Pre-update hash: <span className="text-foreground">{result.dpu.preUpdateStateHash}</span></div>
            </div>
            {result.dpu.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="VAL-CR · Post-Update Validation" tag={result.val.valTag} flagged={!result.val.validationPassed}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Version: <span className={result.val.versionMatch ? "text-primary" : "text-red-400 font-bold"}>{result.val.postUpdateVersion}</span></div>
              <div>State hash: <span className={result.val.validationPassed ? "text-primary" : "text-red-400 font-bold"}>{result.val.postUpdateStateHash}</span></div>
              <div>Expected: <span className="text-primary">{result.val.expectedUpdateProfileHash}</span></div>
              <div>Result: <span className={result.val.validationPassed ? "text-primary font-bold" : "text-red-400 font-bold"}>{result.val.validationPassed ? "PASS" : "FAIL — rollback triggered"}</span></div>
            </div>
            {result.val.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          {result.rbk && (
            <ReceiptCard label="RBK-CR · Rollback" tag={result.rbk.rbkTag} flagged={!result.rbk.rollbackSucceeded}>
              <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
                <div>VAL failure: <span className="text-foreground">{result.rbk.valFailureTag.slice(0,16)}</span></div>
                <div>Target hash: <span className="text-primary">{result.rbk.rollbackTargetHash}</span></div>
                <div>Post-rollback: <span className={result.rbk.rollbackSucceeded ? "text-primary" : "text-red-400 font-bold"}>{result.rbk.postRollbackStateHash}</span></div>
                <div>Result: <span className={result.rbk.rollbackSucceeded ? "text-primary font-bold" : "text-red-400 font-bold"}>{result.rbk.rollbackSucceeded ? "ROLLBACK SUCCEEDED" : "ROLLBACK FAILED"}</span></div>
              </div>
              {result.rbk.theorems.map(t => <ThBadge key={t.id} {...t} />)}
            </ReceiptCard>
          )}
        </div>
      )}
    </div>
  );
}

const CHAIN_STEPS = [
  { code: "CBK-CR",  fam: "FAM-OP",    color: "text-sky-400 border-sky-500/40 bg-sky-500/5",              q: "Stale codebook flag triggers update (CBK.3 — age exceeds refresh policy max)", maps: "From FAM-OP" },
  { code: "UPD-CR",  fam: "PCM-CLIII", color: "text-amber-400 border-amber-500/40 bg-amber-500/5",        q: "Package arrives — hash, signing key, source repo, SBOM delta, solicited flag", maps: "#258 · NERC CIP-010-3 R1.6 · EO 14028" },
  { code: "DPU-CR",  fam: "PCM-CLIV",  color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/5",  q: "Deployment sealed — site, sequence number, canary staging enforced", maps: "#259 · NERC CIP-010-3 R2 · NIST CM-3" },
  { code: "VAL-CR",  fam: "PCM-CLV",   color: "text-rose-400 border-rose-500/40 bg-rose-500/5",           q: "Post-update state verified against expected profile — failure permanently recorded", maps: "#260 · NERC CIP-010-3 R1.6 · NIST SI-7" },
  { code: "RBK-CR",  fam: "PCM-CLVI",  color: "text-violet-400 border-violet-500/40 bg-violet-500/5",     q: "Rollback receipt (if VAL fails) — rollback target and post-rollback state bound", maps: "#261 · NERC CIP-010-3 R2.3 · NIST CP-10" },
];

const INNOVATIONS = [
  { code: "UPD-CR", pcm: "PCM-CLIII", gp: "#258", color: "text-amber-400",   title: "Update Package Receipt",
    math: "updTag = HMAC(key, updateId ∥ packageHash ∥ signingKeyFingerprint ∥ sourceRepoUri ∥ packageType ∥ sbomDeltaHash ∥ triggeringCbkTag ∥ solicited ∥ issuedAt ∥ prevUpdTag)",
    ths: ["UPD.1 package hash binding","UPD.2 signing key binding","UPD.3 source repo binding","UPD.4 solicited binding","UPD.5 chain integrity"],
    regs: ["NERC CIP-010-3 R1.6","ISA/IEC 62443-2-2 SR 7.7","NIST SP 800-161r1 §3.4","CMMC CM.2.062"] },
  { code: "DPU-CR", pcm: "PCM-CLIV",  gp: "#259", color: "text-emerald-400", title: "Deploy-Update Receipt",
    math: "dpuTag = HMAC(key, updateId ∥ siteId ∥ updReceiptTag ∥ deploySequenceNumber ∥ totalSitesInRollout ∥ preUpdateStateHash ∥ sitCrAnchor ∥ issuedAt ∥ prevDpuTag)",
    ths: ["DPU.1 UPD chain binding","DPU.2 site identity binding","DPU.3 sequence binding (canary bypass detected)","DPU.4 pre-update state binding","DPU.5 chain integrity"],
    regs: ["NERC CIP-010-3 R2","ISA/IEC 62443-2-4 SP.03.02","NIST SP 800-82 CM-3","CMMC CM.3.068"] },
  { code: "VAL-CR", pcm: "PCM-CLV",   gp: "#260", color: "text-rose-400",    title: "Post-Update Validation Receipt",
    math: "valTag = HMAC(key, updateId ∥ siteId ∥ dpuReceiptTag ∥ postUpdateVersion ∥ postUpdateStateHash ∥ expectedUpdateProfileHash ∥ validationPassed ∥ issuedAt ∥ prevValTag)",
    ths: ["VAL.1 DPU chain binding","VAL.2 post-update version binding","VAL.3 validation result binding (failure permanent)","VAL.4 expected profile binding","VAL.5 chain integrity"],
    regs: ["NERC CIP-010-3 R1.6","ISA/IEC 62443-2-4 SP.03.05","NIST SP 800-82 SI-7","CMMC SI.1.210"] },
  { code: "RBK-CR", pcm: "PCM-CLVI",  gp: "#261", color: "text-violet-400",  title: "Rollback Receipt",
    math: "rbkTag = HMAC(key, updateId ∥ siteId ∥ valFailureTag ∥ rollbackTargetHash ∥ postRollbackStateHash ∥ rollbackSucceeded ∥ rollbackReason ∥ issuedAt ∥ prevRbkTag)",
    ths: ["RBK.1 VAL failure chain binding","RBK.2 rollback trigger binding","RBK.3 rollback target match","RBK.4 rollback result binding","RBK.5 chain integrity"],
    regs: ["NERC CIP-010-3 R2.3","ISA/IEC 62443-2-4 SP.03.06","NIST SP 800-82 CP-10","CMMC RE.2.137"] },
];

export default function AutonomousUpdateEvidence() {
  const [openInv, setOpenInv] = useState<string | null>(null);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">FAM-AU · GP-#258–#261 · GUARDIAN POSSE, LLC</span>
          <Link href="/recovery-verification" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">← Recovery Verification (FAM-RV)</Link>
        </div>
      </div>
      <div className="container mx-auto px-6 py-16 max-w-5xl">
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <RefreshCw className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FAM-AU · GP-#258–#261 · Proposed</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            Autonomous Update<br /><span className="text-primary">Evidence</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            FAM-OP's CBK.3 flags stale codebooks. When the update runs, FAM-AU seals the entire pipeline — package receipt through staged deployment through validation through rollback — so the update process itself cannot be the attack vector.
          </p>
        </div>
        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40">
            <p className="text-base leading-relaxed mb-3">The SolarWinds attack succeeded because update pipelines had no receipts. The package arrived, was applied, and the only evidence was "it worked." Four unsealed attack surfaces:</p>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              {[
                { label: "Unsigned package", desc: "An adversary injects a modified codebook into the update delivery path. Without UPD.2 committing the signing key fingerprint, the site has no way to verify it came from the authorized release pipeline." },
                { label: "Canary bypass", desc: "A change that breaks Site 1 should stop before it hits Sites 2–4. DPU.3 seals the sequence number — all-sites-simultaneous deployment (seq=1/1) diverges the staging contract." },
                { label: "Silent validation skip", desc: "Post-update validation is optional in most frameworks. VAL.3 makes the result non-optional: a failed validation is permanently recorded and requires a RBK-CR before a retry can proceed." },
                { label: "Phantom rollback", desc: "A declared rollback that doesn't actually restore the previous state. RBK.3 seals the post-rollback state hash against the rollback target — a rollback that changes nothing is as detectable as REM.2's paper remediation." },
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
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Update pipeline chain (triggered by CBK-CR stale flag)</p>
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
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Live browser demo — WebCrypto HMAC-SHA-256</p>
            <LiveDemo />
          </section>
        </div>
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-AU (4 receipts)</p>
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
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: "MTBF / MTTR / Availability",   href: "/kojie-tools/mtbf-calculator",        receipt: "UPD-CR", desc: "Codebook refresh interval = f(MTBF) — triggers the CBK-CR stale flag that solicits the UPD-CR package" },
                { label: "SCADA Tag Bandwidth",          href: "/kojie-tools/scada-tag-bandwidth",    receipt: "DPU-CR", desc: "Bandwidth headroom during deployment window — DPU-CR staged rollout timing driven by link capacity constraints" },
                { label: "Industrial Ethernet",          href: "/kojie-tools/industrial-ethernet",    receipt: "DPU-CR", desc: "Fleet network topology — site reachability drives the sequencing of DPU-CR canary deployment order" },
                { label: "Loop Performance Log",         href: "/kojie-tools/loop-performance-log",   receipt: "VAL-CR", desc: "Post-update loop baseline comparison — the expected update profile in VAL-CR includes process performance metrics" },
                { label: "IEC 62443 SL Assessor",        href: "/kojie-tools/iec62443-sl-assessor",   receipt: "VAL-CR", desc: "SL requirement drives VAL-CR validation strictness — SL 3 requires functional verification, not just version match" },
                { label: "Modbus RTU Timing",             href: "/kojie-tools/modbus-rtu-timing",      receipt: "RBK-CR", desc: "RTU scan timing alignment — rollback to prior codebook must restore original timestampAlignMs binding" },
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
        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <Link href="/recovery-verification" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">← Recovery Verification (FAM-RV)</Link>
          <Link href="/supply-chain-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Supply Chain (FAM-SC) →</Link>
          <Link href="/pqc-migration-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PQC Migration (FAM-PQ) →</Link>
        </section>
      </div>
    </div>
  );
}
