/**
 * /ot-network-defense — FAM-ND: OT Network Defense Family
 * Guardian Posse, LLC · GP-#218–#221
 */

import { useState } from "react";
import { Link } from "wouter";
import {
  ShieldAlert, ShieldCheck, Network, AlertTriangle, CheckCircle2, XCircle,
  ChevronDown, ChevronRight, ExternalLink, GitMerge, Activity, Zap,
} from "lucide-react";
import {
  issueNdrReceipt, issueDmzReceipt, issueEwtReceipt, issueZefReceipt,
  type NdrReceipt, type DmzReceipt, type EwtReceipt, type ZefReceipt,
} from "@/lib/pcmOtNetworkDefense";

// ─── Theorem badge ─────────────────────────────────────────────────────────

function ThBadge({ id, verdict, note }: { id: string; verdict: "PASS" | "FAIL"; note: string }) {
  return (
    <div className={`flex items-start gap-2 py-1 px-2 rounded text-[10px] font-mono ${verdict === "PASS" ? "bg-primary/10 text-primary" : "bg-red-500/10 text-red-400"}`}>
      {verdict === "PASS" ? <CheckCircle2 className="w-3 h-3 mt-0.5 shrink-0" /> : <XCircle className="w-3 h-3 mt-0.5 shrink-0" />}
      <span><span className="font-bold">{id}</span> — {note}</span>
    </div>
  );
}

// ─── Receipt card ──────────────────────────────────────────────────────────

