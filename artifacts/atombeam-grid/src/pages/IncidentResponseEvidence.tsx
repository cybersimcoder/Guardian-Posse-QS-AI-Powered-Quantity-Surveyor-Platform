/**
 * /incident-response-evidence — FAM-IR: Incident Response Evidence Family
 * Guardian Posse, LLC · GP-#230–#233
 */

import { useState } from "react";
import { Link } from "wouter";
import {
  Siren, CheckCircle2, XCircle, ChevronDown, ChevronRight,
  AlertTriangle, FileSearch, Shield, GitMerge, ExternalLink,
} from "lucide-react";
import {
  issueIncReceipt, issueCtnReceipt, issueEvdReceipt, issueRcaReceipt,
  type IncReceipt, type CtnReceipt, type EvdReceipt, type RcaReceipt,
} from "@/lib/pcmIncidentResponse";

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
    <div className={`border rounded ${flagged ? "border-orange-500/40 bg-orange-500/5" : "border-border bg-background/60"}`}>
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-primary/5 transition-colors">
        <div className="flex items-center gap-3">
          {flagged ? <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
          <span className="text-sm font-mono uppercase tracking-widest text-foreground">{label}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono text-primary truncate max-w-[140px]">{tag}</span>
          {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>
      {open && <div className="px-4 pb-4 space-y-1.5 border-t border-border/60 pt-3">{children}</div>}
    </div>
  );
}

// ─── Chain flow ────────────────────────────────────────────────────────────

