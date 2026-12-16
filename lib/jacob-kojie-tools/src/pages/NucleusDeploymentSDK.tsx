/**
 * /nucleus-deployment-sdk — Nucleus Codec Deployment SDK & VPS² / VPS³ Architecture
 * Guardian Posse, LLC · Kojie.Works
 *
 * Formal specification: VPS(IN) → VPS(pass-through) → VPS(compliance)
 * PCM^rtos · Nucleus Codec · AI Governance Isolation
 */

import { useState } from "react";
import {
  Server, ArrowRight, Shield, Lock, Database, Zap, Globe, CheckCircle2,
  FileText, Cpu, Network, Key, RefreshCw, ShieldCheck, Layers, Activity,
  ChevronDown, ChevronRight, Terminal, Package, ExternalLink, AlertTriangle,
  GitBranch, Radio, Copy
} from "lucide-react";

const ACCENT   = "#00c8a0";
const GOLD     = "#d4a843";
const ORANGE   = "#f97316";
const VIOLET   = "#a78bfa";
const RED      = "#ef4444";
const BLUE     = "#60a5fa";

/* ── VPS node definitions ─────────────────────────────────────────────────── */
const VPS_NODES = [
  {
    id: "VPS-IN",
    label: "VPS (IN)",
    role: "Engine",
    site: "kojie.works",
    color: ACCENT,
    icon: <Cpu className="w-5 h-5" />,
    desc: "The governance origin. Houses PCM^rtos, the Nucleus Codec SDK, and the AI Governance layer. Every PCM receipt in the entire chain originates here. No raw AI output ever leaves this node — only sealed, receipted artifacts.",
    responsibilities: [
      "Nucleus Codec compress/decompress SDK endpoint",
      "PCM receipt minting (AICP-CR / AIBP-CR / WDGR-CR / PFAI-CR)",
      "AI inference execution with governance receipt binding",
      "SSO token issuer (JWT signed, shared across VPS nodes)",
      "Chain root — issues CHAIN_ROOT_CR anchoring the entire document flow",
      "SDK package registry (npm @kojie/nucleus-codec-sdk)",
    ],
    pcmFamilies: ["FAM-OC", "FAM-WG", "FAM-PI", "FAM-DP"],
  },
  {
    id: "VPS-PT",
    label: "VPS (pass-through)",
    role: "Fuel",
    site: "otcomply.com",
    color: ORANGE,
    icon: <Database className="w-5 h-5" />,
    desc: "The document repository and compression node. Receives raw documents from users, calls the VPS(IN) SDK to compress them with the Nucleus Codec, seals each document with a PCM receipt, and forwards the compressed+receipted bundle downstream. Never stores uncompressed documents after the receipting window.",
    responsibilities: [
      "Document intake — any format (PDF, DOCX, CSV, XML)",
      "Nucleus Codec compression via VPS(IN) SDK call",
      "Per-document PCM receipt binding (DOC-COMP-CR)",
      "Compressed bundle packaging (NucleusBundle v1)",
      "Forwarding sealed bundle to VPS(compliance)",
      "User-facing document status and audit trail",
    ],
    pcmFamilies: ["DOC-COMP-CR", "DOC-SEAL-CR", "BUNDLE-CR"],
  },
  {
    id: "VPS-CO",
    label: "VPS (compliance)",
    role: "Speedometer",
    site: "gpcybersecurity.com",
    color: RED,
    icon: <ShieldCheck className="w-5 h-5" />,
    desc: "The compliance output node. Receives the compressed+receipted NucleusBundle, validates the full PCM chain (from CHAIN_ROOT_CR through every DOC-COMP-CR), decompresses using the Nucleus Codec, maps document content to the user's compliance vertical, and generates the cybersecurity audit posture report.",
    responsibilities: [
      "PCM chain validation (full chain, root to tip)",
      "Nucleus Codec decompression via VPS(IN) SDK call",
      "Compliance framework mapping (CMMC, NIST 800-171, IEC 62443, NERC CIP)",
      "Vertical-specific audit posture report generation",
      "Evidence gap analysis and remediation roadmap",
      "Compliance receipt issuance (COMPLIANCE-CR)",
    ],
    pcmFamilies: ["CMMC-L2", "NIST-171", "IEC62443", "NERC-CIP"],
  },
];

