import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity, Brain, Clock, ChevronDown, ChevronRight,
  Copy, Check, ExternalLink, AlertTriangle, Zap, ShieldCheck, Lock
} from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const API  = BASE.replace("/guardianposse-grid", "/api-server/api");

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }}
      className="p-1 rounded hover:bg-white/10 transition-colors"
      title="Copy"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5 text-white/50" />}
    </button>
  );
}

interface Receipt {
  id: number;
  icrSerial: number;
  runId: string;
  modelId: string;
  modelVersion: string;
  inputHash: string;
  outputHash: string;
  latencyMs: number;
  purpose: string;
  callerAgent: string;
  icrRoot: string;
  icrTag: string | null;
  prevIcrTag: string;
  qsrReceiptId: number | null;
  keyed: boolean;
  issuedAt: string;
}

interface Stats {
  total: number;
  keyed: number;
  last24h: number;
  hasKey: boolean;
}

function ReceiptRow({ r }: { r: Receipt }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded border border-border/20 bg-white/2 overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-3 p-3 text-left hover:brightness-110 transition-all"
      >
        <Brain className="w-4 h-4 text-primary/70 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-white/90">{r.modelId}</span>
            <span className="text-[13px] font-mono border border-primary/30 text-primary/70 px-1.5 py-0.5 rounded">{r.modelVersion}</span>
            <span className="text-[13px] text-white/40">·</span>
            <span className="text-[13px] text-white/55 font-mono">{r.purpose}</span>
            <span className="text-[13px] text-white/40">·</span>
            <span className="text-[13px] text-white/55">{r.latencyMs}ms</span>
          </div>
          <p className="text-[13px] font-mono text-white/35 mt-0.5 truncate">ICR-{r.icrSerial} · {r.callerAgent}</p>
        </div>
        <div className="shrink-0 hidden sm:block text-right">
          {r.icrTag
            ? <span className="text-[13px] font-mono text-green-400/70">HMAC ✓</span>
            : <span className="text-[13px] font-mono text-yellow-400/60">unkeyed</span>}
          {r.qsrReceiptId && <span className="ml-2 text-[13px] font-mono text-violet-400/70">ML-DSA ✓</span>}
        </div>
        {open ? <ChevronDown className="w-4 h-4 text-white/40 shrink-0" /> : <ChevronRight className="w-4 h-4 text-white/40 shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 border-t border-white/5 pt-3 space-y-2">
          <div className="grid sm:grid-cols-2 gap-2 text-[13px]">
            {[
              ["Input hash",  r.inputHash],
              ["Output hash", r.outputHash],
              ["ICR root",    r.icrRoot],
              ["ICR tag",     r.icrTag ?? "(dormant — set ICB_RECEIPT_KEY)"],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded border border-white/8 bg-black/20 p-2">
                <p className="font-mono text-white/40 text-[13px] uppercase tracking-widest mb-1">{k}</p>
                <p className="font-mono text-[13px] text-cyan-400/75 break-all">{v}</p>
              </div>
            ))}
          </div>
          <div className="flex gap-2 text-[13px] text-white/35 font-mono flex-wrap">
            <span>runId: {r.runId}</span>
            <span>·</span>
            <span>qsrReceiptId: {r.qsrReceiptId ?? "none"}</span>
            <span>·</span>
            <span>{r.issuedAt}</span>
          </div>
        </div>
      )}
    </div>
  );
}

const EXAMPLE_HASH = "a".repeat(64);
const EXAMPLE_PAYLOAD = JSON.stringify({
  runId:        "inference-2026-07-13-001",
  modelId:      "gpt-4o",
  modelVersion: "2024-11-20",
  inputHash:    EXAMPLE_HASH,
  outputHash:   EXAMPLE_HASH.replace(/a/g, "b"),
  latencyMs:    842,
  purpose:      "legal-qa",
  callerAgent:  "verified-legal-ai"
}, null, 2);

