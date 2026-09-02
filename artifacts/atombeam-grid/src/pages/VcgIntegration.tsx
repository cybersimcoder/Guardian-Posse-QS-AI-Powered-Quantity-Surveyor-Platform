import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ShieldCheck, ShieldX, Activity, TrendingUp, Clock,
  CheckCircle, XCircle, AlertTriangle, ChevronDown, ChevronRight,
  Copy, Check, ExternalLink, Zap, Lock, Cpu, FlaskConical,
} from "lucide-react";
import {
  encodeState, decodeState, verifyInjectivity, fcpVerify,
  wesEntropyBound, wesGate, rwaGate,
  type MlcState, type WesCell,
} from "@workspace/nucleus-pcm";
import VcgControlCenter from "@/components/VcgControlCenter";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const API  = BASE.replace("/guardianposse-grid", "/api-server/api");

const ENDPOINT = `${typeof window !== "undefined" ? window.location.origin : ""}${API}/vcg`;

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

function GatePill({ passed, label }: { passed: boolean; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1 text-[13px] font-mono px-2 py-0.5 rounded border ${
      passed
        ? "text-green-400 border-green-500/30 bg-green-500/8"
        : "text-red-400 border-red-500/30 bg-red-500/8"
    }`}>
      {passed ? <CheckCircle className="w-2.5 h-2.5" /> : <XCircle className="w-2.5 h-2.5" />}
      {label}
    </span>
  );
}

interface Receipt {
  id: number;
  tgrSerial: number;
  tradeId: string;
  symbol: string;
  action: string;
  qty: string;
  confidence: string;
  strategyId: string;
  sourceId: string;
  policyPassed: boolean;
  policyReason: string;
  riskPassed: boolean;
  riskReason: string;
  provenancePassed: boolean;
  positionPassed?: boolean | null;
  positionReason?: string | null;
  provenanceReason: string;
  approved: boolean;
  verdict: string;
  tgrTag: string | null;
  keyed: boolean;
  issuedAt: string;
}

interface Stats {
  total: number;
  approved: number;
  denied: number;
  last24h: number;
  keyed: boolean;
}

function ReceiptRow({ r }: { r: Receipt }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`rounded border ${r.approved ? "border-green-500/20 bg-green-500/4" : "border-red-500/20 bg-red-500/4"} overflow-hidden`}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-3 p-3 text-left hover:brightness-110 transition-all"
      >
        {r.approved
          ? <ShieldCheck className="w-4 h-4 text-green-400 shrink-0" />
          : <ShieldX className="w-4 h-4 text-red-400 shrink-0" />}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-white/90">{r.symbol}</span>
            <span className={`text-[13px] font-mono px-1.5 py-0.5 rounded border ${
              r.action === "BUY" || r.action === "COVER" ? "text-green-400 border-green-500/30" : "text-red-400 border-red-500/30"
            }`}>{r.action}</span>
            <span className="text-[13px] text-white/55 font-mono">qty {r.qty}</span>
            <span className="text-[13px] text-white/40">·</span>
            <span className="text-[13px] text-white/55 font-mono">conf {(Number(r.confidence) * 100).toFixed(0)}%</span>
            <span className="text-[13px] text-white/40">·</span>
            <span className="text-[13px] font-mono text-white/45">{r.strategyId}</span>
          </div>
          <p className="text-[13px] text-white/65 mt-0.5 truncate">{r.verdict}</p>
        </div>
        <div className="shrink-0 text-right hidden sm:block">
          <p className="text-[13px] text-white/40 font-mono">TGR-{r.tgrSerial}</p>
          <p className="text-[13px] text-white/35 font-mono">{new Date(r.issuedAt).toLocaleTimeString()}</p>
        </div>
        {open ? <ChevronDown className="w-4 h-4 text-white/40 shrink-0" /> : <ChevronRight className="w-4 h-4 text-white/40 shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 border-t border-white/5 pt-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            <GatePill passed={r.policyPassed} label="Policy" />
            <GatePill passed={r.riskPassed} label="Risk" />
            <GatePill passed={r.provenancePassed} label="Provenance" />
            {r.positionPassed !== undefined && (
              <GatePill passed={r.positionPassed ?? false} label="Position" />
            )}
          </div>
          <div className="grid sm:grid-cols-3 gap-2 text-[13px]">
            <div className="rounded border border-white/8 bg-white/2 p-2">
              <p className="font-mono text-white/50 uppercase tracking-widest text-[13px] mb-1">Policy reason</p>
              <p className="text-white/75">{r.policyReason}</p>
            </div>
            <div className="rounded border border-white/8 bg-white/2 p-2">
              <p className="font-mono text-white/50 uppercase tracking-widest text-[13px] mb-1">Risk reason</p>
              <p className="text-white/75">{r.riskReason}</p>
            </div>
            <div className="rounded border border-white/8 bg-white/2 p-2">
              <p className="font-mono text-white/50 uppercase tracking-widest text-[13px] mb-1">Provenance reason</p>
              <p className="text-white/75">{r.provenanceReason}</p>
            </div>
          </div>
          {r.tgrTag && (
            <div className="rounded border border-border/20 bg-black/20 p-2">
              <p className="font-mono text-white/45 uppercase tracking-widest text-[8px] mb-1">CRTA receipt tag</p>
              <p className="font-mono text-[8px] text-cyan-400/80 break-all">{r.tgrTag}</p>
            </div>
          )}
          <div className="flex gap-2 text-[13px] text-white/40 font-mono flex-wrap">
            <span>tradeId: {r.tradeId}</span>
            <span>·</span>
            <span>source: {r.sourceId}</span>
            <span>·</span>
            <span>keyed: {String(r.keyed)}</span>
            <span>·</span>
            <span>{r.issuedAt}</span>
          </div>
        </div>
      )}
    </div>
  );
}

const EXAMPLE_PAYLOAD = JSON.stringify({
  tradeId: "vcg-20260713-001",
  symbol: "TSLA",
  action: "BUY",
  qty: 100,
  confidence: 0.82,
  strategyId: "momentum-v2",
  sourceId: "vcg-signal-engine",
  notional: 18500,
  signalAgeMs: 320
}, null, 2);

const EXAMPLE_CURL = (endpoint: string, apiKey: string) =>
`curl -X POST ${endpoint}/evaluate \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${apiKey}" \\
  -d '${JSON.stringify({
    tradeId: "vcg-20260713-001",
    symbol: "TSLA",
    action: "BUY",
    qty: 100,
    confidence: 0.82,
    strategyId: "momentum-v2",
    sourceId: "vcg-signal-engine"
  })}'`;

