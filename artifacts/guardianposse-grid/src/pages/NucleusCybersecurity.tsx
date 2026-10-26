import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, Shield, Database, Cpu, Network, Lock, CheckCircle, ArrowRight, ExternalLink } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { buildGpCyberBundle, openGpCyberWithBundle, GP_CYBER_URL } from "@/lib/messengerBridge";

const VPS_NODES = [
  {
    id: "engine",
    code: "VPS(IN)",
    role: "Engine",
    platform: "kojie.works",
    color: "emerald",
    icon: <Cpu className="w-5 h-5" />,
    summary: "The Nucleus Codec compression engine. All PCM^rtos receipts are minted here. Raw AI inference output is isolated and never forwarded — only the sealed receipt crosses the boundary.",
    responsibilities: [
      "Hosts the Nucleus Codec compression kernel (GCQ + APWR + CRTA chain)",
      "Mints all PCM^rtos receipts (DOC-COMP-CR, DOC-SEAL-CR, CHAIN-VALID-CR)",
      "Issues RS256 asymmetric SSO tokens — private key never leaves this node",
      "Exposes the SDK endpoints: /sdk/compress, /sdk/decompress, /sdk/receipt/mint, /sdk/chain/validate",
      "Validates AI governance isolation rules before any forward",
      "Holds the chain root (CHAIN_ROOT_CR) for the full cross-VPS audit trail",
    ],
    tags: "CHAIN_ROOT_CR · DOC-COMP-CR · SDK · RS256 PRIVATE · COMPRESSION KERNEL",
  },
  {
    id: "fuel",
    code: "VPS(PT)",
    role: "Pass-Through / Fuel",
    platform: "otcomply.com",
    color: "orange",
    icon: <Database className="w-5 h-5" />,
    summary: "The OT compliance document repository. Documents ingested here are compressed via Nucleus Codec SDK call to VPS(IN), sealed with DOC-SEAL-CR, and forwarded to VPS(CO). No plaintext is retained beyond the receipt window.",
    responsibilities: [
      "Ingests raw OT compliance documents from operators, EPCs, and DOE contractors",
      "Calls VPS(IN) /sdk/compress — document becomes a Nucleus-compressed payload + DOC-COMP-CR receipt",
      "Calls VPS(IN) /sdk/receipt/mint — mints DOC-SEAL-CR binding document hash + operator identity",
      "Forwards compressed payload + receipt bundle to VPS(CO) over mTLS",
      "Holds the RS256 public key only — cannot issue tokens or forge receipts",
      "Zeroes plaintext after confirmed forward (receipt window = 72 h default)",
    ],
    tags: "DOC-SEAL-CR · /sdk/compress · /sdk/receipt/mint · mTLS FORWARD · OT DOCS",
  },
  {
    id: "speedometer",
    code: "VPS(CO)",
    role: "Compliance / Speedometer",
    platform: "gpcybersecurity.com",
    color: "red",
    icon: <Shield className="w-5 h-5" />,
    summary: "The compliance posture generator. Receives the sealed bundle from VPS(PT), validates the full PCM chain against VPS(IN), decompresses, maps to the operator's vertical framework, and delivers the audit posture report.",
    responsibilities: [
      "Receives sealed bundle (compressed payload + DOC-SEAL-CR + DOC-COMP-CR receipt) from VPS(PT)",
      "Calls VPS(IN) /sdk/chain/validate — verifies the full PCM chain integrity",
      "Calls VPS(IN) /sdk/decompress — reconstitutes the source document for review",
      "Maps compliance receipt chain to the operator's vertical framework (10 CFR 73.54, CMMC L2, IEC 62443, NEI 08-09)",
      "Generates COMPLIANCE-CR — the final audit posture receipt binding all prior receipts",
      "Holds the RS256 public key only — cannot issue tokens or forge receipts",
    ],
    tags: "COMPLIANCE-CR · CHAIN-VALID-CR · /sdk/chain/validate · AUDIT POSTURE · 10 CFR 73.54",
  },
];

