/**
 * NucleusRtosSdk.tsx — NUCLEUS^RTOS SDK: Installation & API Key Configuration
 *
 * Full developer guide for integrating the Guardian Posse PCMrtos SDK.
 * Covers: install, API key setup, 3-receipt chain, VPS³ topology, RTOS native deploy.
 *
 * Brand: cybersecurity group — teal (#00c8a0) accent; dark navy background.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Terminal, Key, Cpu, ShieldCheck, CheckCircle2, Copy,
  ChevronDown, ChevronUp, Zap, Globe, Lock, ArrowRight,
  Server, Package, BookOpen, AlertCircle, ExternalLink,
} from "lucide-react";

// ── Palette ───────────────────────────────────────────────────────────────────
const T = "#00c8a0";   // teal accent
const CORAL = "#FF6B6B";
const NAVY = "#06182B";

// ── Small helpers ─────────────────────────────────────────────────────────────

function Badge({ label, color = "border-teal-500/40 text-teal-300" }: { label: string; color?: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider border ${color}`}>
      {label}
    </span>
  );
}

function StepNumber({ n }: { n: number }) {
  return (
    <div
      className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-mono font-bold flex-shrink-0"
      style={{ background: `${T}22`, border: `1.5px solid ${T}`, color: T }}
    >
      {n}
    </div>
  );
}

function CodeBlock({ code, lang = "ts" }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };
  return (
    <div className="relative rounded-lg overflow-hidden border border-white/10" style={{ background: "#0b1a2a" }}>
      <div className="flex items-center justify-between px-4 py-2 border-b border-white/10">
        <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">{lang}</span>
        <button
          onClick={copy}
          className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500 hover:text-teal-400 transition-colors"
        >
          <Copy className="w-3 h-3" />
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      <pre className="p-4 text-xs font-mono text-slate-300 overflow-x-auto whitespace-pre leading-relaxed">{code}</pre>
    </div>
  );
}

function EnvRow({ name, placeholder, desc }: { name: string; placeholder: string; desc: string }) {
  return (
    <div className="flex flex-col gap-1 p-3 rounded-lg border border-white/8 bg-white/2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-mono font-bold" style={{ color: T }}>{name}</span>
        <Badge label="required" color="border-red-500/40 text-red-400" />
      </div>
      <span className="text-[11px] font-mono text-slate-500">{placeholder}</span>
      <span className="text-xs text-slate-400">{desc}</span>
    </div>
  );
}

function Accordion({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-white/10 overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-white/4 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="p-1.5 rounded-lg" style={{ background: `${T}15`, color: T }}>{icon}</div>
          <span className="text-sm font-semibold text-white">{title}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden border-t border-white/10"
          >
            <div className="px-5 py-4 space-y-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Receipt chain visualization ───────────────────────────────────────────────

const RECEIPT_CHAIN = [
  {
    tag: "DOC-COMP-CR",
    title: "Compression Receipt",
    node: "VPS(PT) · Pass-Through",
    color: "#00c8a0",
    desc: "GCQ-compressed payload with CRTA tag binding block identity, codebook version, and codec-level chain state. Issued by the Pass-Through node (otcomply.com).",
  },
  {
    tag: "DOC-SEAL-CR",
    title: "Seal Receipt",
    node: "VPS(IN) · Engine",
    color: "#60a5fa",
    desc: "Tamper-evident document seal anchored to the DOC-COMP-CR root hash. Minted by the Injest Engine (kojie.works). Binds sender identity + timestamp.",
  },
  {
    tag: "COMPLIANCE-CR",
    title: "Compliance Receipt",
    node: "VPS(CO) · Speedometer",
    color: CORAL,
    desc: "CMMC / NIST 800-171 compliance attestation derived from the sealed document. Issued by the Compliance Meter (gpcybersecurity.com). Closes the chain.",
  },
];

// ── RTOS target cards ─────────────────────────────────────────────────────────

const RTOS_TARGETS = [
  {
    name: "FreeRTOS",
    badge: "POSIX Sim · Bare Metal",
    status: "Supported",
    statusColor: "border-teal-500/40 text-teal-300",
    notes: "Pure fixed-point C; no malloc, no printf. Static-alloc task model. POSIX-port for host-side dev + harness build.",
  },
  {
    name: "VxWorks 7",
    badge: "Wind River",
    status: "Scaffolded",
    statusColor: "border-yellow-500/40 text-yellow-300",
    notes: "Compile-check harness + Wind River RTP wrapper. Full production use requires VxWorks SDK license.",
  },
  {
    name: "QNX Neutrino",
    badge: "BlackBerry QNX",
    status: "Scaffolded",
    statusColor: "border-yellow-500/40 text-yellow-300",
    notes: "IPC via message-passing loopback. Mutex + channel primitives match QNX semantics. License required for hardware targets.",
  },
  {
    name: "Bare Metal",
    badge: "ARM Cortex-M / RISC-V",
    status: "Supported",
    statusColor: "border-teal-500/40 text-teal-300",
    notes: "No OS dependency. All codec state is caller-allocated. Tested on Cortex-M4/M7 via POSIX-port structural harness.",
  },
];

// ── VPS³ topology diagram data ────────────────────────────────────────────────

const VPS_NODES = [
  {
    id: "PT",
    short: "VPS(PT)",
    title: "Pass-Through",
    subtitle: "otcomply.com",
    role: "Fuel — Compress & Seal Documents",
    color: T,
    receipt: "DOC-COMP-CR",
    icon: <Package className="w-5 h-5" />,
  },
  {
    id: "IN",
    short: "VPS(IN)",
    title: "Engine",
    subtitle: "kojie.works",
    role: "Mints Receipts · Chain Root",
    color: "#60a5fa",
    receipt: "DOC-SEAL-CR",
    icon: <Zap className="w-5 h-5" />,
  },
  {
    id: "CO",
    short: "VPS(CO)",
    title: "Speedometer",
    subtitle: "gpcybersecurity.com",
    role: "Validate · Compliance Report",
    color: CORAL,
    receipt: "COMPLIANCE-CR",
    icon: <ShieldCheck className="w-5 h-5" />,
  },
];

// ── Install code snippets ─────────────────────────────────────────────────────

const SNIPPET_NPM = `# Authenticate to the Guardian Posse private registry
npm config set @guardian-posse:registry https://npm.guardianposse.com
npm config set //npm.guardianposse.com/:_authToken \${NUCLEUS_NPM_TOKEN}

# Install the SDK
npm install @guardian-posse/nucleus-rtos-sdk

# — or — pnpm
pnpm add @guardian-posse/nucleus-rtos-sdk`;

const SNIPPET_ENV = `# .env (never commit — use your secrets manager)
NUCLEUS_API_KEY=gp_live_...           # Your VPS(IN) API key
NUCLEUS_NPM_TOKEN=npm_...             # Private registry token
VPS_IN_URL=https://api.kojie.works    # Engine (Injest)
VPS_PT_URL=https://api.otcomply.com   # Pass-Through (Fuel)
VPS_CO_URL=https://api.gpcybersecurity.com  # Speedometer (Compliance)`;

const SNIPPET_INIT = `import { NucleusClient } from "@guardian-posse/nucleus-rtos-sdk";

const client = new NucleusClient({
  apiKey:   process.env.NUCLEUS_API_KEY!,
  vpsIn:    process.env.VPS_IN_URL,
  vpsPt:    process.env.VPS_PT_URL,
  vpsCo:    process.env.VPS_CO_URL,
  // Optional: enforce FIPS-validated digest algorithm
  digestAlg: "SHA-256",
});`;

const SNIPPET_RECEIPT = `// 1. Compress + anchor via VPS(PT) → DOC-COMP-CR
const compReceipt = await client.compress({
  payload:  Buffer.from(documentBytes),
  metadata: { docId: "policy-2026-07", version: "1.0.0" },
});
console.log(compReceipt.tag);   // "DOC-COMP-CR"
console.log(compReceipt.crta);  // HMAC-SHA256 CRTA chain tag

// 2. Seal via VPS(IN) → DOC-SEAL-CR
const sealReceipt = await client.seal({
  compReceiptId: compReceipt.receiptId,
  signerDid:     "did:web:kojie.works",
});
console.log(sealReceipt.tag);   // "DOC-SEAL-CR"

// 3. Compliance attestation via VPS(CO) → COMPLIANCE-CR
const complianceReceipt = await client.attest({
  sealReceiptId: sealReceipt.receiptId,
  frameworks:    ["CMMC-L2", "NIST-800-171", "EU-AI-ACT"],
});
console.log(complianceReceipt.tag);       // "COMPLIANCE-CR"
console.log(complianceReceipt.verdict);   // "PASS" | "CAVEATED" | "FAIL"`;

const SNIPPET_VERIFY = `import { verifyReceiptChain } from "@guardian-posse/nucleus-rtos-sdk";

const result = await verifyReceiptChain({
  compReceiptId:       compReceipt.receiptId,
  sealReceiptId:       sealReceipt.receiptId,
  complianceReceiptId: complianceReceipt.receiptId,
  // Offline mode: supply the verifier bundle hash for air-gap verification
  // offlineBundleHash: "sha256:<hash-from-legal-verify/verifier-hashes>",
});

console.log(result.chainValid);  // true
console.log(result.depth);       // 3 (all three receipts linked)`;

const SNIPPET_RTOS_C = `/* nucleus_rtos_init.c — bare-metal / FreeRTOS usage
 * No heap, no printf, no pthreads.
 * All state is caller-allocated. */