function ReceiptCard({
  label, tag, flagged, children,
}: { label: string; tag: string; flagged?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`border rounded ${flagged ? "border-red-500/40 bg-red-500/5" : "border-border bg-background/60"}`}>
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-primary/5 transition-colors"
      >
        <div className="flex items-center gap-3">
          {flagged
            ? <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            : <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
          <span className="text-sm font-mono uppercase tracking-widest text-foreground">{label}</span>
          {flagged && <span className="text-[10px] font-mono border border-red-500/40 text-red-400 bg-red-500/10 rounded px-1.5 py-0.5">FLAGGED</span>}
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

// ─── MITRE ATT&CK for ICS table ────────────────────────────────────────────

const MITRE_TECHNIQUES = [
  {
    id: "T0869",
    name: "Standard Application Layer Protocol",
    tactic: "Command & Control",
    desc: "Adversaries abuse OT protocols (Modbus, DNP3, EtherNet/IP) for C2 or destructive writes. Unauthorized function codes are the tell.",
    receipt: "NDR-CR",
    color: "text-red-400 border-red-500/30",
  },
  {
    id: "T0866",
    name: "Exploitation of Remote Services",
    tactic: "Initial Access / Lateral Movement",
    desc: "Attacker exploits internet-facing HMI or DMZ services to pivot into the supervisory zone. DMZ configuration drift signals compromise.",
    receipt: "DMZ-CR",
    color: "text-orange-400 border-orange-500/30",
  },
  {
    id: "T0812",
    name: "Default Credentials",
    tactic: "Lateral Movement",
    desc: "After gaining initial foothold on EWS, attacker connects to other L2 hosts using vendor default credentials — new east-west pairs appear.",
    receipt: "EWT-CR",
    color: "text-yellow-400 border-yellow-500/30",
  },
  {
    id: "T0884",
    name: "Connection Proxy",
    tactic: "Command & Control",
    desc: "The OT historian or OPC proxy is repurposed as a C2 relay, tunneling large outbound data volumes through the DMZ on approved ports.",
    receipt: "ZEF-CR",
    color: "text-violet-400 border-violet-500/30",
  },
  {
    id: "T0814",
    name: "Denial of Control",
    tactic: "Inhibit Response Function",
    desc: "Attacker sends unauthorized write/control function codes to PLCs to prevent operators from correcting a dangerous process state.",
    receipt: "NDR-CR + DMZ-CR",
    color: "text-red-400 border-red-500/30",
  },
];

// ─── Live demo ─────────────────────────────────────────────────────────────

type Scenario = "clean" | "protocol_anomaly" | "lateral_move" | "exfiltration";

interface DemoResult {
  ndr: NdrReceipt;
  dmz: DmzReceipt;
  ewt: EwtReceipt;
  zef: ZefReceipt;
  totalMs: number;
}

const SCENARIO_META: Record<Scenario, { label: string; color: string; desc: string }> = {
  clean:            { label: "All clear",           color: "border-primary/40 text-primary",       desc: "No anomalies — all receipts PASS" },
  protocol_anomaly: { label: "Protocol anomaly",    color: "border-red-500/40 text-red-400",        desc: "Modbus FC=6 Write on a read-only segment (T0869)" },
  lateral_move:     { label: "Lateral movement",    color: "border-orange-500/40 text-orange-400",  desc: "EWS connecting to RTU directly, bypassing SCADA (T0812)" },
  exfiltration:     { label: "Exfiltration attempt",color: "border-violet-500/40 text-violet-400",  desc: "Historian pushing 240 MB/min to external IP (T0884)" },
};

function LiveDemo() {
  const [result, setResult] = useState<DemoResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<Scenario>("clean");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-nd-demo-key-2026";

    // ── NDR-CR ────────────────────────────────────────────────────────────
    const ndr = await issueNdrReceipt(key, {
      sensorId: "IDS-SENSOR-L2-NW-001",
      protocol: "Modbus/TCP",
      observedFuncCode: scenario === "protocol_anomaly" ? "FC=6 Write Single Register" : "FC=3 Read Holding Registers",
      allowedFuncCodes: ["FC=3 Read Holding Registers", "FC=1 Read Coils", "FC=4 Read Input Registers"],
      pktSrcIp: "10.2.1.44",
      pktDstIp: "10.1.0.12",
      prevNdrTag: "0000000000000000",
    });

    // ── DMZ-CR ────────────────────────────────────────────────────────────
    const observedHash = scenario === "lateral_move"
      ? "config-hash-DRIFTED-new-RDP-listener"
      : "config-hash-baseline-stable-v3.1.0";

    const dmz = await issueDmzReceipt(key, {
      dmzHostId: "DMZ-HISTORIAN-PROXY-01",
      observedConfigHash: observedHash,
      expectedConfigHash: "config-hash-baseline-stable-v3.1.0",
      runningServices: scenario === "lateral_move"
        ? ["opcua-proxy:4840", "syslog-forwarder:6514", "rdp:3389"]
        : ["opcua-proxy:4840", "syslog-forwarder:6514"],
      approvedServices: ["opcua-proxy:4840", "syslog-forwarder:6514"],
      prevDmzTag: ndr.ndrTag,
    });

    // ── EWT-CR ────────────────────────────────────────────────────────────
    const approvedPairs = [
      { src: "10.2.0.10", dst: "10.2.0.11", proto: "OPC-UA" },
      { src: "10.2.0.10", dst: "10.3.0.5",  proto: "OPC-UA" },
      { src: "10.2.1.44", dst: "10.2.0.10", proto: "Modbus/TCP" },
    ];

    const ewt = await issueEwtReceipt(key, {
      srcHost: scenario === "lateral_move" ? "10.2.2.99" : "10.2.0.10",
      dstHost: "10.1.0.12",
      protocol: scenario === "lateral_move" ? "Modbus/TCP" : "OPC-UA",
      bytesTransferred: 4096,
      approvedPairs,
      prevEwtTag: dmz.dmzTag,
    });

    // ── ZEF-CR ────────────────────────────────────────────────────────────
    const outboundMB = scenario === "exfiltration" ? 240 * 1024 * 1024 : 0.8 * 1024 * 1024;

    const zef = await issueZefReceipt(key, {
      zoneId: "OT-L2-SUPERVISORY",
      outboundBytes: outboundMB,
      threshold: 10 * 1024 * 1024,   // 10 MB / window
      windowMinutes: 5,
      dstCidr: scenario === "exfiltration" ? "203.0.113.0/24" : "10.3.0.0/24",
      prevZefTag: ewt.ewtTag,
    });

    setResult({ ndr, dmz, ewt, zef, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const anyFlagged = result && (
    result.ndr.anomalyDetected ||
    result.dmz.driftDetected ||
    result.ewt.isLateralMovement ||
    result.zef.exfiltrationSuspected
  );

  return (
    <div className="space-y-5">
      {/* Scenario selector */}
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(SCENARIO_META) as [Scenario, typeof SCENARIO_META[Scenario]][]).map(([k, s]) => (
            <button
              key={k}
              onClick={() => { setScenario(k); setResult(null); }}
              className={`border rounded px-3 py-2 text-left transition-all ${scenario === k ? s.color + " bg-primary/5" : "border-border/40 text-muted-foreground hover:border-border"}`}
            >
              <div className="text-[10px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
              <div className="text-[9px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <button
        onClick={run}
        disabled={running}
        className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-sm px-6 py-3 rounded hover:bg-primary/10 transition-colors disabled:opacity-50"
      >
        {running ? "Running defense chain…" : "▶ Run Network Defense Chain"}
      </button>

      {result && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 4 receipts</span>
            {anyFlagged
              ? <span className="text-red-400">⚠ {[result.ndr.anomalyDetected && "NDR", result.dmz.driftDetected && "DMZ", result.ewt.isLateralMovement && "EWT", result.zef.exfiltrationSuspected && "ZEF"].filter(Boolean).join(" + ")} FLAGGED</span>
              : <span className="text-primary">ALL CLEAR</span>}
          </div>

          <ReceiptCard label="NDR-CR · Network Defense" tag={result.ndr.ndrTag} flagged={result.ndr.anomalyDetected}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Sensor: <span className="text-foreground">{result.ndr.sensorId}</span></div>
              <div>Protocol: <span className="text-foreground">{result.ndr.protocol}</span></div>
              <div>Observed FC: <span className={result.ndr.anomalyDetected ? "text-red-400 font-bold" : "text-foreground"}>{result.ndr.observedFuncCode}</span></div>
              <div>Allowed: <span className="text-foreground">{result.ndr.allowedFuncCodes.join(" | ")}</span></div>
              <div>Src→Dst: <span className="text-foreground">{result.ndr.pktSrcIp} → {result.ndr.pktDstIp}</span></div>
            </div>
            {result.ndr.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="DMZ-CR · DMZ Config Integrity" tag={result.dmz.dmzTag} flagged={result.dmz.driftDetected}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Host: <span className="text-foreground">{result.dmz.dmzHostId}</span></div>
              <div>Observed hash: <span className={result.dmz.driftDetected ? "text-red-400" : "text-foreground"}>{result.dmz.observedConfigHash.slice(0, 32)}…</span></div>
              <div>Expected hash: <span className="text-foreground">{result.dmz.expectedConfigHash.slice(0, 32)}…</span></div>
              {result.dmz.unexpectedServices.length > 0 && (
                <div className="flex items-center gap-1 text-red-400">
                  <AlertTriangle className="w-3 h-3" />
                  <span>Unexpected services: {result.dmz.unexpectedServices.join(", ")}</span>
                </div>
              )}
            </div>
            {result.dmz.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="EWT-CR · East-West Traffic" tag={result.ewt.ewtTag} flagged={result.ewt.isLateralMovement}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Flow: <span className={result.ewt.isLateralMovement ? "text-red-400 font-bold" : "text-foreground"}>{result.ewt.srcHost} → {result.ewt.dstHost} ({result.ewt.protocol})</span></div>
              <div>Bytes: <span className="text-foreground">{result.ewt.bytesTransferred.toLocaleString()}</span></div>
              {result.ewt.isLateralMovement && (
                <div className="text-red-400 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  Pair ∉ approved matrix — lateral movement flagged
                </div>
              )}
            </div>
            {result.ewt.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>

          <ReceiptCard label="ZEF-CR · Zone Exfiltration Fence" tag={result.zef.zefTag} flagged={result.zef.exfiltrationSuspected}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Zone: <span className="text-foreground">{result.zef.zoneId}</span></div>
              <div>Outbound: <span className={result.zef.exfiltrationSuspected ? "text-red-400 font-bold" : "text-foreground"}>{(result.zef.outboundBytes / (1024 * 1024)).toFixed(1)} MB / {result.zef.windowMinutes} min</span></div>
              <div>Threshold: <span className="text-foreground">{(result.zef.threshold / (1024 * 1024)).toFixed(0)} MB</span></div>
              <div>Dst CIDR: <span className={result.zef.exfiltrationSuspected ? "text-red-400" : "text-foreground"}>{result.zef.dstCidr}</span></div>
              {result.zef.exfiltrationSuspected && (
                <div className="text-red-400 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  +{(result.zef.overageBytes / (1024 * 1024)).toFixed(1)} MB over fence — exfiltration suspected
                </div>
              )}
            </div>
            {result.zef.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

// ─── Chain flow diagram ────────────────────────────────────────────────────

function ChainFlow() {
  const steps = [
    { code: "NDR-CR", pcm: "PCM-CIX", color: "text-red-400 border-red-500/40 bg-red-500/5",        q: "Was the OT protocol function code authorized?",       maps: "T0869 · IEC 62443 SR-6.2 · CIP-007 R4" },
    { code: "DMZ-CR", pcm: "PCM-CX",  color: "text-orange-400 border-orange-500/40 bg-orange-500/5", q: "Has the DMZ host configuration drifted from baseline?", maps: "T0866 · IEC 62443 SR-7.6 · CIP-010 R1" },
    { code: "EWT-CR", pcm: "PCM-CXI", color: "text-yellow-400 border-yellow-500/40 bg-yellow-500/5", q: "Is this east-west flow in the approved pair matrix?",    maps: "T0812 · IEC 62443 SR-5.2 · CIP-007 R3" },
    { code: "ZEF-CR", pcm: "PCM-CXII",color: "text-violet-400 border-violet-500/40 bg-violet-500/5", q: "Did outbound volume exceed the exfiltration fence?",     maps: "T0884 · IEC 62443 SR-5.2 · NIST SI-4" },
    { code: "ACM-BR", pcm: "PCM-C",   color: "text-green-400 border-green-500/40 bg-green-500/5",    q: "Bridge hash to external governance / SOC chain",        maps: "FAM-AC · GP-#217 · NIST GOVERN 6.2" },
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

// ─── Innovations table ─────────────────────────────────────────────────────

const INNOVATIONS = [
  {
    code: "NDR-CR", pcm: "PCM-CIX", gp: "#218",
    title: "Network Defense Receipt",
    math: "ndrTag = HMAC(key, sensorId ∥ protocol ∥ observedFC ∥ allowedSetHash ∥ anomalyDetected ∥ pktHash ∥ issuedAt ∥ prevNdrTag)",
    theorems: ["NDR.1 anomaly detection", "NDR.2 packet hash binding", "NDR.3 chain integrity", "NDR.4 sensor identity"],
    standards: ["ISA/IEC 62443-3-3 SR-6.2", "NERC CIP-007-6 R4", "NIST 800-82 SI-4"],
    mitre: "T0869",
  },
  {
    code: "DMZ-CR", pcm: "PCM-CX", gp: "#219",
    title: "DMZ Configuration Integrity Receipt",
    math: "dmzTag = HMAC(key, dmzHostId ∥ observedConfigHash ∥ expectedConfigHash ∥ driftDetected ∥ unexpectedServices ∥ configDelta ∥ issuedAt ∥ prevDmzTag)",
    theorems: ["DMZ.1 config binding", "DMZ.2 drift detection", "DMZ.3 service manifest", "DMZ.4 chain integrity"],
    standards: ["ISA/IEC 62443-3-3 SR-7.6", "NERC CIP-010-4 R1", "NIST 800-82 CM-2/CM-7"],
    mitre: "T0866",
  },
  {
    code: "EWT-CR", pcm: "PCM-CXI", gp: "#220",
    title: "East-West Traffic Binding Receipt",
    math: "ewtTag = HMAC(key, srcHost ∥ dstHost ∥ protocol ∥ bytesTransferred ∥ isLateralMovement ∥ pairHash ∥ approvedPairsHash ∥ issuedAt ∥ prevEwtTag)",
    theorems: ["EWT.1 flow binding", "EWT.2 lateral movement detection", "EWT.3 volume binding", "EWT.4 chain integrity"],
    standards: ["ISA/IEC 62443-3-3 SR-5.2", "NERC CIP-007-6 R3", "NIST 800-82 SC-7"],
    mitre: "T0812",
  },
  {
    code: "ZEF-CR", pcm: "PCM-CXII", gp: "#221",
    title: "Zone Exfiltration Fence Receipt",
    math: "zefTag = HMAC(key, zoneId ∥ outboundBytes ∥ threshold ∥ windowMinutes ∥ exfiltrationSuspected ∥ volumeHash ∥ issuedAt ∥ prevZefTag)",
    theorems: ["ZEF.1 volume binding", "ZEF.2 threshold binding", "ZEF.3 destination binding", "ZEF.4 chain integrity"],
    standards: ["ISA/IEC 62443-3-3 SR-5.2", "NERC CIP-007-6 R4", "NIST 800-82 SI-4"],
    mitre: "T0884",
  },
];

// ─── Page ──────────────────────────────────────────────────────────────────

export default function OtNetworkDefense() {
  const [openInv, setOpenInv] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            FAM-ND · GP-#218–#221 · GUARDIAN POSSE, LLC
          </span>
          <Link href="/ot-compliance-l2"
            className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">
            ← OT Compliance L2
          </Link>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-5xl">

        {/* Hero */}
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <ShieldAlert className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">
              FAM-ND · GP-#218–#221 · Proposed
            </span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            OT Network<br />
            <span className="text-primary">Defense</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            Proving the attack happened — not just that the zone was configured correctly before it.
          </p>
        </div>

        {/* The gap */}
        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40 mb-5">
            <p className="text-base leading-relaxed text-foreground mb-3">
              The Level 2 segmentation checklist proves the <strong>zone was designed correctly</strong>.
              The CNTA topology anchor proves the <strong>network configuration matched the baseline</strong>.
            </p>
            <p className="text-base leading-relaxed text-foreground mb-4">
              Neither proves anything about what happened during the attack window. An adversary who
              gets into L2 — through a phishing email to an EWS operator, an unpatched HMI, or a
              stolen VPN credential — can cause damage that leaves no evidence in the segmentation
              posture at all. The damage shows up in traffic.
            </p>
            <div className="grid md:grid-cols-4 gap-3">
              {[
                { icon: <Zap className="w-4 h-4" />, label: "Protocol anomaly", desc: "Unauthorized function code sent to a PLC — no firewall rule violation, just the wrong Modbus FC." },
                { icon: <Activity className="w-4 h-4" />, label: "DMZ drift", desc: "Malware installs a new listener on the historian proxy — the segmentation rules still match, but the host is now exfiltrating." },
                { icon: <Network className="w-4 h-4" />, label: "Lateral movement", desc: "EWS connects directly to RTU using default credentials — a new east-west pair that was never in the approved matrix." },
                { icon: <ShieldAlert className="w-4 h-4" />, label: "Exfiltration", desc: "Historian pushes 240 MB/min to an external IP over OPC UA port 4840 — the allowed port, the wrong destination." },
              ].map(item => (
                <div key={item.label} className="border border-border/40 rounded p-3">
                  <div className="flex items-center gap-2 text-primary mb-1.5">{item.icon}<span className="text-xs font-mono uppercase tracking-widest font-bold">{item.label}</span></div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            FAM-ND adds four HMAC-chained receipts that seal the <em>traffic evidence</em> from each
            of these attack patterns — tamper-evident at the exact tick of the event, unchainable
            from any previous clean state.
          </p>
        </section>

        {/* Two-column: chain flow + live demo */}
        <div className="grid lg:grid-cols-2 gap-10 mb-14">
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">
              Defense receipt chain
            </p>
            <ChainFlow />
          </section>

          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">
              Live browser demo — WebCrypto HMAC-SHA-256
            </p>
            <LiveDemo />
          </section>
        </div>

        {/* MITRE ATT&CK for ICS */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">
            MITRE ATT&CK for ICS — technique → receipt mapping
          </p>
          <div className="space-y-2">
            {MITRE_TECHNIQUES.map(t => (
              <div key={t.id} className={`border rounded-lg p-4 ${t.color}`}>
                <div className="flex items-start gap-4">
                  <div className="shrink-0">
                    <span className="text-[10px] font-mono font-bold">{t.id}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-3 mb-1 flex-wrap">
                      <span className="text-sm font-bold text-foreground">{t.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] font-mono border border-border/40 rounded px-1.5 py-0.5 text-muted-foreground">{t.tactic}</span>
                        <span className="text-[10px] font-mono font-bold">{t.receipt}</span>
                      </div>
                    </div>
                    <p className="text-[11px] font-mono text-muted-foreground leading-relaxed">{t.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Innovations */}
        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-ND</p>
          <div className="space-y-3">
            {INNOVATIONS.map(inv => (
              <div key={inv.code} className="border border-border/60 rounded-lg overflow-hidden">
                <button
                  onClick={() => setOpenInv(openInv === inv.code ? null : inv.code)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-primary/5 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <span className="text-[10px] font-mono text-muted-foreground">{inv.pcm}</span>
                    <span className="text-sm font-mono uppercase tracking-widest text-primary font-bold">{inv.code}</span>
                    <span className="text-sm text-foreground">{inv.title}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[9px] font-mono text-muted-foreground border border-border/30 rounded px-1.5 py-0.5">MITRE {inv.mitre}</span>
                    <span className="text-[10px] font-mono text-muted-foreground">GP-{inv.gp} · Proposed</span>
                    {openInv === inv.code ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                  </div>
                </button>
                {openInv === inv.code && (
                  <div className="px-5 pb-5 border-t border-border/60 pt-4 space-y-4">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">HMAC construction</p>
                      <pre className="bg-background/60 border border-border/40 rounded p-3 text-[11px] font-mono text-primary whitespace-pre-wrap leading-relaxed">{inv.math}</pre>
                    </div>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Theorems</p>
                        {inv.theorems.map(th => (
                          <div key={th} className="flex items-center gap-2 text-[10px] font-mono text-primary mb-1">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />{th}
                          </div>
                        ))}
                      </div>
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Standards mapping</p>
                        {inv.standards.map(s => (
                          <div key={s} className="text-[10px] font-mono text-muted-foreground mb-1">{s}</div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Kojie-Tools Engineering Bridge */}
        <section className="mb-14">
          <div className="border-t border-border/40 pt-8">
            <div className="flex items-center gap-3 mb-2">
              <a href="/kojie-tools/pcm-evidence-connector" className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-primary hover:text-primary/80 transition-colors">
                Kojie-Tools Engineering Calculators <ExternalLink className="w-3 h-3" />
              </a>
              <span className="text-[10px] font-mono text-muted-foreground">— OT network baselines that feed the PCM chain</span>
            </div>
            <p className="text-xs text-muted-foreground mb-5 leading-relaxed max-w-2xl">
              NDR-CR, EWT-CR, and ZEF-CR seal anomalies against a normal baseline.
              These calculators establish that baseline — scan cycle timing, approved protocol
              utilization, and authorized east-west device pairs — before you seal the first receipt.
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: "Modbus RTU Timing",       href: "/kojie-tools/modbus-rtu-timing",      receipt: "NDR-CR",  desc: "Baud · registers · stations → normal scan cycle time · inter-packet gap baseline for anomaly detection" },
                { label: "SCADA Tag Bandwidth",     href: "/kojie-tools/scada-tag-bandwidth",    receipt: "ZEF-CR",  desc: "OPC-UA · DNP3 · Modbus TCP utilization → approved Mbps/zone → exfiltration fence threshold" },
                { label: "Industrial Ethernet Calc",href: "/kojie-tools/industrial-ethernet",    receipt: "EWT-CR",  desc: "EtherNet/IP · PROFINET · EtherCAT approved device pairs → east-west traffic pair matrix" },
                { label: "RS-485 Bus Design",       href: "/kojie-tools/rs485-bus-design",       receipt: "NDR-CR",  desc: "TIA/EIA-485 · node address range · termination → authorized address set per field segment" },
                { label: "IEC 62443 SL Assessor",   href: "/kojie-tools/iec62443-sl-assessor",  receipt: "FAM-ND",  desc: "Zone/conduit Target SL vs Achieved SL · weakest-link → required NDR/DMZ/EWT/ZEF controls" },
                { label: "PQC Inventory & Math-Map",href: "/kojie-tools/pqc-inventory",          receipt: "FAM-ND",  desc: "OT/SCADA crypto inventory · DNP3 SAv6 · OPC-UA TLS quantum risk → HNDL score per historian link" },
              ].map(t => (
                <a key={t.href} href={t.href}
                  className="group border border-border/40 rounded-lg p-4 hover:border-red-500/30 hover:bg-red-500/5 transition-all block">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-foreground group-hover:text-red-400 transition-colors">{t.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] font-mono border border-red-500/40 text-red-400 rounded px-1.5 py-0.5">{t.receipt}</span>
                      <ExternalLink className="w-3 h-3 text-muted-foreground" />
                    </div>
                  </div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{t.desc}</p>
                </a>
              ))}
            </div>
            <div className="mt-4 p-4 border border-border/40 rounded-lg bg-background/40">
              <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">
                <span className="text-foreground font-bold">Full calc → receipt mapping</span> — All PCM families and their engineering calculator connections in the{" "}
                <a href="/kojie-tools/pcm-evidence-connector" className="text-primary hover:underline">
                  PCM Evidence Connector →
                </a>
              </p>
            </div>
          </div>
        </section>

        {/* CTA footer */}
        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <Link href="/ot-compliance-l2"
            className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">
            OT Compliance L2 →
          </Link>
          <Link href="/zeroclaw"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            ZeroClaw Cybersecurity →
          </Link>
          <Link href="/scada-chain"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            SCADA Chain →
          </Link>
          <Link href="/pcm-authority-continuity"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            Authority Continuity (ACM-BR) →
          </Link>
          <a href="/guardian-qs"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            Guardian Posse QS →
          </a>
        </section>
      </div>
    </div>
  );
}
