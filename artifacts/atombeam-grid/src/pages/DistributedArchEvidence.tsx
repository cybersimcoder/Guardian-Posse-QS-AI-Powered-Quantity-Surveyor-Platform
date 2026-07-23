/**
 * /distributed-arch — FAM-DA: Distributed Architecture Evidence Family
 * Guardian Posse, LLC · GP-#238–#241
 */

import { useState } from "react";
import { Link } from "wouter";
import {
  Globe, CheckCircle2, XCircle, ChevronDown, ChevronRight,
  AlertTriangle, Radio, Database, Clock, ExternalLink,
} from "lucide-react";
import {
  issueSitReceipt, issueRepReceipt, issueWanReceipt, issueSynReceipt,
  type SitReceipt, type RepReceipt, type WanReceipt, type SynReceipt,
} from "@/lib/pcmDistributedArch";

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

function ChainFlow() {
  const steps = [
    { code: "WAN-CR",  pcm: "PCM-CXXXV",  color: "text-primary border-primary/40 bg-primary/5",          q: "Approved WAN topology — MPLS/SD-WAN circuits, inter-site firewall rules, latency bounds", maps: "#240 · NERC CIP-005-6 R1 · ISA 62443-3-3 SR 5.2" },
    { code: "SIT-CR",  pcm: "PCM-CXXXIII", color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/5",        q: "Site identity sealed — topology hash, active PCM chain heads, site key fingerprint", maps: "#238 · NERC CIP-002-5 R1 · ISA 62443-3-2 §4.1" },
    { code: "REP-CR",  pcm: "PCM-CXXXIV",  color: "text-blue-400 border-blue-500/40 bg-blue-500/5",        q: "Replication integrity — source SIT-CR, data window, row count, content hash", maps: "#239 · NERC CIP-007-6 R3 · NIST SP 800-82 AU-9" },
    { code: "SYN-CR",  pcm: "PCM-CXXXVI",  color: "text-green-400 border-green-500/40 bg-green-500/5",     q: "Cross-site time sync — NTP source, max drift, per-site sync state all chained", maps: "#241 · NERC CIP-002-5 · IEEE 1588 PTP · NIST SP 800-82 AU-8" },
    { code: "∑ INC-CR", pcm: "Cross-site",  color: "text-violet-400 border-violet-500/40 bg-violet-500/5", q: "Distributed attack correlation — site SIT-CR + SYN-CR enables multi-site incident timeline", maps: "FAM-IR × FAM-DA · ICS-CERT AA22-110A" },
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

type DaScenario = "clean" | "site_compromise" | "replication_tamper" | "sync_skew";
const DA_SCENARIOS: Record<DaScenario, { label: string; color: string; desc: string }> = {
  clean:              { label: "4-site pipeline healthy",    color: "border-primary/40 text-primary",       desc: "All 4 pump stations receipted — SIT/REP/WAN/SYN clean" },
  site_compromise:    { label: "Site 3 compromised",         color: "border-red-500/40 text-red-400",        desc: "Site 3 L2 topology modified — rogue RTU added, SIT.2 diverges" },
  replication_tamper: { label: "Historian tampered",         color: "border-orange-500/40 text-orange-400",  desc: "Pressure anomaly rows deleted before replication (REP.4 fails)" },
  sync_skew:          { label: "NTP skew — Site 5",          color: "border-violet-500/40 text-violet-400",  desc: "Site 5 NTP drift 847ms > 500ms max — cross-site correlation invalidated (SYN.4 fails)" },
};

interface DaResult { wan: WanReceipt; sit: SitReceipt; rep: RepReceipt; syn: SynReceipt; totalMs: number; }

function LiveDemo() {
  const [result, setResult] = useState<DaResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<DaScenario>("clean");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-da-demo-key-2026";

    const siteCompromise = scenario === "site_compromise";
    const repTamper = scenario === "replication_tamper";
    const syncSkew = scenario === "sync_skew";

    const sites = ["PUMP-STATION-01", "PUMP-STATION-02", "PUMP-STATION-03", "PUMP-STATION-04"];

    const wan = await issueWanReceipt(key, {
      architectureId: "ARCH-PIPELINE-SECTION-A",
      sites,
      circuitTopologyDescription: "MPLS-VPN hub-spoke: CENTRAL-HUB → PS-01/PS-02/PS-03/PS-04 via AT&T MPLS · QoS DSCP EF for SCADA/DNP3 · IPsec AES-256 overlay · SD-WAN backup via LTE-failover",
      approvedInterSiteRules: [
        "ALLOW-PS01-TO-CENTRAL:DNP3-20000-NORTH", "ALLOW-PS02-TO-CENTRAL:DNP3-20000-NORTH",
        "ALLOW-PS03-TO-CENTRAL:DNP3-20000-NORTH", "ALLOW-PS04-TO-CENTRAL:DNP3-20000-NORTH",
        "ALLOW-CENTRAL-TO-ALL:NTP-123-SOUTH", "ALLOW-CENTRAL-TO-ALL:MGMT-SSH-22-SOUTH",
      ],
      maxLatencyMs: 75,
      encryptionStandard: "IPsec-IKEv2-AES-256-SHA-384",
      prevWanTag: "0000000000000000",
    });

    const topoDesc = siteCompromise
      ? "PLC-L1-PS03|Rockwell 1756-L85E|FW:33.011|zones:L0-Field,L1-Control,L2-SCADA|io:32AI,16AO,64DI,32DO|ROGUE-RTU-ADDED:RTU-L0-COMPRESSOR-7-no-CFG-CR"
      : "PLC-L1-PS03|Rockwell 1756-L85E|FW:33.011|zones:L0-Field,L1-Control,L2-SCADA|io:32AI,16AO,64DI,32DO";

    const sit = await issueSitReceipt(key, {
      siteId: "PUMP-STATION-03",
      siteName: "PS-03 Booster Station · Mile Marker 47.2",
      siteType: "PUMP-STATION",
      physicalLocation: "34.052235,-118.243683",
      topologyDescription: topoDesc,
      activeChainHeads: ["cnta-ps03-2026-07-01", "ndrcr-last-clean-2026-07-13", "cfgcr-ps03-plc-2026-07-10"],
      siteKeyFingerprint: "SHA256:ps03-site-key-fingerprint-2026-07-01",
      prevSitTag: wan.wanTag,
    });

    const cleanContent = "PS03-HISTORIAN|2026-07-14T00:00:00Z→2026-07-14T14:00:00Z|tags:PT-115,FT-201,TT-308,PT-220,FT-420|rowcount:156847|all-values-in-normal-process-range";
    const tamperedContent = "PS03-HISTORIAN|2026-07-14T00:00:00Z→2026-07-14T14:00:00Z|tags:PT-115,FT-201,TT-308,PT-220,FT-420|rowcount:156847|PT-115-14:22-ANOMALY-ROWS-DELETED";

    const rep = await issueRepReceipt(key, {
      replicationId: "REP-PS03-TO-CENTRAL-2026-07-14-14H",
      sourceSiteId: "PUMP-STATION-03",
      sourceSitTag: sit.sitTag,
      destSiteId: "CENTRAL-HISTORIAN",
      dataWindowStart: "2026-07-14T00:00:00Z",
      dataWindowEnd: "2026-07-14T14:00:00Z",
      rowCount: 156847,
      dataContentSample: repTamper ? tamperedContent : cleanContent,
      prevRepTag: sit.sitTag,
    });

    const syn = await issueSynReceipt(key, {
      architectureId: "ARCH-PIPELINE-SECTION-A",
      primaryNtpSource: "GPS-GRANDMASTER-CENTRAL · Stratum 1 · IEEE 1588 PTP",
      maxDriftMs: 500,
      siteStates: [
        { siteId: "PUMP-STATION-01", ntpDriftMs: 12,  lastSyncUtc: "2026-07-14T14:29:55Z", syncSource: "PTP-GPS-GRANDMASTER" },
        { siteId: "PUMP-STATION-02", ntpDriftMs: 18,  lastSyncUtc: "2026-07-14T14:29:58Z", syncSource: "PTP-GPS-GRANDMASTER" },
        { siteId: "PUMP-STATION-03", ntpDriftMs: 31,  lastSyncUtc: "2026-07-14T14:29:52Z", syncSource: "PTP-GPS-GRANDMASTER" },
        { siteId: "PUMP-STATION-04", ntpDriftMs: syncSkew ? 847 : 22, lastSyncUtc: "2026-07-14T14:29:49Z", syncSource: syncSkew ? "FALLBACK-NTP-POOL-UNRELIABLE" : "PTP-GPS-GRANDMASTER" },
      ],
      prevSynTag: rep.repTag,
    });

    setResult({ wan, sit, rep, syn, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const hasFail = result && [
    ...result.sit.theorems, ...result.rep.theorems, ...result.syn.theorems
  ].some(t => t.verdict === "FAIL");

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario — 4-site pipeline</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(DA_SCENARIOS) as [DaScenario, typeof DA_SCENARIOS[DaScenario]][]).map(([k, s]) => (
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
        {running ? "Running distributed architecture chain…" : "▶ Run Distributed Architecture Chain"}
      </button>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 4 receipts · 4 sites</span>
            {hasFail ? <span className="text-red-400">⚠ ARCHITECTURE FLAG</span> : <span className="text-primary">ALL SITES CLEAN</span>}
          </div>
          <ReceiptCard label="WAN-CR · WAN Topology" tag={result.wan.wanTag}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Architecture: <span className="text-foreground">{result.wan.architectureId}</span></div>
              <div>Sites: <span className="text-foreground">{result.wan.sites.join(" · ")}</span></div>
              <div>Max latency: <span className="text-foreground">{result.wan.maxLatencyMs}ms</span></div>
              <div>Encryption: <span className="text-primary">{result.wan.encryptionStandard}</span></div>
            </div>
            {result.wan.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="SIT-CR · Site Identity (PS-03)" tag={result.sit.sitTag} flagged={result.sit.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Site: <span className="text-foreground">{result.sit.siteName}</span></div>
              <div>Type: <span className="text-foreground">{result.sit.siteType}</span></div>
              <div>Topology hash: <span className={result.sit.theorems.some(t => t.id === "SIT.2" && t.verdict === "FAIL") ? "text-red-400 font-bold" : "text-primary"}>{result.sit.topologyHash}</span></div>
              <div>Chain heads: <span className="text-foreground">{result.sit.activeChainHeadsHash}</span></div>
            </div>
            {result.sit.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="REP-CR · Replication Integrity" tag={result.rep.repTag} flagged={result.rep.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Source → Dest: <span className="text-foreground">{result.rep.sourceSiteId} → {result.rep.destSiteId}</span></div>
              <div>Rows: <span className="text-foreground">{result.rep.rowCount.toLocaleString()}</span></div>
              <div>Content hash: <span className={result.rep.theorems.some(t => t.id === "REP.4" && t.verdict === "FAIL") ? "text-red-400 font-bold" : "text-primary"}>{result.rep.contentHash}</span></div>
              <div>Window: <span className="text-foreground">{result.rep.dataWindowStart.slice(11,19)} → {result.rep.dataWindowEnd.slice(11,19)} UTC</span></div>
            </div>
            {result.rep.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="SYN-CR · Cross-Site Time Sync" tag={result.syn.synTag} flagged={result.syn.outOfBoundSites.length > 0}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>NTP source: <span className="text-foreground">{result.syn.primaryNtpSource.slice(0, 40)}</span></div>
              <div>Max drift: <span className="text-foreground">{result.syn.maxDriftMs}ms</span></div>
              <div>Sites monitored: <span className="text-foreground">{result.syn.siteCount}</span></div>
              {result.syn.outOfBoundSites.length > 0 && <div>⚠ Out-of-bound: <span className="text-red-400 font-bold">{result.syn.outOfBoundSites.join(", ")}</span></div>}
            </div>
            {result.syn.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

const INNOVATIONS = [
  { code: "SIT-CR", pcm: "PCM-CXXXIII", gp: "#238", title: "Site Identity Receipt",
    math: "sitTag = HMAC(key, siteId ∥ siteType ∥ physicalLocation ∥ topologyHash ∥ activeChainHeadsHash ∥ siteKeyFingerprint ∥ issuedAt ∥ prevSitTag)",
    theorems: ["SIT.1 site ID binding", "SIT.2 topology binding", "SIT.3 chain heads binding", "SIT.4 site key binding", "SIT.5 chain integrity"],
    regs: ["NERC CIP-002-5 R1 (multi-site BCS ID)", "ISA/IEC 62443-3-2 §4.1", "NIST SP 800-82 RA-2", "CMMC CM.2.061 (per-site baseline)"],
  },
  { code: "REP-CR", pcm: "PCM-CXXXIV", gp: "#239", title: "Replication Integrity Receipt",
    math: "repTag = HMAC(key, replicationId ∥ sourceSitTag ∥ destSiteId ∥ dataWindowStart ∥ dataWindowEnd ∥ rowCount ∥ contentHash ∥ issuedAt ∥ prevRepTag)",
    theorems: ["REP.1 source site binding", "REP.2 window binding", "REP.3 row count binding", "REP.4 content hash binding", "REP.5 chain integrity"],
    regs: ["NERC CIP-007-6 R3 (event log preservation)", "ISA/IEC 62443-3-3 SR 6.1", "NIST SP 800-82 AU-9", "ICS-CERT AA22-110A"],
  },
  { code: "WAN-CR", pcm: "PCM-CXXXV", gp: "#240", title: "WAN Topology Receipt",
    math: "wanTag = HMAC(key, architectureId ∥ sitePairHash ∥ circuitTopologyHash ∥ approvedRulesHash ∥ maxLatencyMs ∥ issuedAt ∥ prevWanTag)",
    theorems: ["WAN.1 site pair binding", "WAN.2 circuit topology binding", "WAN.3 firewall rules binding", "WAN.4 latency binding", "WAN.5 chain integrity"],
    regs: ["NERC CIP-005-6 R1 (distributed ESP)", "ISA/IEC 62443-3-3 SR 5.2", "NIST SP 800-82 SC-7/SC-8", "CMMC SC.3.177 (WAN encryption)"],
  },
  { code: "SYN-CR", pcm: "PCM-CXXXVI", gp: "#241", title: "Cross-Site Synchronization Receipt",
    math: "synTag = HMAC(key, architectureId ∥ ntpSource ∥ maxDriftMs ∥ siteStateHash ∥ issuedAt ∥ prevSynTag)",
    theorems: ["SYN.1 NTP source binding", "SYN.2 drift bound binding", "SYN.3 per-site state hash", "SYN.4 out-of-bound detection", "SYN.5 chain integrity"],
    regs: ["NERC CIP-002-5 (timestamped BES events)", "ISA/IEC 62443-3-3 SR 6.2", "NIST SP 800-82 AU-8", "IEEE 1588 PTP"],
  },
];

export default function DistributedArchEvidence() {
  const [openInv, setOpenInv] = useState<string | null>(null);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">FAM-DA · GP-#238–#241 · GUARDIAN POSSE, LLC</span>
          <Link href="/it-ot-bridge" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">← IT/OT Bridge (FAM-IT)</Link>
        </div>
      </div>
      <div className="container mx-auto px-6 py-16 max-w-5xl">
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Globe className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FAM-DA · GP-#238–#241 · Proposed</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            Distributed Architecture<br /><span className="text-primary">Evidence</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            A distributed attack across 8 pipeline stations looks like 8 unrelated anomalies — unless every site's identity, replication, WAN topology, and time state is chained to a single architecture receipt.
          </p>
        </div>

        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40 mb-5">
            <p className="text-base leading-relaxed mb-3">
              Every PCM chain built so far is site-scoped. CNTA seals one facility's L2 topology. FAM-ND defends one facility's traffic. FAM-IR closes one facility's incident.
            </p>
            <p className="text-base leading-relaxed mb-4">
              A NERC-reportable pipeline incident hits 4 compressor stations. Dragos tracks the actor doing reconnaissance at Stations 1, 5, and 7 the week before the execution at Station 3. The historian replication from Station 3 had the pressure anomaly rows deleted before they reached the central historian. Station 4's NTP was skewed 847ms — making cross-site timestamp correlation impossible. Without FAM-DA, these are 4 isolated events with no provable relationship.
            </p>
            <div className="grid md:grid-cols-4 gap-3">
              {[
                { icon: <Globe className="w-4 h-4" />, label: "Siloed evidence",      desc: "Each site's PCM chain is an island. Multi-site attack patterns are invisible without a cross-site identity binding." },
                { icon: <Database className="w-4 h-4" />, label: "Historian cover-up", desc: "Process anomaly rows deleted at the source site before replication. Central historian shows a clean record. REP.4 content hash binding detects this." },
                { icon: <Radio className="w-4 h-4" />, label: "WAN interception",      desc: "Rogue node inserted in MPLS path between Station 3 and the central hub. WAN.2 circuit topology binding detects the path deviation." },
                { icon: <Clock className="w-4 h-4" />, label: "NTP manipulation",      desc: "Station 4 NTP source redirected to an adversary-controlled server. Timestamps off by 847ms. SYN.4 flags the site — cross-site correlation invalidated." },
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
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Distributed architecture evidence chain</p>
            <ChainFlow />
          </section>
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Live browser demo — 4-site pipeline · WebCrypto</p>
            <LiveDemo />
          </section>
        </div>

        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-DA</p>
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

        <section className="mb-14">
          <div className="border-t border-border/40 pt-8">
            <div className="flex items-center gap-3 mb-2">
              <a href="/kojie-tools/pcm-evidence-connector" className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-primary hover:text-primary/80 transition-colors">
                Kojie-Tools Engineering Calculators <ExternalLink className="w-3 h-3" />
              </a>
              <span className="text-[10px] font-mono text-muted-foreground">— Multi-site capacity and topology inputs</span>
            </div>
            <p className="text-xs text-muted-foreground mb-5 leading-relaxed max-w-2xl">
              WAN-CR's bandwidth and latency bounds feed from SCADA tag bandwidth calculations. SIT-CR's per-site availability target feeds from MTBF/MTTR. REP-CR's replication window feeds from process data volume calculations.
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: "SCADA Tag Bandwidth",     href: "/kojie-tools/scada-tag-bandwidth",    receipt: "WAN-CR", desc: "Historian replication bandwidth per site → WAN-CR maxLatencyMs and circuit capacity" },
                { label: "MTBF / MTTR / Availability",href: "/kojie-tools/mtbf-calculator",      receipt: "SIT-CR", desc: "Per-site pump station availability → SIT-CR criticality tier · distributed failover design" },
                { label: "Industrial Ethernet",      href: "/kojie-tools/industrial-ethernet",    receipt: "WAN-CR", desc: "Inter-site EtherNet/IP topology design → WAN-CR approved inter-site rules and device pairs" },
                { label: "IEC 62443 SL Assessor",   href: "/kojie-tools/iec62443-sl-assessor",   receipt: "WAN-CR", desc: "Per-site zone/conduit SL → WAN conduit SL requirement for MPLS/SD-WAN links between sites" },
                { label: "Loop Performance Log",     href: "/kojie-tools/loop-performance-log",   receipt: "REP-CR", desc: "Per-site PID performance baseline — cross-site comparison requires REP-CR to ensure unmodified replication" },
                { label: "Modbus RTU Timing",        href: "/kojie-tools/modbus-rtu-timing",      receipt: "SYN-CR", desc: "Scan cycle timing requires NTP accuracy within IEEE 1588 PTP bounds → SYN-CR maxDriftMs input" },
              ].map(t => (
                <a key={t.href} href={t.href} className="group border border-border/40 rounded-lg p-4 hover:border-green-500/30 hover:bg-green-500/5 transition-all block">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-foreground group-hover:text-green-400 transition-colors">{t.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] font-mono border border-green-500/40 text-green-400 rounded px-1.5 py-0.5">{t.receipt}</span>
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
          <Link href="/it-ot-bridge" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">IT/OT Bridge (FAM-IT) →</Link>
          <Link href="/ot-compliance-l2" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">CNTA Baseline →</Link>
          <Link href="/incident-response-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Incident Response →</Link>
          <a href="/guardian-qs" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Guardian Posse QS →</a>
        </section>
      </div>
    </div>
  );
}