#include "nucleus_codec.h"

static NucleusCtx   s_ctx;       /* caller-allocated, no malloc */
static uint8_t      s_crtaBuf[NUCLEUS_CRTA_BYTES];

int main(void) {
  NucleusConfig cfg = {
    .apiKeyHash    = API_KEY_HASH,   /* SHA-256 of NUCLEUS_API_KEY,
                                        provisioned at flash time       */
    .digestAlg     = NUCLEUS_SHA256,
    .vpsInEndpoint = VPS_IN_URL,     /* compile-time constant or NV-RAM */
    .crtaBuf       = s_crtaBuf,
    .crtaBufLen    = sizeof(s_crtaBuf),
  };

  nucleus_init(&s_ctx, &cfg);

  /* Encode a 64-byte telemetry frame */
  NucleusEncodeResult res;
  nucleus_encode(&s_ctx, telemetry_frame, 64, &res);

  /* res.crtaTag  = HMAC CRTA chain tag (32 bytes) */
  /* res.compBytes = GCQ-compressed payload         */
  transmit_to_vps_in(&res);      /* your transport layer */
}`;

// ── Main page ─────────────────────────────────────────────────────────────────

export default function NucleusRtosSdk() {
  const [activeTab, setActiveTab] = useState<"ts" | "c" | "docker">("ts");

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage: `linear-gradient(to bottom right, ${T}22, transparent 60%)`,
          }}
        />
        <div className="relative container mx-auto px-6 pt-32 pb-16">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="flex items-center gap-3 mb-4">
              <Badge label="SDK v1.x" color="border-teal-500/40 text-teal-400" />
              <Badge label="PRIVATE BETA" color="border-yellow-500/40 text-yellow-300" />
              <Badge label="PCMrtos" color="border-blue-500/40 text-blue-300" />
            </div>

            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              NUCLEUS
              <sup className="text-2xl md:text-3xl ml-1" style={{ color: T }}>RTOS</sup>
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                SDK Installation & API Key Configuration
              </span>
            </h1>

            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              The PCMrtos SDK delivers hardware-rooted, tamper-evident compliance receipts
              across a three-node VPS³ mesh — on bare metal, FreeRTOS, VxWorks, or QNX. This
              guide walks you from a clean environment to a live three-receipt chain
              (DOC-COMP-CR → DOC-SEAL-CR → COMPLIANCE-CR) in under 15 minutes.
            </p>

            <div className="flex flex-wrap gap-3">
              {[
                { icon: <Cpu className="w-4 h-4" />, text: "RTOS Native" },
                { icon: <Lock className="w-4 h-4" />, text: "FIPS-Aligned" },
                { icon: <Globe className="w-4 h-4" />, text: "Air-Gap Ready" },
                { icon: <ShieldCheck className="w-4 h-4" />, text: "CMMC L2 Mapped" },
              ].map(({ icon, text }) => (
                <div
                  key={text}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono text-teal-300 border border-teal-500/30"
                  style={{ background: `${T}10` }}
                >
                  {icon}
                  {text}
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── VPS³ Topology ────────────────────────────────────────────────── */}
      <section className="container mx-auto px-6 py-10">
        <h2 className="text-lg font-bold text-white mb-1">VPS³ Topology</h2>
        <p className="text-sm text-slate-400 mb-6">
          Three sovereign nodes — each issues a distinct tamper-evident receipt. Your SDK
          credentials authorize all three in sequence.
        </p>
        <div className="grid md:grid-cols-3 gap-4">
          {VPS_NODES.map((node, i) => (
            <motion.div
              key={node.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="rounded-xl border p-5 flex flex-col gap-3"
              style={{ borderColor: `${node.color}30`, background: `${node.color}08` }}
            >
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-lg" style={{ background: `${node.color}20`, color: node.color }}>
                  {node.icon}
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded border" style={{ borderColor: `${node.color}40`, color: node.color }}>
                  {node.receipt}
                </span>
              </div>
              <div>
                <div className="text-xs font-mono font-bold text-slate-400">{node.short}</div>
                <div className="text-base font-bold text-white">{node.title}</div>
                <div className="text-xs text-slate-500">{node.subtitle}</div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{node.role}</p>
              {i < 2 && (
                <div className="flex items-center gap-1 text-xs text-slate-600 font-mono">
                  <ArrowRight className="w-3 h-3" />
                  chains into next node
                </div>
              )}
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── Receipt chain ─────────────────────────────────────────────────── */}
      <section className="container mx-auto px-6 pb-10">
        <h2 className="text-lg font-bold text-white mb-1">3-Receipt Chain</h2>
        <p className="text-sm text-slate-400 mb-6">
          Each receipt cryptographically binds to the previous — breaking any link invalidates the chain.
        </p>
        <div className="flex flex-col gap-3">
          {RECEIPT_CHAIN.map((r, i) => (
            <div
              key={r.tag}
              className="flex items-start gap-4 p-4 rounded-xl border"
              style={{ borderColor: `${r.color}30`, background: `${r.color}08` }}
            >
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                style={{ background: `${r.color}25`, color: r.color }}
              >
                {i + 1}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-sm font-mono font-bold" style={{ color: r.color }}>{r.tag}</span>
                  <span className="text-xs text-white font-semibold">{r.title}</span>
                  <Badge label={r.node} color={`border-slate-600 text-slate-400`} />
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{r.desc}</p>
              </div>
              {i < RECEIPT_CHAIN.length - 1 && (
                <ArrowRight className="w-4 h-4 text-slate-600 flex-shrink-0 mt-1" />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ── Step-by-step installation ─────────────────────────────────────── */}
      <section className="container mx-auto px-6 pb-10">
        <h2 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
          <Terminal className="w-5 h-5" style={{ color: T }} />
          Installation Steps
        </h2>

        <div className="space-y-8">

          {/* Step 1 */}
          <div className="flex gap-5">
            <div className="flex flex-col items-center">
              <StepNumber n={1} />
              <div className="w-px flex-1 mt-2" style={{ background: `${T}25` }} />
            </div>
            <div className="flex-1 pb-8">
              <h3 className="text-base font-bold text-white mb-1">Prerequisites</h3>
              <p className="text-sm text-slate-400 mb-4">
                Before installing, confirm your environment meets these requirements.
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                {[
                  { req: "Node.js ≥ 18 LTS", detail: "or Bun ≥ 1.0" },
                  { req: "pnpm / npm / yarn", detail: "any major version" },
                  { req: "NUCLEUS_API_KEY", detail: "issued via guardian-qs admin panel" },
                  { req: "NUCLEUS_NPM_TOKEN", detail: "private registry auth token" },
                  { req: "Git & HTTPS access", detail: "to npm.guardianposse.com registry" },
                  { req: "VPS endpoint URLs", detail: "provided with your API key email" },
                ].map(({ req, detail }) => (
                  <div key={req} className="flex items-start gap-2 p-3 rounded-lg border border-white/8 bg-white/2">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: T }} />
                    <div>
                      <div className="text-xs font-mono font-bold text-white">{req}</div>
                      <div className="text-[11px] text-slate-500">{detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Step 2 */}
          <div className="flex gap-5">
            <div className="flex flex-col items-center">
              <StepNumber n={2} />
              <div className="w-px flex-1 mt-2" style={{ background: `${T}25` }} />
            </div>
            <div className="flex-1 pb-8">
              <h3 className="text-base font-bold text-white mb-1">Install the SDK</h3>
              <p className="text-sm text-slate-400 mb-4">
                The SDK lives in the Guardian Posse private npm registry. Authenticate, then install.
              </p>
              <CodeBlock code={SNIPPET_NPM} lang="shell" />
            </div>
          </div>

          {/* Step 3 */}
          <div className="flex gap-5">
            <div className="flex flex-col items-center">
              <StepNumber n={3} />
              <div className="w-px flex-1 mt-2" style={{ background: `${T}25` }} />
            </div>
            <div className="flex-1 pb-8">
              <h3 className="text-base font-bold text-white mb-1 flex items-center gap-2">
                <Key className="w-4 h-4" style={{ color: T }} />
                Configure API Keys
              </h3>
              <p className="text-sm text-slate-400 mb-4">
                Set the following environment variables. Never commit your API key — use your
                secrets manager (Doppler, AWS Secrets Manager, HashiCorp Vault, etc.).
              </p>

              {/* Env var reference */}
              <div className="space-y-2 mb-4">
                <EnvRow
                  name="NUCLEUS_API_KEY"
                  placeholder="gp_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  desc="Primary credential for VPS(IN). Authorizes all three VPS³ nodes. Obtain from your Guardian Posse account manager or guardian-qs admin panel."
                />
                <EnvRow
                  name="NUCLEUS_NPM_TOKEN"
                  placeholder="npm_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  desc="Registry authentication token for @guardian-posse scoped packages. Issued alongside your API key."
                />
                <EnvRow
                  name="VPS_IN_URL"
                  placeholder="https://api.kojie.works"
                  desc="Injest Engine — mints DOC-SEAL-CR receipts and anchors the chain root."
                />
                <EnvRow
                  name="VPS_PT_URL"
                  placeholder="https://api.otcomply.com"
                  desc="Pass-Through Fuel node — compresses documents and issues DOC-COMP-CR receipts."
                />
                <EnvRow
                  name="VPS_CO_URL"
                  placeholder="https://api.gpcybersecurity.com"
                  desc="Compliance Speedometer — validates the sealed chain and issues COMPLIANCE-CR."
                />
              </div>

              <CodeBlock code={SNIPPET_ENV} lang=".env" />

              <div className="mt-3 flex items-start gap-2 p-3 rounded-lg border border-yellow-500/20 bg-yellow-500/5">
                <AlertCircle className="w-4 h-4 text-yellow-400 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-yellow-300/80 leading-relaxed">
                  <span className="font-bold text-yellow-300">Key rotation:</span> API keys are
                  rotatable without downtime via the guardian-qs admin panel. Rotate on a 90-day
                  cadence; both old and new keys are valid for a 24 h overlap window.
                </p>
              </div>
            </div>
          </div>

          {/* Step 4 */}
          <div className="flex gap-5">
            <div className="flex flex-col items-center">
              <StepNumber n={4} />
              <div className="w-px flex-1 mt-2" style={{ background: `${T}25` }} />
            </div>
            <div className="flex-1 pb-8">
              <h3 className="text-base font-bold text-white mb-1">Initialize the Client</h3>
              <p className="text-sm text-slate-400 mb-4">
                Import <code className="text-teal-300 text-xs font-mono">NucleusClient</code> and
                pass your resolved config. The client is reusable — instantiate once per process.
              </p>
              <CodeBlock code={SNIPPET_INIT} lang="typescript" />
            </div>
          </div>

          {/* Step 5 */}
          <div className="flex gap-5">
            <div className="flex flex-col items-center">
              <StepNumber n={5} />
              <div className="w-px flex-1 mt-2" style={{ background: `${T}25` }} />
            </div>
            <div className="flex-1 pb-8">
              <h3 className="text-base font-bold text-white mb-1">Issue Your First 3-Receipt Chain</h3>
              <p className="text-sm text-slate-400 mb-4">
                Call compress → seal → attest. Each step produces a tamper-evident receipt
                that binds to the previous via CRTA HMAC chain.
              </p>

              {/* Tab switcher */}
              <div className="flex gap-1 mb-3">
                {(["ts", "c", "docker"] as const).map(t => (
                  <button
                    key={t}
                    onClick={() => setActiveTab(t)}
                    className={`px-3 py-1.5 text-xs font-mono rounded-lg transition-colors ${activeTab === t ? "text-white" : "text-slate-500 hover:text-slate-300"}`}
                    style={activeTab === t ? { background: `${T}25`, color: T } : {}}
                  >
                    {t === "ts" ? "TypeScript" : t === "c" ? "C / RTOS" : "Docker"}
                  </button>
                ))}
              </div>

              {activeTab === "ts" && <CodeBlock code={SNIPPET_RECEIPT} lang="typescript" />}
              {activeTab === "c"  && <CodeBlock code={SNIPPET_RTOS_C} lang="c" />}
              {activeTab === "docker" && (
                <CodeBlock
                  code={`# Dockerfile — production image with Nucleus SDK
