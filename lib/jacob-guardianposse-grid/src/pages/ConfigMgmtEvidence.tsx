/**
 * /config-mgmt-evidence — FAM-CM: Configuration Management Evidence Family
 * Guardian Posse, LLC · GP-#226–#229
 */

import { useState } from "react";
import { Link } from "wouter";
import {
  Settings, CheckCircle2, XCircle, ChevronDown, ChevronRight,
  AlertTriangle, Database, GitBranch, Users, ExternalLink,
} from "lucide-react";
import { ChainPageHero } from "@/components/ChainPageHero";
import {
  issueCfgReceipt, issueChgReceipt, issueDftReceipt, issueCabReceipt,
  type CfgReceipt, type ChgReceipt, type DftReceipt, type CabReceipt,
} from "@/lib/pcmConfigMgmt";

function ThBadge({ id, verdict, note }: { id: string; verdict: "PASS" | "FAIL"; note: string }) {
  return (
    <div className={`flex items-start gap-2 py-1 px-2 rounded text-[13px] font-mono ${verdict === "PASS" ? "bg-primary/10 text-primary" : "bg-red-500/10 text-red-400"}`}>
      {verdict === "PASS" ? <CheckCircle2 className="w-3 h-3 mt-0.5 shrink-0" /> : <XCircle className="w-3 h-3 mt-0.5 shrink-0" />}
      <span><span className="font-bold">{id}</span> — {note}</span>
    </div>
  );
}