export default function InferenceCrta() {
  const { data, isLoading, error, refetch } = useQuery<{ chain: Receipt[]; stats: Stats; count: number }>({
    queryKey: ["inference-receipts"],
    queryFn: async () => {
      const res = await fetch(`${API}/inference-crta/receipts?limit=20`);
      if (!res.ok) throw new Error(`${res.status}`);
      return res.json();
    },
    refetchInterval: 15000,
  });

  const stats = data?.stats;
  const chain = data?.chain ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="max-w-4xl mx-auto px-4 py-12">

        {/* Provenance pills */}
        <div className="flex flex-wrap gap-2 mb-8">
          {["GP-ICB-001", "PCM-CVII · Inference CRTA Bridge", "HMAC-SHA-256 + ML-DSA-65", "GP-#127"].map(p => (
            <span key={p} className="text-[13px] font-mono border border-border/30 px-2 py-1 rounded text-white/55">{p}</span>
          ))}
        </div>

        {/* Hero */}
        <div className="mb-10">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/80 font-mono mb-2">Guardian Posse™ VeriGate</p>
          <h1 className="text-4xl font-black text-white leading-tight mb-4">
            AI Inference<br/>
            <span className="text-primary">CRTA Bridge</span>
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            Every AI inference call — legal Q&A, risk evaluation, governance check — produces a
            tamper-evident CRTA receipt binding model version, input hash, and output hash into a
            continuous HMAC chain. Add the QSR tier for ML-DSA-65 (FIPS 204) post-quantum signing.
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-10">
          {[
            { icon: Activity, label: "Total Receipts", value: stats ? String(stats.total)   : "—", color: "text-primary" },
            { icon: ShieldCheck, label: "Keyed (HMAC)", value: stats ? String(stats.keyed)  : "—", color: "text-green-400" },
            { icon: Clock, label: "Last 24 h",       value: stats ? String(stats.last24h)   : "—", color: "text-cyan-400" },
            { icon: Brain, label: "PQC Signed",      value: "0",                                   color: "text-violet-400" },
          ].map(s => (
            <div key={s.label} className="rounded-lg border border-border/25 bg-white/2 p-4 text-center">
              <s.icon className={`w-4 h-4 ${s.color} mx-auto mb-2`} />
              <p className={`text-xl font-black font-mono ${s.color}`}>{s.value}</p>
              <p className="text-[13px] text-white/50 uppercase tracking-wider mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>

        {/* How it works */}
        <section className="mb-10">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Architecture</p>
          <h2 className="text-2xl font-black text-white mb-5">Inference Receipt Chain</h2>
          <div className="space-y-2">
            {[
              {
                id: "01", color: "text-primary", border: "border-primary/25", bg: "bg-primary/4",
                label: "Input Binding",
                detail: "Caller computes sha256(prompt) before inference. Hash sent with the receipt — no prompt text ever stored.",
                tag: "inputHash = sha256(prompt_text)",
              },
              {
                id: "02", color: "text-cyan-400", border: "border-cyan-500/25", bg: "bg-cyan-500/4",
                label: "Output Binding",
                detail: "Caller computes sha256(response) after inference. Both hashes bind the model I/O pair without storing content.",
                tag: "outputHash = sha256(model_response)",
              },
              {
                id: "03", color: "text-green-400", border: "border-green-500/25", bg: "bg-green-500/4",
                label: "ICR Root (deterministic)",
                detail: "SHA-256 over model identity, I/O content hashes, timing, and run identifier. Same inputs always produce the same root — re-derivable for audit. Field layout patent-pending.",
                tag: "icrRoot = sha256( model identity ∥ I/O hashes ∥ timing ∥ run ID )",
              },
              {
                id: "04", color: "text-yellow-400", border: "border-yellow-500/25", bg: "bg-yellow-500/4",
                label: "HMAC Chain Tag (dormant-until-ICB_RECEIPT_KEY)",
                detail: "HMAC-SHA-256 over the root, a purpose label, and the prior chain tag — binds each receipt into a continuous chain. Activates when ICB_RECEIPT_KEY (≥32 chars) is set. Field layout patent-pending.",
                tag: "icrTag = HMAC( key, icrRoot ∥ purpose ∥ prevTag )  — field layout patent-pending",
              },
              {
                id: "QSR", color: "text-violet-400", border: "border-violet-500/25", bg: "bg-violet-500/4",
                label: "ML-DSA-65 QSR Layer (dormant-until-QSR keys)",
                detail: "Optional: POST /api/qsr/sign with icrTag to add a FIPS 204 Dilithium signature. Receipt then resists harvest-now-decrypt-later attacks for the archive's full lifetime.",
                tag: "qsrTag = ML-DSA-65.sign(icrTag, QSR_SECRET_KEY)",
              },
            ].map((s, i, arr) => (
              <div key={s.id}>
                <div className={`rounded-lg border ${s.border} ${s.bg} p-4`}>
                  <div className="flex items-center gap-3 mb-2">
                    <span className={`text-[13px] font-black font-mono ${s.color} border ${s.border} px-2 py-0.5 rounded`}>{s.id}</span>
                    <p className={`text-sm font-bold ${s.color}`}>{s.label}</p>
                  </div>
                  <p className="text-[13px] text-muted-foreground mb-2">{s.detail}</p>
                  <div className="rounded border border-white/8 bg-black/20 p-2 flex items-center justify-between gap-2">
                    <p className="font-mono text-[13px] text-white/50 break-all">{s.tag}</p>
                    <CopyBtn text={s.tag} />
                  </div>
                </div>
                {i < arr.length - 1 && (
                  <div className="flex justify-center my-1">
                    <ChevronRight className="w-3 h-3 text-white/30 rotate-90" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Integration */}
        <section className="mb-10">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Integration</p>
          <h2 className="text-2xl font-black text-white mb-5">Wire Inference Recording</h2>

          <div className="space-y-5">
            {/* Step 1 */}
            <div className="rounded-lg border border-border/25 bg-white/2 p-5">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-6 h-6 rounded-full bg-primary/20 border border-primary/40 text-primary text-[13px] font-black flex items-center justify-center">1</span>
                <p className="text-xs font-bold text-white/90">Hash input/output around your inference call</p>
              </div>
              <div className="rounded border border-border/20 bg-black/30 p-3 relative text-[13px]">
                <div className="absolute top-2 right-2"><CopyBtn text={`import crypto from "node:crypto";\nconst inputHash  = crypto.createHash("sha256").update(prompt).digest("hex");\nconst response   = await callModel(prompt);\nconst outputHash = crypto.createHash("sha256").update(response).digest("hex");`} /></div>
                <pre className="font-mono text-green-300/80 overflow-x-auto">{`import crypto from "node:crypto";
const inputHash  = crypto.createHash("sha256").update(prompt).digest("hex");
const response   = await callModel(prompt);
const outputHash = crypto.createHash("sha256").update(response).digest("hex");`}</pre>
              </div>
            </div>

            {/* Step 2 */}
            <div className="rounded-lg border border-border/25 bg-white/2 p-5">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-6 h-6 rounded-full bg-primary/20 border border-primary/40 text-primary text-[13px] font-black flex items-center justify-center">2</span>
                <p className="text-xs font-bold text-white/90">POST the receipt to the bridge</p>
              </div>
              <div className="rounded border border-border/20 bg-black/30 p-3 relative text-[13px]">
                <div className="absolute top-2 right-2"><CopyBtn text={EXAMPLE_PAYLOAD} /></div>
                <pre className="font-mono text-cyan-300/80 overflow-x-auto">{`POST ${API}/inference-crta/record
x-api-key: <KOJIE_API_KEY>

${EXAMPLE_PAYLOAD}`}</pre>
              </div>
            </div>

            {/* Step 3 - optional QSR */}
            <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-5">
              <div className="flex items-center gap-2 mb-3">
                <Zap className="w-4 h-4 text-violet-400" />
                <p className="text-xs font-bold text-white/90">Optional: add ML-DSA-65 signing via QSR</p>
              </div>
              <div className="rounded border border-border/20 bg-black/30 p-3 text-[13px]">
                <pre className="font-mono text-violet-300/80 overflow-x-auto">{`// After recording the inference receipt, sign the icrTag with QSR:
POST ${API}/qsr/sign
x-api-key: <KOJIE_API_KEY>

{
  "crtaTag":  "<icrTag from step 2>",
  "purpose":  "inference",
  "sourceId": "verified-legal-ai"
}`}</pre>
              </div>
              <p className="text-[13px] text-white/55 mt-2">
                Requires QSR_SECRET_KEY + QSR_PUBLIC_KEY set in environment.
                Generate a fresh ML-DSA-65 keypair: <code className="text-violet-400/80">GET {API}/qsr/keygen</code>
              </p>
            </div>

            {/* Env vars */}
            <div className="rounded-lg border border-yellow-500/20 bg-yellow-500/4 p-5">
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle className="w-4 h-4 text-yellow-400" />
                <p className="text-xs font-bold text-white/90">Environment variables</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-2 text-[13px] font-mono">
                {[
                  ["ICB_RECEIPT_KEY", "≥32-char secret", "Activates HMAC chain — required for keyed receipts"],
                  ["QSR_SECRET_KEY",  "hex ML-DSA-65 secret key", "Activates ML-DSA-65 per-tag signing"],
                  ["QSR_PUBLIC_KEY",  "hex ML-DSA-65 public key", "Paired with QSR_SECRET_KEY for verification"],
                ].map(([k, ex, desc]) => (
                  <div key={k} className="rounded border border-white/8 bg-black/20 p-2">
                    <p className="text-yellow-300/80">{k}</p>
                    <p className="text-white/40 text-[13px]">e.g. {ex}</p>
                    <p className="text-white/55 text-[13px] mt-0.5">{desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Regulatory */}
        <section className="mb-10">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Regulatory Mapping</p>
          <h2 className="text-2xl font-black text-white mb-5">Evidence Posture</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              { ref: "EU AI Act Art. 12–13", desc: "Technical documentation: model version, I/O provenance, and decision traceability bound per-run." },
              { ref: "NIST AI RMF MAP-2.1", desc: "AI model output binding and chain of custody — input/output hash per inference call." },
              { ref: "NIST AI RMF GOVERN-1.6", desc: "Continuous governance posture: every inference in scope is receipted, not sampled." },
            ].map(r => (
              <div key={r.ref} className="rounded-lg border border-border/25 bg-white/2 p-4">
                <p className="text-[13px] font-mono text-primary/70 mb-1">{r.ref}</p>
                <p className="text-[13px] text-white/65 leading-relaxed">{r.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Audit trail */}
        <section className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono">Live Audit Trail</p>
            <button
              onClick={() => refetch()}
              className="flex items-center gap-1.5 text-[13px] font-mono text-primary/70 border border-primary/30 px-2 py-1 rounded hover:brightness-125 transition-all"
            >
              <Activity className="w-3 h-3" />
              Refresh
            </button>
          </div>
          <h2 className="text-2xl font-black text-white mb-5">Inference Receipts</h2>

          {isLoading && (
            <div className="rounded-lg border border-border/25 p-8 text-center">
              <Clock className="w-6 h-6 text-white/30 mx-auto mb-2" />
              <p className="text-xs text-white/50">Loading…</p>
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-red-500/25 bg-red-500/5 p-4 text-center">
              <p className="text-xs text-red-400">Could not load receipts — authenticate to view the audit trail.</p>
            </div>
          )}
          {!isLoading && !error && chain.length === 0 && (
            <div className="rounded-lg border border-border/20 bg-white/2 p-8 text-center">
              <Brain className="w-8 h-8 text-white/20 mx-auto mb-3" />
              <p className="text-sm text-white/55 mb-1">No inference receipts yet</p>
              <p className="text-[13px] text-white/35">
                POST to <code className="text-primary/70">/api/inference-crta/record</code> from any inference pipeline to begin recording.
              </p>
            </div>
          )}
          {!isLoading && !error && chain.length > 0 && (
            <div className="space-y-2">
              {chain.map(r => <ReceiptRow key={r.id} r={r} />)}
              {!stats?.hasKey && (
                <div className="rounded border border-yellow-500/20 bg-yellow-500/5 p-3 mt-2">
                  <p className="text-[13px] text-yellow-300/80 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    ICR chain is dormant — set <code>ICB_RECEIPT_KEY</code> (≥32 chars) to activate HMAC chaining.
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Links */}
        <section className="border-t border-border/20 pt-8">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Related</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              { label: "PQC Algorithm Manifest", sub: "NIST FIPS 203/204/205 live algorithm map", href: "/pqc-manifest" },
              { label: "VCG Trade Governance", sub: "3-gate PCM TGR chain — first QSR target", href: "/vcg-integration" },
              { label: "AI Governance Kernel", sub: "Full 6-module inspector chain specification", href: "/ai-governance-kernel" },
            ].map(l => (
              <a
                key={l.href}
                href={l.href}
                className="flex items-start gap-3 rounded-lg border border-border/25 bg-white/2 p-4 hover:brightness-110 transition-all group"
              >
                <div className="flex-1">
                  <p className="text-xs font-bold text-white/90 mb-0.5">{l.label}</p>
                  <p className="text-[13px] text-muted-foreground/80 leading-relaxed">{l.sub}</p>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-white/30 shrink-0 mt-0.5 group-hover:text-white/60 transition-colors" />
              </a>
            ))}
          </div>
        </section>

      </main>
    </div>
  );
}
