/**
 * /neurpac-deployment — FAM-NP: NeurPac + VeriGate Deployment Evidence
 * Guardian Posse, LLC · GP-#242–#249
 */

import { useState } from "react";
import { Link } from "wouter";
import {
  PackageCheck, CheckCircle2, XCircle, ChevronDown, ChevronRight,
  AlertTriangle, Lock, Key, Activity, ClipboardList,
  Shield, Layers, ScanLine, BarChart3, ExternalLink,
} from "lucide-react";
import {
  issueInsReceipt, issuePrvReceipt, issueHltReceipt, issueDplReceipt,
  issueMtlReceipt, issueBdlReceipt, issueVfyReceipt, issueAggReceipt,
  type InsReceipt, type PrvReceipt, type HltReceipt, type DplReceipt,
  type MtlReceipt, type BdlReceipt, type VfyReceipt, type AggReceipt,
} from "@/lib/pcmNeurPacDeployment";

function ThBadge({ id, verdict, note }: { id: string; verdict: "PASS" | "FAIL"; note: string }) {
  return (
    <div className={`flex items-start gap-2 py-1 px-2 rounded text-[10px] font-mono ${verdict === "PASS" ? "bg-primary/10 text-primary" : "bg-red-500/10 text-red-400"}`}>
      {verdict === "PASS" ? <CheckCircle2 className="w-3 h-3 mt-0.5 shrink-0" /> : <XCircle className="w-3 h-3 mt-0.5 shrink-0" />}
      <span><span className="font-bold">{id}</span> — {note}</span>
    </div>
  );
}