const PCM_CHAIN = [
  { code: "CHAIN_ROOT_CR", node: "VPS(IN)", desc: "Chain root — binds operator identity, SDK version, and session epoch. All subsequent receipts in the pipeline reference this root." },
  { code: "DOC-COMP-CR[0..n]", node: "VPS(IN) via VPS(PT)", desc: "Per-document compression receipt. One per document batch. Binds: input hash, compression ratio, codec version (GCQ/APWR), and CHAIN_ROOT_CR." },
  { code: "DOC-SEAL-CR", node: "VPS(IN) via VPS(PT)", desc: "Document seal receipt. Binds the full DOC-COMP-CR batch head, operator attestation, and timestamp into a tamper-evident forward seal." },
  { code: "CHAIN-VALID-CR", node: "VPS(IN) called by VPS(CO)", desc: "Chain validation receipt. VPS(CO) requests VPS(IN) to verify the full chain from CHAIN_ROOT_CR through DOC-SEAL-CR. Returns a signed validation receipt." },
  { code: "COMPLIANCE-CR", node: "VPS(CO)", desc: "Final compliance posture receipt. Binds CHAIN-VALID-CR + vertical framework mapping + audit report hash. This is the artifact delivered to the operator for regulatory submission." },
];

const SDK_ENDPOINTS = [
  { method: "POST", path: "/sdk/compress", desc: "Compress a document payload using the Nucleus Codec kernel. Returns compressed bytes + DOC-COMP-CR receipt.", params: "payload: Uint8Array, sessionToken: string, metadata?: CompressMeta" },
  { method: "POST", path: "/sdk/decompress", desc: "Decompress a previously compressed payload. Requires a valid CHAIN-VALID-CR proving the chain is intact.", params: "compressed: Uint8Array, chainValidReceipt: string, sessionToken: string" },
  { method: "POST", path: "/sdk/receipt/mint", desc: "Mint a DOC-SEAL-CR binding a batch of DOC-COMP-CR receipts and operator attestation. Called by VPS(PT).", params: "batchHead: string, operatorId: string, attestation: string, sessionToken: string" },
  { method: "POST", path: "/sdk/chain/validate", desc: "Validate the full PCM chain from CHAIN_ROOT_CR through a given DOC-SEAL-CR. Returns a signed CHAIN-VALID-CR.", params: "rootCr: string, sealCr: string, sessionToken: string" },
  { method: "GET",  path: "/sdk/session/init", desc: "Initialize a cross-VPS session. Returns CHAIN_ROOT_CR + RS256 JWT (vpsScope claim gates accepted nodes).", params: "operatorId: string, scope: 'vps-pt' | 'vps-co' | 'vps-all'" },
  { method: "GET",  path: "/sdk/health", desc: "Health and codec version endpoint. Returns codec version, chain head, and current session epoch.", params: "(none — unauthenticated probe)" },
];

const AI_RULES = [
  { id: "AI-1", rule: "Raw AI inference output NEVER crosses a VPS boundary", detail: "Only the sealed PCM receipt is forwarded. The inference payload that triggered governance is hashed and bound into the receipt — not forwarded in cleartext." },
  { id: "AI-2", rule: "AI model identity bound at CHAIN_ROOT_CR", detail: "The session epoch includes the AI model fingerprint (architecture hash + quantisation tier). Receipt chain is invalidated if the model fingerprint drifts mid-session." },
  { id: "AI-3", rule: "Physics-informed residuals gate document forward", detail: "PFAI-CR and CLAW-CR are checked before DOC-SEAL-CR is minted. A document sourced from an AI output with physics residual above tolerance is blocked." },
  { id: "AI-4", rule: "Autonomous update receipts required for SDK upgrades", detail: "Any SDK version bump on VPS(IN) must produce an AUP-CR (autonomous update receipt) before new session tokens are issued. VPS(PT) and VPS(CO) will reject tokens from an unreceipted version." },
  { id: "AI-5", rule: "Watchdog governance receipt covers cross-VPS forwarding", detail: "WDCR-CR binds the full forward event (VPS(PT) → VPS(CO)). Any anomaly in the forwarding channel (timing drift, payload mismatch) triggers a watchdog escalation." },
];