/* ── SDK interface contract ───────────────────────────────────────────────── */
const SDK_INTERFACES = [
  {
    method: "POST /sdk/compress",
    node: "VPS-IN",
    color: ACCENT,
    desc: "Compress a document using the Nucleus Codec. Returns compressed bytes + DOC-COMP-CR receipt. Caller must supply a valid SSO JWT and a document hash (SHA-256) for chain binding.",
    params: ["Authorization: Bearer <sso-jwt>", "body: { documentHash, raw: Buffer, vertical: string }", "returns: { compressedBytes, docCompCr, chainRef }"],
  },
  {
    method: "POST /sdk/receipt/mint",
    node: "VPS-IN",
    color: ACCENT,
    desc: "Mint a PCM receipt for an arbitrary governance event. Used by VPS(PT) and VPS(CO) to chain their own receipts back to the VPS(IN) chain root.",
    params: ["Authorization: Bearer <sso-jwt>", "body: { eventType, prevReceiptHash, payload: object }", "returns: { receiptHash, timestamp, pcmCr }"],
  },
  {
    method: "POST /sdk/decompress",
    node: "VPS-IN",
    color: ACCENT,
    desc: "Decompress a Nucleus-compressed bundle. Validates the DOC-COMP-CR chain before returning bytes. If chain validation fails, returns 403 + tamper evidence report.",
    params: ["Authorization: Bearer <sso-jwt>", "body: { compressedBytes, docCompCr, chainRef }", "returns: { raw: Buffer, chainValid: boolean, tamperReport? }"],
  },
  {
    method: "POST /sdk/chain/validate",
    node: "VPS-IN",
    color: ACCENT,
    desc: "Validate a complete PCM chain from CHAIN_ROOT_CR to the presented tip receipt. Used by VPS(CO) before decompressing.",
    params: ["Authorization: Bearer <sso-jwt>", "body: { chainRootCr, tipCr, receipts: PCMReceipt[] }", "returns: { valid: boolean, chainLength, firstBreak? }"],
  },
  {
    method: "POST /intake/document",
    node: "VPS-PT",
    color: ORANGE,
    desc: "User-facing document intake endpoint on otcomply.com. Accepts raw document, calls VPS(IN) /sdk/compress, seals with DOC-SEAL-CR, and enqueues bundle for forwarding to VPS(CO).",
    params: ["Authorization: Bearer <sso-jwt>", "multipart: { file, vertical, userId }", "returns: { bundleId, docCompCr, status: 'queued' }"],
  },
  {
    method: "GET /compliance/report/:bundleId",
    node: "VPS-CO",
    color: RED,
    desc: "Retrieve the compliance report for a processed bundle. Report includes audit posture per framework, evidence gaps, remediation roadmap, and the COMPLIANCE-CR receipt.",
    params: ["Authorization: Bearer <sso-jwt>", "returns: { auditPosture, gaps, roadmap, complianceCr, chainProof }"],
  },
];

