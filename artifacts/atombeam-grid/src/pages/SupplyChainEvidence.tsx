/**
 * /supply-chain-evidence — FAM-SC: Software Supply Chain Evidence
 * Guardian Posse, LLC · GP-#262–#265
 */
import { useState } from "react";
import { Link } from "wouter";
import { GitBranch, CheckCircle2, XCircle, ChevronDown, ChevronRight, AlertTriangle, ExternalLink } from "lucide-react";
import { issueSbmReceipt, issueBldReceipt, issueSigReceipt, issueDelReceipt, type SbmReceipt, type BldReceipt, type SigReceipt, type DelReceipt } from "@/lib/pcmSupplyChain";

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

type ScScenario = "clean_chain" | "dep_swap" | "off_pipeline" | "registry_tamper";
const SC_SCENARIOS: Record<ScScenario, { label: string; color: string; desc: string }> = {
  clean_chain:     { label: "Clean supply chain",          color: "border-primary/40 text-primary",       desc: "All 4 receipts pass — clean SBOM, authorized pipeline, quorum signed, artifact delivered intact" },
  dep_swap:        { label: "Malicious dependency (XZ)",   color: "border-red-500/40 text-red-400",       desc: "SBM.4 fails — one dependency hash in the SBOM diverges from the known-clean manifest (dep substitution)" },
  off_pipeline:    { label: "Off-pipeline build",          color: "border-orange-500/40 text-orange-400", desc: "BLD.1 fails — build executed outside the authorized CI/CD pipeline (developer laptop, shadow build server)" },
  registry_tamper: { label: "Artifact registry tamper",    color: "border-violet-500/40 text-violet-400", desc: "DEL.2 fails — artifact hash at delivery endpoint ≠ signed artifact hash (registry compromised post-signing)" },
};

interface ScResult { sbm: SbmReceipt; bld: BldReceipt; sig: SigReceipt; del: DelReceipt; totalMs: number; }