const DEPLOY_PHASES = [
  {
    phase: "Phase 1 — Provisioning",
    steps: [
      "Register operator identity on VPS(IN). Receive operator ID + initial session scope.",
      "VPS(PT) and VPS(CO) exchange RS256 public keys with VPS(IN). Verify key fingerprints out-of-band.",
      "Run /sdk/health on all three nodes. Confirm codec version parity.",
    ],
  },
  {
    phase: "Phase 2 — Session Initialisation",
    steps: [
      "Call /sdk/session/init on VPS(IN) with scope = 'vps-all'. Receive CHAIN_ROOT_CR + RS256 JWT.",
      "VPS(PT) presents JWT to VPS(IN) on first /sdk/compress call. VPS(IN) verifies vpsScope claim.",
      "VPS(CO) presents JWT to VPS(IN) on first /sdk/chain/validate call. VPS(IN) verifies vpsScope claim.",
    ],
  },
  {
    phase: "Phase 3 — Document Pipeline",
    steps: [
      "VPS(PT) receives document from operator. Calls /sdk/compress → stores DOC-COMP-CR.",
      "VPS(PT) calls /sdk/receipt/mint → stores DOC-SEAL-CR. Forwards sealed bundle to VPS(CO) over mTLS.",
      "VPS(CO) calls /sdk/chain/validate → receives CHAIN-VALID-CR.",
      "VPS(CO) calls /sdk/decompress → reconstitutes document. Maps to framework. Mints COMPLIANCE-CR.",
    ],
  },
  {
    phase: "Phase 4 — Audit Posture Delivery",
    steps: [
      "VPS(CO) delivers COMPLIANCE-CR + audit posture report to the operator portal.",
      "Operator downloads sealed bundle: CHAIN_ROOT_CR + DOC-SEAL-CR + CHAIN-VALID-CR + COMPLIANCE-CR.",
      "Full chain is verifiable offline: any node can re-derive the HMAC chain given the public key.",
    ],
  },
];

const colorMap: Record<string, string> = {
  emerald: "border-emerald-500/30 bg-emerald-500/5 text-emerald-300",
  orange:  "border-orange-500/30  bg-orange-500/5  text-orange-300",
  red:     "border-red-500/30     bg-red-500/5     text-red-300",
};
const colorBadge: Record<string, string> = {
  emerald: "bg-emerald-500/15 text-emerald-400",
  orange:  "bg-orange-500/15  text-orange-400",
  red:     "bg-red-500/15     text-red-400",
};