/* ── Document flow steps ──────────────────────────────────────────────────── */
const FLOW_STEPS = [
  { step: "1", label: "SSO Authentication", node: "VPS-IN", color: ACCENT, icon: <Key className="w-4 h-4" />, desc: "User authenticates via shared SSO (JWT signed by VPS-IN). Token is accepted on all three VPS nodes without additional prompts." },
  { step: "2", label: "Document Upload", node: "VPS-PT", color: ORANGE, icon: <FileText className="w-4 h-4" />, desc: "User uploads document(s) to otcomply.com. Vertical is declared (e.g., energy, defense, healthcare). VPS(PT) assigns a bundleId and SHA-256s each file." },
  { step: "3", label: "Nucleus Codec Compression", node: "VPS-IN", color: ACCENT, icon: <Zap className="w-4 h-4" />, desc: "VPS(PT) calls VPS(IN) /sdk/compress for each document. Nucleus Codec compresses the raw bytes. VPS(IN) mints DOC-COMP-CR binding the compressed hash to the compression parameters and the prevReceiptHash." },
  { step: "4", label: "Document Sealing", node: "VPS-PT", color: ORANGE, icon: <Lock className="w-4 h-4" />, desc: "VPS(PT) receives compressed bytes + DOC-COMP-CR. It mints a DOC-SEAL-CR over the full set (HMAC of all DOC-COMP-CRs ∥ bundleId ∥ userId). The uncompressed originals are purged from hot storage." },
  { step: "5", label: "Bundle Forwarding", node: "VPS-PT", color: ORANGE, icon: <ArrowRight className="w-4 h-4" />, desc: "The NucleusBundle (compressedBytes[] + PCM receipt chain) is forwarded to VPS(CO) via a signed HTTP POST. No plaintext document content crosses the wire — only Nucleus-compressed bytes with their receipts." },
  { step: "6", label: "Chain Validation", node: "VPS-CO", color: RED, icon: <ShieldCheck className="w-4 h-4" />, desc: "VPS(CO) calls VPS(IN) /sdk/chain/validate with the full receipt chain (CHAIN_ROOT_CR → DOC-COMP-CRs → DOC-SEAL-CR). If any link is broken, processing stops and a tamper report is generated. The user's bundle is held in quarantine." },
  { step: "7", label: "Decompression", node: "VPS-IN", color: ACCENT, icon: <RefreshCw className="w-4 h-4" />, desc: "VPS(CO) calls VPS(IN) /sdk/decompress. Only after chain validation passes does VPS(IN) return the raw bytes. Decompression is co-located on VPS(IN) — VPS(CO) never has access to raw bytes without a valid chain." },
  { step: "8", label: "Compliance Mapping", node: "VPS-CO", color: RED, icon: <Layers className="w-4 h-4" />, desc: "VPS(CO) maps decompressed document content to the user's vertical compliance framework. AI-assisted extraction runs on VPS(CO) within its own AI Governance isolation boundary — no AI output crosses to VPS(IN) without a governance receipt." },
  { step: "9", label: "Audit Posture Report", node: "VPS-CO", color: RED, icon: <CheckCircle2 className="w-4 h-4" />, desc: "VPS(CO) mints the COMPLIANCE-CR receipt and delivers the audit posture report to the user. The full chain (CHAIN_ROOT_CR → COMPLIANCE-CR) is included in the report as a downloadable chain proof." },
];

/* ── AI governance isolation rules ───────────────────────────────────────── */
const AI_ISOLATION_RULES = [
  { rule: "No raw AI output crosses VPS boundaries", desc: "AI inference runs within its originating VPS node only. Outputs are receipted (PCM-sealed) before transit. The receiving node gets a receipt, not a raw model response.", color: ACCENT },
  { rule: "AI commands bind to physical consequence boundaries", desc: "FAM-OC AIPH-CR seals the pre-action physical state before any AI-driven command executes. Post-action delta is the tamper evidence. Neither state crosses in plaintext.", color: ORANGE },
  { rule: "Physics constraints gate AI inference at VPS-IN", desc: "FAM-PI CLAW-CR checks conservation laws before any AI inference proceeds on VPS(IN). An adversarial input violating mass/energy balance is blocked and receipted as a PIAI-CR failure event.", color: VIOLET },
  { rule: "Watchdog governance receipts at every VPS node", desc: "Each VPS node runs a WDGR-CR watchdog chain. A reset at VPS(PT) or VPS(CO) generates a WDFI-CR (failure inception receipt) that the chain validation at VPS-IN will flag as an anomalous gap.", color: GOLD },
  { rule: "SSO JWT does not carry AI session context", desc: "The shared SSO JWT carries only identity, role, and vertical claims. No AI session state, model weights, or inference context is embedded in the token. Each VPS node governs its own AI boundary.", color: BLUE },
];