// ── TGR Receipt Verifier panel ────────────────────────────────────────────────
interface TgrVerification {
  found: boolean;
  serial: number | null;
  tradeId: string | null;
  symbol: string | null;
  action: string | null;
  qty: string | null;
  confidence: string | null;
  strategyId: string | null;
  sourceId: string | null;
  notional: string | null;
  signalAgeMs: number | null;
  approved: boolean | null;
  verdict: string | null;
  keyed: boolean;
  tgrTag: string | null;
  prevTgrTag: string | null;
  policyPassed: boolean | null;
  riskPassed: boolean | null;
  provenancePassed: boolean | null;
  verified: boolean | null;
  issuedAt: string | null;
  hmacInputs: string[] | null;
}

const HMAC_INPUT_LABELS = [
  "tradeId", "symbol", "action", "qty", "confidence",
  "policyTag", "riskTag", "provenanceTag", "approved/denied",
  "issuedAt", "prevTgrTag",
];

function TgrVerifyPanel() {
  const [serial, setSerial] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TgrVerification | null>(null);
  const [fetchErr, setFetchErr] = useState<string | null>(null);

  async function verify() {
    const n = parseInt(serial, 10);
    if (!n || n < 1) return;
    setLoading(true);
    setResult(null);
    setFetchErr(null);
    try {
      const res = await fetch(`${API}/vcg/verify/${n}`);
      const json = await res.json();
      if (!res.ok) { setFetchErr(json.error ?? `HTTP ${res.status}`); return; }
      setResult(json as TgrVerification);
    } catch (e: unknown) {
      setFetchErr(e instanceof Error ? e.message : "Network error");
    } finally {
      setLoading(false);
    }
  }

  const curlCmd = `curl ${API}/vcg/verify/${serial || "<serial>"}`;

  return (
    <section className="mb-10">
      <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Self-Verifiable Receipts</p>
      <h2 className="text-2xl font-black text-white mb-2">Verify a TGR Receipt</h2>
      <p className="text-sm text-muted-foreground leading-relaxed mb-6 max-w-2xl">
        Any party can verify a TGR receipt is authentic and unmodified — no API key required.
        Enter a receipt serial number; the server re-derives the HMAC from stored fields and
        confirms the stored tag matches. Full field values are returned so you can audit
        exactly what was signed.
      </p>

      {/* Input row */}
      <div className="flex gap-2 mb-6 max-w-sm">
        <input
          type="number"
          min={1}
          placeholder="TGR serial number"
          value={serial}
          onChange={e => setSerial(e.target.value)}
          onKeyDown={e => e.key === "Enter" && verify()}
          className="flex-1 rounded border border-border/40 bg-black/30 px-3 py-2 text-sm font-mono text-white placeholder:text-white/30 focus:outline-none focus:border-primary/60"
        />
        <button
          onClick={verify}
          disabled={loading || !serial}
          className="px-4 py-2 rounded border border-primary/50 bg-primary/10 text-primary text-xs font-mono font-bold hover:brightness-125 transition-all disabled:opacity-40"
        >
          {loading ? "…" : "Verify"}
        </button>
      </div>

      {/* curl shortcut */}
      <div className="rounded border border-border/20 bg-black/30 p-3 mb-6 flex items-center justify-between gap-2">
        <span className="font-mono text-[13px] text-green-300/70 truncate">{curlCmd}</span>
        <CopyBtn text={curlCmd} />
      </div>

      {/* Error */}
      {fetchErr && (
        <div className="rounded border border-red-500/30 bg-red-500/8 p-4 mb-4">
          <p className="text-xs text-red-400 font-mono">{fetchErr}</p>
        </div>
      )}

      {/* Result */}
      {result && (
        <div className="space-y-4">

          {/* Verdict banner */}
          <div className={`rounded-lg border p-4 flex items-center gap-3 ${
            result.verified === true  ? "border-green-500/35 bg-green-500/6" :
            result.verified === false ? "border-red-500/35 bg-red-500/6" :
            "border-yellow-500/35 bg-yellow-500/6"
          }`}>
            {result.verified === true  && <ShieldCheck className="w-6 h-6 text-green-400 shrink-0" />}
            {result.verified === false && <ShieldX className="w-6 h-6 text-red-400 shrink-0" />}
            {result.verified === null  && <AlertTriangle className="w-6 h-6 text-yellow-400 shrink-0" />}
            <div>
              <p className={`text-sm font-bold ${
                result.verified === true ? "text-green-400" :
                result.verified === false ? "text-red-400" : "text-yellow-400"
              }`}>
                {result.verified === true  ? "VERIFIED — HMAC tag matches stored receipt" :
                 result.verified === false ? "TAMPERED — recomputed tag does NOT match stored receipt" :
                 "UNKEYED — receipt was stored before HMAC key was configured"}
              </p>
              <p className="text-[13px] text-white/55 mt-0.5">
                TGR-{result.serial} · {result.symbol} {result.action} · {result.verdict}
              </p>
            </div>
          </div>

          {/* Trade fields */}
          <div className="rounded-lg border border-border/25 bg-white/2 p-5">
            <p className="text-[13px] font-mono text-white/40 uppercase tracking-widest mb-3">Trade Fields</p>
            <div className="grid sm:grid-cols-3 gap-2 text-[13px] font-mono">
              {[
                ["symbol", result.symbol],
                ["action", result.action],
                ["qty", result.qty],
                ["confidence", result.confidence ? (Number(result.confidence) * 100).toFixed(0) + "%" : null],
                ["strategyId", result.strategyId],
                ["sourceId", result.sourceId],
                ["notional", result.notional ? `$${Number(result.notional).toLocaleString()}` : "—"],
                ["signalAgeMs", result.signalAgeMs !== null ? `${result.signalAgeMs}ms` : "—"],
                ["issuedAt", result.issuedAt ? new Date(result.issuedAt).toLocaleString() : null],
              ].map(([k, v]) => (
                <div key={k} className="rounded border border-white/8 bg-black/20 p-2">
                  <p className="text-white/40 text-[13px] uppercase tracking-wider mb-0.5">{k}</p>
                  <p className="text-white/85 break-all">{v ?? "—"}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Gate verdicts */}
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Policy Gate", ok: result.policyPassed },
              { label: "Risk Gate",   ok: result.riskPassed },
              { label: "Provenance",  ok: result.provenancePassed },
              { label: "Approved",    ok: result.approved },
            ].map(g => (
              <GatePill key={g.label} passed={!!g.ok} label={g.label} />
            ))}
          </div>

          {/* HMAC inputs — canonical order */}
          {result.hmacInputs && (
            <div className="rounded-lg border border-border/25 bg-white/2 p-5">
              <p className="text-[13px] font-mono text-white/40 uppercase tracking-widest mb-3">
                HMAC-SHA256 Inputs — canonical \x00-delimited order
              </p>
              <div className="space-y-1.5">
                {result.hmacInputs.map((v, i) => (
                  <div key={i} className="flex items-start gap-2 font-mono text-[13px]">
                    <span className="w-28 shrink-0 text-white/35">{HMAC_INPUT_LABELS[i]}</span>
                    <span className="text-cyan-300/80 break-all">{v || "(empty string)"}</span>
                  </div>
                ))}
              </div>
              <p className="text-[13px] text-white/30 mt-3">
                To independently verify: <span className="text-white/50">HMAC-SHA256(VCG_RECEIPT_KEY, join(inputs, "\x00"))</span> must equal the tgrTag below.
              </p>
            </div>
          )}

          {/* Tags */}
          <div className="space-y-2">
            {[
              { label: "tgrTag (stored)", value: result.tgrTag },
              { label: "prevTgrTag (chain link)", value: result.prevTgrTag },
            ].map(t => (
              <div key={t.label} className="rounded border border-border/20 bg-black/25 p-3">
                <p className="text-[13px] font-mono text-white/35 uppercase tracking-widest mb-1">{t.label}</p>
                <p className="font-mono text-[13px] text-cyan-400/80 break-all">{t.value ?? "(null — unkeyed)"}</p>
              </div>
            ))}
          </div>

        </div>
      )}
    </section>
  );
}