function ReceiptCard({ label, tag, flagged, phase, children }: { label: string; tag: string; flagged?: boolean; phase: "deploy" | "telemetry"; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const phaseColor = phase === "deploy" ? "text-violet-400" : "text-cyan-400";
  return (
    <div className={`border rounded ${flagged ? "border-red-500/40 bg-red-500/5" : "border-border bg-background/60"}`}>
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-primary/5 transition-colors">
        <div className="flex items-center gap-2">
          {flagged ? <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" /> : <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${phaseColor}`} />}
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

function PhaseFlow({ phase, steps }: { phase: string; steps: { code: string; pcm: string; color: string; q: string; maps: string }[] }) {
  return (
    <div>
      <p className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-2">{phase}</p>
      <div className="space-y-0">
        {steps.map((s, i) => (
          <div key={s.code} className="flex gap-3 items-stretch">
            <div className="flex flex-col items-center w-5 shrink-0">
              <div className={`w-2.5 h-2.5 rounded-full mt-3 shrink-0 ${s.color.split(" ")[0].replace("text-", "bg-")}`} />
              {i < steps.length - 1 && <div className="w-px flex-1 bg-border/40 mt-1" />}
            </div>
            <div className={`flex-1 border rounded p-2.5 mb-1.5 ${s.color}`}>
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-[9px] font-mono uppercase tracking-widest font-bold">{s.code}</span>
                <span className="text-[8px] font-mono opacity-70">{s.pcm}</span>
              </div>
              <p className="text-[10px] font-medium leading-snug mb-0.5">{s.q}</p>
              <p className="text-[9px] font-mono opacity-60 leading-snug">{s.maps}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const DEPLOY_STEPS = [
  { code: "SIT-CR",  pcm: "FAM-DA",       color: "text-primary border-primary/40 bg-primary/5",          q: "Site identity anchor — topology + chain heads (from FAM-DA)", maps: "Distributed Architecture" },
  { code: "INS-CR",  pcm: "PCM-CXXXVII",  color: "text-violet-400 border-violet-500/40 bg-violet-500/5", q: "Binary install sealed — canonical hash vs. installed hash, signing key", maps: "#242 · NERC CIP-010-3 R1.6 · NIST SP 800-147B" },
  { code: "PRV-CR",  pcm: "PCM-CXXXVIII", color: "text-fuchsia-400 border-fuchsia-500/40 bg-fuchsia-500/5",q:"Key provisioning sealed — KDF(master,siteId), VeriGate signing key", maps: "#243 · NERC CIP-006-6 R1.8 · NIST SP 800-133r2" },
  { code: "HLT-CR",  pcm: "PCM-CXXXIX",   color: "text-pink-400 border-pink-500/40 bg-pink-500/5",       q: "Runtime health attested — version, encode ticks, chain head, codec stats", maps: "#244 · NERC CIP-007-6 R6.1 · NIST SP 800-155" },
  { code: "DPL-CR",  pcm: "PCM-CXL",      color: "text-rose-400 border-rose-500/40 bg-rose-500/5",       q: "Deployment audit sealed — engineer IAM-CR + INS + PRV + HLT all bound", maps: "#245 · NERC CIP-010-3 R2 · NIST SP 800-82 CM-3" },
];

const TELEMETRY_STEPS = [
  { code: "MTL-CR",  pcm: "PCM-CXLI",   color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/5",         q: "mTLS channel sealed — cert fingerprints both sides, cipher suite, session ID", maps: "#246 · NERC CIP-005-6 R2.1 · NIST SP 800-52r2" },
  { code: "BDL-CR",  pcm: "PCM-CXLII",  color: "text-sky-400 border-sky-500/40 bg-sky-500/5",            q: "PCM bundle delivery — bundle hash, sequence number, SIT-CR site anchor", maps: "#247 · NERC CIP-007-6 R5 · ISA 62443-3-3 SR 3.1" },
  { code: "VFY-CR",  pcm: "PCM-CXLIII", color: "text-teal-400 border-teal-500/40 bg-teal-500/5",         q: "VeriGate verification — bundle digest, pHash delta, CRTA chain tag, verdict", maps: "#248 · VeriGate #01/#02/#28 · NIST SP 800-82 SI-7" },
  { code: "AGG-CR",  pcm: "PCM-CXLIV",  color: "text-green-400 border-green-500/40 bg-green-500/5",      q: "Cross-site aggregation — all-site coverage hash, missing-site flag, window", maps: "#249 · NERC CIP-007-6 R4 · NIST SP 800-82 AU-3" },
];

type NpScenario = "clean" | "binary_tamper" | "channel_mitm" | "missing_site";
const NP_SCENARIOS: Record<NpScenario, { label: string; color: string; desc: string }> = {
  clean:         { label: "Clean 4-site deployment",   color: "border-primary/40 text-primary",         desc: "All 8 receipts pass — Nucleus/VeriGate installed, keyed, attested, channel up, telemetry verified" },
  binary_tamper: { label: "Tampered binary at Site 3",  color: "border-red-500/40 text-red-400",         desc: "Threat actor swapped Nucleus binary before install — INS.2 binary mismatch detected" },
  channel_mitm:  { label: "MITM on telemetry channel",  color: "border-orange-500/40 text-orange-400",   desc: "Rogue WAN node intercepts mTLS session — MTL.1 server cert fingerprint diverges" },
  missing_site:  { label: "Site 4 offline / silenced",  color: "border-violet-500/40 text-violet-400",   desc: "Site 4 telemetry absent from collector — AGG.3 missing-site permanently flagged" },
};

interface NpResult {
  ins: InsReceipt; prv: PrvReceipt; hlt: HltReceipt; dpl: DplReceipt;
  mtl: MtlReceipt; bdl: BdlReceipt; vfy: VfyReceipt; agg: AggReceipt;
  totalMs: number;
}

function LiveDemo() {
  const [result, setResult] = useState<NpResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<NpScenario>("clean");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-np-demo-key-2026";

    const isTamper = scenario === "binary_tamper";
    const isMitm   = scenario === "channel_mitm";
    const isMissing = scenario === "missing_site";

    const CANONICAL = "sha256:neurpac-v1.4.2-build-20260707-canonical-release-ab3f9c";
    const INSTALLED = isTamper
      ? "sha256:neurpac-v1.4.2-MODIFIED-adversary-injected-keylogger-0xd3ad"
      : CANONICAL;

    const ins = await issueInsReceipt(key, {
      siteId: "PUMP-STATION-03",
      packageName: "neurpac-verigate-agent",
      packageVersion: "1.4.2",
      canonicalBuildHash: CANONICAL,
      installedBinaryHash: INSTALLED,
      signingKeyFingerprint: "SHA256:GP-SIGNING-KEY-2026-04-01-PROD",
      sitCrAnchor: "sit-cr-ps03-2026-07-01-a3f9",
      deployedByIamTag: "iam-cr-jsmith-2026-07-14-b2e1",
      prevInsTag: "0000000000000000",
    });

    const prv = await issuePrvReceipt(key, {
      siteId: "PUMP-STATION-03",
      keyId: "NP-SITE-KEY-PS03-2026",
      kdfPath: "KDF(NEURPAC-MASTER-2026,PUMP-STATION-03)",
      keyMaterialHash: "sha256:kdf-output-ps03-site-specific-truncated",
      verigateKeyFingerprint: "SHA256:VERIGATE-SIGNING-KEY-PS03-2026-07",
      insReceiptTag: ins.insTag,
      prevPrvTag: ins.insTag,
    });

    const hlt = await issueHltReceipt(key, {
      siteId: "PUMP-STATION-03",
      instanceId: "NP-AGENT-PS03-PID-14423",
      binaryVersion: "neurpac-v1.4.2",
      uptimeSeconds: 86743,
      lastEncodeTick: "2026-07-14T14:29:47Z",
      chainHead: prv.prvTag,
      encodeCount: 156847,
      decodeCount: 312,
      avgCompressionRatio: 0.9187,
      prvReceiptTag: prv.prvTag,
      prevHltTag: prv.prvTag,
    });

    const dpl = await issueDplReceipt(key, {
      siteId: "PUMP-STATION-03",
      deploymentId: "DPL-PS03-2026-07-14-R1",
      engineerIamTag: "iam-cr-jsmith-2026-07-14-b2e1",
      insReceiptTag: ins.insTag,
      prvReceiptTag: prv.prvTag,
      hltReceiptTag: hlt.hltTag,
      deploymentConfig: "neurpac-v1.4.2 · PCM-chain=ENABLED · VERIGATE-ENDPOINT=collector.gp.internal:8443 · LOG-LEVEL=INFO · HMAC-ALG=SHA-256 · BUNDLE-INTERVAL=30s · MAX-LATENCY-MS=75",
      prevDplTag: hlt.hltTag,
    });

    const SERVER_CERT = isMitm
      ? "SHA256:ROGUE-MITM-CERT-adversary-self-signed-collector-impersonation"
      : "SHA256:COLLECTOR-CERT-2026-04-01-PROD-gp-telemetry-collector";

    const mtl = await issueMtlReceipt(key, {
      sessionId: "MTL-PS03-TO-COLLECTOR-2026-07-14-S0041",
      siteId: "PUMP-STATION-03",
      clientCertFingerprint: "SHA256:NP-AGENT-CLIENT-CERT-PS03-2026",
      serverCertFingerprint: SERVER_CERT,
      cipherSuite: "TLS_AES_256_GCM_SHA384",
      protocolVersion: "TLS-1.3",
      dplReceiptTag: dpl.dplTag,
      prevMtlTag: dpl.dplTag,
    });

    const bdl = await issueBdlReceipt(key, {
      bundleId: "BDL-PS03-2026-07-14-14H-SEQ0847",
      siteId: "PUMP-STATION-03",
      sitCrAnchor: "sit-cr-ps03-2026-07-01-a3f9",
      bundlePayload: "PCM-BUNDLE|PS03|14:00→14:30 UTC|PT-115:124.7psi,FT-201:847m³/h,TT-308:42.3°C|ENCODED:NEURPAC-v1.4.2|CR:0.9187|CRTA-HEAD:" + mtl.mtlTag,
      sequenceNumber: 847,
      bundleWindowStart: "2026-07-14T14:00:00Z",
      bundleWindowEnd: "2026-07-14T14:30:00Z",
      mtlReceiptTag: mtl.mtlTag,
      prevBdlTag: mtl.mtlTag,
    });

    const vfy = await issueVfyReceipt(key, {
      bundleId: bdl.bundleId,
      bdlReceiptTag: bdl.bdlTag,
      bundlePayload: "PCM-BUNDLE|PS03|14:00→14:30 UTC|PT-115:124.7psi,FT-201:847m³/h,TT-308:42.3°C|ENCODED:NEURPAC-v1.4.2|CR:0.9187|CRTA-HEAD:" + mtl.mtlTag,
      pHashDelta: 14,
      veriGateVerdict: isTamper ? "SIGNATURE-INVALID" : "AUTHENTIC",
      prevVfyTag: bdl.bdlTag,
    });

    const sites = ["PUMP-STATION-01","PUMP-STATION-02","PUMP-STATION-03","PUMP-STATION-04"];
    const agg = await issueAggReceipt(key, {
      collectorId: "CENTRAL-TELEMETRY-COLLECTOR",
      siteCoverage: sites.map((s, i) => ({
        siteId: s,
        vfyReceiptTag: i === 2 ? vfy.vfyTag : `vfy-${s}-2026-07-14-14H-clean`,
        bundleCount: i === 3 && isMissing ? 0 : 28,
        present: !(i === 3 && isMissing),
      })),
      aggregationWindowStart: "2026-07-14T14:00:00Z",
      aggregationWindowEnd: "2026-07-14T14:30:00Z",
      prevAggTag: vfy.vfyTag,
    });

    setResult({ ins, prv, hlt, dpl, mtl, bdl, vfy, agg, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const allThms = result ? [
    ...result.ins.theorems, ...result.prv.theorems, ...result.hlt.theorems,
    ...result.dpl.theorems, ...result.mtl.theorems, ...result.bdl.theorems,
    ...result.vfy.theorems, ...result.agg.theorems,
  ] : [];
  const failCount = allThms.filter(t => t.verdict === "FAIL").length;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(NP_SCENARIOS) as [NpScenario, typeof NP_SCENARIOS[NpScenario]][]).map(([k, s]) => (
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
        {running ? "Running 8-receipt deployment chain…" : "▶ Run Nucleus Deployment Chain"}
      </button>

      {result && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 8 receipts · 2 phases</span>
            {failCount > 0 ? <span className="text-red-400">⚠ {failCount} THEOREM{failCount > 1 ? "S" : ""} FAILED</span> : <span className="text-primary">ALL THEOREMS PASS</span>}
          </div>

          <p className="text-[9px] font-mono uppercase tracking-[0.2em] text-violet-400">Phase 1 — Secure Deployment</p>
          <ReceiptCard label="INS-CR · Binary Install" tag={result.ins.insTag} flagged={!result.ins.binaryIntegrityMatch} phase="deploy">
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Site: <span className="text-foreground">{result.ins.siteId}</span></div>
              <div>Package: <span className="text-foreground">{result.ins.packageName} v{result.ins.packageVersion}</span></div>
              <div>Canonical: <span className="text-primary">{result.ins.canonicalBuildHash.slice(0,40)}</span></div>
              <div>Installed: <span className={result.ins.binaryIntegrityMatch ? "text-primary" : "text-red-400 font-bold"}>{result.ins.installedBinaryHash.slice(0,40)}</span></div>
            </div>
            {result.ins.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="PRV-CR · Key Provisioning" tag={result.prv.prvTag} phase="deploy">
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Key ID: <span className="text-foreground">{result.prv.keyId}</span></div>
              <div>KDF path: <span className="text-primary">{result.prv.kdfPath}</span></div>
              <div>VeriGate key: <span className="text-foreground">{result.prv.verigateKeyFingerprint}</span></div>
            </div>
            {result.prv.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="HLT-CR · Runtime Health" tag={result.hlt.hltTag} phase="deploy">
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Instance: <span className="text-foreground">{result.hlt.instanceId}</span></div>
              <div>Version: <span className="text-primary">{result.hlt.binaryVersion}</span></div>
              <div>Uptime: <span className="text-foreground">{Math.floor(result.hlt.uptimeSeconds/3600)}h {Math.floor((result.hlt.uptimeSeconds%3600)/60)}m</span></div>
              <div>Encodes: <span className="text-foreground">{result.hlt.encodeCount.toLocaleString()}</span> · Avg CR: <span className="text-primary">{(result.hlt.avgCompressionRatio * 100).toFixed(1)}%</span></div>
            </div>
            {result.hlt.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="DPL-CR · Deployment Audit" tag={result.dpl.dplTag} phase="deploy">
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Deployment: <span className="text-foreground">{result.dpl.deploymentId}</span></div>
              <div>Engineer IAM: <span className="text-foreground">{result.dpl.engineerIamTag.slice(0,32)}</span></div>
              <div>Config hash: <span className="text-primary">{result.dpl.deploymentConfigHash}</span></div>
            </div>
            {result.dpl.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <p className="text-[9px] font-mono uppercase tracking-[0.2em] text-cyan-400 pt-1">Phase 2 — Telemetry Channel</p>

          <ReceiptCard label="MTL-CR · mTLS Channel" tag={result.mtl.mtlTag} flagged={result.mtl.theorems.some(t => t.verdict === "FAIL")} phase="telemetry">
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Session: <span className="text-foreground">{result.mtl.sessionId.slice(0,36)}</span></div>
              <div>Server cert: <span className={result.mtl.serverCertFingerprint.includes("ROGUE") ? "text-red-400 font-bold" : "text-primary"}>{result.mtl.serverCertFingerprint.slice(0,44)}</span></div>
              <div>Cipher: <span className="text-foreground">{result.mtl.cipherSuite}</span></div>
              <div>Protocol: <span className={result.mtl.protocolVersion.startsWith("TLS-1.3") ? "text-primary" : "text-orange-400"}>{result.mtl.protocolVersion}</span></div>
            </div>
            {result.mtl.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="BDL-CR · Bundle Delivery" tag={result.bdl.bdlTag} phase="telemetry">
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Bundle: <span className="text-foreground">{result.bdl.bundleId.slice(0,36)}</span></div>
              <div>Seq: <span className="text-primary">{result.bdl.sequenceNumber}</span></div>
              <div>Hash: <span className="text-foreground">{result.bdl.bundleHash}</span></div>
            </div>
            {result.bdl.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="VFY-CR · VeriGate Verdict" tag={result.vfy.vfyTag} flagged={result.vfy.veriGateVerdict !== "AUTHENTIC"} phase="telemetry">
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Verdict: <span className={result.vfy.veriGateVerdict === "AUTHENTIC" ? "text-primary font-bold" : "text-red-400 font-bold"}>{result.vfy.veriGateVerdict}</span></div>
              <div>Digest: <span className="text-foreground">{result.vfy.bundleDigest}</span></div>
              <div>pHash Δ: <span className={result.vfy.pHashDelta <= 25 ? "text-primary" : "text-orange-400"}>{result.vfy.pHashDelta}</span></div>
              <div>CRTA tag: <span className="text-primary">{result.vfy.crtaChainTag}</span></div>
            </div>
            {result.vfy.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="AGG-CR · Cross-Site Aggregation" tag={result.agg.aggTag} flagged={!result.agg.coverageComplete} phase="telemetry">
            <div className="text-[9px] font-mono text-muted-foreground space-y-0.5 mb-1.5">
              <div>Collector: <span className="text-foreground">{result.agg.collectorId}</span></div>
              <div>Sites: <span className="text-foreground">{result.agg.presentSiteCount}/{result.agg.totalExpectedSites}</span></div>
              {result.agg.missingSites.length > 0 && <div>⚠ Missing: <span className="text-red-400 font-bold">{result.agg.missingSites.join(", ")}</span></div>}
              <div>Coverage hash: <span className="text-primary">{result.agg.allSiteVfyHash}</span></div>
            </div>
            {result.agg.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

const INNOVATIONS = [
  { code: "INS-CR", pcm: "PCM-CXXXVII", gp: "#242", phase: "P1", title: "Software Installation Integrity Receipt",
    math: "insTag = HMAC(key, siteId ∥ packageName ∥ packageVersion ∥ canonicalBuildHash ∥ installedBinaryHash ∥ signingKeyFingerprint ∥ sitCrAnchor ∥ issuedAt ∥ prevInsTag)",
    ths: ["INS.1 canonical hash binding","INS.2 installed binary integrity","INS.3 signing key binding","INS.4 site anchor binding","INS.5 chain integrity"],
    regs: ["NERC CIP-010-3 R1.6 (software verification)","ISA/IEC 62443-2-2 SR 7.7","NIST SP 800-147B / SP 800-193","CMMC SI.2.216"],
    phaseColor: "text-violet-400",
  },
  { code: "PRV-CR", pcm: "PCM-CXXXVIII", gp: "#243", phase: "P1", title: "Key Provisioning Receipt",
    math: "prvTag = HMAC(key, siteId ∥ keyId ∥ kdfPath ∥ keyMaterialHash ∥ verigateKeyFingerprint ∥ insReceiptTag ∥ issuedAt ∥ prevPrvTag)",
    ths: ["PRV.1 key ID binding","PRV.2 KDF path binding","PRV.3 key material hash binding","PRV.4 VeriGate key binding","PRV.5 install chain binding","PRV.6 chain integrity"],
    regs: ["NERC CIP-006-6 R1.8","ISA/IEC 62443-3-3 SR 1.5","NIST SP 800-133r2","CMMC SC.3.177 / IA.3.083"],
    phaseColor: "text-fuchsia-400",
  },
  { code: "HLT-CR", pcm: "PCM-CXXXIX", gp: "#244", phase: "P1", title: "Runtime Health Attestation Receipt",
    math: "hltTag = HMAC(key, siteId ∥ instanceId ∥ binaryVersion ∥ uptimeSeconds ∥ lastEncodeTick ∥ chainHead ∥ codecStatsHash ∥ prvReceiptTag ∥ issuedAt ∥ prevHltTag)",
    ths: ["HLT.1 instance identity","HLT.2 binary version binding","HLT.3 chain head binding","HLT.4 codec stats binding","HLT.5 PRV chain binding","HLT.6 chain integrity"],
    regs: ["NERC CIP-007-6 R6.1","ISA/IEC 62443-3-3 SR 3.4","NIST SP 800-155 / SP 800-193","CMMC SI.1.210"],
    phaseColor: "text-pink-400",
  },
  { code: "DPL-CR", pcm: "PCM-CXL", gp: "#245", phase: "P1", title: "Deployment Audit Receipt",
    math: "dplTag = HMAC(key, siteId ∥ deploymentId ∥ engineerIamTag ∥ insReceiptTag ∥ prvReceiptTag ∥ hltReceiptTag ∥ deploymentConfigHash ∥ issuedAt ∥ prevDplTag)",
    ths: ["DPL.1 engineer identity binding","DPL.2 installation chain binding","DPL.3 provisioning chain binding","DPL.4 health state binding","DPL.5 config hash binding","DPL.6 chain integrity"],
    regs: ["NERC CIP-010-3 R2","ISA/IEC 62443-2-2 §4.3.4.2","NIST SP 800-82 CM-3","CMMC CM.2.061"],
    phaseColor: "text-rose-400",
  },
  { code: "MTL-CR", pcm: "PCM-CXLI", gp: "#246", phase: "P2", title: "Mutual TLS Channel Receipt",
    math: "mtlTag = HMAC(key, sessionId ∥ siteId ∥ clientCertFingerprint ∥ serverCertFingerprint ∥ cipherSuite ∥ protocolVersion ∥ dplReceiptTag ∥ issuedAt ∥ prevMtlTag)",
    ths: ["MTL.1 server cert binding","MTL.2 client cert binding","MTL.3 cipher suite binding","MTL.4 protocol version binding","MTL.5 deployment chain binding","MTL.6 chain integrity"],
    regs: ["NERC CIP-005-6 R2.1","ISA/IEC 62443-3-3 SR 4.1","NIST SP 800-52r2 / SP 800-77","CMMC SC.3.177"],
    phaseColor: "text-cyan-400",
  },
  { code: "BDL-CR", pcm: "PCM-CXLII", gp: "#247", phase: "P2", title: "PCM Bundle Delivery Receipt",
    math: "bdlTag = HMAC(key, bundleId ∥ siteId ∥ sitCrAnchor ∥ bundleHash ∥ sequenceNumber ∥ bundleWindowStart ∥ bundleWindowEnd ∥ mtlReceiptTag ∥ issuedAt ∥ prevBdlTag)",
    ths: ["BDL.1 site origin binding","BDL.2 bundle hash binding","BDL.3 sequence number binding","BDL.4 window binding","BDL.5 channel binding","BDL.6 chain integrity"],
    regs: ["NERC CIP-007-6 R5","ISA/IEC 62443-3-3 SR 3.1/3.2","NIST SP 800-82 SI-7","CMMC SI.2.214"],
    phaseColor: "text-sky-400",
  },
  { code: "VFY-CR", pcm: "PCM-CXLIII", gp: "#248", phase: "P2", title: "VeriGate Verification Receipt",
    math: "vfyTag = HMAC(key, bundleId ∥ bdlReceiptTag ∥ bundleDigest ∥ pHashDelta ∥ crtaChainTag ∥ veriGateVerdict ∥ issuedAt ∥ prevVfyTag)",
    ths: ["VFY.1 BDL chain binding","VFY.2 bundle digest binding","VFY.3 pHash delta binding","VFY.4 CRTA chain binding","VFY.5 verdict binding","VFY.6 chain integrity"],
    regs: ["VeriGate Patent #01/#02/#28","ISA/IEC 62443-3-3 SR 3.1","NIST SP 800-82 SI-7","CMMC SI.3.218"],
    phaseColor: "text-teal-400",
  },
  { code: "AGG-CR", pcm: "PCM-CXLIV", gp: "#249", phase: "P2", title: "Cross-Site Aggregation Receipt",
    math: "aggTag = HMAC(key, collectorId ∥ allSiteVfyHash ∥ presentSiteCount ∥ missingSites ∥ aggregationWindowStart ∥ aggregationWindowEnd ∥ issuedAt ∥ prevAggTag)",
    ths: ["AGG.1 site coverage binding","AGG.2 completeness binding","AGG.3 missing-site flag","AGG.4 window binding","AGG.5 chain integrity"],
    regs: ["NERC CIP-007-6 R4","ISA/IEC 62443-3-3 SR 6.1","NIST SP 800-82 AU-3","CMMC AU.3.045"],
    phaseColor: "text-green-400",
  },
];

export default function NeurPacDeploymentEvidence() {
  const [openInv, setOpenInv] = useState<string | null>(null);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">FAM-NP · GP-#242–#249 · GUARDIAN POSSE, LLC</span>
          <Link href="/distributed-arch" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">← Distributed Architecture (FAM-DA)</Link>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-5xl">
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <PackageCheck className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FAM-NP · GP-#242–#249 · Proposed</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            Nucleus Deployment<br /><span className="text-primary">Evidence</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            Eight receipts. Two phases. One guarantee: the Nucleus instance transmitting telemetry from Site 3 is the canonical build, running with the correct key, over a channel no one in the middle can see — and VeriGate receipts every verification outcome.
          </p>
        </div>

        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40 mb-5">
            <p className="text-base leading-relaxed mb-3">
              FAM-DA seals the distributed architecture — WAN topology, site identities, replication integrity, time sync. Now Nucleus and VeriGate are being deployed at each site. Four questions the existing chains cannot answer:
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              {[
                { icon: <PackageCheck className="w-4 h-4" />, label: "Binary substitution", desc: "Threat actor compromised Site 3 before deployment. They swapped the Nucleus binary for one with a keylogger. INS.2 binary hash mismatch is permanent — no clean VFY-CR will ever chain from this installation." },
                { icon: <Key className="w-4 h-4" />, label: "Key cloning", desc: "Site-01's HMAC key provisioned to Site-03 by accident. Now Site-01 can forge Site-03's PCM bundle chain tags. PRV.2 KDF path binding detects this — cloned key diverges the derivation path." },
                { icon: <Shield className="w-4 h-4" />, label: "Channel interception", desc: "The rogue WAN node WAN-CR flagged is still in the path. mTLS terminates at the rogue node. MTL.1 server cert diverges from the canonical collector fingerprint." },
                { icon: <BarChart3 className="w-4 h-4" />, label: "Silent site gap", desc: "Site 4 goes offline. The adversary in the WAN path simply stops forwarding its telemetry. AGG.3 missing-site is permanently flagged — no retroactive gap erasure." },
              ].map(item => (
                <div key={item.label} className="border border-border/40 rounded p-3">
                  <div className="flex items-center gap-2 text-primary mb-1.5">{item.icon}<span className="text-xs font-mono uppercase tracking-widest font-bold">{item.label}</span></div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="grid lg:grid-cols-2 gap-10 mb-14">
          <section className="space-y-4">
            <PhaseFlow
              phase="Phase 1 — Secure Deployment (GP-#242–#245)"
              steps={DEPLOY_STEPS}
            />
            <PhaseFlow
              phase="Phase 2 — Telemetry Channel (GP-#246–#249)"
              steps={TELEMETRY_STEPS}
            />
          </section>
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Live browser demo — 8 receipts · WebCrypto HMAC-SHA-256</p>
            <LiveDemo />
          </section>
        </div>

        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-NP (8 receipts, 2 phases)</p>
          <div className="space-y-2">
            {INNOVATIONS.map(inv => (
              <div key={inv.code} className="border border-border/60 rounded-lg overflow-hidden">
                <button onClick={() => setOpenInv(openInv === inv.code ? null : inv.code)}
                  className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-primary/5 transition-colors">
                  <div className="flex items-center gap-3">
                    <span className={`text-[9px] font-mono border rounded px-1.5 py-0.5 ${inv.phaseColor} border-current opacity-60`}>{inv.phase}</span>
                    <span className="text-[10px] font-mono text-muted-foreground">{inv.pcm}</span>
                    <span className={`text-sm font-mono uppercase tracking-widest font-bold ${inv.phaseColor}`}>{inv.code}</span>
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
            <div className="flex items-center gap-3 mb-2">
              <a href="/kojie-tools/pcm-evidence-connector" className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-primary hover:text-primary/80 transition-colors">
                Kojie-Tools Engineering Calculators <ExternalLink className="w-3 h-3" />
              </a>
              <span className="text-[10px] font-mono text-muted-foreground">— Deployment sizing and channel design inputs</span>
            </div>
            <p className="text-xs text-muted-foreground mb-5 leading-relaxed max-w-2xl">
              Nucleus bundle interval and WAN capacity feed from SCADA bandwidth calculations. mTLS session timeout and health attestation interval feed from MTBF/MTTR. PQC inventory assessment drives the key provisioning algorithm selection in PRV-CR.
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: "SCADA Tag Bandwidth",     href: "/kojie-tools/scada-tag-bandwidth",    receipt: "BDL-CR", desc: "PCM bundle size and delivery interval → BDL-CR sequenceNumber cadence and MTL-CR session load" },
                { label: "PQC Inventory",           href: "/kojie-tools/pqc-inventory",          receipt: "PRV-CR", desc: "Post-quantum algorithm readiness → PRV-CR key provisioning algorithm selection (HMAC-SHA-384 vs ML-DSA)" },
                { label: "MTBF / MTTR",             href: "/kojie-tools/mtbf-calculator",        receipt: "HLT-CR", desc: "Expected instance uptime between failures → HLT-CR attestation interval and health threshold parameters" },
                { label: "Industrial Ethernet",     href: "/kojie-tools/industrial-ethernet",    receipt: "MTL-CR", desc: "Site-to-collector EtherNet/IP topology → MTL-CR session entry point and network segment authorization" },
                { label: "HNDL Adversary Cost",     href: "/kojie-tools/hndl-adversary-cost",    receipt: "PRV-CR", desc: "Harvest Now Decrypt Later cost for site-provisioned keys → PRV-CR key material quantum risk posture" },
                { label: "IEC 62443 SL Assessor",   href: "/kojie-tools/iec62443-sl-assessor",   receipt: "MTL-CR", desc: "Telemetry channel conduit SL requirement → MTL-CR cipher suite minimum (SL 3 requires TLS-1.3 + AES-256)" },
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
          <Link href="/distributed-arch" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">Distributed Architecture (FAM-DA) →</Link>
          <Link href="/it-ot-bridge" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">IT/OT Bridge (FAM-IT) →</Link>
          <Link href="/incident-response-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Incident Response (FAM-IR) →</Link>
          <Link href="/neurpac-testbed" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">PCM Testbed →</Link>
        </section>
      </div>
    </div>
  );
}