function ReceiptCard({ label, tag, flagged, children }: { label: string; tag: string; flagged?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`border rounded ${flagged ? "border-red-500/40 bg-red-500/5" : "border-border bg-background/60"}`}>
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-primary/5 transition-colors">
        <div className="flex items-center gap-3">
          {flagged ? <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
          <span className="text-sm font-mono uppercase tracking-widest text-foreground">{label}</span>
          {flagged && <span className="text-[13px] font-mono border border-red-500/40 text-red-400 bg-red-500/10 rounded px-1.5 py-0.5">DRIFT DETECTED</span>}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-mono text-primary truncate max-w-[140px]">{tag}</span>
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
    { code: "CNTA",   pcm: "PCM-OT-III",  color: "text-primary border-primary/40 bg-primary/5",         q: "What was the approved network topology at baseline?", maps: "OT Compliance L2 · Purdue zone map anchor" },
    { code: "CAB-CR", pcm: "PCM-CXXIV",   color: "text-orange-400 border-orange-500/40 bg-orange-500/5", q: "Did the CAB authorize this change — quorum, vote, scope?", maps: "#229 · NERC CIP-010-4 R1.1 · ISA 62443-2-1 §4.3.4.3" },
    { code: "CFG-CR", pcm: "PCM-CXXI",    color: "text-blue-400 border-blue-500/40 bg-blue-500/5",       q: "What is the approved configuration snapshot for this asset?", maps: "#226 · NERC CIP-010-4 R1 · NIST SP 800-82 CM-2/CM-8" },
    { code: "CHG-CR", pcm: "PCM-CXXII",   color: "text-green-400 border-green-500/40 bg-green-500/5",    q: "Was each change authorized — pre/post hash, scope, CAB binding?", maps: "#227 · NERC CIP-010-4 R1.1 · NIST SP 800-82 CM-3" },
    { code: "DFT-CR", pcm: "PCM-CXXIII",  color: "text-red-400 border-red-500/40 bg-red-500/5",          q: "Did detected drift match an authorized change — or is it unauthorized?", maps: "#228 · NERC CIP-010-4 R1.2/R2 · IEC 62443-3-3 SR-7.6" },
    { code: "INC-CR", pcm: "PCM-CXXV",    color: "text-violet-400 border-violet-500/40 bg-violet-500/5", q: "Bridge: unauthorized drift → FAM-IR incident classification", maps: "FAM-IR #230 · NERC CIP-008-6 R1" },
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
              <span className="text-[13px] font-mono uppercase tracking-widest font-bold">{s.code}</span>
              <span className="text-[13px] font-mono opacity-70">{s.pcm}</span>
            </div>
            <p className="text-xs font-medium leading-snug mb-1">{s.q}</p>
            <p className="text-[13px] font-mono opacity-70 leading-snug">{s.maps}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Live demo ─────────────────────────────────────────────────────────────

type CmScenario = "clean" | "unauthorized_change" | "scope_expansion" | "cab_backdated";

const CM_SCENARIOS: Record<CmScenario, { label: string; color: string; desc: string }> = {
  clean:              { label: "Authorized change",     color: "border-primary/40 text-primary",       desc: "Full CAB → CHG → CFG chain — all receipts clean" },
  unauthorized_change:{ label: "Bypassed CAB",          color: "border-red-500/40 text-red-400",        desc: "Engineer patches PLC firmware directly — no CAB receipt, DFT-CR fires" },
  scope_expansion:    { label: "Scope expanded",        color: "border-orange-500/40 text-orange-400",  desc: "CAB approved 3 tag address changes — 5 were actually made (CHG.3 fails)" },
  cab_backdated:      { label: "CAB backdated",         color: "border-violet-500/40 text-violet-400",  desc: "Emergency change made before CAB; CAB receipt issued retroactively (CAB.5 chain fails)" },
};

interface CmResult { cab: CabReceipt; cfg: CfgReceipt; chg: ChgReceipt; dft: DftReceipt; totalMs: number; }

function LiveDemo() {
  const [result, setResult] = useState<CmResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<CmScenario>("clean");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-cm-demo-key-2026";

    const scopeExpanded = scenario === "scope_expansion";
    const unauthorizedChange = scenario === "unauthorized_change";
    const cabBackdated = scenario === "cab_backdated";

    // CAB-CR
    const approvedItems = ["MODBUS-TAG-FT-201-address-0x0032→0x0034", "MODBUS-TAG-PT-115-address-0x0041→0x0043", "MODBUS-TAG-TT-308-address-0x0055→0x0057"];
    const cab = await issueCabReceipt(key, {
      changeId: "CHG-2026-07-14-001",
      proposedConfigSnapshot: approvedItems.join("|"),
      cabQuorum: 3,
      approveVotes: cabBackdated ? 0 : 3,
      denyVotes: cabBackdated ? 3 : 0,
      cabMembers: ["controls-eng@facility.com", "ops-manager@facility.com", "cyber-lead@facility.com"],
      maintenanceWindow: "2026-07-14T02:00:00Z/2026-07-14T04:00:00Z",
      riskAssessment: cabBackdated ? "DENIED" : "APPROVED",
      prevCabTag: "0000000000000000",
    });

    const approvedConfigSnapshot = "PLC-L1-UNIT3|FW:2.4.1|tags:FT-201(0x0034),PT-115(0x0043),TT-308(0x0057),FT-202(0x0038)|io:16AI,8AO,32DI,16DO";
    const baselineSnapshot = "PLC-L1-UNIT3|FW:2.4.1|tags:FT-201(0x0032),PT-115(0x0041),TT-308(0x0055),FT-202(0x0038)|io:16AI,8AO,32DI,16DO";

    // CFG-CR — baseline before change
    const cfg = await issueCfgReceipt(key, {
      assetId: "PLC-L1-UNIT3",
      assetClass: "PLC",
      configSnapshot: baselineSnapshot,
      firmwareVersion: "2.4.1",
      approvedBy: "controls-eng@facility.com",
      effectiveFrom: "2026-07-01T00:00:00Z",
      cntaAnchorTag: "cnta-anchor-2026-07-01",
      prevCfgTag: "0000000000000000",
    });

    // CHG-CR — the actual change applied
    const actualChangeItems = scopeExpanded
      ? [...approvedItems, "MODBUS-TAG-LT-401-address-UNAPPROVED", "MODBUS-TAG-LT-402-address-UNAPPROVED"]
      : approvedItems;

    const chg = await issueChgReceipt(key, {
      changeId: "CHG-2026-07-14-001",
      assetId: "PLC-L1-UNIT3",
      changeDescription: "Update Modbus tag address mapping per instrument loop change orders",
      preConfigHash: cfg.cfgTag,
      postConfigSnapshot: approvedConfigSnapshot,
      changeItems: actualChangeItems,
      authorizedBy: "controls-eng@facility.com",
      cabReceiptTag: unauthorizedChange ? "0000000000000000" : cab.cabTag,
      prevChgTag: cfg.cfgTag,
    });

    // DFT-CR — scan after change
    const observedSnapshot = unauthorizedChange
      ? "PLC-L1-UNIT3|FW:2.4.2-UNAUTHORIZED|tags:FT-201(0x0034),PT-115(0x0043),TT-308(0x0057),FT-202(0x0038)|io:16AI,8AO,32DI,16DO"
      : approvedConfigSnapshot;

    const dft = await issueDftReceipt(key, {
      assetId: "PLC-L1-UNIT3",
      expectedConfigHash: chg.postConfigHash,
      observedConfigSnapshot: observedSnapshot,
      driftItems: unauthorizedChange
        ? ["firmware version changed from 2.4.1 to 2.4.2 outside maintenance window", "no CHG-CR exists for FW update"]
        : [],
      driftSeverity: unauthorizedChange ? "CRITICAL" : "LOW",
      detectedBy: "NERC CIP-010 automated scanner",
      lastChgTag: chg.chgTag,
      prevDftTag: chg.chgTag,
    });

    setResult({ cab, cfg, chg, dft, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const hasDrift = result?.dft.isDrift;
  const cabDenied = result && !result.cab.authorized;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(CM_SCENARIOS) as [CmScenario, typeof CM_SCENARIOS[CmScenario]][]).map(([k, s]) => (
            <button key={k} onClick={() => { setScenario(k); setResult(null); }}
              className={`border rounded px-3 py-2 text-left transition-all ${scenario === k ? s.color + " bg-primary/5" : "border-border/40 text-muted-foreground hover:border-border"}`}>
              <div className="text-[13px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
              <div className="text-[13px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
            </button>
          ))}
        </div>
      </div>
      <button onClick={run} disabled={running}
        className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-sm px-6 py-3 rounded hover:bg-primary/10 transition-colors disabled:opacity-50">
        {running ? "Running config management chain…" : "▶ Run Config Management Chain"}
      </button>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[13px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 4 receipts</span>
            {hasDrift || cabDenied ? <span className="text-red-400">⚠ CONFIG FLAG</span> : <span className="text-primary">AUTHORIZED</span>}
          </div>
          <ReceiptCard label="CAB-CR · Change Advisory Board" tag={result.cab.cabTag} flagged={!result.cab.authorized}>
            <div className="text-[13px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Change ID: <span className="text-foreground">{result.cab.changeId}</span></div>
              <div>Quorum: <span className="text-foreground">{result.cab.cabQuorum}</span> · Approve: <span className={result.cab.approveVotes > 0 ? "text-primary" : "text-red-400"}>{result.cab.approveVotes}</span> · Deny: <span className="text-foreground">{result.cab.denyVotes}</span></div>
              <div>Decision: <span className={result.cab.authorized ? "text-primary font-bold" : "text-red-400 font-bold"}>{result.cab.riskAssessment}</span></div>
              <div>Window: <span className="text-foreground">{result.cab.maintenanceWindow}</span></div>
            </div>
            {result.cab.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="CFG-CR · Configuration Baseline" tag={result.cfg.cfgTag}>
            <div className="text-[13px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Asset: <span className="text-foreground">{result.cfg.assetId}</span> ({result.cfg.assetClass})</div>
              <div>Config hash: <span className="text-primary">{result.cfg.configHash}</span></div>
              <div>FW: <span className="text-foreground">{result.cfg.firmwareVersion}</span></div>
              <div>CNTA anchor: <span className="text-foreground">{result.cfg.cntaAnchorTag}</span></div>
            </div>
            {result.cfg.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="CHG-CR · Change Authorization" tag={result.chg.chgTag} flagged={result.chg.theorems.some(t => t.id === "CHG.3" && t.verdict === "FAIL") || result.chg.theorems.some(t => t.id === "CHG.4" && t.verdict === "FAIL")}>
            <div className="text-[13px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Change items: <span className="text-foreground">{result.chg.changeItems.length}</span></div>
              <div>Pre-config: <span className="text-primary">{result.chg.preConfigHash.slice(0, 16)}</span></div>
              <div>Post-config: <span className="text-primary">{result.chg.postConfigHash}</span></div>
              <div>CAB receipt: <span className={result.chg.cabReceiptTag === "0000000000000000" ? "text-red-400" : "text-foreground"}>{result.chg.cabReceiptTag.slice(0, 16)}</span></div>
            </div>
            {result.chg.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="DFT-CR · Configuration Drift Scan" tag={result.dft.dftTag} flagged={result.dft.isDrift}>
            <div className="text-[13px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Expected: <span className="text-primary">{result.dft.expectedConfigHash}</span></div>
              <div>Observed: <span className={result.dft.isDrift ? "text-red-400 font-bold" : "text-primary"}>{result.dft.observedConfigHash}</span></div>
              <div>Drift items: <span className={result.dft.isDrift ? "text-red-400 font-bold" : "text-foreground"}>{result.dft.driftItems.length > 0 ? result.dft.driftItems[0].slice(0, 50) + "…" : "none"}</span></div>
              <div>Severity: <span className={result.dft.isDrift ? "text-red-400 font-bold" : "text-foreground"}>{result.dft.driftSeverity}</span></div>
            </div>
            {result.dft.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

// ─── Innovations table ─────────────────────────────────────────────────────

const INNOVATIONS = [
  { code: "CFG-CR", pcm: "PCM-CXXI", gp: "#226", title: "Configuration Baseline Receipt",
    math: "cfgTag = HMAC(key, assetId ∥ assetClass ∥ configHash ∥ firmwareVersion ∥ approvedBy ∥ effectiveFrom ∥ issuedAt ∥ prevCfgTag)",
    theorems: ["CFG.1 asset binding", "CFG.2 config hash binding", "CFG.3 firmware binding", "CFG.4 approval binding", "CFG.5 chain integrity"],
    regs: ["NERC CIP-010-4 R1", "ISA/IEC 62443-2-1 §4.3.4", "NIST SP 800-82 CM-2/CM-8", "CMMC CM.2.061"],
  },
  { code: "CHG-CR", pcm: "PCM-CXXII", gp: "#227", title: "Change Authorization Receipt",
    math: "chgTag = HMAC(key, changeId ∥ assetId ∥ preConfigHash ∥ postConfigHash ∥ changeScopeHash ∥ authorizedBy ∥ cabReceiptTag ∥ issuedAt ∥ prevChgTag)",
    theorems: ["CHG.1 pre-config binding", "CHG.2 post-config binding", "CHG.3 scope hash binding", "CHG.4 CAB binding", "CHG.5 chain integrity"],
    regs: ["NERC CIP-010-4 R1.1", "ISA/IEC 62443-2-1 §4.3.4.3", "NIST SP 800-82 CM-3", "CMMC CM.2.062"],
  },
  { code: "DFT-CR", pcm: "PCM-CXXIII", gp: "#228", title: "Configuration Drift Receipt",
    math: "dftTag = HMAC(key, assetId ∥ expectedConfigHash ∥ observedConfigHash ∥ driftItemsHash ∥ driftSeverity ∥ detectedBy ∥ issuedAt ∥ prevDftTag)",
    theorems: ["DFT.1 expected-state binding", "DFT.2 observed-state binding", "DFT.3 drift delta binding", "DFT.4 severity honesty", "DFT.5 chain integrity"],
    regs: ["NERC CIP-010-4 R1.2/R2", "IEC 62443-3-3 SR-7.6", "NIST SP 800-82 CM-2(1)", "CMMC CM.3.068"],
  },
  { code: "CAB-CR", pcm: "PCM-CXXIV", gp: "#229", title: "Change Advisory Board Receipt",
    math: "cabTag = HMAC(key, changeId ∥ proposedConfigHash ∥ cabQuorum ∥ approveVotes ∥ denyVotes ∥ memberHash ∥ maintenanceWindow ∥ issuedAt ∥ prevCabTag)",
    theorems: ["CAB.1 change binding", "CAB.2 quorum binding", "CAB.3 vote binding", "CAB.4 member hash binding", "CAB.5 chain integrity"],
    regs: ["NERC CIP-010-4 R1.1", "ISA/IEC 62443-2-1 §4.3.4.3", "NIST SP 800-82 CM-3(1)", "CMMC CM.2.062"],
  },
];

export default function ConfigMgmtEvidence() {
  const [openInv, setOpenInv] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            FAM-CM · GP-#226–#229 · GUARDIAN POSSE, LLC
          </span>
          <Link href="/ot-compliance-l2" className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">
            ← OT Compliance L2 (CNTA anchor)
          </Link>
        </div>
      </div>

      <ChainPageHero
        title="Configuration Management Evidence"
        accentWord="Management Evidence"
        subtitle="Proving every change to the approved baseline was authorized — and every unauthorized drift is permanently chained at the detection tick. FAM-CM closes the gap between the CNTA baseline seal and each live FAM-ND anomaly scan."
        family="FAM-CM"
        gp="GP-#226–#229"
        status="PROPOSED"
        statusColor="amber"
        accent="amber"
        metrics={[
          { icon: <Settings className="w-4 h-4" />, label: "4 Receipt Types", sub: "CFG-CR · CHG-CR · DFT-CR · CAB-CR" },
          { icon: <CheckCircle2 className="w-4 h-4" />, label: "CNTA Baseline Sealed", sub: "Approved topology at baseline time" },
          { icon: <GitBranch className="w-4 h-4" />, label: "Drift Detection Chain", sub: "Every unauthorized change is chained" },
          { icon: <Database className="w-4 h-4" />, label: "NERC CIP-010 Aligned", sub: "Quarterly review evidence built-in" },
        ]}
        tags={["FAM-CM", "CFG-CR", "CHG-CR", "DFT-CR", "CAB-CR", "NERC CIP-010", "CMMC CM.L2", "SP 800-171 CM"]}
      />

      <div className="container mx-auto px-6 py-10 max-w-5xl">

        {/* Gap */}
        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40 mb-5">
            <p className="text-base leading-relaxed mb-3">
              The CNTA receipt seals the <strong>approved topology at baseline time</strong>. FAM-ND detects anomalies <strong>against that baseline</strong>.
            </p>
            <p className="text-base leading-relaxed mb-4">
              But between the initial CNTA and the next FAM-ND scan window, an engineer may have legitimately updated firmware, reassigned a tag address, or added a new PLC rack. Without FAM-CM, the CNTA hash drifts silently — every NDR-CR receipt after that is comparing traffic against an outdated baseline. The audit says "configuration drifted." The engineer says "I changed it last Tuesday." There is no receipt.
            </p>
            <div className="grid md:grid-cols-4 gap-3">
              {[
                { icon: <Database className="w-4 h-4" />, label: "Silent FW update",    desc: "Engineer patches PLC firmware during a window. No CAB ticket. DFT-CR fires next scan. No authorized CHG-CR exists to close the finding." },
                { icon: <GitBranch className="w-4 h-4" />, label: "Scope expansion",   desc: "CAB authorized 3 tag address changes. Five were made. CHG.3 scope hash diverges — but only if CHG-CR was issued before the change." },
                { icon: <Users className="w-4 h-4" />, label: "Backdated CAB",         desc: "Emergency change made at 02:00. CAB convened at 08:00 and retroactively approved. The CAB.5 chain timestamp is after the CHG-CR issuedAt." },
                { icon: <Settings className="w-4 h-4" />, label: "Unwitnessed drift",  desc: "NERC CIP-010 quarterly review finds config hash mismatch. No DFT-CR was issued. No one can prove when the change happened." },
              ].map(item => (
                <div key={item.label} className="border border-border/40 rounded p-3">
                  <div className="flex items-center gap-2 text-primary mb-1.5">{item.icon}<span className="text-xs font-mono uppercase tracking-widest font-bold">{item.label}</span></div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="grid lg:grid-cols-2 gap-10 mb-14">
          <section>
            <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Configuration evidence chain</p>
            <ChainFlow />
          </section>
          <section>
            <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Live browser demo — WebCrypto HMAC-SHA-256</p>
            <LiveDemo />
          </section>
        </div>

        {/* Innovations */}
        <section className="mb-14">
          <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-CM</p>
          <div className="space-y-3">
            {INNOVATIONS.map(inv => (
              <div key={inv.code} className="border border-border/60 rounded-lg overflow-hidden">
                <button onClick={() => setOpenInv(openInv === inv.code ? null : inv.code)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-primary/5 transition-colors">
                  <div className="flex items-center gap-4">
                    <span className="text-[13px] font-mono text-muted-foreground">{inv.pcm}</span>
                    <span className="text-sm font-mono uppercase tracking-widest text-primary font-bold">{inv.code}</span>
                    <span className="text-sm text-foreground">{inv.title}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[13px] font-mono text-muted-foreground">GP-{inv.gp} · Proposed</span>
                    {openInv === inv.code ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </div>
                </button>
                {openInv === inv.code && (
                  <div className="px-5 pb-5 border-t border-border/60 pt-4 space-y-4">
                    <pre className="bg-background/60 border border-border/40 rounded p-3 text-[13px] font-mono text-primary whitespace-pre-wrap leading-relaxed">{inv.math}</pre>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div>{inv.theorems.map(th => <div key={th} className="flex items-center gap-2 text-[13px] font-mono text-primary mb-1"><CheckCircle2 className="w-3 h-3 shrink-0" />{th}</div>)}</div>
                      <div>{inv.regs.map(s => <div key={s} className="text-[13px] font-mono text-muted-foreground mb-1">{s}</div>)}</div>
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
              <a href="/kojie-tools/pcm-evidence-connector" className="inline-flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-[0.2em] text-primary hover:text-primary/80 transition-colors">
                Kojie-Tools Engineering Calculators <ExternalLink className="w-3 h-3" />
              </a>
              <span className="text-[13px] font-mono text-muted-foreground">— Configuration baseline inputs</span>
            </div>
            <p className="text-xs text-muted-foreground mb-5 leading-relaxed max-w-2xl">
              The CFG-CR config snapshot is built from these tools. ISA 5.1 loop documentation, the PLC I/O BOM, and instrument tag registers become the approved configuration set that every CHG-CR and DFT-CR compares against.
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: "Loop Datasheets",      href: "/kojie-tools/loop-datasheets",    receipt: "CFG-CR", desc: "ISA 5.1 instrument loop documentation — tag number, range, calibration → config snapshot input" },
                { label: "SCADA Tag Register",   href: "/kojie-tools/scada-tag-register", receipt: "CFG-CR", desc: "I/O address, protocol, engineering range — approved tag assignment table for CFG hash" },
                { label: "PLC I/O Sizing & BOM", href: "/kojie-tools/plc-io-sizing",      receipt: "CFG-CR", desc: "Rack count, card BOM, ISA-5.4 spare % — hardware configuration baseline" },
                { label: "Motor & Drive Assets", href: "/kojie-tools/motor-drive-assets", receipt: "CFG-CR", desc: "Motor nameplate, FLA, VFD, PM schedule — drive asset configuration baseline" },
                { label: "Loop Performance Log", href: "/kojie-tools/loop-performance-log",receipt: "DFT-CR", desc: "PID loop check history — SP vs PV, IAE, oscillation flag → early drift signal before DFT-CR fires" },
                { label: "Industrial Ethernet",  href: "/kojie-tools/industrial-ethernet",receipt: "CFG-CR", desc: "EtherNet/IP · PROFINET device topology — network switch configuration baseline" },
              ].map(t => (
                <a key={t.href} href={t.href} className="group border border-border/40 rounded-lg p-4 hover:border-primary/40 hover:bg-primary/5 transition-all block">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">{t.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[13px] font-mono border border-primary/40 text-primary rounded px-1.5 py-0.5">{t.receipt}</span>
                      <ExternalLink className="w-3 h-3 text-muted-foreground" />
                    </div>
                  </div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{t.desc}</p>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <Link href="/ot-compliance-l2" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">CNTA Baseline →</Link>
          <Link href="/ot-network-defense" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">OT Network Defense →</Link>
          <Link href="/incident-response-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Incident Response (FAM-IR) →</Link>
          <a href="/guardian-qs" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Guardian Posse QS →</a>
        </section>
      </div>
    </div>
  );
}
