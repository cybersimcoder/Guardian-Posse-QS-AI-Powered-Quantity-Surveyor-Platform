import { useState, useEffect, useCallback } from "react";
import {
  Zap, ShieldCheck, Cpu, Clock, BarChart2, CheckCircle2,
  AlertTriangle, Loader2, RefreshCw, Trash2, ChevronDown, ChevronUp,
  FileText, Bot, Users, Lock, Radio,
} from "lucide-react";

const BASE     = import.meta.env.BASE_URL ?? "/kojie-tools/";
const API_BASE = import.meta.env.PROD ? "" : BASE.replace(/\/kojie-tools\/?$/, "/api-server");

// ─── Types ────────────────────────────────────────────────────────────────────

interface SpeedStats {
  totalEvaluations: number;
  cacheHits:        number;
  cacheHitRate:     string;
  avgProcessingMs:  number;
  fastestMs:        number | null;
  slowestMs:        number | null;
  cache:            { entries: number; totalHits: number; estSavedMs: number };
  speedAccelerators: { name: string; impact: string }[];
}

interface ReceiptBlock {
  type: string;
  fingerprint?: string;
  cachedAt?:   string;
  hitCount?:   number;
  ts?:         string;
  priority?:   number;
  epochMs?:    number;
  node?:       string;
  hmac?:       string;
  inferenceMs?: number;
  model?:      string;
  message?:    string;
}

interface EvalResult {
  ok:          boolean;
  cacheHit:    boolean;
  fingerprint: string;
  aiScore:     number;
  verdict:     "ai" | "human" | "mixed";
  confidence:  number;
  indicators:  string[];
  summary:     string;
  processingMs: number;
  speedBreakdown: {
    stage1_zeroclaw_ms:   number;
    stage2_tsov_ms:       number;
    stage3_spiderclaw_ms: number;
    total_ms:             number;
    cache_hit:            boolean;
    cache_hit_count?:     number;
    inference_model?:     string;
  };
  receipts: {
    zeroclaw:        ReceiptBlock;
    aigoverner_rtos?: ReceiptBlock;
    spiderclaw?:      ReceiptBlock;
  };
  error?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function verdictColor(v: string) {
  if (v === "ai")    return "text-rose-400 bg-rose-950/60 border-rose-700";
  if (v === "human") return "text-emerald-400 bg-emerald-950/60 border-emerald-700";
  return "text-amber-400 bg-amber-950/60 border-amber-700";
}

function speedColor(ms: number) {
  if (ms < 100)  return "text-emerald-400";
  if (ms < 1000) return "text-amber-400";
  return "text-rose-400";
}

function msBar(ms: number, maxMs = 5000) {
  return Math.min(100, Math.round((ms / maxMs) * 100));
}

// ─── Sub-components ────────────────────────────────────────────────────────────

function ReceiptCard({ title, color, receipt }: { title: string; color: string; receipt: ReceiptBlock }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-slate-700 rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-800/60 hover:bg-slate-700/50 transition-colors text-left"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-2">
          <span className={`font-mono text-xs px-2 py-0.5 rounded border ${color}`}>{receipt.type}</span>
          <span className="text-slate-400 text-xs">{title}</span>
          {receipt.message && <span className="text-slate-500 text-xs hidden sm:block">· {receipt.message}</span>}
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
      </button>
      {open && (
        <pre className="px-4 py-3 bg-slate-950/60 text-xs text-slate-300 font-mono whitespace-pre-wrap break-all max-h-48 overflow-auto">
          {JSON.stringify(receipt, null, 2)}
        </pre>
      )}
    </div>
  );
}

function StatCard({ label, value, sub, icon: Icon, color }: {
  label: string; value: string; sub?: string;
  icon: React.ElementType; color: string;
}) {
  return (
    <div className="bg-slate-800/40 border border-slate-700 rounded-xl p-4">
      <div className="flex items-center gap-2 mb-2">
        <Icon className={`w-4 h-4 ${color}`} />
        <span className="text-slate-400 text-xs">{label}</span>
      </div>
      <div className={`text-2xl font-bold ${color}`}>{value}</div>
      {sub && <div className="text-slate-500 text-xs mt-0.5">{sub}</div>}
    </div>
  );
}

