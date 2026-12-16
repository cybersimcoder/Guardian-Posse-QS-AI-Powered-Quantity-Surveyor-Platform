import { useState, useMemo } from "react";
import { RefreshCcw, Copy, Check, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const JITTER_MODES = [
  { key: "none",  label: "No Jitter",       desc: "Fixed exponential: delay = base × multiplier^n" },
  { key: "full",  label: "Full Jitter",      desc: "random(0, base × multiplier^n) — AWS recommended" },
  { key: "equal", label: "Equal Jitter",     desc: "cap/2 + random(0, cap/2) — balanced" },
  { key: "decorr",label: "Decorrelated",     desc: "random(base, prev × 3) — highly spread" },
];

const RATE_LIMITS: Array<{ platform: string; rpm?: number; rps?: number; burst?: number; retry?: string }> = [
  { platform: "GitHub API",     rpm: 5000,  retry: "Retry-After header" },
  { platform: "Stripe API",     rps: 100,   retry: "429 + Retry-After" },
  { platform: "OpenAI API",     rpm: 3500,  retry: "429 + x-ratelimit-reset" },
  { platform: "Twilio",         rps: 100,   retry: "429 + Rate-Limit-Reset" },
  { platform: "SendGrid",       rpm: 600,   retry: "429 with Retry-After" },
  { platform: "Slack API",      rpm: 100,   retry: "429 with retry_after" },
  { platform: "Google Maps",    rps: 50,    retry: "OVER_QUERY_LIMIT → backoff" },
  { platform: "AWS API Gateway", rps: 10000, burst: 5000, retry: "429 TooManyRequests" },
];

const CODE_SAMPLES: Record<string, string> = {
  typescript: `async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 4,
  base = 200,
  multiplier = 2,
  maxDelay = 30000
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: any) {
      if (attempt >= maxRetries || !isRetryable(err)) throw err;
      const cap = Math.min(maxDelay, base * Math.pow(multiplier, attempt));
      const delay = cap / 2 + Math.random() * (cap / 2); // equal jitter
      await sleep(delay);
      attempt++;
    }
  }
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const isRetryable = (err: any) =>
  [429, 500, 502, 503, 504].includes(err?.status);`,

  python: `import asyncio, random

async def with_retry(fn, max_retries=4, base=0.2, multiplier=2, max_delay=30):
    attempt = 0
    while True:
        try:
            return await fn()
        except Exception as e:
            if attempt >= max_retries or not is_retryable(e):
                raise
            cap = min(max_delay, base * (multiplier ** attempt))
            delay = cap / 2 + random.random() * (cap / 2)  # equal jitter
            await asyncio.sleep(delay)
            attempt += 1

def is_retryable(err):
    return getattr(err, 'status', None) in [429, 500, 502, 503, 504]`,
};

function calcDelay(attempt: number, base: number, multiplier: number, maxDelay: number, jitter: string): { min: number; max: number; avg: number } {
  const cap = Math.min(maxDelay, base * Math.pow(multiplier, attempt));
  if (jitter === "none")   return { min: cap, max: cap, avg: cap };
  if (jitter === "full")   return { min: 0,     max: cap, avg: cap / 2 };
  if (jitter === "equal")  return { min: cap/2,  max: cap, avg: cap * 3/4 };
  // decorrelated — approximate
  return { min: base, max: cap * 3, avg: cap * 1.5 };
}

export default function ApiRetryBackoff() {
  const [maxRetries, setMaxRetries] = useState(4);
  const [base, setBase] = useState(200);
  const [multiplier, setMultiplier] = useState(2);
  const [maxDelay, setMaxDelay] = useState(30000);
  const [jitter, setJitter] = useState("equal");
  const [lang, setLang] = useState("typescript");
  const [copied, setCopied] = useState(false);

  const rows = useMemo(() =>
    Array.from({ length: maxRetries + 1 }, (_, i) => ({
      attempt: i,
      ...calcDelay(i, base, multiplier, maxDelay, jitter),
    }))
  , [maxRetries, base, multiplier, maxDelay, jitter]);

  const totalMax = useMemo(() => rows.reduce((s, r) => s + r.max, 0), [rows]);
  const totalAvg = useMemo(() => rows.reduce((s, r) => s + r.avg, 0), [rows]);

  const copy = () => {
    navigator.clipboard.writeText(CODE_SAMPLES[lang]);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const fmtMs = (ms: number) =>
    ms >= 60000 ? `${(ms / 60000).toFixed(1)} min`
    : ms >= 1000 ? `${(ms / 1000).toFixed(2)}s`
    : `${Math.round(ms)}ms`;

  return (
    <>
      <SiteMeta
        title="API Retry & Exponential Backoff Calculator | Kojie.works"
        description="Calculate exponential backoff delays with jitter for API retry logic. See per-attempt delays, total wait budget, and copy TypeScript/Python code. Part of the commercially licensed calculator bundle."
        canonical="/api-retry-backoff"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-cyan-400 uppercase tracking-widest mb-3">
            <RefreshCcw className="w-4 h-4" /> Software Engineering &amp; DevOps
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground mb-3">
            API Retry &amp; Backoff Calculator
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl">
            Configure exponential backoff with jitter. See per-attempt delay ranges and the total retry budget,
            then copy a production-ready TypeScript or Python implementation.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Config */}
          <div className="lg:col-span-1 space-y-4">
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <h3 className="text-xs font-mono font-bold text-foreground uppercase tracking-wider">Configuration</h3>
              {[
                { label: "Max Retries", val: maxRetries, set: setMaxRetries, min: 1, max: 10, unit: "attempts" },
                { label: "Base Delay",  val: base,       set: setBase,       min: 10, max: 10000, unit: "ms" },
                { label: "Multiplier",  val: multiplier, set: setMultiplier, min: 1.5, max: 5, unit: "×", step: 0.5 },
                { label: "Max Delay",   val: maxDelay,   set: setMaxDelay,   min: 1000, max: 300000, unit: "ms" },
              ].map(f => (
                <div key={f.label}>
                  <label className="text-xs text-muted-foreground">{f.label}</label>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      type="number" min={f.min} max={f.max} step={(f as any).step ?? 1}
                      value={f.val}
                      onChange={e => f.set(parseFloat(e.target.value) as any)}
                      className="flex-1 bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground outline-none focus:border-cyan-500/50"
                    />
                    <span className="text-xs text-muted-foreground">{f.unit}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h3 className="text-xs font-mono font-bold text-foreground uppercase tracking-wider">Jitter Strategy</h3>
              {JITTER_MODES.map(m => (
                <button
                  key={m.key}
                  onClick={() => setJitter(m.key)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-all ${
                    jitter === m.key
                      ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-300"
                      : "bg-background border-border hover:border-cyan-500/30"
                  }`}
                >
                  <div className="text-sm font-medium text-foreground">{m.label}</div>
                  <div className="text-[13px] text-muted-foreground mt-0.5">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Results */}
          <div className="lg:col-span-2 space-y-4">
            {/* Summary */}
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-5">
                <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">Max Wait Budget</p>
                <p className="text-3xl font-display font-bold text-foreground mt-1">{fmtMs(totalMax)}</p>
                <p className="text-[13px] text-muted-foreground mt-1">all delays at max</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-5">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Avg Wait Budget</p>
                <p className="text-3xl font-display font-bold text-foreground mt-1">{fmtMs(totalAvg)}</p>
                <p className="text-[13px] text-muted-foreground mt-1">expected wait (jitter avg)</p>
              </div>
            </div>

            {/* Delay table */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h3 className="text-xs font-mono font-bold text-foreground uppercase tracking-wider">Per-Attempt Delays</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                      <th className="text-left pb-2">Attempt</th>
                      <th className="text-right pb-2">Min Delay</th>
                      <th className="text-right pb-2">Avg Delay</th>
                      <th className="text-right pb-2">Max Delay</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => (
                      <tr key={r.attempt} className="border-b border-border/40 hover:bg-muted/20">
                        <td className="py-2 text-foreground">
                          {r.attempt === 0 ? "Initial call" : `Retry ${r.attempt}`}
                        </td>
                        <td className="py-2 text-right font-mono text-muted-foreground">{r.attempt === 0 ? "—" : fmtMs(r.min)}</td>
                        <td className="py-2 text-right font-mono text-cyan-400">{r.attempt === 0 ? "—" : fmtMs(r.avg)}</td>
                        <td className="py-2 text-right font-mono text-foreground">{r.attempt === 0 ? "—" : fmtMs(r.max)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Code sample */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex gap-2">
                  {["typescript", "python"].map(l => (
                    <button
                      key={l}
                      onClick={() => setLang(l)}
                      className={`px-3 py-1 rounded text-xs font-mono border transition-all ${
                        lang === l ? "bg-cyan-500/20 border-cyan-500/40 text-cyan-300" : "border-border text-muted-foreground"
                      }`}
                    >{l}</button>
                  ))}
                </div>
                <button onClick={copy} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-cyan-400 transition-colors">
                  {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
              <pre className="text-[13px] font-mono text-muted-foreground bg-background rounded p-4 overflow-x-auto leading-relaxed">{CODE_SAMPLES[lang]}</pre>
            </div>
          </div>
        </div>

        {/* Platform rate limits */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">Common API Rate Limits Reference</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                  <th className="text-left pb-2">Platform</th>
                  <th className="text-right pb-2">Rate Limit</th>
                  <th className="text-right pb-2">Retry Signal</th>
                </tr>
              </thead>
              <tbody>
                {RATE_LIMITS.map(r => (
                  <tr key={r.platform} className="border-b border-border/40 hover:bg-muted/20">
                    <td className="py-2.5 font-medium text-foreground">{r.platform}</td>
                    <td className="py-2.5 text-right font-mono text-muted-foreground">
                      {r.rps ? `${r.rps.toLocaleString()} RPS` : `${r.rpm?.toLocaleString()} RPM`}
                      {r.burst ? ` / ${r.burst.toLocaleString()} burst` : ""}
                    </td>
                    <td className="py-2.5 text-right text-xs text-cyan-400">{r.retry}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* FAQ */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">FAQ</h2>
          {[
            { q: "Why add jitter to exponential backoff?", a: "Without jitter, all clients that fail simultaneously will retry at the same interval, causing a thundering herd that overwhelms the server again. Jitter spreads retries across a time window, distributing load. AWS recommends Full Jitter as the best default." },
            { q: "Which HTTP status codes should be retried?", a: "Retry on 429 (Too Many Requests), 500 (Internal Server Error), 502, 503, 504. Do NOT retry on 4xx errors except 429 — a 400, 401, 403, or 404 is a client error that won't change on retry." },
            { q: "What is a retry budget?", a: "A retry budget limits the total number or percentage of retries across all requests. For example, allowing only 10% of all requests to retry prevents retry amplification during cascading failures. Implemented at the client or service mesh level." },
            { q: "What's the difference between timeout and max delay?", a: "Max delay caps the wait between retries. Timeout is the deadline for the entire operation including all retry attempts. Always set both: a max delay to prevent runaway waits, and an overall timeout to satisfy SLA budgets." },
          ].map(({ q, a }) => (
            <div key={q} className="border-l-2 border-cyan-500/40 pl-4">
              <p className="text-sm font-medium text-foreground mb-1">{q}</p>
              <p className="text-xs text-muted-foreground">{a}</p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
