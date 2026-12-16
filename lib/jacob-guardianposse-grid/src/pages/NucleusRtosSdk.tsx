/**
 * NucleusRtosSdk.tsx — NUCLEUS^RTOS SDK: Installation & API Key Provisioning
 *
 * Self-service key provisioning wizard + full developer guide.
 * Brand: cybersecurity group — teal (#00c8a0) accent; dark navy background.
 */

import { useState, useCallback } from "react";
import { Link } from "wouter";
import { SpiderClawPaywallGate } from "@/components/SpiderClawPaywallGate";
import { motion, AnimatePresence } from "framer-motion";
import {
  Terminal, Key, Cpu, ShieldCheck, CheckCircle2, Copy,
  ChevronDown, ChevronUp, Zap, Globe, Lock, ArrowRight,
  Server, Package, BookOpen, AlertCircle, ExternalLink,
  Loader2, Download, User, Building2, Radio, CheckCheck,
} from "lucide-react";
import { API_BASE } from "@/lib/api";

// ── Palette ───────────────────────────────────────────────────────────────────
const T      = "#00c8a0";
const CORAL  = "#FF6B6B";
const NAVY   = "#06182B";

// ── Helpers ───────────────────────────────────────────────────────────────────

function Badge({ label, color = "border-teal-500/40 text-teal-300" }: { label: string; color?: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[13px] font-mono font-bold tracking-wider border ${color}`}>
      {label}
    </span>
  );
}

function StepNumber({ n, done }: { n: number; done?: boolean }) {
  return (
    <div
      className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-mono font-bold flex-shrink-0 transition-colors"
      style={done
        ? { background: `${T}40`, border: `1.5px solid ${T}`, color: T }
        : { background: `${T}15`, border: `1.5px solid ${T}55`, color: T }}
    >
      {done ? <CheckCheck className="w-3.5 h-3.5" /> : n}
    </div>
  );
}

function CopyButton({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <button
      onClick={copy}
      className="flex items-center gap-1.5 text-[13px] font-mono transition-colors"
      style={{ color: copied ? T : "#64748b" }}
    >
      {copied ? <CheckCheck className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      {copied ? "Copied!" : (label ?? "Copy")}
    </button>
  );
}

function CodeBlock({ code, lang = "ts" }: { code: string; lang?: string }) {
  return (
    <div className="relative rounded-lg overflow-hidden border border-white/10" style={{ background: "#0b1a2a" }}>
      <div className="flex items-center justify-between px-4 py-2 border-b border-white/10">
        <span className="text-[13px] font-mono text-slate-500 uppercase tracking-widest">{lang}</span>
        <CopyButton value={code} />
      </div>
      <pre className="p-4 text-xs font-mono text-slate-300 overflow-x-auto whitespace-pre leading-relaxed">{code}</pre>
    </div>
  );
}

function EnvVar({ name, value }: { name: string; value: string }) {
  const [show, setShow] = useState(false);
  const masked = value.slice(0, 12) + "•".repeat(Math.max(0, value.length - 12));
  return (
    <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-white/8 bg-white/2">
      <div className="min-w-0">
        <div className="text-xs font-mono font-bold" style={{ color: T }}>{name}</div>
        <div
          className="text-[13px] font-mono text-slate-400 break-all cursor-pointer select-all mt-0.5"
          onClick={() => setShow(v => !v)}
          title="Click to reveal"
        >
          {show ? value : masked}
        </div>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          onClick={() => setShow(v => !v)}
          className="text-[13px] font-mono text-slate-500 hover:text-slate-300 transition-colors"
        >
          {show ? "hide" : "show"}
        </button>
        <CopyButton value={value} />
      </div>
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

// ── Provisioning wizard ───────────────────────────────────────────────────────

type WizardStep = "form-info" | "form-rtos" | "generating" | "done" | "error";

interface ProvisionResult {
  keyId:       string;
  apiKey:      string;
  npmToken:    string;
  endpoints:   { vpsIn: string; vpsPt: string; vpsCo: string };
  envSnippet:  string;
  npmrcSnippet: string;
  issuedAt:    string;
}

const RTOS_OPTIONS = [
  { value: "freertos",       label: "FreeRTOS",              badge: "Supported" },
  { value: "vxworks",        label: "VxWorks 7",             badge: "Scaffolded" },
  { value: "qnx",            label: "QNX Neutrino",          badge: "Scaffolded" },
  { value: "bare-metal",     label: "Bare Metal",            badge: "Supported" },
  { value: "linux-embedded", label: "Embedded Linux",        badge: "Supported" },
  { value: "other",          label: "Other / Not sure yet",  badge: "" },
];

const USE_CASE_OPTIONS = [
  { value: "compliance-receipts", label: "Compliance receipts (CMMC / NIST)" },
  { value: "iot-telemetry",       label: "IoT / OT telemetry attestation" },
  { value: "defense-uas",         label: "Defense / UAS / ISR" },
  { value: "industrial-ot",       label: "Industrial OT / ICS" },
  { value: "evaluation",          label: "Technical evaluation / R&D" },
  { value: "other",               label: "Other" },
];

function ProvisioningWizard() {
  const [step, setStep] = useState<WizardStep>("form-info");
  const [name,       setName]       = useState("");
  const [email,      setEmail]      = useState("");
  const [org,        setOrg]        = useState("");
  const [rtosTarget, setRtosTarget] = useState("");
  const [useCase,    setUseCase]    = useState("");
  const [result,     setResult]     = useState<ProvisionResult | null>(null);
  const [errorMsg,   setErrorMsg]   = useState("");
  const [activeTab,  setActiveTab]  = useState<"env" | "npmrc">("env");

  const infoValid = name.trim().length > 0 && email.includes("@") && org.trim().length > 0;
  const rtosValid = rtosTarget.length > 0 && useCase.length > 0;

  const provision = useCallback(async () => {
    setStep("generating");
    try {
      const res = await fetch(`${API_BASE}nucleus/keys/provision`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ name, email, org, rtosTarget, useCase }),
      });
      if (res.status === 429) {
        const body = await res.json();
        setErrorMsg(body.detail ?? "Rate limited — one key per email per 24 hours.");
        setStep("error");
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(body.error ?? `Server error (${res.status})`);
        setStep("error");
        return;
      }
      const data: ProvisionResult = await res.json();
      setResult(data);
      setStep("done");
    } catch (err: any) {
      setErrorMsg(err?.message ?? "Network error — check your connection and try again.");
      setStep("error");
    }
  }, [name, email, org, rtosTarget, useCase]);

  const downloadEnv = () => {
    if (!result) return;
    const blob = new Blob([result.envSnippet], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = ".env.nucleus";
    a.click();
  };
  const downloadNpmrc = () => {
    if (!result) return;
    const blob = new Blob([result.npmrcSnippet], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = ".npmrc.nucleus";
    a.click();
  };

  const inputCls = "w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 transition-all";
  const focusStyle = { "--tw-ring-color": T } as React.CSSProperties;

  return (
    <div className="rounded-2xl border overflow-hidden" style={{ borderColor: `${T}30` }}>
      {/* Progress bar */}
      <div className="flex border-b border-white/10" style={{ background: `${T}08` }}>
        {(["form-info", "form-rtos", "done"] as const).map((s, i) => {
          const labels = ["Your Info", "RTOS Target", "Your Keys"];
          const active = step === s || (step === "generating" && i === 2) || (step === "error" && i === 1);
          const past   = (
            (i === 0 && ["form-rtos", "generating", "done", "error"].includes(step)) ||
            (i === 1 && ["generating", "done", "error"].includes(step))
          );
          return (
            <div
              key={s}
              className="flex-1 flex items-center justify-center gap-2 py-3 text-xs font-mono transition-colors"
              style={{ color: past || step === s ? T : "#475569", borderBottom: (step === s) ? `2px solid ${T}` : "2px solid transparent" }}
            >
              <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[13px] font-bold ${past ? "" : ""}`}
                style={{ background: past || step === s ? `${T}25` : "#ffffff10" }}>
                {past ? "✓" : i + 1}
              </span>
              <span className="hidden sm:inline">{labels[i]}</span>
            </div>
          );
        })}
      </div>

      <div className="p-6">
        <AnimatePresence mode="wait">

          {/* ── Step 1: Your Info ── */}
          {step === "form-info" && (
            <motion.div key="info" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
              <h3 className="text-base font-bold text-white mb-1 flex items-center gap-2">
                <User className="w-4 h-4" style={{ color: T }} />
                Tell us about yourself
              </h3>
              <p className="text-sm text-slate-400 mb-5">We use this to provision your key and send it to the right place.</p>
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-mono text-slate-400 mb-1 block">Your name <span className="text-red-400">*</span></label>
                  <input
                    className={inputCls}
                    style={focusStyle}
                    placeholder="Jane Smith"
                    value={name}
                    onChange={e => setName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-mono text-slate-400 mb-1 block">Work email <span className="text-red-400">*</span></label>
                  <input
                    className={inputCls}
                    style={focusStyle}
                    type="email"
                    placeholder="jane@acme.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-mono text-slate-400 mb-1 block flex items-center gap-1">
                    <Building2 className="w-3 h-3" /> Organization <span className="text-red-400">*</span>
                  </label>
                  <input
                    className={inputCls}
                    style={focusStyle}
                    placeholder="Acme Defense Systems"
                    value={org}
                    onChange={e => setOrg(e.target.value)}
                  />
                </div>
              </div>
              <button
                onClick={() => setStep("form-rtos")}
                disabled={!infoValid}
                className="mt-5 w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all"
                style={infoValid
                  ? { background: T, color: NAVY }
                  : { background: "#1e2937", color: "#8BACC8", cursor: "not-allowed" }}
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}

          {/* ── Step 2: RTOS Target ── */}
          {step === "form-rtos" && (
            <motion.div key="rtos" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
              <h3 className="text-base font-bold text-white mb-1 flex items-center gap-2">
                <Cpu className="w-4 h-4" style={{ color: T }} />
                Your deployment target
              </h3>
              <p className="text-sm text-slate-400 mb-5">This helps us tailor the generated integration code to your environment.</p>

              <div className="mb-4">
                <label className="text-xs font-mono text-slate-400 mb-2 block flex items-center gap-1">
                  <Radio className="w-3 h-3" /> Primary RTOS target
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {RTOS_OPTIONS.map(o => (
                    <button
                      key={o.value}
                      onClick={() => setRtosTarget(o.value)}
                      className="flex items-center gap-2 p-2.5 rounded-lg border text-left transition-all text-xs font-mono"
                      style={rtosTarget === o.value
                        ? { borderColor: T, background: `${T}15`, color: T }
                        : { borderColor: "#ffffff18", background: "#ffffff04", color: "#D8E8F4" }}
                    >
                      <div className="w-3 h-3 rounded-full border flex-shrink-0" style={{
                        borderColor: rtosTarget === o.value ? T : "#475569",
                        background:  rtosTarget === o.value ? T : "transparent",
                      }} />
                      <span>{o.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-5">
                <label className="text-xs font-mono text-slate-400 mb-2 block">Primary use case</label>
                <div className="space-y-1.5">
                  {USE_CASE_OPTIONS.map(o => (
                    <button
                      key={o.value}
                      onClick={() => setUseCase(o.value)}
                      className="w-full flex items-center gap-2.5 p-2.5 rounded-lg border text-left transition-all text-xs"
                      style={useCase === o.value
                        ? { borderColor: T, background: `${T}15`, color: T }
                        : { borderColor: "#ffffff18", background: "#ffffff04", color: "#D8E8F4" }}
                    >
                      <div className="w-3 h-3 rounded-full border flex-shrink-0" style={{
                        borderColor: useCase === o.value ? T : "#475569",
                        background:  useCase === o.value ? T : "transparent",
                      }} />
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setStep("form-info")}
                  className="flex-1 py-2.5 rounded-lg text-sm font-semibold border border-white/15 text-slate-400 hover:text-white hover:border-white/30 transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={provision}
                  disabled={!rtosValid}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all"
                  style={rtosValid
                    ? { background: T, color: NAVY }
                    : { background: "#1e2937", color: "#8BACC8", cursor: "not-allowed" }}
                >
                  <Key className="w-4 h-4" />
                  Generate My Keys
                </button>
              </div>
            </motion.div>
          )}

          {/* ── Generating ── */}
          {step === "generating" && (
            <motion.div key="gen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="py-12 flex flex-col items-center gap-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-full border-2 border-white/10 flex items-center justify-center" style={{ background: `${T}10` }}>
                  <Key className="w-7 h-7" style={{ color: T }} />
                </div>
                <Loader2 className="w-20 h-20 absolute -inset-2 animate-spin" style={{ color: `${T}40` }} />
              </div>
              <div className="text-center">
                <p className="text-sm font-semibold text-white">Generating your credentials…</p>
                <p className="text-xs text-slate-400 mt-1">Provisioning VPS³ access · Minting key material · Registering node</p>
              </div>
              <div className="flex gap-1.5 mt-2">
                {[0, 1, 2].map(i => (
                  <motion.div
                    key={i}
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: T }}
                    animate={{ scale: [1, 1.5, 1], opacity: [0.4, 1, 0.4] }}
                    transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }}
                  />
                ))}
              </div>
            </motion.div>
          )}

          {/* ── Error ── */}
          {step === "error" && (
            <motion.div key="err" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="flex items-start gap-3 p-4 rounded-xl border border-red-500/30 bg-red-500/8 mb-5">
                <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-red-300">Provisioning failed</p>
                  <p className="text-xs text-red-400/80 mt-1">{errorMsg}</p>
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => { setStep("form-info"); setErrorMsg(""); }}
                  className="flex-1 py-2.5 rounded-lg text-sm font-semibold border border-white/15 text-slate-400 hover:text-white transition-colors"
                >
                  Start Over
                </button>
                <a
                  href="/contact"
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold border text-white transition-colors hover:bg-white/5"
                  style={{ borderColor: `${T}40` }}
                >
                  Contact Us
                </a>
              </div>
            </motion.div>
          )}

          {/* ── Done: show keys ── */}
          {step === "done" && result && (
            <motion.div key="done" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.25 }}>
              {/* Success banner */}
              <div className="flex items-center gap-3 p-4 rounded-xl mb-5 border" style={{ borderColor: `${T}30`, background: `${T}10` }}>
                <CheckCircle2 className="w-5 h-5 flex-shrink-0" style={{ color: T }} />
                <div>
                  <p className="text-sm font-bold text-white">Keys provisioned — <span style={{ color: T }}>save them now</span></p>
                  <p className="text-xs text-slate-400 mt-0.5">These credentials are shown <strong className="text-white">once only</strong> and cannot be retrieved after you leave this page.</p>
                </div>
              </div>

              {/* Key ID */}
              <div className="mb-3 p-3 rounded-lg border border-white/8 bg-white/2 flex items-center justify-between">
                <div>
                  <div className="text-[13px] font-mono text-slate-500 uppercase tracking-wider">Key ID</div>
                  <div className="text-xs font-mono text-slate-300 mt-0.5">{result.keyId}</div>
                </div>
                <Badge label="active" color="border-teal-500/40 text-teal-400" />
              </div>

              {/* Individual env vars with show/copy */}
              <div className="space-y-2 mb-4">
                <EnvVar name="NUCLEUS_API_KEY"   value={result.apiKey} />
                <EnvVar name="NUCLEUS_NPM_TOKEN" value={result.npmToken} />
                <EnvVar name="VPS_IN_URL"        value={result.endpoints.vpsIn} />
                <EnvVar name="VPS_PT_URL"        value={result.endpoints.vpsPt} />
                <EnvVar name="VPS_CO_URL"        value={result.endpoints.vpsCo} />
              </div>

              {/* Download tabs */}
              <div className="rounded-xl border border-white/10 overflow-hidden">
                <div className="flex border-b border-white/10">
                  {(["env", "npmrc"] as const).map(t => (
                    <button
                      key={t}
                      onClick={() => setActiveTab(t)}
                      className="flex-1 py-2 text-xs font-mono transition-colors"
                      style={activeTab === t
                        ? { background: `${T}20`, color: T, borderBottom: `2px solid ${T}` }
                        : { color: "#D8E8F4", borderBottom: "2px solid transparent" }}
                    >
                      {t === "env" ? ".env file" : ".npmrc file"}
                    </button>
                  ))}
                </div>
                <div className="p-3 bg-[#050e18]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[13px] font-mono text-slate-500">
                      {activeTab === "env" ? "Add to .gitignore — never commit" : "Add to .gitignore — never commit"}
                    </span>
                    <div className="flex items-center gap-3">
                      <CopyButton value={activeTab === "env" ? result.envSnippet : result.npmrcSnippet} />
                      <button
                        onClick={activeTab === "env" ? downloadEnv : downloadNpmrc}
                        className="flex items-center gap-1 text-[13px] font-mono text-slate-500 hover:text-teal-400 transition-colors"
                      >
                        <Download className="w-3 h-3" />
                        Download
                      </button>
                    </div>
                  </div>
                  <pre className="text-[13px] font-mono text-slate-300 whitespace-pre overflow-x-auto leading-relaxed">
                    {activeTab === "env" ? result.envSnippet : result.npmrcSnippet}
                  </pre>
                </div>
              </div>

              <div className="mt-3 flex items-start gap-2 p-3 rounded-lg border border-yellow-500/20 bg-yellow-500/5">
                <AlertCircle className="w-4 h-4 text-yellow-400 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-yellow-300/80 leading-relaxed">
                  Store these credentials in your secrets manager (Doppler, AWS Secrets Manager, or
                  HashiCorp Vault) before leaving this page. They cannot be retrieved from our system
                  afterward — only revoked and reissued.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ── Static code snippets ──────────────────────────────────────────────────────

const SNIPPET_NPM = `# Step 1: authenticate to the Guardian Posse private registry
# (your NUCLEUS_NPM_TOKEN is in the .npmrc file downloaded above)
cp .npmrc.nucleus .npmrc   # or add to your global ~/.npmrc

# Step 2: install
npm install @guardian-posse/nucleus-rtos-sdk

# — or — pnpm
pnpm add @guardian-posse/nucleus-rtos-sdk`;

const SNIPPET_INIT = `import { NucleusClient } from "@guardian-posse/nucleus-rtos-sdk";

const client = new NucleusClient({
  apiKey:    process.env.NUCLEUS_API_KEY!,
  vpsIn:     process.env.VPS_IN_URL,
  vpsPt:     process.env.VPS_PT_URL,
  vpsCo:     process.env.VPS_CO_URL,
  digestAlg: "SHA-256",   // FIPS-aligned; SHA-384/512 also available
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

// 3. Compliance attestation via VPS(CO) → COMPLIANCE-CR
const complianceReceipt = await client.attest({
  sealReceiptId: sealReceipt.receiptId,
  frameworks:    ["CMMC-L2", "NIST-800-171", "EU-AI-ACT"],
});
console.log(complianceReceipt.verdict);   // "PASS" | "CAVEATED" | "FAIL"`;

const SNIPPET_VERIFY = `import { verifyReceiptChain } from "@guardian-posse/nucleus-rtos-sdk";

const result = await verifyReceiptChain({
  compReceiptId:       compReceipt.receiptId,
  sealReceiptId:       sealReceipt.receiptId,
  complianceReceiptId: complianceReceipt.receiptId,
  // Air-gap mode: supply the verifier bundle hash
  // offlineBundleHash: "sha256:<hash-from-legal-verify/verifier-hashes>",
});
console.log(result.chainValid);  // true
console.log(result.depth);       // 3`;

const SNIPPET_RTOS_C = `/* nucleus_rtos_init.c — bare-metal / FreeRTOS usage */

#include "nucleus_codec.h"

static NucleusCtx  s_ctx;
static uint8_t     s_crtaBuf[NUCLEUS_CRTA_BYTES];

int main(void) {
  NucleusConfig cfg = {
    .apiKeyHash    = API_KEY_HASH,   /* SHA-256 of NUCLEUS_API_KEY at flash time */
    .digestAlg     = NUCLEUS_SHA256,
    .vpsInEndpoint = VPS_IN_URL,
    .crtaBuf       = s_crtaBuf,
    .crtaBufLen    = sizeof(s_crtaBuf),
  };
  nucleus_init(&s_ctx, &cfg);

  NucleusEncodeResult res;
  nucleus_encode(&s_ctx, telemetry_frame, 64, &res);
  transmit_to_vps_in(&res);
}`;

// ── Receipt chain ─────────────────────────────────────────────────────────────

const RECEIPT_CHAIN = [
  { tag: "DOC-COMP-CR", title: "Compression Receipt", node: "VPS(PT) · Pass-Through", color: T,
    desc: "GCQ-compressed payload with CRTA tag binding block identity, codebook version, and codec-level chain state." },
  { tag: "DOC-SEAL-CR", title: "Seal Receipt", node: "VPS(IN) · Engine", color: "#60a5fa",
    desc: "Tamper-evident document seal anchored to the DOC-COMP-CR root hash. Binds sender identity + timestamp." },
  { tag: "COMPLIANCE-CR", title: "Compliance Receipt", node: "VPS(CO) · Speedometer", color: CORAL,
    desc: "CMMC / NIST 800-171 compliance attestation derived from the sealed document. Closes the chain." },
];

const VPS_NODES = [
  { id: "PT", short: "VPS(PT)", title: "Pass-Through", subtitle: "otcomply.com",
    role: "Fuel — Compress & Seal Documents", color: T, receipt: "DOC-COMP-CR", icon: <Package className="w-5 h-5" /> },
  { id: "IN", short: "VPS(IN)", title: "Engine", subtitle: "kojie.works",
    role: "Mints Receipts · Chain Root", color: "#60a5fa", receipt: "DOC-SEAL-CR", icon: <Zap className="w-5 h-5" /> },
  { id: "CO", short: "VPS(CO)", title: "Speedometer", subtitle: "gpcybersecurity.com",
    role: "Validate · Compliance Report", color: CORAL, receipt: "COMPLIANCE-CR", icon: <ShieldCheck className="w-5 h-5" /> },
];

const RTOS_TARGETS = [
  { name: "FreeRTOS",    badge: "POSIX Sim · Bare Metal", status: "Supported",  statusColor: "border-teal-500/40 text-teal-300",
    notes: "Pure fixed-point C; no malloc, no printf. Static-alloc task model." },
  { name: "VxWorks 7",  badge: "Wind River",              status: "Scaffolded", statusColor: "border-yellow-500/40 text-yellow-300",
    notes: "Compile-check harness. Full production use requires a VxWorks SDK license." },
  { name: "QNX Neutrino", badge: "BlackBerry QNX",        status: "Scaffolded", statusColor: "border-yellow-500/40 text-yellow-300",
    notes: "IPC via message-passing loopback. License required for hardware targets." },
  { name: "Bare Metal",  badge: "ARM Cortex-M / RISC-V",  status: "Supported",  statusColor: "border-teal-500/40 text-teal-300",
    notes: "No OS dependency. All codec state is caller-allocated." },
];

// ── Main page ─────────────────────────────────────────────────────────────────

export default function NucleusRtosSdk() {
  const [codeTab, setCodeTab] = useState<"ts" | "c" | "docker">("ts");

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: `linear-gradient(to bottom right, ${T}22, transparent 60%)` }} />
        <div className="relative container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4">
              <Badge label="SDK v1.x" color="border-teal-500/40 text-teal-400" />
              <Badge label="PRIVATE BETA" color="border-yellow-500/40 text-yellow-300" />
              <Badge label="PCMrtos" color="border-blue-500/40 text-blue-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              NUCLEUS<sup className="text-2xl md:text-3xl ml-1" style={{ color: T }}>RTOS</sup>
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                SDK Installation & API Key Provisioning
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              Hardware-rooted, tamper-evident compliance receipts across a three-node VPS³ mesh —
              on bare metal, FreeRTOS, VxWorks, or QNX. Generate your keys below and go from
              zero to a live DOC-COMP-CR → DOC-SEAL-CR → COMPLIANCE-CR chain in under 15 minutes.
            </p>
            <div className="flex flex-wrap gap-3 mb-8">
              {[
                { icon: <Cpu className="w-4 h-4" />, text: "RTOS Native" },
                { icon: <Lock className="w-4 h-4" />, text: "FIPS-Aligned" },
                { icon: <Globe className="w-4 h-4" />, text: "Air-Gap Ready" },
                { icon: <ShieldCheck className="w-4 h-4" />, text: "CMMC L2 Mapped" },
              ].map(({ icon, text }) => (
                <div key={text} className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono text-teal-300 border border-teal-500/30" style={{ background: `${T}10` }}>
                  {icon}{text}
                </div>
              ))}
            </div>
            {/* Quick jump to wizard */}
            <a href="#get-keys" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90"
               style={{ background: T, color: NAVY }}>
              <Key className="w-4 h-4" />
              Get My API Keys Now
            </a>
          </motion.div>
        </div>
      </section>

      {/* ── VPS³ Topology ────────────────────────────────────────────────── */}
      <section id="topology" className="container mx-auto px-6 py-10">
        <h2 className="text-lg font-bold text-white mb-1">VPS³ Topology</h2>
        <p className="text-sm text-slate-400 mb-6">Three sovereign nodes — each issues a distinct receipt. Your SDK credentials authorize all three in sequence.</p>
        <div className="grid md:grid-cols-3 gap-4">
          {VPS_NODES.map((node, i) => (
            <motion.div key={node.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}
              className="rounded-xl border p-5 flex flex-col gap-3" style={{ borderColor: `${node.color}30`, background: `${node.color}08` }}>
              <div className="flex items-center justify-between">
                <div className="p-2 rounded-lg" style={{ background: `${node.color}20`, color: node.color }}>{node.icon}</div>
                <span className="text-[13px] font-mono px-2 py-0.5 rounded border" style={{ borderColor: `${node.color}40`, color: node.color }}>{node.receipt}</span>
              </div>
              <div>
                <div className="text-xs font-mono font-bold text-slate-400">{node.short}</div>
                <div className="text-base font-bold text-white">{node.title}</div>
                <div className="text-xs text-slate-500">{node.subtitle}</div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{node.role}</p>
              {i < 2 && <div className="flex items-center gap-1 text-xs text-slate-600 font-mono"><ArrowRight className="w-3 h-3" />chains into next node</div>}
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── Receipt chain ─────────────────────────────────────────────────── */}
      <section className="container mx-auto px-6 pb-10">
        <h2 className="text-lg font-bold text-white mb-1">3-Receipt Chain</h2>
        <p className="text-sm text-slate-400 mb-6">Each receipt cryptographically binds to the previous — breaking any link invalidates the chain.</p>
        <div className="flex flex-col gap-3">
          {RECEIPT_CHAIN.map((r, i) => (
            <div key={r.tag} className="flex items-start gap-4 p-4 rounded-xl border"
              style={{ borderColor: `${r.color}30`, background: `${r.color}08` }}>
              <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
                style={{ background: `${r.color}25`, color: r.color }}>{i + 1}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-sm font-mono font-bold" style={{ color: r.color }}>{r.tag}</span>
                  <span className="text-xs text-white font-semibold">{r.title}</span>
                  <Badge label={r.node} color="border-slate-600 text-slate-400" />
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{r.desc}</p>
              </div>
              {i < RECEIPT_CHAIN.length - 1 && <ArrowRight className="w-4 h-4 text-slate-600 flex-shrink-0 mt-1" />}
            </div>
          ))}
        </div>
      </section>

      {/* ── Installation steps ────────────────────────────────────────────── */}
      <section className="container mx-auto px-6 pb-10">
        <h2 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
          <Terminal className="w-5 h-5" style={{ color: T }} />
          Installation Steps
        </h2>

        <div className="space-y-8">

          {/* Step 1: Prerequisites */}
          <div className="flex gap-5">
            <div className="flex flex-col items-center">
              <StepNumber n={1} />
              <div className="w-px flex-1 mt-2" style={{ background: `${T}25` }} />
            </div>
            <div className="flex-1 pb-8">
              <h3 className="text-base font-bold text-white mb-1">Prerequisites</h3>
              <p className="text-sm text-slate-400 mb-4">Confirm your environment meets these requirements before starting.</p>
              <div className="grid sm:grid-cols-2 gap-3">
                {[
                  { req: "Node.js ≥ 18 LTS", detail: "or Bun ≥ 1.0" },
                  { req: "pnpm / npm / yarn", detail: "any major version" },
                  { req: "Git & HTTPS access", detail: "to npm.guardianposse.com" },
                  { req: "API Key + NPM Token", detail: "generated in step 2 below" },
                ].map(({ req, detail }) => (
                  <div key={req} className="flex items-start gap-2 p-3 rounded-lg border border-white/8 bg-white/2">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: T }} />
                    <div>
                      <div className="text-xs font-mono font-bold text-white">{req}</div>
                      <div className="text-[13px] text-slate-500">{detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Step 2: Get API Keys (WIZARD) */}
          <div className="flex gap-5" id="get-keys">
            <div className="flex flex-col items-center">
              <StepNumber n={2} />
              <div className="w-px flex-1 mt-2" style={{ background: `${T}25` }} />
            </div>
            <div className="flex-1 pb-8">
              <h3 className="text-base font-bold text-white mb-1 flex items-center gap-2">
                <Key className="w-4 h-4" style={{ color: T }} />
                Generate Your API Key & NPM Token
              </h3>
              <p className="text-sm text-slate-400 mb-4">
                Fill in the form below — your credentials are provisioned instantly. No waiting, no email queue.
                Both your <code className="text-teal-300 text-xs font-mono">NUCLEUS_API_KEY</code> and{" "}
                <code className="text-teal-300 text-xs font-mono">NUCLEUS_NPM_TOKEN</code> are generated and shown once.
              </p>
              <ProvisioningWizard />
            </div>
          </div>

          {/* Step 3: Install */}
          <div className="flex gap-5">
            <div className="flex flex-col items-center">
              <StepNumber n={3} />
              <div className="w-px flex-1 mt-2" style={{ background: `${T}25` }} />
            </div>
            <div className="flex-1 pb-8">
              <h3 className="text-base font-bold text-white mb-1">Install the SDK</h3>
              <p className="text-sm text-slate-400 mb-4">
                Your <code className="text-teal-300 text-xs font-mono">.npmrc</code> (downloaded above) authenticates the private registry. Drop it in your project root, then install.
              </p>
              <SpiderClawPaywallGate label="Nucleus RTOS SDK install command">
                <CodeBlock code={SNIPPET_NPM} lang="shell" />
              </SpiderClawPaywallGate>
            </div>
          </div>

          {/* Step 4: Initialize */}
          <div className="flex gap-5">
            <div className="flex flex-col items-center">
              <StepNumber n={4} />
              <div className="w-px flex-1 mt-2" style={{ background: `${T}25` }} />
            </div>
            <div className="flex-1 pb-8">
              <h3 className="text-base font-bold text-white mb-1">Initialize the Client</h3>
              <p className="text-sm text-slate-400 mb-4">
                Load your env vars (from the <code className="text-teal-300 text-xs font-mono">.env</code> file downloaded above) and create a single reusable client instance.
              </p>
              <CodeBlock code={SNIPPET_INIT} lang="typescript" />
            </div>
          </div>

          {/* Step 5: Issue receipts */}
          <div className="flex gap-5">
            <div className="flex flex-col items-center">
              <StepNumber n={5} />
              <div className="w-px flex-1 mt-2" style={{ background: `${T}25` }} />
            </div>
            <div className="flex-1 pb-8">
              <h3 className="text-base font-bold text-white mb-1">Issue Your First 3-Receipt Chain</h3>
              <p className="text-sm text-slate-400 mb-4">compress → seal → attest. Each step binds to the previous via CRTA HMAC chain.</p>
              <div className="flex gap-1 mb-3">
                {(["ts", "c", "docker"] as const).map(t => (
                  <button key={t} onClick={() => setCodeTab(t)}
                    className="px-3 py-1.5 text-xs font-mono rounded-lg transition-colors"
                    style={codeTab === t ? { background: `${T}25`, color: T } : { color: "#D8E8F4" }}>
                    {t === "ts" ? "TypeScript" : t === "c" ? "C / RTOS" : "Docker"}
                  </button>
                ))}
              </div>
              {codeTab === "ts"  && <CodeBlock code={SNIPPET_RECEIPT} lang="typescript" />}
              {codeTab === "c"   && <CodeBlock code={SNIPPET_RTOS_C}  lang="c" />}
              {codeTab === "docker" && (
                <CodeBlock lang="dockerfile" code={`FROM node:20-alpine AS base
WORKDIR /app
# .npmrc is baked from build arg — never bake the API key
ARG NUCLEUS_NPM_TOKEN
RUN echo "@guardian-posse:registry=https://npm.guardianposse.com" >> .npmrc && \\
    echo "//npm.guardianposse.com/:_authToken=\${NUCLEUS_NPM_TOKEN}" >> .npmrc
COPY package.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile
COPY . .
RUN pnpm build
ENV NUCLEUS_API_KEY=""
ENV VPS_IN_URL="https://api.kojie.works"
ENV VPS_PT_URL="https://api.otcomply.com"
ENV VPS_CO_URL="https://api.gpcybersecurity.com"
CMD ["node", "dist/server.js"]`} />
              )}
            </div>
          </div>

          {/* Step 6: Verify */}
          <div className="flex gap-5">
            <div className="flex flex-col items-center"><StepNumber n={6} /></div>
            <div className="flex-1">
              <h3 className="text-base font-bold text-white mb-1">Verify the Chain</h3>
              <p className="text-sm text-slate-400 mb-4">Re-derive each receipt locally (or offline) without external calls.</p>
              <CodeBlock code={SNIPPET_VERIFY} lang="typescript" />
            </div>
          </div>

        </div>
      </section>

      {/* ── RTOS Native Deploy ────────────────────────────────────────────── */}
      <section id="rtos" className="container mx-auto px-6 pb-10">
        <h2 className="text-lg font-bold text-white mb-1 flex items-center gap-2">
          <Cpu className="w-5 h-5" style={{ color: T }} />
          RTOS Native Deployment
        </h2>
        <p className="text-sm text-slate-400 mb-6">Pure fixed-point C — no heap, no floating point, no POSIX dependencies.</p>
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          {RTOS_TARGETS.map(t => (
            <div key={t.name} className="p-4 rounded-xl border border-white/10 bg-white/2 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-bold text-white">{t.name}</span>
                  <span className="ml-2 text-[13px] font-mono text-slate-500">{t.badge}</span>
                </div>
                <Badge label={t.status} color={t.statusColor} />
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{t.notes}</p>
            </div>
          ))}
        </div>
        <div className="p-4 rounded-xl border border-slate-700 bg-white/2">
          <p className="text-xs text-slate-400 leading-relaxed">
            <span className="font-bold text-slate-300">Honesty note:</span>{" "}
            "Scaffolded" targets compile and pass structural gate checks on a POSIX build host.
            Production use on licensed RTOS hardware requires a corresponding RTOS SDK license.
          </p>
        </div>
      </section>

      {/* ── Advanced config ───────────────────────────────────────────────── */}
      <section className="container mx-auto px-6 pb-10">
        <h2 className="text-lg font-bold text-white mb-5">Advanced Configuration</h2>
        <div className="space-y-3">
          <Accordion title="Offline / Air-Gap Mode" icon={<Lock className="w-4 h-4" />}>
            <p className="text-sm text-slate-400 leading-relaxed">
              Download the offline verifier bundle from <code className="text-teal-300 text-xs font-mono">/legal-verify/verifier-hashes</code>,
              then pass its hash to <code className="text-teal-300 text-xs font-mono">verifyReceiptChain()</code> via{" "}
              <code className="text-teal-300 text-xs font-mono">offlineBundleHash</code>. No outbound calls are made in offline mode.
            </p>
          </Accordion>
          <Accordion title="Key Rotation & Zero-Downtime Rollover" icon={<Key className="w-4 h-4" />}>
            <p className="text-sm text-slate-400 leading-relaxed mb-3">
              Go to <code className="text-teal-300 text-xs font-mono">guardian-qs → Admin → API Keys</code> and click <strong className="text-white">Rotate Key</strong>.
              Both old and new keys remain valid for 24 hours. Update your secrets manager during this window.
            </p>
          </Accordion>
          <Accordion title="FIPS 140-3 Aligned Configuration" icon={<ShieldCheck className="w-4 h-4" />}>
            <p className="text-sm text-slate-400 leading-relaxed">
              Set <code className="text-teal-300 text-xs font-mono">digestAlg: "SHA-256"</code> to enforce HMAC-SHA-256 throughout.
              SHA-384 and SHA-512 are available via <code className="text-teal-300 text-xs font-mono">AUDIT_HMAC_ALG</code> for Hash-Agile CRTA (PCM-XL, GP-#60).
              The SDK reports the active algorithm in every receipt envelope — never silently downgrades.
            </p>
          </Accordion>
          <Accordion title="Webhook Receipt Delivery" icon={<Globe className="w-4 h-4" />}>
            <p className="text-sm text-slate-400 leading-relaxed">
              Register a webhook URL in the admin panel. Payloads are signed with your key's HMAC; verify the{" "}
              <code className="text-teal-300 text-xs font-mono">x-nucleus-signature</code> header before processing.
              Delivery retried 5 times with exponential back-off (2 s → 32 s).
            </p>
          </Accordion>
        </div>
      </section>

      {/* ── API quick reference ───────────────────────────────────────────── */}
      <section className="container mx-auto px-6 pb-10">
        <h2 className="text-lg font-bold text-white mb-5 flex items-center gap-2">
          <BookOpen className="w-5 h-5" style={{ color: T }} />
          API Quick Reference
        </h2>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="border-b border-white/10" style={{ background: `${T}10` }}>
                {["Method", "Node", "Receipt", "Description"].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-slate-400 font-semibold text-[13px] uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { method: "client.compress()",        node: "VPS(PT)", receipt: "DOC-COMP-CR",    desc: "GCQ-compress payload; anchor CRTA chain tag" },
                { method: "client.seal()",             node: "VPS(IN)", receipt: "DOC-SEAL-CR",    desc: "Tamper-evident seal; bind sender DID + timestamp" },
                { method: "client.attest()",           node: "VPS(CO)", receipt: "COMPLIANCE-CR",  desc: "Compliance attestation against selected frameworks" },
                { method: "verifyReceiptChain()",      node: "Local",   receipt: "—",              desc: "Re-derive chain; returns chainValid + depth" },
                { method: "client.getReceipt(id)",     node: "VPS(IN)", receipt: "any",            desc: "Fetch a previously issued receipt by ID" },
                { method: "client.rotateKey()",        node: "VPS(IN)", receipt: "—",              desc: "Programmatic key rotation (admin scope required)" },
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

      {/* ── CTA ──────────────────────────────────────────────────────────── */}
      <section className="container mx-auto px-6 pb-20">
        <div className="rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6 border"
          style={{ borderColor: `${T}30`, background: `${T}08` }}>
          <div>
            <h3 className="text-xl font-bold text-white mb-2">Need enterprise support?</h3>
            <p className="text-sm text-slate-400 max-w-lg leading-relaxed">
              Air-gap deployment, custom RTOS ports, volume keys, and dedicated onboarding available for enterprise customers.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
            <Link href="/contact"
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-colors"
              style={{ background: T, color: NAVY }}>
              Contact Sales <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/nucleus-cybersecurity"
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
              VPS³ Full Spec <ExternalLink className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
}
