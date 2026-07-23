/**
 * /pqc-migration-evidence — FAM-PQ: Post-Quantum Migration Evidence
 * Guardian Posse, LLC · GP-#266–#269
 */
import { useState } from "react";
import { Link } from "wouter";
import { Lock, CheckCircle2, XCircle, ChevronDown, ChevronRight, AlertTriangle, ExternalLink } from "lucide-react";
import { issueKrtReceipt, issueEpoReceipt, issueAlgReceipt, issuePqvReceipt, type KrtReceipt, type EpoReceipt, type AlgReceipt, type PqvReceipt } from "@/lib/pcmPqcMigration";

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

type PqScenario = "clean_migration" | "dual_key_window" | "epoch_gap" | "fleet_straggler";
const PQ_SCENARIOS: Record<PqScenario, { label: string; color: string; desc: string }> = {
  clean_migration:  { label: "Clean PQC migration",          color: "border-primary/40 text-primary",       desc: "All 4 receipts pass — atomic key rotation, clean epoch transition, fleet fully migrated, PQC key functional" },
  dual_key_window:  { label: "Dual-key window (overlap)",    color: "border-red-500/40 text-red-400",       desc: "KRT.3 + EPO.4 fail — old HMAC key not revoked before new ML-DSA key provisioned (5-min overlap window)" },
  epoch_gap:        { label: "Epoch gap (no coverage)",      color: "border-orange-500/40 text-orange-400", desc: "EPO.3 fails — old epoch ended before new epoch started, leaving a 2-hour gap with no valid algorithm epoch" },
  fleet_straggler:  { label: "Fleet straggler past deadline", color: "border-violet-500/40 text-violet-400", desc: "ALG.3 fails — Site 4 still running HMAC-SHA-256 after the CNSA 2.0 migration deadline (2026-01-01)" },
};

interface PqResult { krt: KrtReceipt; epo: EpoReceipt; alg: AlgReceipt; pqv: PqvReceipt; totalMs: number; }

