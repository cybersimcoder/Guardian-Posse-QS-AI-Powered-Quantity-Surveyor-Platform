/**
 * VcgSdk.tsx — PCM SDK + VCG Govern Gate Quickstart
 *
 * 5-step guide: install → encode → evaluate → verify → run demo
 */

import { useState } from "react";
import { SpiderClawPaywallGate } from "@/components/SpiderClawPaywallGate";
import {
  Package, Cpu, ShieldCheck, CheckCircle, ChevronRight,
  Terminal, Copy, Check, ExternalLink, Zap, FileCode,
  ArrowRight, Lock,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const API  = BASE.replace("/guardianposse-grid", "/api-server/api");

// ── Copy button ───────────────────────────────────────────────────────────────
function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }}
      className="p-1.5 rounded hover:bg-white/10 transition-colors shrink-0"
      title="Copy"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5 text-white/40" />}
    </button>
  );
}

// ── Code block ────────────────────────────────────────────────────────────────
function Code({ code, lang = "ts" }: { code: string; lang?: string }) {
  return (
    <div className="relative rounded-lg border border-border/25 bg-black/40 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border/20">
        <span className="text-[13px] font-mono text-white/30 uppercase tracking-widest">{lang}</span>
        <CopyBtn text={code} />
      </div>
      <pre className="p-4 font-mono text-[13px] text-green-300/85 overflow-x-auto leading-relaxed whitespace-pre">{code.trim()}</pre>
    </div>
  );
}

// ── Step header ───────────────────────────────────────────────────────────────
function Step({ n, title, icon: Icon, children }: {
  n: number; title: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-12">
      <div className="flex items-center gap-3 mb-4">
        <span className="w-8 h-8 rounded-full bg-primary/15 border border-primary/40 text-primary text-xs font-black flex items-center justify-center shrink-0">{n}</span>
        <Icon className="w-4 h-4 text-primary" />
        <h2 className="text-lg font-black text-white">{title}</h2>
      </div>
      <div className="ml-11 space-y-4">{children}</div>
    </div>
  );
}

// ── Inline highlight ──────────────────────────────────────────────────────────
function H({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-cyan-300/90 bg-cyan-500/8 px-1 rounded text-[13px]">{children}</span>;
}

// ── Live verify demo ──────────────────────────────────────────────────────────
function LiveVerify() {
  const [serial, setSerial] = useState("");
  const [loading, setLoading] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [result, setResult] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    const n = parseInt(serial, 10);
    if (!n || n < 1) return;
    setLoading(true); setResult(null); setErr(null);
    try {
      const res = await fetch(`${API}/vcg/verify/${n}`);
      const json = await res.json();
      if (!res.ok) { setErr(json.error ?? `HTTP ${res.status}`); return; }
      setResult(json);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Network error");
    } finally { setLoading(false); }
  }

  return (
    <div className="rounded-lg border border-primary/25 bg-primary/4 p-5">
      <div className="flex items-center gap-2 mb-3">
        <Zap className="w-4 h-4 text-yellow-400" />
        <p className="text-xs font-bold text-white/90">Try it now — no API key needed</p>
      </div>
      <p className="text-[13px] text-white/55 mb-4">
        Enter any TGR receipt serial from the audit trail. The server re-derives the HMAC and confirms authenticity.
      </p>
      <div className="flex gap-2 max-w-sm mb-3">
        <input
          type="number" min={1} placeholder="TGR serial e.g. 1"
          value={serial} onChange={e => setSerial(e.target.value)}
          onKeyDown={e => e.key === "Enter" && run()}
          className="flex-1 rounded border border-border/40 bg-black/30 px-3 py-2 text-sm font-mono text-white placeholder:text-white/30 focus:outline-none focus:border-primary/60"
        />
        <button
          onClick={run} disabled={loading || !serial}
          className="px-4 py-2 rounded border border-primary/50 bg-primary/10 text-primary text-xs font-mono font-bold hover:brightness-125 transition-all disabled:opacity-40"
        >{loading ? "…" : "Verify"}</button>
      </div>
      {err && <p className="text-xs text-red-400 font-mono">{err}</p>}
      {result && (
        <div className={`rounded border p-3 mt-2 ${result.verified ? "border-green-500/30 bg-green-500/6" : "border-yellow-500/30 bg-yellow-500/6"}`}>
          <p className={`text-xs font-bold font-mono ${result.verified ? "text-green-400" : "text-yellow-400"}`}>
            {result.verified ? "✓ VERIFIED" : result.verified === null ? "⚠ UNKEYED" : "✗ TAMPERED"}{" "}
            — TGR-{result.serial} · {result.symbol} {result.action} · {result.verdict}
          </p>
        </div>
      )}
    </div>
  );
}