export default function NucleusCybersecurity() {
  const [openNode, setOpenNode]   = useState<string | null>("engine");
  const [openPhase, setOpenPhase] = useState<number | null>(0);
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning]     = useState(false);
  const [gpCopied, setGpCopied]   = useState<"vps"|"footer"|null>(null);

  async function runDemo(scenario: "clean" | "breach") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const ck  = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

    const docHash   = scenario === "clean"
      ? "7a3f9c2e1b4d8a0f6e5c2b1a9d7f3e0c"
      : "TAMPERED-HASH-INJECTED-BY-ADVERSARY";
    const chainRoot = "CHAIN_ROOT_CR:2026-07-17:kojie.works:v3.2.1";
    const sealInput = new TextEncoder().encode(`${chainRoot}|${docHash}`);
    const sealSig   = await crypto.subtle.sign("HMAC", ck, sealInput);
    const sealTag   = Array.from(new Uint8Array(sealSig)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);

    const validInput = new TextEncoder().encode(`${sealTag}|${docHash}`);
    const validSig   = await crypto.subtle.sign("HMAC", ck, validInput);
    const validTag   = Array.from(new Uint8Array(validSig)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);

    await new Promise(r => setTimeout(r, 600));
    if (scenario === "clean") {
      setDemoResult({ ok: true,  msg: "DOC-SEAL-CR minted → CHAIN-VALID-CR confirmed → COMPLIANCE-CR generated", tag: `CHAIN-VALID-CR:${validTag}` });
    } else {
      setDemoResult({ ok: false, msg: "CHAIN-VALID-CR REJECTED — document hash mismatch detected at VPS(IN). Forward to VPS(CO) blocked. Watchdog escalation minted.", tag: `WDCR-CR:breach:${validTag}` });
    }
    setRunning(false);
  }

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      {/* ── Hero ───────────────────────────────────────────────────────── */}
      <section className="pt-28 pb-16 px-6 text-center max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-primary/30 bg-primary/5 text-primary text-[13px] font-mono uppercase tracking-widest mb-6">
          <Lock className="w-3 h-3" />
          NUCLEUS CODEC DEPLOYMENT SDK · VPS³ ARCHITECTURE
        </div>
        <h1 className="text-4xl md:text-5xl font-bold mb-4 leading-tight">
          Nucleus Codec<br />
          <span className="text-primary">Cybersecurity Hub</span>
        </h1>
        <p className="text-muted-foreground text-lg max-w-2xl mx-auto mb-6 leading-relaxed">
          A formal specification for cross-VPS governance — PCM^rtos sealing documents across three independent platforms without exposing a security boundary. The engine, the fuel, and the speedometer, connected by a tamper-evident chain.
        </p>
        <div className="flex flex-wrap justify-center gap-2 mb-8">
          {["VPS-IN · kojie.works", "VPS-PT · otcomply.com", "VPS-CO · gpcybersecurity.com"].map(t => (
            <span key={t} className="px-3 py-1 rounded-full border border-border text-[13px] font-mono text-muted-foreground uppercase tracking-widest">{t}</span>
          ))}
        </div>
        <div className="flex justify-center gap-3">
          <a href="/nucleus-codec" className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-primary/40 text-primary text-xs font-mono uppercase tracking-widest hover:bg-primary/10 transition-colors">
            Nucleus Codec Demo <ArrowRight className="w-3 h-3" />
          </a>
          <button
            onClick={async () => {
              const bundle = buildGpCyberBundle(
                "NucleusCybersecurity · VPS³ hub",
                "VPS(CO) compliance node — PCM^rtos three-VPS chain",
                ["DOC-SEAL-CR", "CHAIN-VALID-CR", "COMPLIANCE-CR"],
              );
              const result = await openGpCyberWithBundle(bundle);
              if (result === "copied") {
                setGpCopied("vps");
                setTimeout(() => setGpCopied(null), 4000);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-red-500/40 bg-red-500/10 text-red-300 text-xs font-mono uppercase tracking-widest hover:bg-red-500/20 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            {gpCopied === "vps" ? "Bundle copied — paste into GP Cyber" : "Send to GP Cybersecurity"}
          </button>
          <a href="https://otcomply.com" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-orange-500/30 text-orange-400 text-xs font-mono uppercase tracking-widest hover:bg-orange-500/10 transition-colors">
            otcomply.com <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </section>

      {/* ── VPS³ Topology ─────────────────────────────────────────────── */}
      <section id="engine" className="max-w-5xl mx-auto px-6 pb-16">
        <div className="rounded border border-border/40 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/40 bg-white/3 flex items-center gap-2">
            <Network className="w-4 h-4 text-primary" />
            <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-foreground font-bold">VPS³ TOPOLOGY — THREE-NODE ARCHITECTURE</span>
          </div>
          <div className="p-5 space-y-3">
            {VPS_NODES.map(node => (
              <div key={node.id} id={node.id} className={`rounded border ${colorMap[node.color]} overflow-hidden`}>
                <button
                  onClick={() => setOpenNode(openNode === node.id ? null : node.id)}
                  className="w-full flex items-center gap-3 px-5 py-4 text-left hover:bg-white/3 transition-colors"
                >
                  <div className={`p-2 rounded-lg ${colorBadge[node.color]}`}>{node.icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[13px] font-mono uppercase tracking-widest px-2 py-0.5 rounded ${colorBadge[node.color]}`}>{node.code}</span>
                      <span className="text-sm font-bold">{node.role}</span>
                      <span className="text-[13px] text-muted-foreground font-mono">· {node.platform}</span>
                    </div>
                    <p className="text-[13px] text-muted-foreground mt-1 leading-relaxed">{node.summary}</p>
                  </div>
                  {openNode === node.id ? <ChevronUp className="w-4 h-4 shrink-0 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 shrink-0 text-muted-foreground" />}
                </button>
                {openNode === node.id && (
                  <div className="px-5 pb-5 border-t border-border/30 pt-4">
                    <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Responsibilities</div>
                    <ul className="space-y-1.5 mb-4">
                      {node.responsibilities.map((r, i) => (
                        <li key={i} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                          <CheckCircle className="w-3 h-3 text-primary shrink-0 mt-0.5" />
                          {r}
                        </li>
                      ))}
                    </ul>
                    <p className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground/60">{node.tags}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── PCM Chain ─────────────────────────────────────────────────── */}
      <section id="pcm-chain" className="max-w-5xl mx-auto px-6 pb-16">
        <div className="rounded border border-border/40 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/40 bg-white/3 flex items-center gap-2">
            <Lock className="w-4 h-4 text-primary" />
            <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-foreground font-bold">CROSS-VPS PCM^RTOS CHAIN</span>
          </div>
          <div className="p-5">
            <div className="space-y-2">
              {PCM_CHAIN.map((step, i) => (
                <div key={step.code} className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className="w-6 h-6 rounded-full border border-primary/40 bg-primary/10 flex items-center justify-center text-[13px] font-mono text-primary font-bold shrink-0">{i + 1}</div>
                    {i < PCM_CHAIN.length - 1 && <div className="w-px flex-1 bg-border/30 mt-1" />}
                  </div>
                  <div className="pb-4 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <code className="text-[13px] font-mono text-primary bg-primary/10 px-2 py-0.5 rounded">{step.code}</code>
                      <span className="text-[13px] font-mono text-muted-foreground/60 uppercase tracking-widest">{step.node}</span>
                    </div>
                    <p className="text-[13px] text-muted-foreground leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Live Demo ─────────────────────────────────────────────────── */}
      <section className="max-w-5xl mx-auto px-6 pb-16">
        <div className="rounded border border-primary/20 bg-primary/3 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/40 bg-white/3 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-primary" />
            <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-foreground font-bold">LIVE PCM CHAIN DEMO — WEBCRYPTO SIMULATION</span>
          </div>
          <div className="p-5">
            <p className="text-[13px] text-muted-foreground mb-4 leading-relaxed">
              Simulates the VPS(PT) → VPS(IN) → VPS(CO) pipeline using WebCrypto HMAC. In the clean scenario, the document hash flows through and COMPLIANCE-CR is minted. In the breach scenario, a tampered hash breaks the chain at CHAIN-VALID-CR and triggers a watchdog receipt.
            </p>
            <div className="flex gap-3 mb-4">
              <button onClick={() => runDemo("clean")} disabled={running}
                className="px-4 py-2 rounded border border-primary/40 text-primary text-[13px] font-mono uppercase tracking-widest hover:bg-primary/10 disabled:opacity-40 transition-colors">
                {running ? "Running…" : "✓ Clean Forward"}
              </button>
              <button onClick={() => runDemo("breach")} disabled={running}
                className="px-4 py-2 rounded border border-red-500/40 text-red-400 text-[13px] font-mono uppercase tracking-widest hover:bg-red-500/10 disabled:opacity-40 transition-colors">
                {running ? "Running…" : "✗ Breach Attempt"}
              </button>
            </div>
            {demoResult && (
              <div className={`rounded border px-4 py-3 ${demoResult.ok ? "border-emerald-500/30 bg-emerald-500/5" : "border-red-500/30 bg-red-500/5"}`}>
                <div className={`text-[13px] font-mono uppercase tracking-widest mb-1 ${demoResult.ok ? "text-emerald-400" : "text-red-400"}`}>
                  {demoResult.ok ? "✓ CHAIN VALID" : "✗ CHAIN BREACH DETECTED"}
                </div>
                <div className="text-[13px] text-muted-foreground mb-2 leading-relaxed">{demoResult.msg}</div>
                <code className="text-[13px] font-mono text-muted-foreground/60 block">{demoResult.tag}</code>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── SDK Contract ──────────────────────────────────────────────── */}
      <section id="sdk" className="max-w-5xl mx-auto px-6 pb-16">
        <div className="rounded border border-border/40 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/40 bg-white/3 flex items-center gap-2">
            <Network className="w-4 h-4 text-primary" />
            <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-foreground font-bold">SDK INTERFACE CONTRACT — @KOJIE/NUCLEUS-CODEC-SDK</span>
          </div>
          <div className="divide-y divide-border/30">
            {SDK_ENDPOINTS.map(ep => (
              <div key={ep.path} className="px-5 py-4">
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  <span className={`text-[13px] font-mono px-2 py-0.5 rounded font-bold ${ep.method === "POST" ? "bg-primary/15 text-primary" : "bg-cyan-500/15 text-cyan-400"}`}>{ep.method}</span>
                  <code className="text-[13px] font-mono text-foreground">{ep.path}</code>
                </div>
                <p className="text-[13px] text-muted-foreground mb-1.5 leading-relaxed">{ep.desc}</p>
                <code className="text-[13px] font-mono text-muted-foreground/50 block">{ep.params}</code>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── AI Governance Rules ───────────────────────────────────────── */}
      <section id="ai-gov" className="max-w-5xl mx-auto px-6 pb-16">
        <div className="rounded border border-border/40 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/40 bg-white/3 flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" />
            <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-foreground font-bold">AI GOVERNANCE ISOLATION RULES</span>
          </div>
          <div className="divide-y divide-border/30">
            {AI_RULES.map(r => (
              <div key={r.id} className="px-5 py-4">
                <div className="flex items-start gap-3">
                  <span className="text-[13px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary shrink-0 mt-0.5">{r.id}</span>
                  <div>
                    <div className="text-sm font-semibold mb-1">{r.rule}</div>
                    <p className="text-[13px] text-muted-foreground leading-relaxed">{r.detail}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Deployment Procedure ──────────────────────────────────────── */}
      <section id="deployment" className="max-w-5xl mx-auto px-6 pb-16">
        <div className="rounded border border-border/40 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/40 bg-white/3 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-primary" />
            <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-foreground font-bold">4-PHASE DEPLOYMENT PROCEDURE</span>
          </div>
          <div className="p-5 space-y-3">
            {DEPLOY_PHASES.map((phase, i) => (
              <div key={phase.phase} className="rounded border border-border/40 overflow-hidden">
                <button onClick={() => setOpenPhase(openPhase === i ? null : i)}
                  className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-white/3 transition-colors">
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full border border-primary/40 bg-primary/10 flex items-center justify-center text-[13px] font-mono text-primary font-bold shrink-0">{i + 1}</span>
                    <span className="text-sm font-semibold">{phase.phase}</span>
                  </div>
                  {openPhase === i ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </button>
                {openPhase === i && (
                  <div className="px-4 pb-4 border-t border-border/30 pt-3 space-y-2">
                    {phase.steps.map((s, j) => (
                      <div key={j} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                        <span className="text-primary font-mono shrink-0">{j + 1}.</span>
                        {s}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── SSO Bridge Spec ───────────────────────────────────────────── */}
      <section id="sso" className="max-w-5xl mx-auto px-6 pb-16">
        <div className="rounded border border-border/40 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/40 bg-white/3 flex items-center gap-2">
            <Lock className="w-4 h-4 text-primary" />
            <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-foreground font-bold">SSO BRIDGE SPECIFICATION</span>
          </div>
          <div className="p-5 grid md:grid-cols-2 gap-5 text-[13px]">
            <div className="space-y-3">
              <div>
                <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Algorithm</div>
                <code className="text-primary font-mono">RS256 (asymmetric)</code>
              </div>
              <div>
                <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Key Custody</div>
                <p className="text-muted-foreground">Private key resides exclusively on VPS(IN) · kojie.works. VPS(PT) and VPS(CO) hold the public key only — they verify tokens but cannot issue them.</p>
              </div>
              <div>
                <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1">vpsScope Claim</div>
                <p className="text-muted-foreground">JWT includes a <code className="font-mono">vpsScope</code> claim gating which nodes accept the token. Scope values: <code className="font-mono">vps-pt</code>, <code className="font-mono">vps-co</code>, <code className="font-mono">vps-all</code>.</p>
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Token TTL</div>
                <code className="text-primary font-mono">4 h session window (configurable, min 15 min)</code>
              </div>
              <div>
                <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Chain Root Binding</div>
                <p className="text-muted-foreground">CHAIN_ROOT_CR is included in the token payload. Any receipt minted under a different CHAIN_ROOT_CR than the one in the token is rejected by VPS(IN).</p>
              </div>
              <div>
                <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Test Mode</div>
                <p className="text-muted-foreground">In test mode, VPS(IN) issues a zero-padded 32-byte key for HMAC simulation. Test mode tokens are flagged <code className="font-mono">env: "test"</code> and rejected by VPS(CO) production verifier.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer links ──────────────────────────────────────────────── */}
      <section className="max-w-5xl mx-auto px-6 pb-20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
          <div className="rounded border border-red-500/20 bg-red-500/5 p-4 space-y-3">
            <div>
              <div className="text-[13px] font-mono uppercase tracking-widest text-red-400/70 mb-1">VPS (compliance) · Speedometer</div>
              <div className="text-sm font-bold text-red-300 mb-1">gpcybersecurity.com</div>
              <div className="text-[13px] text-muted-foreground">Plant digital asset protection · 10 CFR 73.54 · CMMC L2 · IEC 62443</div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <a href={GP_CYBER_URL} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-red-500/30 text-red-400/80 text-[13px] font-mono hover:bg-red-500/10 transition-colors">
                <ExternalLink className="w-2.5 h-2.5" /> Open ↗
              </a>
              <button
                onClick={async () => {
                  const bundle = buildGpCyberBundle(
                    "NucleusCybersecurity · VPS³ footer",
                    "VPS(CO) compliance chain — PCM receipts DOC-SEAL-CR + CHAIN-VALID-CR + COMPLIANCE-CR ready for ingest",
                    ["DOC-SEAL-CR", "CHAIN-VALID-CR", "COMPLIANCE-CR"],
                  );
                  const result = await openGpCyberWithBundle(bundle);
                  if (result === "copied") {
                    setGpCopied("footer");
                    setTimeout(() => setGpCopied(null), 4000);
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-red-500/30 text-red-400/80 text-[13px] font-mono hover:bg-red-500/10 transition-colors"
              >
                <ExternalLink className="w-2.5 h-2.5" />
                {gpCopied === "footer" ? "Bundle copied ✓" : "Push Receipt Chain"}
              </button>
            </div>
          </div>
          <a href="https://otcomply.com" target="_blank" rel="noopener noreferrer"
            className="rounded border border-orange-500/20 bg-orange-500/5 p-4 hover:bg-orange-500/10 transition-colors group">
            <div className="text-[13px] font-mono uppercase tracking-widest text-orange-400/70 mb-1">VPS (pass-through) · Fuel</div>
            <div className="text-sm font-bold text-orange-300 group-hover:text-orange-200 mb-1">otcomply.com</div>
            <div className="text-[13px] text-muted-foreground">OT compliance document repository · Nucleus Codec · PCM receipts</div>
          </a>
          <Link href="/nucleus-codec"
            className="rounded border border-emerald-500/20 bg-emerald-500/5 p-4 hover:bg-emerald-500/10 transition-colors group">
            <div className="text-[13px] font-mono uppercase tracking-widest text-emerald-400/70 mb-1">VPS (in) · Engine</div>
            <div className="text-sm font-bold text-emerald-300 group-hover:text-emerald-200 mb-1">Nucleus Codec Demo</div>
            <div className="text-[13px] text-muted-foreground">GCQ + APWR + CRTA · Live compression demo · PCM^rtos chain</div>
          </Link>
        </div>
      </section>
    </div>
  );
}
