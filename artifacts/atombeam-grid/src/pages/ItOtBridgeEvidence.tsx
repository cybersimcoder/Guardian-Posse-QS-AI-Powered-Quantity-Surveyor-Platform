/**
 * /it-ot-bridge — FAM-IT: IT/OT Bridge Evidence Family
 * Guardian Posse, LLC · GP-#234–#237
 */

import { useState } from "react";
import { Link } from "wouter";
import {
  Network, CheckCircle2, XCircle, ChevronDown, ChevronRight,
  AlertTriangle, Shield, Key, ArrowLeftRight, MonitorSmartphone, ExternalLink,
} from "lucide-react";
import {
  issueDmzReceipt, issueIamReceipt, issueDxfReceipt, issueRasReceipt,
  type DmzReceipt, type IamReceipt, type DxfReceipt, type RasReceipt,
} from "@/lib/pcmItOtBridge";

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
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-primary/5 transition-colors">
        <div className="flex items-center gap-3">
          {flagged ? <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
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
    { code: "CNTA",    pcm: "PCM-OT-III",  color: "text-primary border-primary/40 bg-primary/5",         q: "Approved L2 topology baseline — the OT network that the DMZ must protect", maps: "OT Compliance L2" },
    { code: "DMZ-CR",  pcm: "PCM-CXXIX",   color: "text-cyan-400 border-cyan-500/40 bg-cyan-500/5",       q: "L3.5 DMZ posture sealed — gateway type, protocol list, remote access policy", maps: "#234 · NERC CIP-005-6 R1 · ISA 62443-3-3 SR 5.2" },
    { code: "IAM-CR",  pcm: "PCM-CXXX",    color: "text-violet-400 border-violet-500/40 bg-violet-500/5", q: "IT/OT identity posture — AD groups, MFA state, access scope, expiry committed", maps: "#235 · NERC CIP-004-6 R4 · ISA 62443-3-3 SR 1.1/1.2" },
    { code: "DXF-CR",  pcm: "PCM-CXXXI",   color: "text-yellow-400 border-yellow-500/40 bg-yellow-500/5", q: "Data exchange fence — approved flows, directionality, volume constraints", maps: "#236 · NERC CIP-005-6 R2 · NIST SP 800-82 AC-4" },
    { code: "RAS-CR",  pcm: "PCM-CXXXII",  color: "text-orange-400 border-orange-500/40 bg-orange-500/5", q: "Remote access session sealed — VPN/jump server/vendor session hash committed", maps: "#237 · NERC CIP-005-6 R2.3 · ISA 62443-3-3 SR 1.13" },
    { code: "INC-CR",  pcm: "FAM-IR",       color: "text-red-400 border-red-500/40 bg-red-500/5",         q: "Bridge: IT credential pivot → FAM-IR incident classification at L2", maps: "FAM-IR GP-#230 · NERC CIP-008-6 R1" },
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

type ItScenario = "clean" | "credential_pivot" | "unauth_flow" | "session_tamper";
const IT_SCENARIOS: Record<ItScenario, { label: string; color: string; desc: string }> = {
  clean:            { label: "Authorized IT access",    color: "border-primary/40 text-primary",       desc: "Historian read via MFA-VPN + jump server — full chain clean" },
  credential_pivot: { label: "Credential pivot",        color: "border-red-500/40 text-red-400",        desc: "IT user MFA bypassed — threat actor using stolen credentials (IAM.3 fails)" },
  unauth_flow:      { label: "Unauthorized data flow",  color: "border-orange-500/40 text-orange-400",  desc: "Historian data routed to unauthorized cloud endpoint (DXF.3 fails)" },
  session_tamper:   { label: "Forged session",          color: "border-violet-500/40 text-violet-400",  desc: "Jump server session hash diverges — lateral movement activity substituted (RAS.3 fails)" },
};

interface ItResult { dmz: DmzReceipt; iam: IamReceipt; dxf: DxfReceipt; ras: RasReceipt; totalMs: number; }

function LiveDemo() {
  const [result, setResult] = useState<ItResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<ItScenario>("clean");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const key = "fam-it-demo-key-2026";

    const credPivot = scenario === "credential_pivot";
    const unauthFlow = scenario === "unauth_flow";
    const sessionTamper = scenario === "session_tamper";

    const dmz = await issueDmzReceipt(key, {
      dmzId: "DMZ-SITE-CENTRAL-L35",
      siteName: "Central Control Facility",
      gatewayType: "NEXT-GEN-FIREWALL",
      configDescription: "Palo Alto PA-5450 · Historian→BI NORTH-ONLY on TCP/5450 · VPN terminates at DMZ · Jump server JMP-OT-01 in DMZ segment · No southbound RDP",
      allowedProtocols: ["OPC-UA-5450-NORTH", "HISTORIAN-REP-TCP-5451-NORTH", "HTTPS-443-NORTH", "VPN-IKEv2-500-4500-NORTH"],
      remoteAccessPolicy: "MFA-VPN-PLUS-JUMP",
      cntaAnchorTag: "cnta-anchor-central-2026-07-01",
      prevDmzTag: "0000000000000000",
    });

    const iam = await issueIamReceipt(key, {
      principalId: "jsmith@corp.example.com",
      principalType: "AD-USER",
      adGroups: ["OT-REMOTE-READ", "HISTORIAN-QUERY", "JUMP-SERVER-USERS"],
      mfaState: credPivot ? "NONE" : "AUTHENTICATOR-APP",
      accessScope: "READ-HISTORIAN",
      accessExpiry: "2026-12-31T23:59:59Z",
      dmzReceiptTag: dmz.dmzTag,
      prevIamTag: dmz.dmzTag,
    });

    const approvedDests = ["historian-bi.corp.example.com:443", "powerbi.microsoft.com:443"];
    const dxf = await issueDxfReceipt(key, {
      flowId: "DXF-HIST-TO-BI-001",
      flowName: "Historian → Business Intelligence",
      sourceZone: "L3-OPERATIONS",
      destZone: "L4-ENTERPRISE",
      flowDirection: "NORTH-ONLY",
      approvedDestinations: unauthFlow ? [...approvedDests, "cloud-exfil.adversary-c2.io:443"] : approvedDests,
      volumeConstraintMbps: 2.5,
      protocol: "OPC-UA-AGGREGATED-HTTPS",
      iamReceiptTag: iam.iamTag,
      prevDxfTag: iam.iamTag,
    });

    const legitActivity = "Read PT-115,FT-201,TT-308 historian values · 14:30–14:45 UTC · 1,847 tag reads · no write commands";
    const ras = await issueRasReceipt(key, {
      sessionId: "RAS-2026-07-14-JMP-0041",
      iamReceiptTag: iam.iamTag,
      sessionType: "JUMP-SERVER",
      entryPoint: sessionTamper ? "corporate-wifi-BYOD-unmanaged" : "MFA-VPN-gateway-vpn.corp.example.com",
      sessionScope: "READ-HISTORIAN",
      sessionActivitySummary: sessionTamper
        ? "THREAT-ACTOR: lateral movement HMI-OPS1 → RTU-L1-UNIT3 · Modbus FC=6 write PT-115 setpoint · credential harvest · persistence via scheduled task"
        : legitActivity,
      durationMinutes: sessionTamper ? 187 : 15,
      prevRasTag: dxf.dxfTag,
    });

    setResult({ dmz, iam, dxf, ras, totalMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const hasFail = result && [
    ...result.iam.theorems, ...result.dxf.theorems, ...result.ras.theorems
  ].some(t => t.verdict === "FAIL");

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Select scenario</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.entries(IT_SCENARIOS) as [ItScenario, typeof IT_SCENARIOS[ItScenario]][]).map(([k, s]) => (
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
        {running ? "Running IT/OT bridge chain…" : "▶ Run IT/OT Bridge Chain"}
      </button>
      {result && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>CHAIN COMPLETE — {result.totalMs}ms · 4 receipts</span>
            {hasFail ? <span className="text-red-400">⚠ BOUNDARY BREACH</span> : <span className="text-primary">AUTHORIZED</span>}
          </div>
          <ReceiptCard label="DMZ-CR · Industrial DMZ Posture" tag={result.dmz.dmzTag}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>DMZ ID: <span className="text-foreground">{result.dmz.dmzId}</span></div>
              <div>Gateway: <span className="text-primary">{result.dmz.gatewayType}</span></div>
              <div>Remote access: <span className="text-foreground">{result.dmz.remoteAccessPolicy}</span></div>
              <div>Protocols: <span className="text-foreground">{result.dmz.allowedProtocols.length}</span> approved</div>
            </div>
            {result.dmz.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="IAM-CR · Identity & Access" tag={result.iam.iamTag} flagged={result.iam.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Principal: <span className="text-foreground">{result.iam.principalId}</span></div>
              <div>MFA: <span className={result.iam.mfaState === "NONE" ? "text-red-400 font-bold" : "text-primary"}>{result.iam.mfaState}</span></div>
              <div>Scope: <span className="text-foreground">{result.iam.accessScope}</span></div>
              <div>Expires: <span className={result.iam.isExpired ? "text-red-400" : "text-foreground"}>{result.iam.accessExpiry.slice(0, 10)}</span></div>
            </div>
            {result.iam.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="DXF-CR · Data Exchange Fence" tag={result.dxf.dxfTag} flagged={result.dxf.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Flow: <span className="text-foreground">{result.dxf.flowName}</span></div>
              <div>Direction: <span className="text-foreground">{result.dxf.flowDirection}</span></div>
              <div>Destinations: <span className="text-foreground">{result.dxf.approvedDestHash}</span></div>
              <div>Volume cap: <span className="text-foreground">{result.dxf.volumeConstraintMbps} Mbps</span></div>
            </div>
            {result.dxf.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
          <ReceiptCard label="RAS-CR · Remote Access Session" tag={result.ras.rasTag} flagged={result.ras.theorems.some(t => t.verdict === "FAIL")}>
            <div className="text-[10px] font-mono text-muted-foreground space-y-1 mb-2">
              <div>Session: <span className="text-foreground">{result.ras.sessionId}</span></div>
              <div>Type: <span className="text-foreground">{result.ras.sessionType}</span></div>
              <div>Entry: <span className={result.ras.entryPoint.includes("BYOD") ? "text-orange-400 font-bold" : "text-foreground"}>{result.ras.entryPoint.slice(0, 40)}</span></div>
              <div>Duration: <span className={result.ras.durationMinutes > 60 ? "text-orange-400" : "text-foreground"}>{result.ras.durationMinutes}min</span></div>
            </div>
            {result.ras.theorems.map(t => <ThBadge key={t.id} {...t} />)}
          </ReceiptCard>
        </div>
      )}
    </div>
  );
}

const INNOVATIONS = [
  { code: "DMZ-CR", pcm: "PCM-CXXIX", gp: "#234", title: "Industrial DMZ Posture Receipt",
    math: "dmzTag = HMAC(key, dmzId ∥ gatewayType ∥ postureHash ∥ protocolsHash ∥ remoteAccessPolicy ∥ cntaAnchorTag ∥ issuedAt ∥ prevDmzTag)",
    theorems: ["DMZ.1 gateway type binding", "DMZ.2 posture hash binding", "DMZ.3 protocol list binding", "DMZ.4 remote access policy binding", "DMZ.5 chain integrity"],
    regs: ["NERC CIP-005-6 R1 (ESP)", "ISA/IEC 62443-3-3 SR 5.2", "NIST SP 800-82 SC-7", "CMMC SC.3.187 (DMZ)"],
  },
  { code: "IAM-CR", pcm: "PCM-CXXX", gp: "#235", title: "IT/OT Identity & Access Receipt",
    math: "iamTag = HMAC(key, principalId ∥ adGroupHash ∥ mfaState ∥ accessScope ∥ accessExpiry ∥ dmzReceiptTag ∥ issuedAt ∥ prevIamTag)",
    theorems: ["IAM.1 principal binding", "IAM.2 AD group hash binding", "IAM.3 MFA state binding", "IAM.4 scope binding", "IAM.5 expiry binding", "IAM.6 chain integrity"],
    regs: ["NERC CIP-004-6 R4", "ISA/IEC 62443-3-3 SR 1.1/1.2", "NIST SP 800-82 IA-2/AC-2", "CMMC IA.3.083 (MFA)"],
  },
  { code: "DXF-CR", pcm: "PCM-CXXXI", gp: "#236", title: "Data Exchange Fence Receipt",
    math: "dxfTag = HMAC(key, flowId ∥ sourceZone ∥ destZone ∥ flowDirection ∥ approvedDestHash ∥ volumeConstraintMbps ∥ iamReceiptTag ∥ issuedAt ∥ prevDxfTag)",
    theorems: ["DXF.1 source zone binding", "DXF.2 directionality binding", "DXF.3 destination binding", "DXF.4 volume constraint binding", "DXF.5 IAM chain binding", "DXF.6 chain integrity"],
    regs: ["NERC CIP-005-6 R2", "ISA/IEC 62443-3-3 SR 5.3", "NIST SP 800-82 AC-4/CA-3", "CMMC SC.1.175"],
  },
  { code: "RAS-CR", pcm: "PCM-CXXXII", gp: "#237", title: "Remote Access Session Receipt",
    math: "rasTag = HMAC(key, sessionId ∥ iamReceiptTag ∥ sessionType ∥ entryPoint ∥ sessionScope ∥ sessionHash ∥ issuedAt ∥ prevRasTag)",
    theorems: ["RAS.1 IAM chain binding", "RAS.2 session type binding", "RAS.3 session hash binding", "RAS.4 entry point binding", "RAS.5 scope binding", "RAS.6 chain integrity"],
    regs: ["NERC CIP-005-6 R2.3", "ISA/IEC 62443-3-3 SR 1.13", "NIST SP 800-82 AC-17", "CMMC AC.2.006/AC.3.021"],
  },
];

export default function ItOtBridgeEvidence() {
  const [openInv, setOpenInv] = useState<string | null>(null);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">FAM-IT · GP-#234–#237 · GUARDIAN POSSE, LLC</span>
          <Link href="/ot-network-defense" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">← OT Network Defense (FAM-ND)</Link>
        </div>
      </div>
      <div className="container mx-auto px-6 py-16 max-w-5xl">
        <div className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <Network className="w-6 h-6 text-primary" />
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-muted-foreground">FAM-IT · GP-#234–#237 · Proposed</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            IT/OT Bridge<br /><span className="text-primary">Evidence</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed italic font-serif">
            Sealing the L3.5 DMZ — because the attack didn't start at the PLC. It started with a phishing email fourteen days earlier.
          </p>
        </div>

        <section className="mb-14">
          <div className="border border-border/60 rounded-lg p-6 bg-background/40 mb-5">
            <p className="text-base leading-relaxed mb-3">
              Every chain built so far lives in the OT network. CNTA seals L2. FAM-ND defends it. FAM-CM tracks changes to it. FAM-IR responds when it's breached.
            </p>
            <p className="text-base leading-relaxed mb-4">
              None of it touches the L3.5 industrial DMZ — the single boundary between the corporate IT network and every OT asset in the facility. Dragos' 2024 OT threat report: <strong>70% of OT incidents originate in IT</strong>. A phishing email compromises an IT user. That user has an AD group that includes OT-REMOTE-READ. The VPN terminates at the DMZ. The jump server has a saved session to the SCADA HMI. At no point does this cross an L2 zone firewall — until the Modbus FC=6 write fires NDR-CR at 14:22.
            </p>
            <div className="grid md:grid-cols-4 gap-3">
              {[
                { icon: <Key className="w-4 h-4" />, label: "Credential pivot", desc: "IT domain credentials with OT access scope compromised via phishing. Valid AD group. MFA not enrolled. The IAM-CR says this was never authorized." },
                { icon: <ArrowLeftRight className="w-4 h-4" />, label: "Bidirectional flow", desc: "Historian approved NORTH-ONLY. An attacker modifies routing — historian now receives southbound commands. DXF.2 directionality binding detects this." },
                { icon: <Shield className="w-4 h-4" />, label: "DMZ downgrade", desc: "Data diode replaced with a standard firewall during maintenance. Gateway type change diverges DMZ-CR permanently — auditor sees the receipt gap." },
                { icon: <MonitorSmartphone className="w-4 h-4" />, label: "Vendor backdoor", desc: "A vendor remote access session stays open after maintenance. No RAS-CR was issued for the persistent session. The gap is the evidence." },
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
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">IT/OT bridge evidence chain</p>
            <ChainFlow />
          </section>
          <section>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">Live browser demo — WebCrypto HMAC-SHA-256</p>
            <LiveDemo />
          </section>
        </div>

        <section className="mb-14">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-5">Innovations — FAM-IT</p>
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
              <span className="text-[10px] font-mono text-muted-foreground">— DMZ design and identity posture inputs</span>
            </div>
            <p className="text-xs text-muted-foreground mb-5 leading-relaxed max-w-2xl">
              DMZ-CR's approved protocol list and zone SL requirement feed from IEC 62443 assessments. IAM-CR's MFA posture and quantum risk of IT credentials feed from PQC tools. The data exchange fence volume constraint feeds from SCADA bandwidth calculations.
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: "IEC 62443 SL Assessor",    href: "/kojie-tools/iec62443-sl-assessor",  receipt: "DMZ-CR", desc: "L3.5 conduit SL requirement — Target SL vs Achieved SL for the IT/OT boundary conduit" },
                { label: "NIST CSF 2.0 Assessor",    href: "/kojie-tools/nist-csf-assessment",   receipt: "IAM-CR", desc: "PR.AC identity management + PR.PT network integrity → IAM posture score fed into DMZ-CR hash" },
                { label: "PQC Inventory & Math-Map", href: "/kojie-tools/pqc-inventory",          receipt: "IAM-CR", desc: "IT/OT TLS + VPN encryption quantum risk — AD credential HNDL exposure → IAM-CR governance input" },
                { label: "HNDL Adversary Cost",      href: "/kojie-tools/hndl-adversary-cost",    receipt: "IAM-CR", desc: "Harvest Now Decrypt Later cost for credentials crossing the DMZ — feeds IAM-CR regulatory posture" },
                { label: "SCADA Tag Bandwidth",      href: "/kojie-tools/scada-tag-bandwidth",    receipt: "DXF-CR", desc: "Approved historian replication bandwidth → DXF-CR volumeConstraintMbps fence threshold" },
                { label: "CFR Part 11 Assessor",     href: "/kojie-tools/cfr-part11-assessor",    receipt: "DXF-CR", desc: "Electronic records crossing IT/OT boundary — 21 CFR Part 11 audit trail requirement for DXF-CR flow" },
              ].map(t => (
                <a key={t.href} href={t.href} className="group border border-border/40 rounded-lg p-4 hover:border-cyan-500/30 hover:bg-cyan-500/5 transition-all block">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-foreground group-hover:text-cyan-400 transition-colors">{t.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[9px] font-mono border border-cyan-500/40 text-cyan-400 rounded px-1.5 py-0.5">{t.receipt}</span>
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
          <Link href="/ot-compliance-l2" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">CNTA Baseline →</Link>
          <Link href="/ot-network-defense" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">OT Network Defense →</Link>
          <Link href="/incident-response-evidence" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Incident Response →</Link>
          <Link href="/distributed-arch" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Distributed Architecture →</Link>
        </section>
      </div>
    </div>
  );
}