FROM node:20-alpine AS base
WORKDIR /app

# Authenticate to private registry
ARG NUCLEUS_NPM_TOKEN
RUN echo "@guardian-posse:registry=https://npm.guardianposse.com" >> .npmrc && \\
    echo "//npm.guardianposse.com/:_authToken=\${NUCLEUS_NPM_TOKEN}" >> .npmrc

COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

# Runtime — never bake the API key into the image
ENV NUCLEUS_API_KEY=""
ENV VPS_IN_URL="https://api.kojie.works"
ENV VPS_PT_URL="https://api.otcomply.com"
ENV VPS_CO_URL="https://api.gpcybersecurity.com"

CMD ["node", "dist/server.js"]`}
                  lang="dockerfile"
                />
              )}
            </div>
          </div>

          {/* Step 6 */}
          <div className="flex gap-5">
            <div className="flex flex-col items-center">
              <StepNumber n={6} />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-bold text-white mb-1">Verify the Receipt Chain</h3>
              <p className="text-sm text-slate-400 mb-4">
                Verify the full chain locally (or offline with a verifier bundle). The verifier
                re-derives each receipt without making external calls.
              </p>
              <CodeBlock code={SNIPPET_VERIFY} lang="typescript" />
            </div>
          </div>

        </div>
      </section>

      {/* ── RTOS Native Deployment ────────────────────────────────────────── */}
      <section className="container mx-auto px-6 pb-10">
        <h2 className="text-lg font-bold text-white mb-1 flex items-center gap-2">
          <Cpu className="w-5 h-5" style={{ color: T }} />
          RTOS Native Deployment
        </h2>
        <p className="text-sm text-slate-400 mb-6">
          The C SDK is pure fixed-point arithmetic — no heap allocation, no floating point,
          no POSIX dependencies. It compiles under any RTOS or bare-metal toolchain.
        </p>
        <div className="grid sm:grid-cols-2 gap-4">
          {RTOS_TARGETS.map(target => (
            <div
              key={target.name}
              className="p-4 rounded-xl border border-white/10 bg-white/2 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-bold text-white">{target.name}</span>
                  <span className="ml-2 text-[10px] font-mono text-slate-500">{target.badge}</span>
                </div>
                <Badge label={target.status} color={target.statusColor} />
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{target.notes}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 p-4 rounded-xl border border-slate-700 bg-white/2">
          <p className="text-xs text-slate-400 leading-relaxed">
            <span className="font-bold text-slate-300">Honesty note:</span>{" "}
            "Scaffolded" targets compile and pass structural gate checks on a POSIX build host.
            Production use on licensed RTOS hardware requires a corresponding RTOS SDK license.
            Bare-metal / FreeRTOS targets are fully operational today.
          </p>
        </div>
      </section>

      {/* ── Advanced configuration accordion ─────────────────────────────── */}
      <section className="container mx-auto px-6 pb-10">
        <h2 className="text-lg font-bold text-white mb-5">Advanced Configuration</h2>
        <div className="space-y-3">

          <Accordion title="Offline / Air-Gap Mode" icon={<Lock className="w-4 h-4" />}>
            <p className="text-sm text-slate-400 leading-relaxed">
              For classified or air-gapped environments, the SDK ships an offline verifier bundle.
              Download the bundle from{" "}
              <code className="text-teal-300 text-xs font-mono">/legal-verify/verifier-hashes</code>{" "}
              on the VeriGate portal, then pass the hash to{" "}
              <code className="text-teal-300 text-xs font-mono">verifyReceiptChain()</code> via
              the <code className="text-teal-300 text-xs font-mono">offlineBundleHash</code> option.
              No outbound network calls are made in offline mode.
            </p>
          </Accordion>

          <Accordion title="Key Rotation & Zero-Downtime Rollover" icon={<Key className="w-4 h-4" />}>
            <p className="text-sm text-slate-400 leading-relaxed mb-3">
              Navigate to{" "}
              <code className="text-teal-300 text-xs font-mono">guardian-qs → Admin → API Keys</code>{" "}
              and click <strong className="text-white">Rotate Key</strong>. Both the old and new
              keys remain valid for 24 hours. Update your secret store during this window.
            </p>
            <div className="space-y-2 text-xs font-mono text-slate-400">
              <div className="flex items-center gap-2">
                <span className="text-teal-400">1.</span> Admin panel issues new key (both keys active)
              </div>
              <div className="flex items-center gap-2">
                <span className="text-teal-400">2.</span> Update NUCLEUS_API_KEY in your secrets manager
              </div>
              <div className="flex items-center gap-2">
                <span className="text-teal-400">3.</span> Redeploy / restart services
              </div>
              <div className="flex items-center gap-2">
                <span className="text-teal-400">4.</span> Old key revoked after 24 h window
              </div>
            </div>
          </Accordion>

          <Accordion title="FIPS 140-3 Aligned Configuration" icon={<ShieldCheck className="w-4 h-4" />}>
            <p className="text-sm text-slate-400 leading-relaxed">
              Set <code className="text-teal-300 text-xs font-mono">digestAlg: "SHA-256"</code> in
              the client config to enforce HMAC-SHA-256 throughout the chain (CNSA 2.0 baseline).
              SHA-384 and SHA-512 are available via the{" "}
              <code className="text-teal-300 text-xs font-mono">AUDIT_HMAC_ALG</code> environment
              variable for Hash-Agile CRTA (HACR, PCM-XL, GP-#60). The SDK reports the active
              algorithm in every receipt envelope — never silently downgrades.
            </p>
          </Accordion>

          <Accordion title="Webhook Receipt Delivery" icon={<Globe className="w-4 h-4" />}>
            <p className="text-sm text-slate-400 leading-relaxed">
              Register a webhook URL in the admin panel to receive receipts server-side in real
              time. Payloads are signed with your key's HMAC; verify the{" "}
              <code className="text-teal-300 text-xs font-mono">x-nucleus-signature</code> header
              before processing. Webhook delivery is attempted up to 5 times with exponential
              back-off (2 s → 4 s → 8 s → 16 s → 32 s).
            </p>
          </Accordion>

          <Accordion title="Telemetry & Audit Logging" icon={<Server className="w-4 h-4" />}>
            <p className="text-sm text-slate-400 leading-relaxed">
              Set <code className="text-teal-300 text-xs font-mono">NEURPAC_TELEMETRY_HMAC_KEY</code>{" "}
              to enable keyed HMAC telemetry ingest. Without this key the telemetry tier is dormant;
              no data leaves the client. Ingest freshness is a staleness bound, not an anti-replay
              guarantee — full anti-replay requires the full CRTA chain.
            </p>
          </Accordion>

        </div>
      </section>

      {/* ── API reference quick-ref ───────────────────────────────────────── */}
      <section className="container mx-auto px-6 pb-10">
        <h2 className="text-lg font-bold text-white mb-5 flex items-center gap-2">
          <BookOpen className="w-5 h-5" style={{ color: T }} />
          API Quick Reference
        </h2>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="border-b border-white/10" style={{ background: `${T}10` }}>
                {["Method", "Node", "Receipt Issued", "Description"].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-slate-400 font-semibold text-[11px] uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { method: "client.compress()", node: "VPS(PT)", receipt: "DOC-COMP-CR", desc: "GCQ-compress payload; anchor CRTA chain tag" },
                { method: "client.seal()", node: "VPS(IN)", receipt: "DOC-SEAL-CR", desc: "Tamper-evident seal; bind sender DID + timestamp" },
                { method: "client.attest()", node: "VPS(CO)", receipt: "COMPLIANCE-CR", desc: "Compliance attestation against selected frameworks" },
                { method: "verifyReceiptChain()", node: "Local / Offline", receipt: "—", desc: "Re-derive chain; returns chainValid + depth" },
                { method: "client.getReceipt(id)", node: "VPS(IN)", receipt: "any", desc: "Fetch a previously issued receipt by ID" },
                { method: "client.rotateKey()", node: "VPS(IN)", receipt: "—", desc: "Programmatic key rotation (admin scope required)" },
              ].map((row, i) => (
                <tr key={row.method} className={`border-b border-white/5 ${i % 2 === 0 ? "bg-white/1" : ""} hover:bg-white/4 transition-colors`}>
                  <td className="px-4 py-3" style={{ color: T }}>{row.method}</td>
                  <td className="px-4 py-3 text-slate-400">{row.node}</td>
                  <td className="px-4 py-3 text-blue-400">{row.receipt}</td>
                  <td className="px-4 py-3 text-slate-400">{row.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── Get access CTA ─────────────────────────────────────────────────── */}
      <section className="container mx-auto px-6 pb-20">
        <div
          className="rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6 border"
          style={{ borderColor: `${T}30`, background: `${T}08` }}
        >
          <div>
            <h3 className="text-xl font-bold text-white mb-2">
              Ready to get your API key?
            </h3>
            <p className="text-sm text-slate-400 max-w-lg leading-relaxed">
              Contact your Guardian Posse account manager, or submit a request via the
              contact page. Keys are provisioned within one business day.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
            <a
              href="/contact"
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-colors"
              style={{ background: T, color: NAVY }}
            >
              Request Access
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="/nucleus-cybersecurity"
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors"
            >
              VPS³ Full Spec
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

    </div>
  );
}