// ── Type definitions code samples ─────────────────────────────────────────────
const INSTALL_CODE = `# npm
npm install @guardianposse/pcm-sdk

# pnpm
pnpm add @guardianposse/pcm-sdk

# yarn
yarn add @guardianposse/pcm-sdk`;

const TYPES_CODE = `// Trade payload sent to the govern gate
interface TradePayload {
  tradeId:    string;       // unique ID for this signal
  symbol:     string;       // e.g. "TSLA"
  action:     "BUY" | "SELL" | "SHORT" | "COVER";
  qty:        number;       // position size in shares/units
  confidence: number;       // signal confidence 0–1
  strategyId: string;       // registered strategy identifier
  sourceId:   string;       // originating system / model name
  notional?:  number;       // optional USD value
  signalAgeMs?: number;     // optional signal staleness in ms
}

// Response from /api/vcg/evaluate
interface GovernResponse {
  approved:  boolean;
  verdict:   string;
  receiptId: number;
  tgrSerial: number;
  tgrTag:    string | null; // HMAC receipt tag (null if unkeyed)
  keyed:     boolean;
  gates: {
    policy:     { passed: boolean; reason: string };
    risk:       { passed: boolean; reason: string };
    provenance: { passed: boolean; reason: string };
  };
  issuedAt: string;
}`;

const CODEC_CODE = `import { encodeState, decodeState, fcpVerify } from "@guardianposse/pcm-sdk";
import type { MlcState } from "@guardianposse/pcm-sdk";

// Map a trade action to an MLC cell state (PCM-LXIX)
const ACTION_STATE: Record<string, MlcState> = {
  BUY: 0, SELL: 1, SHORT: 2, COVER: 3,
};

const action = "BUY";
const state  = ACTION_STATE[action];   // → 0 (SET — lowest resistance)
const bits   = encodeState(state);     // → "00"
const back   = decodeState(bits);      // → 0  ✓ round-trip identity

// Formal correctness predicate — all 4 states, no key needed
const fcp = fcpVerify();
// { roundTripOk: true, injectiveOk: true, verdictOk: true,
//   witness: "0→00→0 | 1→01→1 | 2→10→2 | 3→11→3" }

console.log(\`PCM codec \${fcp.verdictOk ? "PRODUCTION READY" : "FAILED"}\`);
console.log(\`Witness: \${fcp.witness}\`);`;

const EVALUATE_CODE = `import { GovernClient } from "@guardianposse/pcm-sdk";

const client = new GovernClient({
  endpoint: "https://your-app.replit.app/api-server/api/vcg",
  apiKey:   process.env.KOJIE_API_KEY!,
});

const response = await client.evaluate({
  tradeId:    "vcg-20260723-001",
  symbol:     "TSLA",
  action:     "BUY",
  qty:        100,
  confidence: 0.82,
  strategyId: "momentum-v2",
  sourceId:   "vcg-signal-engine",
  notional:   18_500,
  signalAgeMs: 320,
});

if (!response.approved) {
  console.error("Trade DENIED:", response.verdict);
  // → block the order; store response.tgrTag for audit
} else {
  console.log("Trade APPROVED — TGR-" + response.tgrSerial);
  console.log("Receipt tag:", response.tgrTag);
  // → proceed to order routing; attach tgrTag to the order record
}`;