function ChainFlow() {
  const steps = [
    { code: "NDR-CR / DFT-CR", pcm: "FAM-ND / FAM-CM", color: "text-red-400 border-red-500/40 bg-red-500/5",         q: "Detection tick — attack or unauthorized drift receipted",    maps: "FAM-ND GP-#218–#221 / FAM-CM GP-#226–#229" },
    { code: "INC-CR",          pcm: "PCM-CXXV",         color: "text-orange-400 border-orange-500/40 bg-orange-500/5", q: "Incident classified — severity, affected assets, detection bound", maps: "#230 · NERC CIP-008-6 R1 · NIST 800-61r2 §3.2" },
    { code: "CTN-CR",          pcm: "PCM-CXXVI",        color: "text-yellow-400 border-yellow-500/40 bg-yellow-500/5", q: "Containment executed — isolation scope and method chained",     maps: "#231 · NERC CIP-008-6 R2 · ISA 62443-2-1 §4.3.6.2" },
    { code: "EVD-CR",          pcm: "PCM-CXXVII",       color: "text-blue-400 border-blue-500/40 bg-blue-500/5",       q: "Evidence preserved — artifact hashes and chain of custody",    maps: "#232 · NERC CIP-008-6 R3 · NIST 800-61r2 §3.3.2" },
    { code: "RCA-CR",          pcm: "PCM-CXXVIII",      color: "text-green-400 border-green-500/40 bg-green-500/5",   q: "Root cause closed — attribution, remediation, notification",   maps: "#233 · NERC CIP-008-6 R3.2 · ISA 62443-2-1 §4.3.6.4" },
  ];
  return (
    <div className="space-y-0">
      {steps.map((s, i) => (
        <div key={s.code} className="flex gap-4 items-stretch">
          <div className="flex flex-col items-center w-6 shrink-0">
            <div className={`w-3 h-3 rounded-full mt-3.5 shrink-0 ${s.color.split(" ")[0].replace("text-", "bg-")}`} />
            {i < steps.length - 1 && <div className="w-px flex-1 bg-border/40 mt-1" />}
          </div>
          <div className={`flex-1 border rounded p-3 mb-2 ${s.color}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-mono uppercase tracking-widest font-bold">{s.code}</span>
              <span className="text-[9px] font-mono opacity-70">{s.pcm}</span>
            </div>
            <p className="text-xs font-medium leading-snug mb-1">{s.q}</p>
            <p className="text-[10px] font-mono opacity-70 leading-snug">{s.maps}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Live demo ─────────────────────────────────────────────────────────────

type IrScenario = "clean" | "severity_downgrade" | "evidence_tampered" | "attribution_forged";

const IR_SCENARIOS: Record<IrScenario, { label: string; color: string; desc: string }> = {
  clean:              { label: "Full IR chain",          color: "border-primary/40 text-primary",       desc: "Detection → INC → CTN → EVD → RCA — all receipts clean" },
  severity_downgrade: { label: "Severity downgraded",   color: "border-orange-500/40 text-orange-400",  desc: "SEV-1-CRITICAL retroactively changed to SEV-4-LOW after the fact (INC.2 fails)" },
  evidence_tampered:  { label: "Evidence tampered",     color: "border-red-500/40 text-red-400",         desc: "pcap file modified before EVD-CR — attacker traffic removed (EVD.2 fails)" },
  attribution_forged: { label: "Attribution forged",    color: "border-violet-500/40 text-violet-400",   desc: "Intrusion attributed to 'equipment failure' to avoid NERC E-ISAC notification (RCA.2 fails)" },
};

interface IrResult { inc: IncReceipt; ctn: CtnReceipt; evd: EvdReceipt; rca: RcaReceipt; totalMs: number; }

function LiveDemo() {
  const [result, setResult] = useState<IrResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<IrScenario>("clean");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-ir-demo-key-2026";
    const ndDetectionTag = "ndr-cr-detection-fc06-modbus-unit3-2026-07-14";

    const sevDowngrade = scenario === "severity_downgrade";
    const evdTampered = scenario === "evidence_tampered";
    const attributionForged = scenario === "attribution_forged";

    // INC-CR
    const inc = await issueIncReceipt(key, {
      incidentId: "INC-2026-07-14-OT-001",
      detectionReceiptTag: ndDetectionTag,
      severityTier: sevDowngrade ? "SEV-4-LOW" : "SEV-1-CRITICAL",
      affectedAssets: ["PLC-L1-UNIT3", "HMI-L2-OPS1", "HISTORIAN-L3-DATA"],
      detectionMethod: "NDR-CR Modbus FC=6 write to read-only register — automated detection",
      classifiedBy: "soc-analyst@facility.com",
      prevIncTag: "0000000000000000",
    });

    // CTN-CR
    const ctn = await issueCtnReceipt(key, {
      actionId: "CTN-2026-07-14-001",
      incReceiptTag: inc.incTag,
      actionType: "NETWORK-ISOLATION",
      targetAssets: ["PLC-L1-UNIT3", "HMI-L2-OPS1"],
      postContainmentDescription: "L1 UNIT3 segment isolated at firewall FW-L2-NORTH. HMI-OPS1 VPN session terminated. HISTORIAN write access suspended pending forensic review.",
      authorizedBy: "ops-manager@facility.com",
      prevCtnTag: inc.incTag,
    });

    // EVD-CR
    const pcapContent = evdTampered
      ? "TAMPERED-PCAP — attacker FC=6 write sequence removed by adversary post-capture"
      : "PCAP-EVIDENCE: 2026-07-14T14:22:31Z src=192.168.10.45 dst=192.168.1.3 Modbus FC=06 WriteReg addr=0x0041 val=0x0000 [UNAUTHORIZED-WRITE-TO-READ-ONLY-TAG-PT-115]";

    const evd = await issueEvdReceipt(key, {
      evidenceId: "EVD-2026-07-14-001",
      ctnReceiptTag: ctn.ctnTag,
      artifacts: [
        { name: "unit3-modbus-capture.pcap", content: pcapContent },
        { name: "historian-access-log-2026-07-14.csv", content: "2026-07-14T14:22:28Z,192.168.10.45,WRITE,PT-115,UNAUTHORIZED" },
        { name: "plc-unit3-ladder-backup-2026-07-14.l5x", content: "PLC-L1-UNIT3|ladder-logic-backup|sha256-baseline-2026-07-01|forensic-copy" },
      ],
      collectionMethod: "Live forensic acquisition — E01 image + logical export · MD5/SHA-256 verified",
      collectedBy: "forensics-lead@facility.com",
      custodyChain: ["forensics-lead@facility.com", "evidence-vault-secure-storage", "external-counsel@lawfirm.com"],
      prevEvdTag: ctn.ctnTag,
    });

    // RCA-CR
    const rootCause = attributionForged
      ? "Equipment failure — PLC power supply brownout caused spurious register writes. No external actor involved."
      : "Targeted OT intrusion — adversary gained initial access via phishing compromise of EWS operator credentials. Modbus FC=6 write to PT-115 (pressure transmitter) attempted to modify setpoint, consistent with MITRE ATT&CK for ICS T0855 (Unauthorized Command Message).";

    const rca = await issueRcaReceipt(key, {
      incidentId: "INC-2026-07-14-OT-001",
      evdReceiptTag: evd.evdTag,
      rootCause,
      contributingFactors: [
        "EWS operator credentials not protected by MFA (CMMC IA.3.083 gap)",
        "Modbus function code allowlist not enforced at L2 firewall (NDR-CR gap closed post-incident)",
        "Historian write access not scoped by zone (ZEF-CR threshold not configured)",
      ],
      remediationSteps: [
        "Enforce MFA on all EWS operator accounts within 72 hours",
        "Deploy Modbus FC allowlist rules at FW-L2-NORTH (NDR-CR baseline update)",
        "Scope historian write access to L2 DMZ only (ZEF-CR threshold configured)",
        "Issue new CFG-CR baseline for PLC-L1-UNIT3 post-patch",
      ],
      regulatoryNotification: attributionForged ? "INTERNAL-ONLY" : "NERC-E-ISAC",
      rcaAnalyst: "ir-lead@facility.com",
      prevRcaTag: evd.evdTag,
    });

    setResult({ inc, ctn, evd, rca, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(IR_SCENARIOS) as [IrScenario, typeof IR_SCENARIOS[IrScenario]][]).map(([k, s]) => (
            <button key={k} onClick={() => { setScenario(k); setResult(null); }}
              className={`border rounded px-3 py-2 text-left transition-all ${scenario === k ? s.color + " bg-primary/5" : "border-border/40 text-muted-foreground hover:border-border"}`}>
              <div className="text-[10px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
              <div className="text-[9px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
            </button>
          ))}
        </div>
      </div>
      <button onClick={run} disabled={running}
        className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-sm px-6 py-3 rounded hover:bg-primary/10 transition-colors disabled:opacity-50">
        {running ? "Running incident response chain…" : "▶ Run Incident Response Chain"}
      </button>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 4 receipts</span>
            {result.inc.theorems.some(t => t.verdict === "FAIL") || result.evd.theorems.some(t => t.verdict === "FAIL") || result.rca.theorems.some(t => t.verdict === "FAIL")
              ? <span className="text-red-400">⚠ CHAIN FLAG</span>
              : <span className="text-primary">CHAIN INTACT</span>}
          </div>
          <ReceiptCard label="INC-CR · Incident Classification" tag={result.inc.incTag} flagged={result.inc.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Incident ID: <span className="text-foreground">{result.inc.incidentId}</span></div>
              <div>Detection bound: <span className="text-primary">{result.inc.detectionReceiptTag.slice(0, 32)}</span></div>
              <div>Severity: <span className={result.inc.severityTier === "SEV-1-CRITICAL" ? "text-red-400 font-bold" : result.inc.severityTier === "SEV-4-LOW" ? "text-orange-400" : "text-foreground"}>{result.inc.severityTier}</span></div>
              <div>Assets: <span className="text-foreground">{result.inc.affectedAssets.join(" · ")}</span></div>
            </div>
            {result.inc.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="CTN-CR · Containment Action" tag={result.ctn.ctnTag}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Action: <span className="text-foreground">{result.ctn.actionType}</span></div>
              <div>Targets: <span className="text-foreground">{result.ctn.targetAssets.join(" · ")}</span></div>
              <div>Authorized by: <span className="text-foreground">{result.ctn.authorizedBy}</span></div>
              <div>Target hash: <span className="text-primary">{result.ctn.targetAssetsHash}</span></div>
            </div>
            {result.ctn.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="EVD-CR · Evidence Preservation" tag={result.evd.evdTag} flagged={result.evd.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Artifacts: <span className="text-foreground">{result.evd.artifactHashes.length}</span></div>
              {result.evd.artifactHashes.map(a => <div key={a.name}>· <span className="text-foreground">{a.name}</span> — <span className="text-primary">{a.hash}</span></div>)}
              <div>Method: <span className="text-foreground">{result.evd.collectionMethod.slice(0, 48)}…</span></div>
              <div>Custody: <span className="text-foreground">{result.evd.custodyHash}</span></div>
            </div>
            {result.evd.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="RCA-CR · Root Cause Analysis" tag={result.rca.rcaTag} flagged={result.rca.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Evidence bound: <span className="text-primary">{result.rca.evdReceiptTag}</span></div>
              <div>Root cause hash: <span className="text-primary">{result.rca.rootCauseHash}</span></div>
              <div>Regulatory: <span className={result.rca.regulatoryNotification === "INTERNAL-ONLY" ? "text-orange-400 font-bold" : "text-primary"}>{result.rca.regulatoryNotification}</span></div>
              <div>Factors: <span className="text-foreground">{result.rca.contributingFactorsHash}</span></div>
            </div>
            {result.rca.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

// ─── Innovations ───────────────────────────────────────────────────────────

const INNOVATIONS = [
  { code: "INC-CR", pcm: "PCM-CXXV",   gp: "#230", title: "Incident Classification Receipt",
    math: "incTag = HMAC(key, incidentId ∥ detectionReceiptTag ∥ severityTier ∥ affectedAssetsHash ∥ detectionMethod ∥ classifiedBy ∥ issuedAt ∥ prevIncTag)",
    theorems: ["INC.1 detection binding", "INC.2 severity binding", "INC.3 asset hash binding", "INC.4 analyst binding", "INC.5 chain integrity"],
    regs: ["NIST SP 800-61r2 §3.2", "NERC CIP-008-6 R1", "ISA/IEC 62443-2-1 §4.3.6.1", "CMMC IR.2.092/IR.2.093"],
  },
  { code: "CTN-CR", pcm: "PCM-CXXVI",  gp: "#231", title: "Containment Action Receipt",
    math: "ctnTag = HMAC(key, actionId ∥ incReceiptTag ∥ actionType ∥ targetAssetsHash ∥ postContainmentHash ∥ authorizedBy ∥ issuedAt ∥ prevCtnTag)",
    theorems: ["CTN.1 incident binding", "CTN.2 action type binding", "CTN.3 target asset binding", "CTN.4 post-state binding", "CTN.5 chain integrity"],
    regs: ["NIST SP 800-61r2 §3.3", "NERC CIP-008-6 R2", "ISA/IEC 62443-2-1 §4.3.6.2", "CMMC IR.2.093"],
  },
  { code: "EVD-CR", pcm: "PCM-CXXVII", gp: "#232", title: "Evidence Preservation Receipt",
    math: "evdTag = HMAC(key, ctnReceiptTag ∥ evidenceId ∥ artifactsRootHash ∥ collectionMethod ∥ collectedBy ∥ custodyHash ∥ issuedAt ∥ prevEvdTag)",
    theorems: ["EVD.1 containment binding", "EVD.2 artifact hash binding", "EVD.3 method binding", "EVD.4 custody binding", "EVD.5 chain integrity"],
    regs: ["NIST SP 800-61r2 §3.3.2", "NERC CIP-008-6 R3", "ISA/IEC 62443-2-1 §4.3.6.3", "CMMC IR.3.098"],
  },
  { code: "RCA-CR", pcm: "PCM-CXXVIII",gp: "#233", title: "Root Cause Analysis Receipt",
    math: "rcaTag = HMAC(key, incidentId ∥ evdReceiptTag ∥ rootCauseHash ∥ contributingFactorsHash ∥ remediationPlanHash ∥ regulatoryNotification ∥ issuedAt ∥ prevRcaTag)",
    theorems: ["RCA.1 evidence binding", "RCA.2 root cause binding", "RCA.3 factors binding", "RCA.4 remediation binding", "RCA.5 notification binding", "RCA.6 chain integrity"],
    regs: ["NIST SP 800-61r2 §3.4", "NERC CIP-008-6 R3.2", "ISA/IEC 62443-2-1 §4.3.6.4", "CMMC IR.2.093"],
  },
];

export default function IncidentResponseEvidence() {
  const [openInv, setOpenInv] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            FAM-IR · GP-#230–#233 · GUARDIAN POSSE, LLC
          </span>
          <Link href="/config-mgmt-evidence" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">
            ← Config Management (FAM-CM)
          </Link>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-5xl">
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Siren className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FAM-IR · GP-#230–#233 · Proposed</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            Incident Response<br /><span className="text-primary">Evidence</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            Proving what happened between detection and closure — classification, containment, evidence, and root cause all chained to the original NDR-CR detection tick.
          </p>
        </div>

        {/* Gap */}
        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40 mb-5">
            <p className="text-base leading-relaxed mb-3">
              FAM-ND seals that <strong>an attack pattern occurred</strong> at the exact tick. FAM-CM seals that <strong>a configuration change was authorized</strong>.
            </p>
            <p className="text-base leading-relaxed mb-4">
              Neither closes the loop from detection to remediation. Once NDR-CR fires, the chain goes silent. Who classified the incident as SEV-1 vs. SEV-4? Who authorized isolating PLC-UNIT3? Was the pcap evidence preserved before the patch was applied? Did the root cause analysis actually point back to the attack, or was it attributed to an equipment failure to avoid regulatory notification?
            </p>
            <div className="grid md:grid-cols-4 gap-3">
              {[
                { icon: <Siren className="w-4 h-4" />, label: "Severity manipulation", desc: "SEV-1-CRITICAL downgraded to SEV-4-LOW to avoid CISO escalation. INC.2 detects this if INC-CR was issued at classification time." },
                { icon: <Shield className="w-4 h-4" />, label: "Scope creep in containment", desc: "Operator isolates three RTUs not in the incident scope — affecting production. CTN.3 binds the exact target asset list." },
                { icon: <FileSearch className="w-4 h-4" />, label: "Evidence spoilation", desc: "Forensic pcap is modified to remove attacker traffic before legal review. EVD.2 artifact hash binding makes this permanently detectable." },
                { icon: <GitMerge className="w-4 h-4" />, label: "Attribution forgery", desc: "Intrusion attributed to 'equipment failure' to suppress NERC E-ISAC notification. RCA.2 and RCA.5 bind both root cause and notification status." },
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
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Incident response evidence chain</p>
            <ChainFlow />
          </section>
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Live browser demo — WebCrypto HMAC-SHA-256</p>
            <LiveDemo />
          </section>
        </div>

        {/* Innovations */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-IR</p>
          <div className="space-y-3">
            {INNOVATIONS.map(inv => (
              <div key={inv.code} className="border border-border/60 rounded-lg overflow-hidden">
                <button onClick={() => setOpenInv(openInv === inv.code ? null : inv.code)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-primary/5 transition-colors">
                  <div className="flex items-center gap-4">
                    <span className="text-[10px] font-mono text-muted-foreground">{inv.pcm}</span>
                    <span className="text-sm font-mono uppercase tracking-widest text-primary font-bold">{inv.code}</span>
                    <span className="text-sm text-foreground">{inv.title}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono text-muted-foreground">GP-{inv.gp} · Proposed</span>
                    {openInv === inv.code ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </div>
                </button>
                {openInv === inv.code && (
                  <div className="px-5 pb-5 border-t border-border/60 pt-4 space-y-4">
                    <pre className="bg-background/60 border border-border/40 rounded p-3 text-[11px] font-mono text-primary whitespace-pre-wrap leading-relaxed">{inv.math}</pre>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div>{inv.theorems.map(th => <div key={th} className="flex items-center gap-2 text-[10px] font-mono text-primary mb-1"><CheckCircle2 className="w-3 h-3 shrink-0" />{th}</div>)}</div>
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
              <span className="text-[10px] font-mono text-muted-foreground">— Inputs to classification and root cause receipts</span>
            </div>
            <p className="text-xs text-muted-foreground mb-5 leading-relaxed max-w-2xl">
              INC-CR severity feeds from MTBF/MTTR component criticality. RCA-CR contributing factors are structured with HAZOP and Bow-Tie methodology. The containment scope is the same PLC I/O inventory that lives in the CFG-CR baseline.
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: "MTBF / MTTR / Availability", href: "/kojie-tools/mtbf-calculator",       receipt: "INC-CR", desc: "Component MTBF drives SEV tier — SIL 2 component failure at L1 boundary → SEV-1-CRITICAL classification" },
                { label: "OEE Dashboard",               href: "/kojie-tools/oee-dashboard",         receipt: "INC-CR", desc: "Availability × Performance × Quality drop → early process abnormality signal feeding INC-CR detection method" },
                { label: "HAZOP Worksheet",             href: "/kojie-tools/hazop-worksheet",       receipt: "RCA-CR", desc: "IEC 61882 guideword × parameter analysis → structured contributing factor enumeration for RCA-CR" },
                { label: "Bow-Tie Risk Analyzer",       href: "/kojie-tools/bow-tie-analyzer",      receipt: "RCA-CR", desc: "Threat → barriers → top event → consequences → causal chain forms the RCA-CR root cause narrative" },
                { label: "Alarm Rationalization",       href: "/kojie-tools/alarm-rationalization",  receipt: "RCA-CR", desc: "ISA-18.2 alarm worksheet — was the alarm that should have fired configured correctly? → RCA contributing factor" },
                { label: "PLC I/O Sizing & BOM",        href: "/kojie-tools/plc-io-sizing",         receipt: "CTN-CR", desc: "Rack/card inventory → isolation scope for CTN-CR — exactly which I/O points are taken offline during containment" },
              ].map(t => (
                <a key={t.href} href={t.href} className="group border border-border/40 rounded-lg p-4 hover:border-orange-500/30 hover:bg-orange-500/5 transition-all block">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-foreground group-hover:text-orange-400 transition-colors">{t.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] font-mono border border-orange-500/40 text-orange-400 rounded px-1.5 py-0.5">{t.receipt}</span>
                      <ExternalLink className="w-3 h-3 text-muted-foreground" />
                    </div>
                  </div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{t.desc}</p>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <Link href="/config-mgmt-evidence" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">Config Management (FAM-CM) →</Link>
          <Link href="/ot-network-defense" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">OT Network Defense →</Link>
          <Link href="/ai-governance-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">AI Governance Evidence →</Link>
          <a href="/guardian-qs" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Guardian Posse QS →</a>
        </section>
      </div>
    </div>
  );
}