/* ── Deployment procedure ─────────────────────────────────────────────────── */
const DEPLOY_STEPS = [
  { phase: "Phase 1: VPS(IN) SDK Bootstrap", color: ACCENT, steps: [
    "Generate CHAIN_ROOT_CR on VPS(IN): POST /sdk/chain/init { vertical, userId }",
    "Publish SDK package: npm publish @kojie/nucleus-codec-sdk (private registry)",
    "Configure VPS(IN) CORS to allow VPS(PT) and VPS(CO) origin domains",
    "Set NUCLEUS_SSO_SIGNING_KEY environment variable (never shared across VPS nodes)",
    "Verify: GET /sdk/health returns { pcmChain: 'active', codec: 'ready', sso: 'issuing' }",
  ]},
  { phase: "Phase 2: VPS(PT) otcomply.com Integration", color: ORANGE, steps: [
    "npm install @kojie/nucleus-codec-sdk in otcomply.com codebase",
    "Set NUCLEUS_VPS_IN_URL = https://kojie.works/api/sdk (or staging URL)",
    "Set NUCLEUS_SSO_PUBLIC_KEY = <VPS-IN public key for JWT verification>",
    "Implement /intake/document handler with SDK compress call + DOC-SEAL-CR minting",
    "Verify: POST /intake/document (test PDF) returns { bundleId, docCompCr, status: 'queued' }",
  ]},
  { phase: "Phase 3: VPS(CO) gpcybersecurity.com Integration", color: RED, steps: [
    "npm install @kojie/nucleus-codec-sdk in gpcybersecurity.com codebase",
    "Set NUCLEUS_VPS_IN_URL and NUCLEUS_SSO_PUBLIC_KEY (same as VPS-PT, same public key)",
    "Implement chain validation gate: call /sdk/chain/validate before any decompression",
    "Implement /sdk/decompress call — raw bytes only returned after chain passes",
    "Configure compliance mapping for each vertical (CMMC, NIST, IEC 62443, NERC CIP, HIPAA)",
    "Verify: end-to-end smoke test from intake → compliance report (see §Testing)",
  ]},
  { phase: "Phase 4: SSO Bridge Verification", color: VIOLET, steps: [
    "Authenticate on kojie.works — confirm JWT issued with { iss: 'vps-in', sub: userId, vertical }",
    "Present JWT to otcomply.com /intake/document — confirm 200 (not 401)",
    "Present JWT to gpcybersecurity.com /compliance/report/:bundleId — confirm 200",
    "Attempt a tampered JWT on VPS(CO) — confirm 401 + rejection receipt logged",
    "Rotate NUCLEUS_SSO_SIGNING_KEY — confirm all three VPS nodes reject old tokens",
  ]},
];