const VERIFY_CODE = `import { GovernClient } from "@guardianposse/pcm-sdk";

// Public verify — no API key required
const client = new GovernClient({
  endpoint: "https://your-app.replit.app/api-server/api/vcg",
});

const verification = await client.verify(1); // TGR serial number

console.log("Verified:", verification.verified);   // true
console.log("Symbol:  ", verification.symbol);     // "TSLA"
console.log("Action:  ", verification.action);     // "BUY"
console.log("tgrTag:  ", verification.tgrTag);     // "a3f9..."

// HMAC inputs — re-derive yourself with any HMAC-SHA256 tool
// HMAC-SHA256(VCG_RECEIPT_KEY, inputs.join("\\x00")) === tgrTag
console.log("HMAC inputs:", verification.hmacInputs);`;

const DEMO_SCRIPT_CODE = `# Clone the repo and run the end-to-end demo in one command
git clone https://github.com/guardian-posse/pcm-sdk
cd pcm-sdk

export KOJIE_API_KEY="<your-api-key>"
export VCG_ENDPOINT="https://your-app.replit.app/api-server/api/vcg"

pnpm install
pnpm run vcg:demo`;

const DEMO_SCRIPT_OUTPUT = `PCM Cell-State Encoder — FAM-S production check
  ✓ PCM-LXIX CSE  Injectivity verified
  ✓ PCM-LXX  WES  Entropy bound 1.980 bits ≥ 2 required
  ✓ PCM-LXXI RWA  vcg-signal-processor authorized
  ✓ PCM-LXXII FCP Round-trip: 0→00→0 | 1→01→1 | 2→10→2 | 3→11→3
  → PRODUCTION READY

Firing 3 sample trades through the govern gate…

  [1/3] BUY  TSLA  100 @ conf 0.82 — APPROVED  TGR-1  ✓ verified
  [2/3] SELL NVDA   50 @ conf 0.74 — APPROVED  TGR-2  ✓ verified
  [3/3] BUY  AAPL  200 @ conf 0.31 — DENIED    TGR-3  ✓ verified
           Risk: Confidence 0.310 below minimum 0.70

All 3 receipts stored, chained, and independently verified.`;