// ─── Architecture Diagram ─────────────────────────────────────────────────────

function ArchDiagram() {
  return (
    <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-6">
      <h3 className="text-slate-300 text-sm font-semibold mb-4">Three-Stage Speed Architecture</h3>
      <div className="flex flex-col gap-0">
        {/* Upload */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-950/60 border border-blue-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <div className="text-blue-300 text-sm font-semibold">Student / Instructor</div>
            <div className="text-slate-500 text-xs">Uploads document to authentiaad.com</div>
          </div>
        </div>

        <div className="ml-5 w-px h-5 bg-slate-600" />

        {/* Stage 1 */}
        <div className="flex items-stretch gap-3">
          <div className="flex flex-col items-center">
            <div className="w-10 h-10 rounded-xl bg-emerald-950/60 border border-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="w-px flex-1 bg-slate-600 mt-1" />
          </div>
          <div className="pb-5">
            <div className="flex items-center gap-2">
              <span className="text-emerald-300 text-sm font-semibold">Stage 1 — ZeroClaw Fingerprint Gate</span>
              <span className="font-mono text-xs text-emerald-400 bg-emerald-950/60 border border-emerald-800 px-1.5 py-0.5 rounded">ZCR-SR</span>
              <span className="text-emerald-500 text-xs font-mono">≤ 5ms</span>
            </div>
            <div className="text-slate-400 text-xs mt-0.5">SHA-256 fingerprint the document text. Cache hit = instant return — <strong className="text-emerald-400">0ms AI inference cost</strong>.</div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-xs text-amber-300 bg-amber-950/60 border border-amber-800 rounded px-1.5 py-0.5 font-mono">Cache hit</span>
              <span className="text-slate-500 text-xs">→ skip stages 2 & 3, respond immediately</span>
            </div>
          </div>
        </div>

        {/* Stage 2 */}
        <div className="flex items-stretch gap-3">
          <div className="flex flex-col items-center">
            <div className="w-10 h-10 rounded-xl bg-violet-950/60 border border-violet-700 flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5 text-violet-400" />
            </div>
            <div className="w-px flex-1 bg-slate-600 mt-1" />
          </div>
          <div className="pb-5">
            <div className="flex items-center gap-2">
              <span className="text-violet-300 text-sm font-semibold">Stage 2 — AIGoverner^RTOS Scheduler</span>
              <span className="font-mono text-xs text-violet-400 bg-violet-950/60 border border-violet-800 px-1.5 py-0.5 rounded">TSOV-CR</span>
              <span className="text-violet-500 text-xs font-mono">≤ 2ms</span>
            </div>
            <div className="text-slate-400 text-xs mt-0.5">Issue a TSOV governance receipt with <strong className="text-violet-400">priority 8</strong> (high). Prevents queue starvation — every evaluation gets a hard-scheduled slot regardless of system load.</div>
          </div>
        </div>

        {/* Stage 3 */}
        <div className="flex items-stretch gap-3">
          <div className="flex flex-col items-center">
            <div className="w-10 h-10 rounded-xl bg-cyan-950/60 border border-cyan-700 flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5 text-cyan-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-cyan-300 text-sm font-semibold">Stage 3 — SpiderClaw Local AI</span>
              <span className="font-mono text-xs text-cyan-400 bg-cyan-950/60 border border-cyan-800 px-1.5 py-0.5 rounded">SCWV-EVAL</span>
              <span className="text-cyan-500 text-xs font-mono">50ms – 3s</span>
            </div>
            <div className="text-slate-400 text-xs mt-0.5">Ollama runs <strong className="text-cyan-400">AI detection inference entirely on-node</strong>. No cloud API call = no network round-trip latency on the critical path.</div>
          </div>
        </div>

        <div className="ml-5 w-px h-5 bg-slate-600" />

        {/* Result */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-700 border border-slate-600 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-slate-300" />
          </div>
          <div>
            <div className="text-slate-200 text-sm font-semibold">Verdict + Receipt Chain</div>
            <div className="text-slate-500 text-xs">AI score · confidence · indicators · ZeroClaw + RTOS + SpiderClaw receipts</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function AuthentiaadSpeed() {
  const [stats, setStats]         = useState<SpeedStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [docText, setDocText]     = useState("");
  const [running, setRunning]     = useState(false);
  const [result, setResult]       = useState<EvalResult | null>(null);
  const [error, setError]         = useState<string | null>(null);
  const [clearing, setClearing]   = useState(false);

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentiaad/stats`);
      if (r.ok) setStats(await r.json());
    } catch { /* non-fatal */ }
    setStatsLoading(false);
  }, []);

  useEffect(() => { loadStats(); }, [loadStats]);

  async function runEval() {
    if (docText.trim().length < 20) {
      setError("Paste at least 20 characters to evaluate."); return;
    }
    setError(null); setResult(null); setRunning(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentiaad/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document: docText, type: "student", submitterId: "kojie-tools-ui" }),
      });
      const data = await r.json() as EvalResult;
      setResult(data);
      if (data.ok) loadStats();
      else setError(data.error ?? "Evaluation failed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error");
    }
    setRunning(false);
  }

  async function clearCache() {
    setClearing(true);
    try {
      const r = await fetch(`${API_BASE}/api/authentiaad/cache`, { method: "DELETE" });
      if (r.ok) { loadStats(); setResult(null); }
    } catch { /* non-fatal */ }
    setClearing(false);
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-20">

      {/* Header */}
      <div className="border-b border-slate-800 bg-gradient-to-r from-cyan-950/40 via-slate-900 to-violet-950/30">
        <div className="max-w-5xl mx-auto px-6 py-8">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-950/60 border border-cyan-700 flex items-center justify-center">
              <Zap className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold text-slate-100">AuthentiAAD Speed Accelerator</span>
                <span className="font-mono text-xs text-cyan-400 bg-cyan-950/60 border border-cyan-800 px-2 py-0.5 rounded">VPS³</span>
              </div>
              <div className="text-slate-400 text-xs mt-0.5">
                ZeroClaw fingerprint cache · SpiderClaw local AI · AIGoverner^RTOS scheduler
              </div>
            </div>
          </div>
          <p className="text-slate-400 text-sm max-w-2xl">
            Three layers working in tandem to eliminate evaluation latency for{" "}
            <a href="https://authentiaad.com" target="_blank" rel="noopener noreferrer"
              className="text-cyan-400 hover:underline">authentiaad.com</a>{" "}
            — the Turnitin rival with superior AI detection. Cache hits skip inference entirely;
            local AI skips cloud APIs; RTOS scheduling prevents queue build-up under load.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8 space-y-8">

        {/* Architecture */}
        <ArchDiagram />

        {/* Speed Metrics */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-slate-200 font-semibold">Speed Metrics</h2>
            <button onClick={loadStats} disabled={statsLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-slate-400 text-xs hover:text-slate-200 hover:border-slate-600 transition-colors disabled:opacity-50">
              <RefreshCw className={`w-3 h-3 ${statsLoading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {stats ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <StatCard label="Evaluations" value={String(stats.totalEvaluations)}
                  sub="total processed" icon={BarChart2} color="text-slate-300" />
                <StatCard label="Cache Hit Rate" value={stats.cacheHitRate}
                  sub={`${stats.cacheHits} instant returns`} icon={Zap} color="text-amber-400" />
                <StatCard label="Avg Processing" value={stats.avgProcessingMs ? `${stats.avgProcessingMs}ms` : "—"}
                  sub="end-to-end" icon={Clock} color="text-cyan-400" />
                <StatCard label="Fastest" value={stats.fastestMs != null ? `${stats.fastestMs}ms` : "—"}
                  sub="best observed" icon={Zap} color="text-emerald-400" />
              </div>

              {/* Cache savings */}
              {stats.cache.totalHits > 0 && (
                <div className="bg-amber-950/20 border border-amber-800/50 rounded-xl px-5 py-4">
                  <div className="flex items-center gap-2 mb-1">
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                    <span className="text-amber-300 text-sm font-semibold">ZeroClaw Cache Savings</span>
                  </div>
                  <div className="text-slate-400 text-xs">
                    <strong className="text-amber-400">{stats.cache.totalHits} cache hits</strong> across{" "}
                    <strong className="text-amber-400">{stats.cache.entries} unique documents</strong> —
                    estimated <strong className="text-emerald-400">{(stats.cache.estSavedMs / 1000).toFixed(1)}s total inference time saved</strong>.
                    Repeated document submissions (same essay re-submitted) return in under 5ms.
                  </div>
                </div>
              )}

              {/* Accelerators */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {stats.speedAccelerators.map((a, i) => {
                  const icons = [ShieldCheck, Cpu, Radio];
                  const colors = ["text-emerald-400", "text-cyan-400", "text-violet-400"];
                  const borders = ["border-emerald-800/50", "border-cyan-800/50", "border-violet-800/50"];
                  const bgs = ["bg-emerald-950/20", "bg-cyan-950/20", "bg-violet-950/20"];
                  const Icon = icons[i];
                  return (
                    <div key={i} className={`border ${borders[i]} ${bgs[i]} rounded-xl p-4`}>
                      <div className={`flex items-center gap-2 mb-1 ${colors[i]}`}>
                        <Icon className="w-4 h-4" />
                        <span className="text-xs font-semibold">{a.name}</span>
                      </div>
                      <div className="text-slate-400 text-xs">{a.impact}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-slate-800/30 border border-slate-700 rounded-xl p-6 text-center text-slate-500 text-sm">
              {statsLoading ? "Loading speed metrics…" : "No evaluations yet — run one below."}
            </div>
          )}
        </div>

        {/* Live Evaluation */}
        <div>
          <h2 className="text-slate-200 font-semibold mb-3">Live Evaluation Test</h2>
          <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5 space-y-4">
            <div>
              <label className="text-slate-400 text-xs block mb-1.5">
                Paste student / instructor document text (≥ 20 characters)
              </label>
              <textarea
                value={docText}
                onChange={e => setDocText(e.target.value)}
                rows={7}
                className="w-full bg-slate-950/80 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyan-600 resize-none"
                placeholder="Paste an essay, report, or assignment text here to evaluate its AI origin and similarity score…"
              />
              <div className="flex justify-between mt-1">
                <span className="text-slate-600 text-xs">{docText.length} chars</span>
                <span className="text-slate-600 text-xs">Try submitting the same text twice to see cache-hit acceleration</span>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 text-rose-400 text-sm bg-rose-950/40 border border-rose-800 rounded-lg px-4 py-3">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            <div className="flex gap-3">
              <button onClick={runEval} disabled={running || docText.trim().length < 20}
                className="flex items-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl transition-colors">
                {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                {running ? "Running pipeline…" : "Run Accelerated Evaluation"}
              </button>
              {stats && stats.cache.entries > 0 && (
                <button onClick={clearCache} disabled={clearing}
                  className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 disabled:opacity-50 text-slate-300 text-sm rounded-xl transition-colors">
                  {clearing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  Clear Cache
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Result */}
        {result && result.ok && (
          <div className="space-y-5">
            {/* Verdict header */}
            <div className={`border rounded-2xl p-5 ${
              result.verdict === "ai"    ? "bg-rose-950/20 border-rose-800/60" :
              result.verdict === "human" ? "bg-emerald-950/20 border-emerald-800/60" :
                                           "bg-amber-950/20 border-amber-800/60"
            }`}>
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    {result.cacheHit
                      ? <span className="font-mono text-xs text-amber-300 bg-amber-950/60 border border-amber-700 px-2 py-0.5 rounded">⚡ CACHE HIT</span>
                      : <span className="font-mono text-xs text-cyan-300 bg-cyan-950/60 border border-cyan-700 px-2 py-0.5 rounded">FRESH EVAL</span>
                    }
                    <span className={`font-mono text-xs px-2 py-0.5 rounded border ${verdictColor(result.verdict)}`}>
                      {result.verdict.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-slate-200 text-sm">{result.summary}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-4xl font-bold ${
                    result.aiScore > 70 ? "text-rose-400" :
                    result.aiScore > 40 ? "text-amber-400" : "text-emerald-400"
                  }`}>{result.aiScore}%</div>
                  <div className="text-slate-500 text-xs">AI probability</div>
                  <div className="text-slate-500 text-xs">{result.confidence}% confidence</div>
                </div>
              </div>

              {result.indicators.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-700/50">
                  <div className="text-slate-400 text-xs mb-1.5 font-semibold">AI Indicators detected:</div>
                  <ul className="space-y-1">
                    {result.indicators.map((ind, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-slate-400">
                        <Bot className="w-3 h-3 shrink-0 mt-0.5 text-rose-400" />
                        {ind}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Speed breakdown */}
            <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-5">
              <h3 className="text-slate-300 text-sm font-semibold mb-4 flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400" />
                Speed Breakdown
                <span className={`font-mono text-lg font-bold ml-2 ${speedColor(result.processingMs)}`}>
                  {result.processingMs}ms total
                </span>
                {result.cacheHit && <span className="text-amber-400 text-xs">⚡ cache hit — 0ms inference</span>}
              </h3>

              <div className="space-y-3">
                {[
                  { label: "Stage 1 — ZeroClaw Fingerprint Gate", ms: result.speedBreakdown.stage1_zeroclaw_ms, color: "bg-emerald-500", icon: ShieldCheck },
                  { label: "Stage 2 — AIGoverner^RTOS TSOV Receipt", ms: result.speedBreakdown.stage2_tsov_ms, color: "bg-violet-500", icon: Radio },
                  { label: "Stage 3 — SpiderClaw Local AI Inference", ms: result.speedBreakdown.stage3_spiderclaw_ms, color: "bg-cyan-500", icon: Cpu },
                ].map(({ label, ms, color, icon: Icon }) => (
                  <div key={label}>
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <Icon className="w-3 h-3 text-slate-400" />
                        <span className="text-slate-400 text-xs">{label}</span>
                      </div>
                      <span className={`font-mono text-xs font-semibold ${speedColor(ms)}`}>{ms}ms</span>
                    </div>
                    <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${color} rounded-full transition-all`}
                        style={{ width: `${msBar(ms)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {result.speedBreakdown.inference_model && (
                <div className="mt-3 pt-3 border-t border-slate-700/50 flex items-center gap-2">
                  <Lock className="w-3 h-3 text-slate-500" />
                  <span className="text-slate-500 text-xs">
                    Model: <span className="font-mono text-slate-400">{result.speedBreakdown.inference_model}</span>
                    {" · "} On-node · No cloud API call
                  </span>
                </div>
              )}
            </div>

            {/* Receipts */}
            <div>
              <h3 className="text-slate-400 text-sm font-semibold mb-2 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Governance Receipts
              </h3>
              <div className="space-y-2">
                <ReceiptCard
                  title="ZeroClaw fingerprint gate"
                  color="text-emerald-400 bg-emerald-950/60 border-emerald-800"
                  receipt={result.receipts.zeroclaw}
                />
                {result.receipts.aigoverner_rtos && (
                  <ReceiptCard
                    title="AIGoverner^RTOS TSOV scheduler"
                    color="text-violet-400 bg-violet-950/60 border-violet-800"
                    receipt={result.receipts.aigoverner_rtos}
                  />
                )}
                {result.receipts.spiderclaw && (
                  <ReceiptCard
                    title="SpiderClaw local AI inference"
                    color="text-cyan-400 bg-cyan-950/60 border-cyan-800"
                    receipt={result.receipts.spiderclaw}
                  />
                )}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