// ── Helper: map trade fields to MLC states ────────────────────────────────────
function actionToMlc(action: string): MlcState {
  const map: Record<string, MlcState> = { BUY: 0, SELL: 1, SHORT: 2, COVER: 3 };
  return map[action] ?? 0;
}
function confToMlc(conf: number): MlcState {
  if (conf >= 0.8) return 0;
  if (conf >= 0.6) return 1;
  if (conf >= 0.4) return 2;
  return 3;
}

const WES_CELL: WesCell = {
  cellAddr: "VCG-SIG-01",
  writeCycles: 1_000_000,
  maxEndurance: 100_000_000,
  bitsPerCell: 2,
};

function PcmCodecPanel() {
  const [action, setAction] = useState<"BUY" | "SELL" | "SHORT" | "COVER">("BUY");
  const [conf, setConf] = useState(0.82);
  const [ran, setRan] = useState(false);

  const result = useMemo(() => {
    const fcp = fcpVerify();
    const actionState = actionToMlc(action);
    const confState   = confToMlc(conf);

    const cells: { addr: string; label: string; state: MlcState }[] = [
      { addr: "VCG-ACT-01", label: `action=${action}`, state: actionState },
      { addr: "VCG-CNF-01", label: `confidence=${conf.toFixed(2)}`, state: confState },
    ];

    const encoded = cells.map(c => ({ ...c, bits: encodeState(c.state) }));
    const decoded = encoded.map(c => ({ ...c, back: decodeState(c.bits) }));
    const roundTripOk = decoded.every(c => c.back === c.state);

    const injectiveOk  = verifyInjectivity();
    const entropyOk    = wesGate(WES_CELL, 2);
    const entropyBound = wesEntropyBound(WES_CELL);

    const rwa = rwaGate({
      taskId: "vcg-signal-processor",
      priorityLevel: 2,
      cellAddr: "VCG-ACT-01",
      prevState: 0,
      nextState: actionState,
      authorizedWriters: ["vcg-signal-processor", "vcg-risk-engine"],
    });

    const suite = [
      { id: "PCM-LXIX · CSE", label: "Cell-State Encoder", desc: "Injectivity: ∀ s≠t → encode(s)≠encode(t)", ok: injectiveOk },
      { id: "PCM-LXX  · WES", label: "Wear-Leveled Entropy Source", desc: `Entropy bound ${entropyBound.toFixed(3)} bits ≥ 2 required`, ok: entropyOk },
      { id: "PCM-LXXI · RWA", label: "RTOS Write Attestation", desc: rwa.reason, ok: rwa.authorized },
      { id: "PCM-LXXII· FCP", label: "Formal Correctness Predicate", desc: `Round-trip: ${fcp.witness}`, ok: fcp.verdictOk },
    ];

    const productionReady = suite.every(s => s.ok) && roundTripOk;

    return { fcp, cells: decoded, suite, productionReady, entropyBound };
  }, [action, conf]);

  return (
    <section className="mb-10">
      <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">PCM Codec · rtosPCM FAM-S</p>
      <div className="flex items-end justify-between mb-5 gap-4 flex-wrap">
        <h2 className="text-2xl font-black text-white">PCM Codec Production Readiness</h2>
        <span className={`inline-flex items-center gap-1.5 text-xs font-mono font-black px-3 py-1.5 rounded border ${
          result.productionReady
            ? "text-green-400 border-green-500/40 bg-green-500/8"
            : "text-red-400 border-red-500/40 bg-red-500/8"
        }`}>
          {result.productionReady ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
          {result.productionReady ? "PRODUCTION READY" : "NOT READY"}
        </span>
      </div>

      {/* Interactive trade → MLC encoder */}
      <div className="rounded-lg border border-border/25 bg-white/2 p-5 mb-4">
        <div className="flex items-center gap-2 mb-4">
          <Cpu className="w-4 h-4 text-cyan-400" />
          <p className="text-xs font-bold text-white/90">Encode a trade signal → MLC cell states</p>
        </div>

        <div className="flex flex-wrap gap-4 mb-5">
          <div>
            <p className="text-[13px] font-mono text-white/50 uppercase tracking-widest mb-1">Action</p>
            <div className="flex gap-1">
              {(["BUY","SELL","SHORT","COVER"] as const).map(a => (
                <button
                  key={a}
                  onClick={() => setAction(a)}
                  className={`text-[13px] font-mono px-2 py-1 rounded border transition-all ${
                    action === a
                      ? "text-cyan-300 border-cyan-500/50 bg-cyan-500/10"
                      : "text-white/40 border-white/10 hover:border-white/25"
                  }`}
                >{a}</button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[13px] font-mono text-white/50 uppercase tracking-widest mb-1">Confidence: {conf.toFixed(2)}</p>
            <input
              type="range" min={0} max={1} step={0.01} value={conf}
              onChange={e => setConf(Number(e.target.value))}
              className="w-40 accent-cyan-500"
            />
          </div>
        </div>

        {/* Encode → decode trace */}
        <div className="space-y-2">
          {result.cells.map(c => (
            <div key={c.addr} className="rounded border border-white/8 bg-black/20 p-3">
              <p className="text-[13px] font-mono text-white/40 mb-2 uppercase tracking-widest">{c.addr} — {c.label}</p>
              <div className="flex items-center gap-2 flex-wrap font-mono text-[13px]">
                <span className="text-white/60">state</span>
                <span className="text-violet-300 font-black">{c.state}</span>
                <ChevronRight className="w-3 h-3 text-white/30" />
                <span className="text-white/60">encode →</span>
                <span className="text-cyan-300 font-black">{c.bits}</span>
                <ChevronRight className="w-3 h-3 text-white/30" />
                <span className="text-white/60">decode →</span>
                <span className={`font-black ${c.back === c.state ? "text-green-400" : "text-red-400"}`}>{c.back}</span>
                {c.back === c.state
                  ? <CheckCircle className="w-3.5 h-3.5 text-green-400" />
                  : <XCircle className="w-3.5 h-3.5 text-red-400" />}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 rounded border border-white/8 bg-black/10 p-3">
          <p className="text-[13px] font-mono text-white/40 uppercase tracking-widest mb-1.5">FCP.1 witness — all 4 MLC states</p>
          <p className="font-mono text-[13px] text-cyan-300/80 break-all">{result.fcp.witness}</p>
        </div>
      </div>

      {/* FAM-S 4-test suite */}
      <div className="rounded-lg border border-border/25 bg-white/2 p-5 mb-4">
        <div className="flex items-center gap-2 mb-4">
          <FlaskConical className="w-4 h-4 text-violet-400" />
          <p className="text-xs font-bold text-white/90">FAM-S Production Suite — PCM-LXIX through PCM-LXXII</p>
        </div>
        <div className="space-y-2">
          {result.suite.map((s, i) => (
            <div key={i} className={`rounded border p-3 ${s.ok ? "border-green-500/20 bg-green-500/4" : "border-red-500/20 bg-red-500/4"}`}>
              <div className="flex items-start gap-3">
                <div className="shrink-0 mt-0.5">
                  {s.ok
                    ? <CheckCircle className="w-4 h-4 text-green-400" />
                    : <XCircle className="w-4 h-4 text-red-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13px] font-mono text-white/50">{s.id}</span>
                    <span className="text-xs font-bold text-white/90">{s.label}</span>
                    <span className={`text-[13px] font-mono px-1.5 py-0.5 rounded border ${
                      s.ok ? "text-green-400 border-green-500/30" : "text-red-400 border-red-500/30"
                    }`}>{s.ok ? "PASS" : "FAIL"}</span>
                  </div>
                  <p className="text-[13px] text-white/55 mt-0.5 break-words">{s.desc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Entropy telemetry */}
      <div className="rounded-lg border border-border/25 bg-white/2 p-5">
        <div className="flex items-center gap-2 mb-3">
          <Activity className="w-4 h-4 text-orange-400" />
          <p className="text-xs font-bold text-white/90">WES Cell Telemetry — {WES_CELL.cellAddr}</p>
        </div>
        <div className="grid sm:grid-cols-4 gap-3 text-center">
          {[
            { label: "Write Cycles", value: WES_CELL.writeCycles.toLocaleString(), color: "text-white/80" },
            { label: "Max Endurance", value: (WES_CELL.maxEndurance / 1e6).toFixed(0) + "M", color: "text-white/80" },
            { label: "Wear %", value: ((WES_CELL.writeCycles / WES_CELL.maxEndurance) * 100).toFixed(2) + "%", color: "text-green-400" },
            { label: "Entropy Bound", value: result.entropyBound.toFixed(3) + " bits", color: "text-cyan-400" },
          ].map(m => (
            <div key={m.label} className="rounded border border-white/8 bg-black/20 p-3">
              <p className={`text-base font-black font-mono ${m.color}`}>{m.value}</p>
              <p className="text-[13px] text-white/45 uppercase tracking-wider mt-0.5">{m.label}</p>
            </div>
          ))}
        </div>
        <p className="text-[13px] text-white/40 mt-3">
          Simulated Intel Optane-class PCM cell · 2 bits/cell MLC · WES.1: entropy bound ≥ 0 always ✓ · WES.2: non-increasing as writes increase ✓
        </p>
      </div>
    </section>
  );
}

export default function VcgIntegration() {
  const [expandSetup, setExpandSetup] = useState(true);

  const { data, isLoading, error, refetch } = useQuery<{ chain: Receipt[]; stats: Stats; count: number }>({
    queryKey: ["vcg-receipts"],
    queryFn: async () => {
      const res = await fetch(`${API}/vcg/receipts?limit=20`);
      if (!res.ok) throw new Error(`${res.status}`);
      return res.json();
    },
    refetchInterval: 10000,
  });

  const stats = data?.stats;
  const chain = data?.chain ?? [];
  const approvalRate = stats && stats.total > 0
    ? Math.round((stats.approved / stats.total) * 100)
    : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="max-w-4xl mx-auto px-4 py-12">

        {/* ── Provenance pills ──────────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-2 mb-8">
          {["GP-TGR-001", "VCG · Trade Governance", "4-Gate CRTA Chain", "GPC-CR Root · GP-#143"].map(p => (
            <span key={p} className="text-[13px] font-mono border border-border/30 px-2 py-1 rounded text-white/55">{p}</span>
          ))}
        </div>

        {/* ── Hero ──────────────────────────────────────────────────────────── */}
        <div className="mb-12">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/80 font-mono mb-2">Guardian Posse™ VeriGate</p>
          <h1 className="text-4xl font-black text-white leading-tight mb-4">
            VCG Trade<br/>
            <span className="text-primary">Governance Bridge</span>
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
             Every Velocity Capital Growth trade signal passes through a four-gate PCM inspector chain
             before execution. Policy, risk, provenance, and position-history checks each contribute
             to a TGR receipt; the receipt is keyed only when the configured HMAC chain is active.
          </p>
        </div>

        <VcgControlCenter api={API} stats={stats} />

        {/* ── Stats ─────────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-10">
          {[
            { icon: Activity, label: "Total Evaluated", value: stats ? String(stats.total) : "—", color: "text-primary" },
            { icon: ShieldCheck, label: "Approved", value: stats ? String(stats.approved) : "—", color: "text-green-400" },
            { icon: ShieldX, label: "Denied", value: stats ? String(stats.denied) : "—", color: "text-red-400" },
            { icon: TrendingUp, label: "Approval Rate", value: approvalRate !== null ? `${approvalRate}%` : "—", color: "text-cyan-400" },
          ].map(s => (
            <div key={s.label} className="rounded-lg border border-border/25 bg-white/2 p-4 text-center">
              <s.icon className={`w-4 h-4 ${s.color} mx-auto mb-2`} />
              <p className={`text-xl font-black font-mono ${s.color}`}>{s.value}</p>
              <p className="text-[13px] text-white/50 uppercase tracking-wider mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>

        {/* ── Integration Setup ──────────────────────────────────────────────── */}
        <section className="mb-10">
          <button
            onClick={() => setExpandSetup(!expandSetup)}
            className="w-full flex items-center justify-between mb-4"
          >
            <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono">Integration Setup</p>
            {expandSetup ? <ChevronDown className="w-4 h-4 text-white/40" /> : <ChevronRight className="w-4 h-4 text-white/40" />}
          </button>
          {expandSetup && (
            <div className="space-y-6">
              <h2 className="text-2xl font-black text-white">Wire VCG into the Governance Gate</h2>

              {/* Step 1 */}
              <div className="rounded-lg border border-border/25 bg-white/2 p-5">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-6 h-6 rounded-full bg-primary/20 border border-primary/40 text-primary text-[13px] font-black flex items-center justify-center">1</span>
                  <p className="text-xs font-bold text-white/90">Point VCG's pre-trade webhook at the evaluate endpoint</p>
                </div>
                <div className="rounded border border-border/20 bg-black/30 p-3 font-mono text-[13px] text-cyan-300/90 flex items-center justify-between gap-2">
                  <span className="truncate">POST {ENDPOINT}/evaluate</span>
                  <CopyBtn text={`${ENDPOINT}/evaluate`} />
                </div>
                <p className="text-[13px] text-white/55 mt-2">
                  In VCG's platform, configure a pre-execution webhook pointing to this URL.
                  VCG must wait for the response before sending the order to the exchange.
                </p>
              </div>

              {/* Step 2 */}
              <div className="rounded-lg border border-border/25 bg-white/2 p-5">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-6 h-6 rounded-full bg-primary/20 border border-primary/40 text-primary text-[13px] font-black flex items-center justify-center">2</span>
                  <p className="text-xs font-bold text-white/90">Add the API key header to every request</p>
                </div>
                <div className="rounded border border-border/20 bg-black/30 p-3 font-mono text-[13px] text-cyan-300/90 flex items-center justify-between gap-2">
                  <span>x-api-key: <span className="text-white/50">{"<your KOJIE_API_KEY>"}</span></span>
                  <Lock className="w-3.5 h-3.5 text-white/30 shrink-0" />
                </div>
                <p className="text-[13px] text-white/55 mt-2">
                  Set the API key in VCG as a secret header. Match it to the <code className="text-cyan-400/80">KOJIE_API_KEY</code> environment variable configured in this workspace.
                </p>
              </div>

              {/* Step 3 */}
              <div className="rounded-lg border border-border/25 bg-white/2 p-5">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-6 h-6 rounded-full bg-primary/20 border border-primary/40 text-primary text-[13px] font-black flex items-center justify-center">3</span>
                  <p className="text-xs font-bold text-white/90">Send the trade payload — act on the response</p>
                </div>
                <div className="rounded border border-border/20 bg-black/30 p-3 text-[13px] relative">
                  <div className="absolute top-2 right-2">
                    <CopyBtn text={EXAMPLE_PAYLOAD} />
                  </div>
                  <pre className="font-mono text-green-300/80 overflow-x-auto">{EXAMPLE_PAYLOAD}</pre>
                </div>
                <div className="mt-3 rounded border border-cyan-500/20 bg-cyan-500/5 p-3">
                  <p className="text-[13px] font-mono text-cyan-400/80 uppercase tracking-widest mb-2">Response shape</p>
                  <pre className="font-mono text-[13px] text-cyan-200/75 overflow-x-auto">{`{
  "approved": true,
  "verdict": "Approved — all gates passed",
  "receiptId": 1,
  "tgrSerial": 1,
  "tgrTag": "a3f9…",
  "keyed": true,
  "gates": {
    "policy":     { "passed": true, "reason": "Policy gate passed" },
    "risk":       { "passed": true, "reason": "Risk gate passed" },
    "provenance": { "passed": true, "reason": "Provenance gate passed" }
  },
  "issuedAt": "2026-07-13T…"
}`}</pre>
                </div>
                <p className="text-[13px] text-white/55 mt-2">
                  HTTP 200 = approved. HTTP 403 = denied. VCG should block the trade when denied and
                  store the <code className="text-cyan-400/70">tgrTag</code> receipt alongside the order for audit.
                </p>
              </div>

              {/* curl example */}
              <div className="rounded-lg border border-border/25 bg-white/2 p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Zap className="w-4 h-4 text-yellow-400" />
                  <p className="text-xs font-bold text-white/90">Test it now with curl</p>
                </div>
                <div className="rounded border border-border/20 bg-black/30 p-3 relative">
                  <div className="absolute top-2 right-2">
                    <CopyBtn text={EXAMPLE_CURL(ENDPOINT, "<YOUR_API_KEY>")} />
                  </div>
                  <pre className="font-mono text-[13px] text-green-300/80 overflow-x-auto whitespace-pre-wrap">{EXAMPLE_CURL(ENDPOINT, "<YOUR_API_KEY>")}</pre>
                </div>
              </div>

              {/* Optional config */}
              <div className="rounded-lg border border-yellow-500/20 bg-yellow-500/4 p-5">
                <div className="flex items-center gap-2 mb-3">
                  <AlertTriangle className="w-4 h-4 text-yellow-400" />
                  <p className="text-xs font-bold text-white/90">Optional: tighten the governance policy</p>
                </div>
                <div className="grid sm:grid-cols-2 gap-2 text-[13px] font-mono">
                  {[
                    ["VCG_ALLOWED_SYMBOLS", "AAPL,TSLA,NVDA", "Symbol allowlist (empty = all)"],
                    ["VCG_ALLOWED_STRATEGIES", "momentum-v2,mean-rev", "Strategy allowlist"],
                    ["VCG_MAX_QTY", "1000", "Max position size in shares"],
                    ["VCG_MIN_CONFIDENCE", "0.70", "Min signal confidence (0–1)"],
                    ["VCG_MAX_NOTIONAL", "50000", "Max USD per trade"],
                    ["VCG_MAX_SIGNAL_AGE_MS", "5000", "Max signal age in ms"],
                    ["VCG_RECEIPT_KEY", "<32+ char secret>", "Enables HMAC receipt chain"],
                  ].map(([key, example, desc]) => (
                    <div key={key} className="rounded border border-white/8 bg-black/20 p-2">
                      <p className="text-yellow-300/80">{key}</p>
                      <p className="text-white/40 text-[13px]">e.g. {example}</p>
                      <p className="text-white/55 text-[13px] mt-0.5">{desc}</p>
                    </div>
                  ))}
                </div>
                <p className="text-[13px] text-white/55 mt-3">
                  Set these as environment variables in your Replit workspace (Secrets tab). All are optional —
                  the gate runs with fail-open defaults until you configure tighter bounds.
                </p>
              </div>
            </div>
          )}
        </section>

        {/* ── Gate architecture ─────────────────────────────────────────────── */}
        <section className="mb-10">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Architecture</p>
          <h2 className="text-2xl font-black text-white mb-5">3-Gate Inspector Chain</h2>
          <div className="space-y-2">
            {[
              {
                id: "01", color: "text-orange-400", border: "border-orange-500/25", bg: "bg-orange-500/4",
                label: "Policy Gate", syscall: "POLICY_EVAL",
                desc: "Symbol allowlist · action type validation · max position size",
                tag: "policyTag = HMAC(key, symbol ∥ action ∥ qty ∥ 'policy:passed' ∥ issuedAt)",
              },
              {
                id: "02", color: "text-cyan-400", border: "border-cyan-500/25", bg: "bg-cyan-500/4",
                label: "Risk Gate", syscall: "RISK_EVAL",
                desc: "Confidence floor · notional cap · signal staleness check",
                tag: "riskTag = HMAC(key, confidence ∥ notional ∥ signalAgeMs ∥ 'risk:passed' ∥ policyTag)",
              },
              {
                id: "03", color: "text-violet-400", border: "border-violet-500/25", bg: "bg-violet-500/4",
                label: "Provenance Gate", syscall: "PROV_EVAL",
                desc: "Strategy registration · sourceId presence · strategy allowlist",
                tag: "provenanceTag = HMAC(key, strategyId ∥ sourceId ∥ 'provenance:passed' ∥ riskTag)",
              },
              {
                id: "TGR", color: "text-green-400", border: "border-green-500/25", bg: "bg-green-500/4",
                label: "CRTA Receipt Seal", syscall: "TGR_SEAL",
                desc: "Chains all three gate tags into a single HMAC-sealed TGR receipt per trade",
                tag: "tgrTag = HMAC(key, tradeId ∥ symbol ∥ action ∥ qty ∥ conf ∥ policyTag ∥ riskTag ∥ provenanceTag ∥ approved ∥ issuedAt ∥ prevTgrTag)",
              },
            ].map((g, i, arr) => (
              <div key={g.id}>
                <div className={`rounded-lg border ${g.border} ${g.bg} p-4`}>
                  <div className="flex items-center gap-3">
                    <span className={`text-[13px] font-black font-mono ${g.color} border ${g.border} px-2 py-0.5 rounded`}>{g.id}</span>
                    <div className="flex-1">
                      <p className={`text-sm font-bold ${g.color}`}>{g.label}</p>
                      <p className="text-[13px] text-muted-foreground leading-relaxed">{g.desc}</p>
                    </div>
                    <code className={`text-[13px] font-mono ${g.color} opacity-60 hidden sm:block`}>{g.syscall}</code>
                  </div>
                  <div className="mt-2 rounded border border-white/8 bg-black/20 p-2">
                    <p className="font-mono text-[13px] text-white/50 break-all">{g.tag}</p>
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

        {/* ── PCM Codec Production Readiness ────────────────────────────────── */}
        <PcmCodecPanel />

        {/* ── Live Audit Trail ───────────────────────────────────────────────── */}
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
          <h2 className="text-2xl font-black text-white mb-5">Trade Receipts</h2>

          {isLoading && (
            <div className="rounded-lg border border-border/25 p-8 text-center">
              <Clock className="w-6 h-6 text-white/30 mx-auto mb-2" />
              <p className="text-xs text-white/50">Loading receipts…</p>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/25 bg-red-500/5 p-4 text-center">
              <p className="text-xs text-red-400">
                Could not load receipts — authenticate via your account to view the audit trail.
              </p>
            </div>
          )}

          {!isLoading && !error && chain.length === 0 && (
            <div className="rounded-lg border border-border/20 bg-white/2 p-8 text-center">
              <ShieldCheck className="w-8 h-8 text-white/20 mx-auto mb-3" />
              <p className="text-sm text-white/55 mb-1">No trade receipts yet</p>
              <p className="text-[13px] text-white/35">
                Once VCG sends its first trade signal to the evaluate endpoint, receipts will appear here automatically.
              </p>
            </div>
          )}

          {!isLoading && !error && chain.length > 0 && (
            <div className="space-y-2">
              {chain.map(r => <ReceiptRow key={r.id} r={r} />)}
              {!stats?.keyed && (
                <div className="rounded border border-yellow-500/20 bg-yellow-500/5 p-3 mt-2">
                  <p className="text-[13px] text-yellow-300/80 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    CRTA receipt tags are dormant — set <code>VCG_RECEIPT_KEY</code> (≥32 chars) to activate HMAC chaining.
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* ── Receipt Verifier ───────────────────────────────────────────────── */}
        <TgrVerifyPanel />

        {/* ── Links ─────────────────────────────────────────────────────────── */}
        <section className="border-t border-border/20 pt-8">
          <p className="text-[13px] uppercase tracking-[0.3em] text-primary/70 font-mono mb-4">Related</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              { label: "SDK Quickstart", sub: "Install → encode → evaluate → verify in 5 steps", href: "/vcg-sdk" },
              { label: "AI Governance Kernel", sub: "Full kernel spec + 6 inspector-chain modules", href: "/ai-governance-kernel" },
              { label: "VeriGate Spec", sub: "Edge gate architecture + CRTA receipt design", href: "/verigate-pi-testbed" },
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