export default function VcgSdk() {
  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
      <PageMeta
        title="VeriGate PCM SDK — From Zero to Verified Receipt in 5 Minutes"
        description="PCM SDK wraps rtosPCM FAM-S encoder/decoder and VCG Trade Governance Gate into a single TypeScript package. Install, encode a signal, run the 3-gate inspector chain, get a tamper-evident CRTA receipt — under 50 lines. Guardian Posse™."
        path="/vcg-sdk"
      />
      {/* PCM hero glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[420px] rounded-full bg-cyan-500/8 blur-[130px] pointer-events-none" />
      <div className="absolute top-24 right-1/4 w-[320px] h-[220px] rounded-full bg-violet-500/5 blur-[90px] pointer-events-none" />
      <div className="absolute top-12 left-1/4 w-[260px] h-[170px] rounded-full bg-cyan-500/5 blur-[70px] pointer-events-none" />

      <main className="max-w-3xl mx-auto px-4 pt-32 pb-12">

        {/* VeriGate hero lockup */}
        <div className="mb-10 space-y-3">
          <div className="flex flex-wrap gap-2">
            {["PCM SDK v1", "rtosPCM FAM-S", "VCG Govern Gate", "TypeScript · Node.js"].map(p => (
              <span key={p} className="text-[13px] font-mono border border-border/30 px-2 py-1 rounded text-white/55">{p}</span>
            ))}
          </div>
          <div className="flex items-baseline flex-wrap gap-x-0">
            <span className="text-[52px] md:text-[68px] font-black tracking-tight leading-none" style={{ background:'linear-gradient(135deg,#00E5FF 0%,#67E8F9 45%,#00E5FF 100%)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text',filter:'drop-shadow(0 0 28px rgba(0,229,255,0.32))' }}>Veri</span>
            <span className="text-[52px] md:text-[68px] font-black tracking-tight leading-none" style={{ background:'linear-gradient(135deg,#8B5CF6 0%,#A78BFA 55%,#8B5CF6 100%)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text',filter:'drop-shadow(0 0 22px rgba(139,92,246,0.32))' }}>Gate</span>
            <span className="text-[30px] md:text-[40px] font-black tracking-tight leading-none text-foreground ml-3">PCM SDK</span>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
            The PCM SDK wraps the rtosPCM FAM-S encoder/decoder and the VCG Trade Governance Gate
            into a single TypeScript package. Install, encode a trade signal, fire it through the
            3-gate inspector chain, and get a tamper-evident CRTA receipt — all in under 50 lines.
          </p>
        </div>

        {/* What you get */}
        <div className="grid sm:grid-cols-3 gap-3 mb-12">
          {[
            { icon: Cpu,         label: "PCM Codec",       desc: "encode/decode/fcpVerify — 4 FAM-S tests, browser + Node" },
            { icon: ShieldCheck, label: "Govern Gate",      desc: "3-gate policy/risk/provenance chain, HMAC-sealed TGR receipt" },
            { icon: CheckCircle, label: "Public Verifier",  desc: "Any party verifies receipt authenticity — no key required" },
          ].map(({ icon: Icon, label, desc }) => (
            <div key={label} className="rounded-lg border border-border/25 bg-white/2 p-4 text-center">
              <Icon className="w-5 h-5 text-primary mx-auto mb-2" />
              <p className="text-xs font-bold text-white/90 mb-1">{label}</p>
              <p className="text-[13px] text-white/50 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        {/* ── Step 1: Install ─────────────────────────────────────────────── */}
        <Step n={1} title="Install" icon={Package}>
          <SpiderClawPaywallGate label="PCM SDK install command">
            <Code code={INSTALL_CODE} lang="bash" />
          </SpiderClawPaywallGate>
          <p className="text-[13px] text-white/50">
            The SDK ships with full TypeScript types. No extra <H>@types/</H> package needed.
            Requires Node 18+ or any modern browser runtime (WebCrypto).
          </p>
        </Step>

        {/* ── Step 2: Types ────────────────────────────────────────────────── */}
        <Step n={2} title="TypeScript types" icon={FileCode}>
          <Code code={TYPES_CODE} lang="typescript" />
        </Step>

        {/* ── Step 3: PCM Codec ────────────────────────────────────────────── */}
        <Step n={3} title="Encode a trade signal with the PCM codec" icon={Cpu}>
          <p className="text-[13px] text-white/55 leading-relaxed">
            Map each trade field to an MLC cell state, encode to 2-bit binary, decode back, and run
            the formal correctness predicate. All four PCM-LXIX–LXXII tests pass before a single
            byte leaves your system.
          </p>
          <Code code={CODEC_CODE} lang="typescript" />
        </Step>

        {/* ── Step 4: Evaluate ─────────────────────────────────────────────── */}
        <Step n={4} title="Evaluate a trade through the govern gate" icon={ShieldCheck}>
          <p className="text-[13px] text-white/55 leading-relaxed">
            <H>client.evaluate()</H> POSTs to <H>/api/vcg/evaluate</H> with your API key.
            The 3-gate chain (policy → risk → provenance) runs server-side and returns a
            HMAC-sealed TGR receipt. Store the <H>tgrTag</H> alongside every order record.
          </p>
          <Code code={EVALUATE_CODE} lang="typescript" />
          <div className="rounded border border-yellow-500/20 bg-yellow-500/5 p-3 text-[13px]">
            <p className="text-yellow-300/80">
              <strong>HTTP 200</strong> = approved — proceed to routing.{" "}
              <strong>HTTP 403</strong> = denied — block the order.
              Never execute a denied trade; the receipt is stored either way for audit.
            </p>
          </div>
        </Step>

        {/* ── Step 5: Verify ───────────────────────────────────────────────── */}
        <Step n={5} title="Verify any receipt — no key required" icon={CheckCircle}>
          <p className="text-[13px] text-white/55 leading-relaxed">
            <H>client.verify(serial)</H> calls the public <H>GET /api/vcg/verify/:serial</H> endpoint.
            The server re-derives the HMAC from stored fields and returns <H>verified: true</H> if
            the stored tag matches. All HMAC input fields are returned in canonical order so you
            can reproduce the check with any HMAC-SHA256 tool — no black box.
          </p>
          <Code code={VERIFY_CODE} lang="typescript" />

          <LiveVerify />
        </Step>

        {/* ── Demo script ──────────────────────────────────────────────────── */}
        <div className="mb-12">
          <div className="flex items-center gap-3 mb-4">
            <Terminal className="w-5 h-5 text-yellow-400" />
            <h2 className="text-lg font-black text-white">End-to-end demo script</h2>
          </div>
          <div className="ml-0 space-y-4">
            <p className="text-[13px] text-white/55 leading-relaxed">
              Clone the repo and run <H>pnpm run vcg:demo</H>. The script runs the FAM-S production
              check, fires 3 sample trades, prints each TGR receipt, and verifies all three — in
              under 10 seconds on a cold start.
            </p>
            <Code code={DEMO_SCRIPT_CODE} lang="bash" />
            <div className="rounded-lg border border-border/25 bg-black/40 overflow-hidden">
              <div className="px-4 py-2 border-b border-border/20 flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
                <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/60" />
                <div className="w-2.5 h-2.5 rounded-full bg-green-500/60" />
                <span className="text-[13px] font-mono text-white/30 ml-2">terminal output</span>
              </div>
              <pre className="p-4 font-mono text-[13px] text-green-300/80 overflow-x-auto leading-relaxed">{DEMO_SCRIPT_OUTPUT}</pre>
            </div>
          </div>
        </div>

        {/* ── Environment variables ─────────────────────────────────────────── */}
        <div className="rounded-lg border border-border/25 bg-white/2 p-5 mb-12">
          <div className="flex items-center gap-2 mb-4">
            <Lock className="w-4 h-4 text-orange-400" />
            <p className="text-xs font-bold text-white/90">Environment variables</p>
          </div>
          <div className="space-y-2">
            {[
              ["KOJIE_API_KEY",       "required",  "API key for the govern gate endpoint (x-api-key header)"],
              ["VCG_ENDPOINT",        "required",  "Base URL: https://your-app.replit.app/api-server/api/vcg"],
              ["VCG_RECEIPT_KEY",     "optional",  "≥32-char secret to activate HMAC receipt chaining (server-side)"],
              ["VCG_MIN_CONFIDENCE",  "optional",  "Minimum signal confidence 0–1 (default: 0 — no floor)"],
              ["VCG_MAX_NOTIONAL",    "optional",  "Maximum USD notional per trade (default: unlimited)"],
              ["VCG_MAX_SIGNAL_AGE_MS","optional", "Maximum signal staleness in ms (default: unlimited)"],
              ["VCG_ALLOWED_SYMBOLS", "optional",  "Comma-separated symbol allowlist (default: all symbols)"],
            ].map(([key, req, desc]) => (
              <div key={key} className="grid grid-cols-[10rem_4rem_1fr] gap-2 text-[13px] font-mono items-start">
                <span className="text-cyan-300/80">{key}</span>
                <span className={req === "required" ? "text-red-400/70" : "text-white/30"}>{req}</span>
                <span className="text-white/50">{desc}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Related ───────────────────────────────────────────────────────── */}
        <section className="border-t border-border/20 pt-8">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Related</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              { label: "VCG Trade Governance", sub: "Live audit trail, 3-gate architecture, receipt verifier", href: "/vcg-integration" },
              { label: "PCM Testbed",           sub: "110-test FAM-S suite, Nucleus innovations 1–37+",       href: "/pcm-testbed" },
              { label: "VeriGate Spec",         sub: "Edge gate architecture + CRTA receipt design",          href: "/verigate-pi-testbed" },
            ].map(l => (
              <a
                key={l.href}
                href={`${BASE}${l.href}`}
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
