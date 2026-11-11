import { useState, useMemo } from "react";
import { Activity, TrendingUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

export default function LoadTestCalculator() {
  const [mode, setMode] = useState<"rps-to-conc" | "conc-to-rps">("rps-to-conc");
  const [rps, setRps] = useState(100);
  const [concurrency, setConcurrency] = useState(50);
  const [responseTime, setResponseTime] = useState(200);
  const [thinkTime, setThinkTime] = useState(0);

  // Little's Law: N = λ × W
  // N = concurrency (in-flight requests)
  // λ = throughput (RPS)
  // W = response time (seconds)
  const W = (responseTime + thinkTime) / 1000; // ms to seconds

  const calcConcurrency = useMemo(() => Math.ceil(rps * W), [rps, W]);
  const calcRps = useMemo(() => W > 0 ? Math.round(concurrency / W) : 0, [concurrency, W]);

  const displayConc = mode === "rps-to-conc" ? calcConcurrency : concurrency;
  const displayRps  = mode === "rps-to-conc" ? rps : calcRps;

  // Throughput scenarios
  const SCENARIOS = [
    { label: "10× current",  rpsS: displayRps * 10,  concS: Math.ceil(displayRps * 10 * W) },
    { label: "5× current",   rpsS: displayRps * 5,   concS: Math.ceil(displayRps * 5 * W) },
    { label: "2× current",   rpsS: displayRps * 2,   concS: Math.ceil(displayRps * 2 * W) },
    { label: "Current",      rpsS: displayRps,        concS: displayConc },
    { label: "50%",          rpsS: Math.round(displayRps * 0.5), concS: Math.ceil(displayRps * 0.5 * W) },
  ];

  // Latency impact
  const LATENCIES = [50, 100, 200, 500, 1000, 2000];

  const statusColor = (c: number) => {
    if (c < 50)  return "text-green-400";
    if (c < 200) return "text-yellow-400";
    return "text-red-400";
  };

  return (
    <>
      <SiteMeta
        title="Load Test Throughput Calculator — Little's Law RPS & Concurrency | Kojie.works"
        description="Use Little's Law to convert between RPS (requests per second), concurrent users, and response time. Validate your load test targets. Part of the commercially licensed calculator bundle."
        canonical="/load-test-calculator"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-cyan-400 uppercase tracking-widest mb-3">
            <Activity className="w-4 h-4" /> Software Engineering &amp; DevOps
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground mb-3">
            Load Test Throughput Calculator
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl">
            Apply <strong className="text-foreground">Little's Law</strong> (N = λW) to convert between RPS, concurrent users, and response time.
            Set your target throughput and see exactly how many virtual users your load test needs.
          </p>
        </div>

        {/* Little's Law formula display */}
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-6 py-5">
          <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider mb-2">Little's Law</p>
          <div className="flex items-center gap-4 text-lg font-mono font-bold">
            <span className="text-foreground">N</span>
            <span className="text-muted-foreground">=</span>
            <span className="text-cyan-400">λ</span>
            <span className="text-muted-foreground">×</span>
            <span className="text-primary">W</span>
          </div>
          <div className="flex gap-8 mt-2 text-xs text-muted-foreground font-mono">
            <span><strong className="text-foreground">N</strong> = concurrent requests in system</span>
            <span><strong className="text-cyan-400">λ</strong> = throughput (RPS)</span>
            <span><strong className="text-primary">W</strong> = response time (seconds)</span>
          </div>
        </div>

        {/* Mode toggle */}
        <div className="flex gap-2">
          {[
            { key: "rps-to-conc",  label: "RPS → Concurrency" },
            { key: "conc-to-rps",  label: "Concurrency → RPS" },
          ].map(m => (
            <button
              key={m.key}
              onClick={() => setMode(m.key as typeof mode)}
              className={`px-4 py-2 rounded-lg text-sm font-mono border transition-all ${
                mode === m.key
                  ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-300"
                  : "bg-card border-border text-muted-foreground hover:border-cyan-500/30"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {mode === "rps-to-conc" ? (
            <div className="rounded-xl border border-border bg-card p-5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Target RPS</label>
              <div className="flex items-baseline gap-2 mt-2">
                <input type="number" min={1} value={rps} onChange={e => setRps(parseInt(e.target.value) || 1)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-xl font-mono font-bold text-foreground outline-none focus:border-cyan-500/50" />
              </div>
              <p className="text-[13px] text-muted-foreground mt-1">Requests per second</p>
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card p-5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Virtual Users (N)</label>
              <input type="number" min={1} value={concurrency} onChange={e => setConcurrency(parseInt(e.target.value) || 1)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-xl font-mono font-bold text-foreground outline-none focus:border-cyan-500/50 mt-2" />
              <p className="text-[13px] text-muted-foreground mt-1">Concurrent users in system</p>
            </div>
          )}

          <div className="rounded-xl border border-border bg-card p-5">
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Avg Response Time</label>
            <div className="flex items-center gap-2 mt-2">
              <input type="number" min={1} value={responseTime} onChange={e => setResponseTime(parseInt(e.target.value) || 1)}
                className="flex-1 bg-background border border-border rounded-lg px-3 py-2.5 text-xl font-mono font-bold text-foreground outline-none focus:border-cyan-500/50" />
              <span className="text-sm text-muted-foreground font-mono">ms</span>
            </div>
            <p className="text-[13px] text-muted-foreground mt-1">Server response time</p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Think Time</label>
            <div className="flex items-center gap-2 mt-2">
              <input type="number" min={0} value={thinkTime} onChange={e => setThinkTime(parseInt(e.target.value) || 0)}
                className="flex-1 bg-background border border-border rounded-lg px-3 py-2.5 text-xl font-mono font-bold text-foreground outline-none focus:border-cyan-500/50" />
              <span className="text-sm text-muted-foreground font-mono">ms</span>
            </div>
            <p className="text-[13px] text-muted-foreground mt-1">Idle time between requests</p>
          </div>

          {/* Result */}
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-5 flex flex-col justify-center">
            {mode === "rps-to-conc" ? (
              <>
                <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">Concurrent Users Needed</p>
                <p className={`text-4xl font-display font-bold mt-1 ${statusColor(calcConcurrency)}`}>{calcConcurrency}</p>
                <p className="text-[13px] text-muted-foreground mt-1">virtual users in-flight</p>
              </>
            ) : (
              <>
                <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider">Max RPS (Throughput)</p>
                <p className={`text-4xl font-display font-bold mt-1 ${statusColor(calcRps)}`}>{calcRps}</p>
                <p className="text-[13px] text-muted-foreground mt-1">requests per second</p>
              </>
            )}
          </div>
        </div>

        {/* Throughput scenarios table */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">Throughput Scenarios</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                  <th className="text-left pb-2">Scenario</th>
                  <th className="text-right pb-2">RPS</th>
                  <th className="text-right pb-2">Concurrent Users</th>
                  <th className="text-right pb-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {SCENARIOS.map(s => (
                  <tr key={s.label} className={`border-b border-border/40 hover:bg-muted/20 ${s.label === "Current" ? "bg-cyan-500/5" : ""}`}>
                    <td className="py-2.5 font-medium text-foreground">{s.label}</td>
                    <td className="py-2.5 text-right font-mono text-foreground">{s.rpsS.toLocaleString()}</td>
                    <td className={`py-2.5 text-right font-mono font-bold ${statusColor(s.concS)}`}>{s.concS.toLocaleString()}</td>
                    <td className="py-2.5 text-right text-xs text-muted-foreground">
                      {s.concS < 50 ? "low" : s.concS < 200 ? "moderate" : s.concS < 1000 ? "high" : "extreme"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Latency impact table */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">
            Concurrency at {displayRps} RPS vs Response Time
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                  <th className="text-left pb-2">Response Time</th>
                  <th className="text-right pb-2">Concurrent Users (N)</th>
                </tr>
              </thead>
              <tbody>
                {LATENCIES.map(lat => {
                  const N = Math.ceil(displayRps * (lat + thinkTime) / 1000);
                  return (
                    <tr key={lat} className={`border-b border-border/40 hover:bg-muted/20 ${lat === responseTime ? "bg-cyan-500/5" : ""}`}>
                      <td className="py-2 font-mono text-foreground">{lat}ms</td>
                      <td className={`py-2 text-right font-mono font-bold ${statusColor(N)}`}>{N}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-start gap-2 text-xs text-muted-foreground">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>As latency doubles, concurrency doubles at the same throughput. Slow APIs require more threads even if traffic is constant.</span>
          </div>
        </div>

        {/* FAQ */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">FAQ</h2>
          {[
            { q: "What is Little's Law?", a: "Little's Law states that the average number of items in a system (N) equals the average arrival rate (λ) times the average time spent in the system (W): N = λW. It was proved by John Little in 1961 and is fundamental to queueing theory and load testing." },
            { q: "What is the difference between RPS and concurrent users?", a: "RPS (throughput) is how many requests complete per second. Concurrent users (N) is how many requests are in-flight at any instant. They're related by response time: 100 RPS × 0.5s response = 50 concurrent users." },
            { q: "Why does think time matter?", a: "Think time simulates realistic user behavior where users pause between actions. Adding think time increases the \"W\" (time in system), requiring more virtual users to hit the same RPS. Omitting it produces unrealistically high concurrency." },
            { q: "What is a good RPS target for load testing?", a: "Target at least 2× your peak production traffic. For resilience testing, simulate 5–10× peak. Profile your current production RPS from APM/metrics and use this calculator to derive the virtual user count for your load test tool (JMeter, k6, Locust)." },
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