function LiveDemo() {
  const [result, setResult] = useState<ScResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<ScScenario>("clean_chain");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-sc-demo-key-2026";
    const isDepSwap      = scenario === "dep_swap";
    const isOffPipeline  = scenario === "off_pipeline";
    const isRegistryTamp = scenario === "registry_tamper";

    const depManifest = isDepSwap
      ? "DEP:zlib@1.2.13:sha256:clean|DEP:xz-utils@5.6.1:sha256:MALICIOUS-BACKDOOR-INJECTED|DEP:openssl@3.0.11:sha256:clean"
      : "DEP:zlib@1.2.13:sha256:a1b2c3|DEP:xz-utils@5.4.2:sha256:d4e5f6|DEP:openssl@3.0.11:sha256:g7h8i9";

    const sbm = await issueSbmReceipt(key, {
      packageName: "neurpac-codec", packageVersion: "1.4.2",
      dependencyManifest: depManifest,
      licenseList: "zlib:MIT|xz-utils:Public-Domain|openssl:Apache-2.0",
      vulnScanResults: isDepSwap ? "CVE-2024-3094:CRITICAL|xz-utils@5.6.1:backdoor-detected" : "SCAN-CLEAN|no-critical-CVEs|db:NVD-2026-07-14",
      cveDbVersion: "NVD-2026-07-14", criticalVulnCount: isDepSwap ? 1 : 0,
      prevSbmTag: "build-pipeline-trigger-2026-07-14",
    });

    const bld = await issueBldReceipt(key, {
      pipelineId: isOffPipeline ? "DEVELOPER-LAPTOP-LOCAL-BUILD" : "GITHUB-ACTIONS-NEURPAC-RELEASE-v2",
      runId: "RUN-2026-07-14-14:32:07-a1b2c3",
      sbmReceiptTag: sbm.sbmTag,
      buildEnvironmentDescription: "UBUNTU-22.04|GCC-12.3|MAKE-4.3|CMAKE-3.27.4|NEURPAC-SDK-BUILD-ENV-v2.1.0",
      buildLog: "BUILD-LOG|neurpac-codec|v1.4.2|steps:configure,compile,test,package|exit:0|duration:4m32s",
      outputArtifactContent: "NEURPAC-BINARY|v1.4.2|aarch64-linux-gnu|sha256:output-artifact-clean",
      reproducible: true,
      authorizedPipelineId: "GITHUB-ACTIONS-NEURPAC-RELEASE-v2",
      prevBldTag: sbm.sbmTag,
    });

    const artifactHash = bld.outputArtifactHash;
    const sig = await issueSigReceipt(key, {
      artifactHash,
      bldReceiptTag: bld.bldTag,
      requiredSigners: ["signer-atombeam-release@atombeam.com","signer-gp-audit@guardianposse.com"],
      actualSigners: ["signer-atombeam-release@atombeam.com","signer-gp-audit@guardianposse.com"],
      prevSigTag: bld.bldTag,
    });

    const del = await issueDelReceipt(key, {
      sigReceiptTag: sig.sigTag,
      signedArtifactHash: artifactHash,
      registryUri: "https://artifacts.atombeam.com/neurpac",
      registryHops: ["artifacts.atombeam.com","cdn-edge-us-east.atombeam.com","delivery.atombeam.com"],
      deliveryEndpoint: "PUMP-STATION-03-DELIVERY-ENDPOINT",
      deliveredArtifactContent: isRegistryTamp
        ? "NEURPAC-BINARY|v1.4.2|aarch64-linux-gnu|sha256:TAMPERED-BY-REGISTRY"
        : "NEURPAC-BINARY|v1.4.2|aarch64-linux-gnu|sha256:output-artifact-clean",
      prevDelTag: sig.sigTag,
    });

    setResult({ sbm, bld, sig, del, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const allThms = result ? [...result.sbm.theorems, ...result.bld.theorems, ...result.sig.theorems, ...result.del.theorems] : [];
  const failCount = allThms.filter(t => t.verdict === "FAIL").length;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(SC_SCENARIOS) as [ScScenario, typeof SC_SCENARIOS[ScScenario]][]).map(([k, s]) => (
            <button key={k} onClick={() => { setScenario(k); setResult(null); }}
              className={`border rounded px-3 py-2 text-left transition-all ${scenario === k ? s.color + " bg-primary/5" : "border-border/40 text-muted-foreground hover:border-border"}`}>
              <div className="text-[9px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
              <div className="text-[9px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
            </button>
          ))}
        </div>
      </div>
      <button onClick={run} disabled={running} className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-sm px-6 py-3 rounded hover:bg-primary/10 transition-colors disabled:opacity-50">
        {running ? "Running supply chain receipt chain…" : "▶ Run FAM-SC Supply Chain"}
      </button>
      {result && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 4 receipts</span>
            {failCount > 0 ? <span className="text-red-400">⚠ {failCount} THEOREM{failCount > 1 ? "S" : ""} FAILED</span> : <span className="text-primary">ALL THEOREMS PASS</span>}
          </div>
          <ReceiptCard label="SBM-CR · SBOM" tag={result.sbm.sbmTag} flagged={result.sbm.criticalVulnCount > 0}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Package: <span className="text-foreground">{result.sbm.packageName}@{result.sbm.packageVersion}</span></div>
              <div>Dep manifest: <span className="text-primary">{result.sbm.dependencyManifestHash}</span></div>
              <div>CVE db: <span className="text-foreground">{result.sbm.cveDbVersion}</span></div>
              <div>Critical vulns: <span className={result.sbm.criticalVulnCount === 0 ? "text-primary" : "text-red-400 font-bold"}>{result.sbm.criticalVulnCount}</span></div>
            </div>
            {result.sbm.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="BLD-CR · Build Provenance" tag={result.bld.bldTag} flagged={!result.bld.isAuthorizedPipeline}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Pipeline: <span className={result.bld.isAuthorizedPipeline ? "text-primary" : "text-red-400 font-bold"}>{result.bld.pipelineId}</span></div>
              <div>Run: <span className="text-foreground">{result.bld.runId}</span></div>
              <div>Build env: <span className="text-primary">{result.bld.buildEnvHash}</span></div>
              <div>Artifact: <span className="text-primary">{result.bld.outputArtifactHash}</span></div>
              <div>Reproducible: <span className={result.bld.reproducible ? "text-primary" : "text-amber-400"}>{result.bld.reproducible ? "YES" : "NO"}</span></div>
            </div>
            {result.bld.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="SIG-CR · Multi-Party Signing" tag={result.sig.sigTag} flagged={!result.sig.quorumMet || result.sig.unauthorizedSignersPresent}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Artifact: <span className="text-primary">{result.sig.artifactHash}</span></div>
              <div>Quorum: <span className={result.sig.quorumMet ? "text-primary" : "text-red-400 font-bold"}>{result.sig.actualSignerCount}/{result.sig.requiredSignerCount} required signers</span></div>
              {result.sig.unauthorizedSigners.length > 0 && <div className="text-red-400">⚠ Unauthorized: {result.sig.unauthorizedSigners.join(", ")}</div>}
            </div>
            {result.sig.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="DEL-CR · Delivery Chain" tag={result.del.delTag} flagged={!result.del.integrityPreserved}>
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Registry: <span className="text-foreground">{result.del.registryUri}</span></div>
              <div>Hop chain: <span className="text-primary">{result.del.registryHopHashes}</span></div>
              <div>Signed hash: <span className="text-primary">{result.del.signedArtifactHash}</span></div>
              <div>Delivered hash: <span className={result.del.integrityPreserved ? "text-primary" : "text-red-400 font-bold"}>{result.del.deliveredArtifactHash}</span></div>
              {!result.del.integrityPreserved && <div className="text-red-400 font-bold">⚠ REGISTRY TAMPER DETECTED</div>}
            </div>
            {result.del.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

const CHAIN_STEPS = [
  { code: "SBM-CR", fam: "PCM-CLVII", color: "text-amber-400 border-amber-500/40 bg-amber-500/5",       q: "SBOM sealed at build time — all dep hashes, license list, CVE scan result committed", maps: "#262 · EO 14028 §4(e) · NIST SP 800-161r1" },
  { code: "BLD-CR", fam: "PCM-CLVIII",color: "text-emerald-400 border-emerald-500/40 bg-emerald-500/5", q: "Build provenance sealed — pipeline ID, build environment hash, output artifact hash", maps: "#263 · SLSA L2+ · NIST SP 800-204D §4.2" },
  { code: "SIG-CR", fam: "PCM-CLIX",  color: "text-rose-400 border-rose-500/40 bg-rose-500/5",          q: "Multi-party signing sealed — required signers, quorum met, no unauthorized signers, artifact re-committed", maps: "#264 · EO 14028 §4(e)(vi) · NIST SP 800-204D §4.3" },
  { code: "DEL-CR", fam: "PCM-CLX",   color: "text-violet-400 border-violet-500/40 bg-violet-500/5",    q: "Delivery chain sealed — registry hop hashes, delivered artifact hash vs. signed hash", maps: "#265 · SLSA L3 · NIST SP 800-161r1 §3.5.1" },
  { code: "INS-CR", fam: "FAM-NP",    color: "text-sky-400 border-sky-500/40 bg-sky-500/5",             q: "Site installation sealed against FAM-SC DEL-CR delivery hash (FAM-SC → FAM-NP bridge)", maps: "From FAM-NP" },
];

const INNOVATIONS = [
  { code: "SBM-CR", pcm: "PCM-CLVII",  gp: "#262", color: "text-amber-400",   title: "SBOM Receipt",
    math: "sbmTag = HMAC(key, packageName ∥ packageVersion ∥ dependencyManifestHash ∥ licenseListHash ∥ vulnScanResultHash ∥ cveDbVersion ∥ criticalVulnCount ∥ issuedAt ∥ prevSbmTag)",
    ths: ["SBM.1 package version binding","SBM.2 dependency manifest binding","SBM.3 license list binding","SBM.4 vulnerability scan binding","SBM.5 chain integrity"],
    regs: ["NERC CIP-010-3 R1.6","EO 14028 §4(e)","NIST SP 800-161r1 §3.4.1","CMMC CM.2.062"] },
  { code: "BLD-CR", pcm: "PCM-CLVIII", gp: "#263", color: "text-emerald-400", title: "Build Provenance Receipt",
    math: "bldTag = HMAC(key, pipelineId ∥ runId ∥ sbmReceiptTag ∥ buildEnvHash ∥ buildLogHash ∥ outputArtifactHash ∥ reproducible ∥ issuedAt ∥ prevBldTag)",
    ths: ["BLD.1 pipeline ID binding","BLD.2 run ID binding","BLD.3 build environment binding","BLD.4 output artifact binding","BLD.5 reproducible build flag","BLD.6 chain integrity"],
    regs: ["SLSA Level 2+","NIST SP 800-204D §4.2","EO 14028 §4(e)(x)","CMMC CM.3.068"] },
  { code: "SIG-CR", pcm: "PCM-CLIX",   gp: "#264", color: "text-rose-400",    title: "Multi-Party Signing Receipt",
    math: "sigTag = HMAC(key, artifactHash ∥ bldReceiptTag ∥ requiredSignerCount ∥ actualSignerHashes ∥ quorumMet ∥ unauthorizedSignersPresent ∥ issuedAt ∥ prevSigTag)",
    ths: ["SIG.1 artifact re-commitment (bait-and-switch)","SIG.2 BLD chain binding","SIG.3 quorum binding","SIG.4 unauthorized signer binding","SIG.5 chain integrity"],
    regs: ["NERC CIP-010-3 R1.6","NIST SP 800-204D §4.3","EO 14028 §4(e)(vi)","CMMC CM.2.062"] },
  { code: "DEL-CR", pcm: "PCM-CLX",    gp: "#265", color: "text-violet-400",  title: "Delivery Chain Receipt",
    math: "delTag = HMAC(key, artifactHash ∥ sigReceiptTag ∥ registryUri ∥ registryHopHashes ∥ deliveryEndpointHash ∥ deliveredArtifactHash ∥ integrityPreserved ∥ issuedAt ∥ prevDelTag)",
    ths: ["DEL.1 SIG chain binding","DEL.2 delivery artifact binding","DEL.3 registry hop binding","DEL.4 delivery endpoint binding","DEL.5 chain integrity"],
    regs: ["NERC CIP-010-3 R1.6","NIST SP 800-161r1 §3.5.1","SLSA L3","CMMC CM.2.062"] },
];

export default function SupplyChainEvidence() {
  const [openInv, setOpenInv] = useState<string | null>(null);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">FAM-SC · GP-#262–#265 · GUARDIAN POSSE, LLC</span>
          <Link href="/autonomous-update" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">← Autonomous Update (FAM-AU)</Link>
        </div>
      </div>
      <div className="container mx-auto px-6 py-16 max-w-5xl">
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <GitBranch className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FAM-SC · GP-#262–#265 · Proposed</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            Software Supply Chain<br /><span className="text-primary">Evidence</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            FAM-NP's INS-CR proves the binary arrived intact at the site. FAM-SC proves it was clean before it arrived — sealing the complete provenance chain from SBOM through build pipeline through multi-party signing through delivery.
          </p>
        </div>
        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40">
            <p className="text-base leading-relaxed mb-1">The SolarWinds attack, the XZ utils backdoor, and codecov.io — all exploited layers upstream of the install receipt. FAM-SC seals each layer:</p>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              {[
                { label: "XZ-style dep swap", desc: "A malicious dependency is substituted before the build. SBM.2 seals every dependency hash — the substituted package changes one entry in the manifest hash, making the SBOM verifiably different." },
                { label: "Shadow build server", desc: "Binary built on a developer's laptop or an unauthorized server. BLD.1 seals the pipeline ID — any build that doesn't match the authorized CI/CD pipeline diverges the tag." },
                { label: "Signing quorum bypass", desc: "A build shipped with only one of two required signatures. SIG.3 seals the quorum: partial signing is detectable. An additional unauthorized signer added to the ceremony diverges SIG.4." },
                { label: "Registry MITM", desc: "The artifact registry is compromised between signing and delivery. DEL.2 re-commits the signed artifact hash at the delivery endpoint — a different byte at the endpoint is immediately visible." },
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
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Supply chain receipt chain (upstream of FAM-NP INS-CR)</p>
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
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-SC (4 receipts)</p>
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
        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <Link href="/autonomous-update" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">← Autonomous Update (FAM-AU)</Link>
          <Link href="/pqc-migration-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PQC Migration (FAM-PQ) →</Link>
          <Link href="/neurpac-deployment" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">NeurPac Deployment (FAM-NP) →</Link>
        </section>
      </div>
    </div>
  );
}