function LiveDemo() {
  const [result, setResult] = useState<PqResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<PqScenario>("clean_migration");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-pq-demo-key-2026";
    const isDualKey     = scenario === "dual_key_window";
    const isEpochGap    = scenario === "epoch_gap";
    const isStraggler   = scenario === "fleet_straggler";

    const oldKeyRevokedAt     = "2026-07-14T10:00:00Z";
    const newKeyProvisionedAt = isDualKey
      ? "2026-07-14T09:55:00Z"
      : "2026-07-14T10:00:30Z";

    const krt = await issueKrtReceipt(key, {
      siteId: "PUMP-STATION-03",
      oldKeyId: "HMAC-SHA-256-KEY-PS03-v1",
      oldKeyLastPrvTag: "fam-np-prv-cr-tag-2026-07-14-last-hmac",
      oldKeyRevokedAt,
      newKeyId: "ML-DSA-65-KEY-PS03-v1",
      newKeyAlgorithm: "ML-DSA-65",
      newKeyFingerprint: "ML-DSA-65:a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6",
      newKeyProvisionedAt,
      rotationPerformedBy: "iam-cr-engineer-kojie-2026-07-14",
      prevKrtTag: "fam-np-prv-cr-tag-2026-07-14-last-hmac",
    });

    const oldEpochEnd   = "2026-07-14T10:00:00Z";
    const newEpochStart = isEpochGap
      ? "2026-07-14T12:00:00Z"
      : isDualKey
        ? "2026-07-14T09:55:00Z"
        : "2026-07-14T10:00:00Z";

    const epo = await issueEpoReceipt(key, {
      siteId: "PUMP-STATION-03",
      oldEpochId: "EPOCH-HMAC-SHA-256-PS03-2024-2026",
      oldAlgorithm: "HMAC-SHA-256",
      oldEpochEnd,
      newEpochId: "EPOCH-ML-DSA-65-PS03-2026-PRESENT",
      newAlgorithm: "ML-DSA-65",
      newEpochStart,
      krtReceiptTag: krt.krtTag,
      prevEpoTag: krt.krtTag,
    });

    const sites = ["PUMP-STATION-01","PUMP-STATION-02","PUMP-STATION-03","PUMP-STATION-04"];
    const alg = await issueAlgReceipt(key, {
      collectorId: "CENTRAL-TELEMETRY-COLLECTOR",
      siteMigrations: sites.map((s, i) => ({
        siteId: s,
        krtReceiptTag: i === 2 ? krt.krtTag : `krt-cr-${s}-ml-dsa-65-2026`,
        currentAlgorithm: (isStraggler && i === 3) ? "HMAC-SHA-256" : "ML-DSA-65",
        migrationComplete: isStraggler ? i !== 3 : true,
        migrationCompleteAt: (isStraggler && i === 3) ? undefined : "2026-07-14T10:00:30Z",
      })),
      targetAlgorithm: "ML-DSA-65",
      migrationDeadline: "2026-01-01T00:00:00Z",
      fleetWindowEnd: "2026-07-14T11:00:00Z",
      prevAlgTag: epo.epoTag,
    });

    const pqv = await issuePqvReceipt(key, {
      siteId: "PUMP-STATION-03",
      challengeNonce: `CHALLENGE-${Date.now()}-PS03`,
      newKeyFingerprint: "ML-DSA-65:a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6",
      algorithmUsed: "ML-DSA-65",
      expectedAlgorithm: "ML-DSA-65",
      krtReceiptTag: krt.krtTag,
      prevPqvTag: alg.algTag,
    });

    setResult({ krt, epo, alg, pqv, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const allThms = result ? [...result.krt.theorems, ...result.epo.theorems, ...result.alg.theorems, ...result.pqv.theorems] : [];
  const failCount = allThms.filter(t => t.verdict === "FAIL").length;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(PQ_SCENARIOS) as [PqScenario, typeof PQ_SCENARIOS[PqScenario]][]).map(([k, s]) => (
            <button key={k} onClick={() => { setScenario(k); setResult(null); }}
              className={`border rounded px-3 py-2 text-left transition-all ${scenario === k ? s.color + " bg-primary/5" : "border-border/40 text-muted-foreground hover:border-border"}`}>
              <div className="text-[9px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
              <div className="text-[9px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
            </button>
          ))}
        </div>
      </div>
      <button onClick={run} disabled={running} className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-sm px-6 py-3 rounded hover:bg-primary/10 transition-colors disabled:opacity-50">
        {running ? "Running PQC migration receipt chain…" : "▶ Run FAM-PQ PQC Migration Chain"}
      </button>
      {result && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 4 receipts</span>
            {failCount > 0 ? <span className="text-red-400">⚠ {failCount} THEOREM{failCount > 1 ? "S" : ""} FAILED</span> : <span className="text-primary">ALL THEOREMS PASS</span>}
          </div>
          <ReceiptCard label="KRT-CR · Key Rotation" tag={result.krt.krtTag} flagged={!result.krt.isAtomicRotation || !result.krt.isCnsa2Algorithm}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Old key: <span className="text-foreground">{result.krt.oldKeyId}</span> revoked {result.krt.oldKeyRevokedAt.slice(11,19)}</div>
              <div>New key: <span className="text-primary">{result.krt.newKeyId}</span> ({result.krt.newKeyAlgorithm}) at {result.krt.newKeyProvisionedAt.slice(11,19)}</div>
              <div>Gap: <span className={result.krt.isAtomicRotation ? "text-primary" : "text-red-400 font-bold"}>{result.krt.gapSeconds}s {result.krt.gapSeconds < 0 ? `(OVERLAP: ${-result.krt.gapSeconds}s dual-key window)` : result.krt.gapSeconds <= 60 ? "(atomic)" : "(gap)"}</span></div>
              <div>CNSA 2.0: <span className={result.krt.isCnsa2Algorithm ? "text-primary" : "text-red-400"}>{result.krt.isCnsa2Algorithm ? "YES" : "NO"}</span></div>
            </div>
            {result.krt.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="EPO-CR · Epoch Transition" tag={result.epo.epoTag} flagged={result.epo.hasGap || result.epo.hasOverlap}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Old epoch: <span className="text-foreground">{result.epo.oldAlgorithm}</span> ended {result.epo.oldEpochEnd.slice(11,19)}</div>
              <div>New epoch: <span className="text-primary">{result.epo.newAlgorithm}</span> started {result.epo.newEpochStart.slice(11,19)}</div>
              {result.epo.hasGap     && <div className="text-orange-400 font-bold">⚠ GAP: {result.epo.gapSeconds}s between epochs</div>}
              {result.epo.hasOverlap && <div className="text-red-400 font-bold">⚠ OVERLAP: {result.epo.overlapSeconds}s dual-algorithm window</div>}
              {result.epo.isCleanTransition && <div className="text-primary">Clean transition — no gap, no overlap</div>}
            </div>
            {result.epo.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="ALG-CR · Fleet Migration" tag={result.alg.algTag} flagged={!result.alg.migrationComplete}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Migrated: <span className={result.alg.migrationComplete ? "text-primary font-bold" : "text-orange-400 font-bold"}>{result.alg.migratedSiteCount}/{result.alg.totalExpectedSites}</span></div>
              <div>Target: <span className="text-primary">{result.alg.targetAlgorithm}</span> deadline: {result.alg.migrationDeadline.slice(0,10)}</div>
              {result.alg.legacySites.map(l => <div key={l.siteId} className="text-red-400">⚠ {l.siteId} still on {l.algorithm}</div>)}
              <div>Coverage: <span className="text-primary">{result.alg.allSiteKrtHash}</span></div>
            </div>
            {result.alg.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="PQV-CR · PQC Verification" tag={result.pqv.pqvTag} flagged={!result.pqv.verificationPassed}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Challenge nonce: <span className="text-primary">{result.pqv.challengeNonce.slice(0,32)}</span></div>
              <div>Algorithm: <span className={result.pqv.algorithmMatch ? "text-primary" : "text-red-400 font-bold"}>{result.pqv.algorithmUsed}</span></div>
              <div>Signature: <span className="text-primary">{result.pqv.signatureHash}</span></div>
              <div>Verification: <span className={result.pqv.verificationPassed ? "text-primary font-bold" : "text-red-400 font-bold"}>{result.pqv.verificationPassed ? "PASS — ML-DSA-65 key functional" : "FAIL — PQC key non-operational"}</span></div>
              <div className="text-[8px] text-muted-foreground/60 italic mt-1">Browser: ML-DSA-65 simulated via HMAC-SHA-384 structural proxy (real deployment requires PQC library)</div>
            </div>
            {result.pqv.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

const CHAIN_STEPS = [
  { code: "PRV-CR",  fam: "FAM-NP",    color: "text-rose-400 border-rose-500/40 bg-rose-500/5",          q: "Old HMAC-SHA-256 key — provisioned via PRV-CR at deployment time (anchor)", maps: "From FAM-NP" },
  { code: "KRT-CR",  fam: "PCM-CLXI",  color: "text-amber-400 border-amber-500/40 bg-amber-500/5",       q: "Atomic key rotation — old key revoked, ML-DSA-65 key provisioned, CNSA 2.0 algorithm verified", maps: "#266 · NSA CNSA 2.0 · NIST FIPS 204" },
  { code: "EPO-CR",  fam: "PCM-CLXII", color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/5", q: "Epoch transition — HMAC→ML-DSA-65 boundary committed, no gap and no overlap verified", maps: "#267 · NIST SP 800-57 §8 · NSA CNSA 2.0 §3" },
  { code: "ALG-CR",  fam: "PCM-CLXIII",color: "text-sky-400 border-sky-500/40 bg-sky-500/5",             q: "Fleet migration check — all sites' KRT-CR hash, sites still on legacy algorithm past deadline flagged", maps: "#268 · NSA CNSA 2.0 §4 · DoD CMMC L3 SC.3.177" },
  { code: "PQV-CR",  fam: "PCM-CLXIV", color: "text-violet-400 border-violet-500/40 bg-violet-500/5",    q: "PQC operational verification — challenge-response proves ML-DSA key is functional at each site", maps: "#269 · NIST FIPS 204 §9 · NSA CNSA 2.0 §5" },
];

const INNOVATIONS = [
  { code: "KRT-CR", pcm: "PCM-CLXI",   gp: "#266", color: "text-amber-400",   title: "Key Rotation Receipt",
    math: "krtTag = HMAC(key, siteId ∥ oldKeyId ∥ oldKeyLastPrvTag ∥ oldKeyRevokedAt ∥ newKeyId ∥ newKeyAlgorithm ∥ newKeyFingerprint ∥ newKeyProvisionedAt ∥ rotationPerformedBy ∥ issuedAt ∥ prevKrtTag)",
    ths: ["KRT.1 old key last receipt binding","KRT.2 new key algorithm binding (CNSA 2.0)","KRT.3 atomic rotation binding (no dual-key window)","KRT.4 new key fingerprint binding","KRT.5 chain integrity"],
    regs: ["NIST SP 800-133r2","NSA CNSA 2.0","NIST FIPS 204","CMMC SC.3.177"] },
  { code: "EPO-CR", pcm: "PCM-CLXII",  gp: "#267", color: "text-emerald-400", title: "Epoch Transition Receipt",
    math: "epoTag = HMAC(key, siteId ∥ oldEpochId ∥ oldAlgorithm ∥ oldEpochEnd ∥ newEpochId ∥ newAlgorithm ∥ newEpochStart ∥ krtReceiptTag ∥ issuedAt ∥ prevEpoTag)",
    ths: ["EPO.1 KRT chain binding","EPO.2 old epoch binding","EPO.3 no gap binding","EPO.4 no overlap binding","EPO.5 chain integrity"],
    regs: ["NIST SP 800-57 Part 1 §8","NSA CNSA 2.0 §3","NIST SP 800-133r2","CMMC SC.3.177"] },
  { code: "ALG-CR", pcm: "PCM-CLXIII", gp: "#268", color: "text-sky-400",     title: "Algorithm Migration Receipt",
    math: "algTag = HMAC(key, collectorId ∥ allSiteKrtHash ∥ migratedSiteCount ∥ legacySites ∥ targetAlgorithm ∥ migrationDeadline ∥ fleetWindowEnd ∥ issuedAt ∥ prevAlgTag)",
    ths: ["ALG.1 fleet KRT hash binding","ALG.2 migrated site count binding","ALG.3 legacy site flag (past deadline)","ALG.4 migration deadline binding","ALG.5 chain integrity"],
    regs: ["NSA CNSA 2.0 §4","NIST SP 800-208","DoD CMMC L3 SC.3.177","NRC 10 CFR 73.54"] },
  { code: "PQV-CR", pcm: "PCM-CLXIV",  gp: "#269", color: "text-violet-400",  title: "PQC Verification Receipt",
    math: "pqvTag = HMAC(key, siteId ∥ challengeNonce ∥ newKeyFingerprint ∥ algorithmUsed ∥ signatureHash ∥ verificationPassed ∥ krtReceiptTag ∥ issuedAt ∥ prevPqvTag)",
    ths: ["PQV.1 challenge binding (replay detection)","PQV.2 new key binding","PQV.3 algorithm binding","PQV.4 verification result binding","PQV.5 chain integrity"],
    regs: ["NIST FIPS 204 §9","NIST SP 800-208 §3.2","NSA CNSA 2.0 §5","CMMC SC.3.177"] },
];

export default function PqcMigrationEvidence() {
  const [openInv, setOpenInv] = useState<string | null>(null);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">FAM-PQ · GP-#266–#269 · GUARDIAN POSSE, LLC</span>
          <Link href="/supply-chain-evidence" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">← Supply Chain (FAM-SC)</Link>
        </div>
      </div>
      <div className="container mx-auto px-6 py-16 max-w-5xl">
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Lock className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FAM-PQ · GP-#266–#269 · Proposed</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            Post-Quantum Migration<br /><span className="text-primary">Evidence</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            NSA CNSA 2.0 mandates ML-DSA-65 by 2030 across national security systems. FAM-PQ provides the receipts that prove the Nucleus fleet migrated correctly — atomic key rotation, clean epoch transition, fleet-wide completion, and live PQC operational verification.
          </p>
        </div>
        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40">
            <p className="text-base leading-relaxed mb-3">The CNSA 2.0 migration is the largest cryptographic infrastructure transition since TLS 1.3. Four unique failure modes that have no existing receipt standard:</p>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              {[
                { label: "Dual-key window", desc: "Old HMAC key is still active when the new ML-DSA key is provisioned. KRT.3: gapSeconds < 0 means the new key was provisioned before the old key was revoked — both keys simultaneously valid." },
                { label: "Epoch gap", desc: "Old epoch ended but new epoch not yet started. For N hours, the Nucleus chain has no valid algorithm epoch. EPO.3: newEpochStart ≤ oldEpochEnd — any gap > 60s flags the transition." },
                { label: "Straggler sites", desc: "Fleet declared migrated. But Site 4 was missed by the provisioning runbook and is still running HMAC-SHA-256. ALG.3 permanently enumerates every site still on the legacy algorithm past the deadline." },
                { label: "Non-functional PQC key", desc: "Key rotation succeeded (KRT-CR passes) but the new ML-DSA key can't actually sign. PQV.4: challenge-response proves the key is operationally functional, not just provisioned in a keystore." },
              ].map(item => (
                <div key={item.label} className="border border-border/40 rounded p-3">
                  <div className="text-xs font-mono uppercase tracking-widest text-primary font-bold mb-1.5">{item.label}</div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 border-t border-border/40 pt-4">
              <p className="text-[10px] font-mono text-muted-foreground leading-relaxed"><span className="text-amber-400 font-bold">Regulatory deadline:</span> NSA CNSA 2.0 requires ML-DSA for software signing in national security systems by 2025 (already past). DoD CMMC L3 SC.3.177 mandates PQC cryptographic mechanisms. NRC 10 CFR 73.54 applies to all digital I&amp;C systems at nuclear power plants. NERC CIP-005-7 is expected to add PQC key management requirements in the next revision cycle.</p>
            </div>
          </div>
        </section>
        <div className="grid lg:grid-cols-2 gap-10 mb-14">
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">PQC migration chain (anchored to FAM-NP PRV-CR)</p>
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
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-PQ (4 receipts)</p>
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
                { label: "IEC 62443 SL Assessor",       href: "/kojie-tools/iec62443-sl-assessor",   receipt: "KRT-CR", desc: "SL requirement drives key rotation authorization policy — SL 3 requires dual-person integrity for KRT-CR issuance" },
                { label: "PQC Inventory",               href: "/kojie-tools/pqc-inventory",          receipt: "KRT-CR", desc: "Algorithm inventory across OT stack — identifies which Nucleus sites are using HMAC-SHA-256 and need KRT-CR" },
                { label: "Industrial Ethernet",         href: "/kojie-tools/industrial-ethernet",    receipt: "ALG-CR", desc: "Fleet topology drives ALG-CR site coverage — sites unreachable to collector during migration window are expected-absent" },
                { label: "MTBF / MTTR / Availability",  href: "/kojie-tools/mtbf-calculator",        receipt: "EPO-CR", desc: "Maintenance window duration caps the epoch transition gap — EPO.3 tolerance is derived from site MTTR baseline" },
                { label: "RTOS SDK Validator",          href: "/kojie-tools/rtos-sdk-validator",     receipt: "PQV-CR", desc: "RTOS platform compatibility — ML-DSA-65 library support matrix determines which platforms can run PQV-CR natively" },
                { label: "SCADA Tag Bandwidth",         href: "/kojie-tools/scada-tag-bandwidth",    receipt: "PQV-CR", desc: "ML-DSA-65 signature sizes (~2.6 KB) vs. SCADA link bandwidth — PQV-CR challenge-response timing per scan cycle" },
              ].map(t => (
                <a key={t.href} href={t.href} className="group border border-border/40 rounded-lg p-4 hover:border-violet-500/30 hover:bg-violet-500/5 transition-all block">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-foreground group-hover:text-violet-400 transition-colors">{t.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] font-mono border border-violet-500/40 text-violet-400 rounded px-1.5 py-0.5">{t.receipt}</span>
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
          <Link href="/supply-chain-evidence" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">← Supply Chain (FAM-SC)</Link>
          <Link href="/recovery-verification" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Recovery Verification (FAM-RV)</Link>
          <Link href="/neurpac-operational" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">NeurPac × Nucleus Operational (FAM-OP)</Link>
          <Link href="/neurpac-testbed" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PCM Testbed →</Link>
        </section>
      </div>
    </div>
  );
}