/* ── Section toggle component ─────────────────────────────────────────────── */
function Section({ title, color, icon, children }: { title: string; color: string; icon: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div style={{ marginBottom: 20, border: `1px solid ${color}22`, borderRadius: 14, overflow: "hidden", background: "rgba(255,255,255,0.02)" }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 20px", background: `${color}0d`, border: "none", cursor: "pointer", color: color, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, fontSize: 13, letterSpacing: "0.12em", textTransform: "uppercase", textAlign: "left" }}
      >
        {icon}
        {title}
        <span style={{ marginLeft: "auto" }}>{open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</span>
      </button>
      {open && <div style={{ padding: "18px 20px" }}>{children}</div>}
    </div>
  );
}

export default function NucleusDeploymentSDK() {
  const [activeNode, setActiveNode] = useState<string | null>(null);

  return (
    <div style={{ background: "#0a0d14", minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: "#f0f4f8", position: "relative" }}>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

      {/* Top accent bar */}
      <div style={{ height: 3, background: `linear-gradient(90deg, ${ACCENT} 0%, ${ORANGE} 33%, ${RED} 66%, ${VIOLET} 100%)` }} />

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px 80px" }}>

        {/* ── Hero ───────────────────────────────────────────────────── */}
        <div style={{ textAlign: "center", marginBottom: 48 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 16px", borderRadius: 999, background: `${ACCENT}15`, border: `1px solid ${ACCENT}40`, fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: ACCENT, letterSpacing: "0.2em", fontWeight: 700, marginBottom: 20, textTransform: "uppercase" }}>
            <Package size={12} /> Nucleus Codec Deployment SDK · VPS² Architecture
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(34px, 5vw, 58px)", fontWeight: 700, lineHeight: 1.05, margin: "0 0 14px", letterSpacing: "-0.01em" }}>
            Nucleus Codec<br />
            <span style={{ color: ACCENT }}>Deployment SDK</span>
          </h1>
          <p style={{ fontSize: 16, color: "#a0aec0", lineHeight: 1.65, maxWidth: 720, margin: "0 auto 20px" }}>
            A formal specification for cross-VPS governance — PCM^rtos sealing documents across three independent platforms without exposing a security boundary. The engine, the fuel, and the speedometer, connected by a tamper-evident chain.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
            {[
              { label: "VPS-IN · kojie.works", color: ACCENT },
              { label: "VPS-PT · otcomply.com", color: ORANGE },
              { label: "VPS-CO · gpcybersecurity.com", color: RED },
            ].map(b => (
              <span key={b.label} style={{ padding: "4px 14px", borderRadius: 999, border: `1px solid ${b.color}50`, color: b.color, fontSize: 11, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.15em" }}>{b.label}</span>
            ))}
          </div>
        </div>

        {/* ── Architecture Topology ─────────────────────────────────── */}
        <Section title="VPS³ Topology — Three-Node Architecture" color={ACCENT} icon={<Network size={15} />}>
          {/* Visual flow */}
          <div style={{ display: "flex", alignItems: "stretch", gap: 0, marginBottom: 28, overflowX: "auto" }}>
            {VPS_NODES.map((node, i) => (
              <div key={node.id} style={{ display: "flex", alignItems: "stretch", flex: 1, minWidth: 200 }}>
                <button
                  onClick={() => setActiveNode(activeNode === node.id ? null : node.id)}
                  style={{
                    flex: 1, padding: "18px 16px", background: activeNode === node.id ? `${node.color}18` : `${node.color}08`,
                    border: `1px solid ${node.color}${activeNode === node.id ? "60" : "30"}`,
                    borderRadius: i === 0 ? "12px 0 0 12px" : i === 2 ? "0 12px 12px 0" : 0,
                    cursor: "pointer", textAlign: "left", transition: "all 0.2s",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <span style={{ color: node.color }}>{node.icon}</span>
                    <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: node.color, fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase" }}>{node.id}</span>
                  </div>
                  <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 19, color: "#f0f4f8", fontWeight: 700, marginBottom: 4 }}>{node.label}</div>
                  <div style={{ fontSize: 11, color: node.color, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 6 }}>{node.role} · {node.site}</div>
                  <div style={{ fontSize: 12, color: "#D8E8F4", lineHeight: 1.5 }}>{node.desc}</div>
                </button>
                {i < 2 && (
                  <div style={{ display: "flex", alignItems: "center", padding: "0 6px", color: "#D8E8F4", flexShrink: 0 }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                      <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: "#D8E8F4", textTransform: "uppercase", letterSpacing: "0.1em", writingMode: "vertical-rl", transform: "rotate(180deg)" }}>NucleusBundle</span>
                      <ArrowRight size={18} style={{ color: "#D8E8F4" }} />
                      <span style={{ fontSize: 9, fontFamily: "'JetBrains Mono', monospace", color: "#D8E8F4", textTransform: "uppercase", letterSpacing: "0.1em", writingMode: "vertical-rl", transform: "rotate(180deg)" }}>PCM receipts</span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Expanded node detail */}
          {activeNode && (() => {
            const node = VPS_NODES.find(n => n.id === activeNode)!;
            return (
              <div style={{ padding: "16px 18px", background: `${node.color}0a`, border: `1px solid ${node.color}30`, borderRadius: 10, marginBottom: 16 }}>
                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: node.color, fontWeight: 700, letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 10 }}>{node.id} Responsibilities</div>
                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 6 }}>
                  {node.responsibilities.map(r => (
                    <li key={r} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, color: "#c8d6e5", lineHeight: 1.45 }}>
                      <CheckCircle2 size={13} style={{ color: node.color, marginTop: 2, flexShrink: 0 }} />
                      {r}
                    </li>
                  ))}
                </ul>
                <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {node.pcmFamilies.map(f => (
                    <span key={f} style={{ padding: "2px 10px", borderRadius: 999, background: `${node.color}15`, border: `1px solid ${node.color}40`, fontSize: 10, fontFamily: "'JetBrains Mono', monospace", color: node.color, fontWeight: 700 }}>{f}</span>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* ASCII-style chain diagram */}
          <div style={{ background: "#050810", border: "1px solid #1e2535", borderRadius: 10, padding: "16px 20px", fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: "#D8E8F4", lineHeight: 1.9, overflowX: "auto" }}>
            <span style={{ color: ACCENT }}>CHAIN_ROOT_CR</span>{"  ← minted by VPS(IN) at session init"}<br />
            {"  └─ "}<span style={{ color: ORANGE }}>DOC-COMP-CR[0..n]</span>{"  ← one per document, minted by VPS(IN) /sdk/compress"}<br />
            {"       └─ "}<span style={{ color: ORANGE }}>DOC-SEAL-CR</span>{"      ← bundle seal, minted by VPS(PT)"}<br />
            {"            └─ "}<span style={{ color: RED }}>CHAIN-VALID-CR</span>{"   ← validation receipt, minted by VPS(IN) for VPS(CO)"}<br />
            {"                 └─ "}<span style={{ color: RED }}>COMPLIANCE-CR</span>{"    ← audit posture receipt, minted by VPS(CO)"}<br />
            <br />
            <span style={{ color: "#D8E8F4" }}>{"// "}</span>Every hop is cryptographically bound. A tampered intermediate breaks the chain at VPS(IN) chain/validate.
          </div>
        </Section>

        {/* ── Document Flow ─────────────────────────────────────────── */}
        <Section title="Document Flow — 9-Step VPS³ Pipeline" color={ORANGE} icon={<ArrowRight size={15} />}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {FLOW_STEPS.map((step) => (
              <div key={step.step} style={{ display: "flex", gap: 14, padding: "12px 14px", background: `${step.color}07`, border: `1px solid ${step.color}20`, borderRadius: 10 }}>
                <div style={{ flexShrink: 0, width: 32, height: 32, borderRadius: "50%", background: `${step.color}18`, border: `1px solid ${step.color}50`, display: "flex", alignItems: "center", justifyContent: "center", color: step.color, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, fontSize: 13 }}>{step.step}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
                    <span style={{ color: step.color }}>{step.icon}</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "#f0f4f8" }}>{step.label}</span>
                    <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: step.color, fontWeight: 700, letterSpacing: "0.15em", textTransform: "uppercase", padding: "1px 8px", borderRadius: 999, background: `${step.color}15`, border: `1px solid ${step.color}30` }}>{step.node}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: "#D8E8F4", lineHeight: 1.55 }}>{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* ── SDK Interface Contract ────────────────────────────────── */}
        <Section title="SDK Interface Contract — Endpoints" color={VIOLET} icon={<Terminal size={15} />}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 440px), 1fr))", gap: 12 }}>
            {SDK_INTERFACES.map(ep => (
              <div key={ep.method} style={{ padding: "14px 16px", background: "rgba(255,255,255,0.02)", border: `1px solid ${ep.color}25`, borderRadius: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                  <code style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: ep.color, fontWeight: 700, background: `${ep.color}12`, padding: "2px 8px", borderRadius: 5 }}>{ep.method}</code>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: "#D8E8F4", letterSpacing: "0.15em" }}>→ {ep.node}</span>
                </div>
                <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "#D8E8F4", lineHeight: 1.5 }}>{ep.desc}</p>
                <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                  {ep.params.map(p => (
                    <code key={p} style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: "#6b7f96", display: "block" }}>{p}</code>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* ── AI Governance Isolation ───────────────────────────────── */}
        <Section title="AI Governance Isolation Rules" color={RED} icon={<Shield size={15} />}>
          <div style={{ marginBottom: 12, padding: "10px 14px", background: `${RED}0d`, border: `1px solid ${RED}30`, borderRadius: 8, fontSize: 13, color: "#c8d6e5", lineHeight: 1.55 }}>
            <strong style={{ color: RED }}>Core principle:</strong> AI inference is a local operation. Its output is a governance artifact (PCM receipt). The receipt, not the raw output, is what transits between VPS nodes. A VPS node that receives a receipt can verify it was issued by a governed AI process without seeing the model weights, input tokens, or raw response.
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {AI_ISOLATION_RULES.map(rule => (
              <div key={rule.rule} style={{ padding: "12px 14px", background: `${rule.color}07`, border: `1px solid ${rule.color}25`, borderRadius: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <ShieldCheck size={14} style={{ color: rule.color, flexShrink: 0 }} />
                  <span style={{ fontSize: 13, fontWeight: 700, color: "#f0f4f8" }}>{rule.rule}</span>
                </div>
                <p style={{ margin: 0, fontSize: 12.5, color: "#D8E8F4", lineHeight: 1.5, paddingLeft: 22 }}>{rule.desc}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ── Deployment Procedure ─────────────────────────────────── */}
        <Section title="Deployment Procedure — 4 Phases" color={GOLD} icon={<GitBranch size={15} />}>

          {/* Quick install — surfaced at the top of the section */}
          <div style={{ marginBottom: 20, padding: "14px 16px", background: `${GOLD}0a`, border: `1px solid ${GOLD}30`, borderRadius: 10 }}>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: GOLD, fontWeight: 700, letterSpacing: "0.2em", textTransform: "uppercase", marginBottom: 10 }}>
              QUICK INSTALL — Run on each VPS node
            </div>
            {[
              { label: "VPS(PT) · otcomply.com", cmd: "npm install @kojie/nucleus-codec-sdk", color: ORANGE },
              { label: "VPS(CO) · gpcybersecurity.com", cmd: "npm install @kojie/nucleus-codec-sdk", color: RED },
            ].map(({ label, cmd, color }) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, padding: "8px 12px", background: `${color}08`, border: `1px solid ${color}20`, borderRadius: 8 }}>
                <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color, fontWeight: 700, flexShrink: 0, minWidth: 200 }}>{label}</span>
                <code style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: "#c8d6e5", flex: 1 }}>{cmd}</code>
                <button
                  onClick={() => navigator.clipboard.writeText(cmd).catch(() => {})}
                  style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 4, padding: "3px 10px", background: `${color}12`, border: `1px solid ${color}30`, borderRadius: 6, cursor: "pointer", color, fontSize: 11, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}
                  title="Copy"
                >
                  <Copy size={11} /> Copy
                </button>
              </div>
            ))}
            <p style={{ margin: "6px 0 0", fontSize: 11, color: "#6b7f96", fontFamily: "'JetBrains Mono', monospace" }}>
              Set <code style={{ color: ORANGE }}>NUCLEUS_VPS_IN_URL</code> and <code style={{ color: ORANGE }}>NUCLEUS_SSO_PUBLIC_KEY</code> env vars on each node after install.
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {DEPLOY_STEPS.map(phase => (
              <div key={phase.phase} style={{ padding: "14px 16px", background: "rgba(255,255,255,0.02)", border: `1px solid ${phase.color}25`, borderLeft: `3px solid ${phase.color}`, borderRadius: 10 }}>
                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: phase.color, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 10 }}>{phase.phase}</div>
                <ol style={{ margin: 0, padding: "0 0 0 18px", display: "flex", flexDirection: "column", gap: 5 }}>
                  {phase.steps.map(s => (
                    <li key={s} style={{ fontSize: 13, color: "#a0aec0", lineHeight: 1.55 }}>
                      <code style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12, color: "#c8d6e5" }}>{s}</code>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </Section>

        {/* ── SSO Bridge ────────────────────────────────────────────── */}
        <Section title="SSO Bridge — Cross-VPS Identity" color={BLUE} icon={<Key size={15} />}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 12, marginBottom: 14 }}>
            {[
              { label: "Token Issuer", value: "VPS(IN) — kojie.works/api/sso/token", color: ACCENT },
              { label: "Algorithm", value: "RS256 (asymmetric — private key only on VPS-IN)", color: ACCENT },
              { label: "Claims", value: "{ iss, sub, email, vertical, roles[], vpsScope[], exp }", color: BLUE },
              { label: "vpsScope", value: "['vps-in', 'vps-pt', 'vps-co'] — controls which nodes accept the token", color: BLUE },
              { label: "Verification", value: "VPS(PT) and VPS(CO) hold only the RS256 public key — they verify, never issue", color: ORANGE },
              { label: "Testing mode", value: "SSO assumed succeeded — all three nodes accept without redirect", color: VIOLET },
            ].map(item => (
              <div key={item.label} style={{ padding: "10px 14px", background: "rgba(255,255,255,0.02)", border: `1px solid ${item.color}20`, borderRadius: 8 }}>
                <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: item.color, fontWeight: 700, letterSpacing: "0.15em", textTransform: "uppercase", marginBottom: 4 }}>{item.label}</div>
                <div style={{ fontSize: 12.5, color: "#c8d6e5", lineHeight: 1.45 }}>{item.value}</div>
              </div>
            ))}
          </div>
          <div style={{ padding: "12px 14px", background: `${BLUE}0a`, border: `1px solid ${BLUE}30`, borderRadius: 8, fontSize: 13, color: "#D8E8F4", lineHeight: 1.55 }}>
            <strong style={{ color: BLUE }}>Login modal strategy:</strong> In production, each VPS presents a login modal that calls the VPS(IN) SSO endpoint. On success the JWT is stored in sessionStorage and presented as a Bearer token on every subsequent SDK call. For testing, the JWT is minted directly on VPS(IN) and injected into the other two VPS nodes' request headers — no modal required.
          </div>
        </Section>

        {/* ── Platform links ───────────────────────────────────────── */}
        <div style={{ marginTop: 40, padding: "24px", background: "rgba(255,255,255,0.02)", border: `1px solid rgba(255,255,255,0.06)`, borderRadius: 14 }}>
          <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: "#D8E8F4", letterSpacing: "0.2em", textTransform: "uppercase", marginBottom: 16, textAlign: "center" }}>Platform Ecosystem</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: 10 }}>
            {[
              { label: "VPS (IN) · Engine", site: "kojie.works", color: ACCENT, icon: <Cpu size={14} />, href: "/" },
              { label: "VPS (pass-through) · Fuel", site: "otcomply.com", color: ORANGE, icon: <Database size={14} />, href: "https://otcomply.com", external: true },
              { label: "VPS (compliance) · Speedometer", site: "gpcybersecurity.com", color: RED, icon: <ShieldCheck size={14} />, href: "https://gpcybersecurity.com", external: true },
            ].map(p => (
              <a
                key={p.label}
                href={p.href}
                target={p.external ? "_blank" : undefined}
                rel={p.external ? "noopener noreferrer" : undefined}
                style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderRadius: 10, background: `${p.color}0a`, border: `1px solid ${p.color}30`, textDecoration: "none", transition: "all 0.2s" }}
              >
                <span style={{ color: p.color }}>{p.icon}</span>
                <div>
                  <div style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: p.color, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }}>{p.label}</div>
                  <div style={{ fontSize: 12, color: "#6b7f96" }}>{p.site}</div>
                </div>
                {p.external && <ExternalLink size={12} style={{ marginLeft: "auto", color: p.color, opacity: 0.6 }} />}
              </a>
            ))}
          </div>
        </div>

        {/* Footer metadata */}
        <div style={{ marginTop: 32, textAlign: "center", fontFamily: "'JetBrains Mono', monospace", fontSize: 10, color: "#2d3748", letterSpacing: "0.18em", textTransform: "uppercase" }}>
          Guardian Posse, LLC · Nucleus Codec Deployment SDK v1.0 · PCM^rtos · VPS² / VPS³ Architecture · Kojie.Works
        </div>
      </div>
    </div>
  );
}
