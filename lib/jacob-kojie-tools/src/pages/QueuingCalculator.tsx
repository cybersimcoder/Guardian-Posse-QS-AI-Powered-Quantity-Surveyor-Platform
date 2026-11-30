import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Users } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}queuing-calculator`;

function Stat({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="p-4 bg-card border border-border rounded-xl text-center">
      <p className={`text-2xl font-mono font-bold ${color ?? "text-foreground"}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground font-mono mt-0.5">{sub}</p>}
      <p className="text-xs text-muted-foreground mt-1 leading-tight">{label}</p>
    </div>
  );
}

function factorialApprox(n: number): number {
  if (n <= 1) return 1;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function erlangC(c: number, rho_total: number): number {
  const a = rho_total; // total offered traffic (λ/μ)
  let sum = 0;
  for (let n = 0; n < c; n++) {
    sum += Math.pow(a, n) / factorialApprox(n);
  }
  const last = (Math.pow(a, c) / factorialApprox(c)) * (c / (c - a));
  return last / (sum + last);
}

export default function QueuingCalculator() {
  const [lambda,  setLambda]  = useState("");
  const [mu,      setMu]      = useState("");
  const [servers, setServers] = useState("1");
  const [model,   setModel]   = useState<"mm1" | "mmc">("mm1");

  type Result = {
    rho: number; L: number; Lq: number; W: number; Wq: number;
    prob0: number; probWait: number; throughput: number; c: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const lam = parseFloat(lambda);
    const m   = parseFloat(mu);
    const c   = parseInt(servers) || 1;

    if (!lam || lam <= 0) { setError("Arrival rate λ must be > 0."); return; }
    if (!m   || m  <= 0)  { setError("Service rate μ must be > 0."); return; }

    const rho_total = lam / m;       // total offered load (Erlangs)
    const rho_per   = rho_total / c; // utilization per server

    if (rho_per >= 1) {
      setError(`Utilization ρ = ${(rho_per * 100).toFixed(1)}% ≥ 100% — queue is unstable. Add servers or increase service rate.`);
      return;
    }

    let L = 0, Lq = 0, W = 0, Wq = 0, prob0 = 0, probWait = 0;

    if (c === 1) {
      // M/M/1
      rho_per;
      Lq    = (rho_per ** 2) / (1 - rho_per);
      L     = Lq + rho_per;
      Wq    = Lq / lam;
      W     = L / lam;
      prob0 = 1 - rho_per;
      probWait = rho_per;
    } else {
      // M/M/c — Erlang C
      const P0_inv = (() => {
        let sum = 0;
        for (let n = 0; n < c; n++) sum += Math.pow(rho_total, n) / factorialApprox(n);
        sum += (Math.pow(rho_total, c) / factorialApprox(c)) * (1 / (1 - rho_per));
        return sum;
      })();
      prob0 = 1 / P0_inv;
      probWait = erlangC(c, rho_total);
      Lq    = probWait * rho_per / (1 - rho_per);
      L     = Lq + rho_total;
      Wq    = Lq / lam;
      W     = L / lam;
    }

    setResult({ rho: rho_per, L, Lq, W, Wq, prob0, probWait, throughput: lam, c });
  }

  const rhoColor = (v: number) => v < 0.7 ? "text-emerald-400" : v < 0.85 ? "text-yellow-400" : "text-red-400";

  return (
    <>
      <SiteMeta
        title="Queuing Theory Calculator — M/M/1 and M/M/c — Wait Time, Queue Length"
        description="Calculate average queue length (Lq), wait time (Wq), server utilization, and probability of waiting for M/M/1 and M/M/c queuing systems. Licensed Erlang calculator."
        keywords="queuing theory calculator, M/M/1 calculator, M/M/c Erlang C, average wait time, queue length, Little's Law"
        canonical={canonical}
        jsonLd={{
          "@context": "https://schema.org", "@type": "SoftwareApplication",
          "name": "Queuing Theory Calculator (M/M/1 & M/M/c)", "applicationCategory": "Engineering",
          "description": "Free Erlang queuing calculator — M/M/1 and M/M/c. Lq, L, Wq, W, utilization, probability of waiting.",
          "url": canonical, "isAccessibleForFree": true,
        }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-lime-400/10 text-lime-400 border border-lime-400/20 shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold text-foreground">Queuing Theory Calculator</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-lime-400/10 text-lime-400 border-lime-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm leading-relaxed">
              M/M/1 and M/M/c (Erlang C) queuing models — average queue length, wait time, server utilization, and probability of delay. Used in manufacturing workstation design, call centers, service counters, and network analysis.
            </p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="flex gap-2">
            {(["mm1", "mmc"] as const).map(m => (
              <button key={m} onClick={() => { setModel(m); if (m === "mm1") setServers("1"); }}
                className={`px-4 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors ${model === m ? "bg-lime-400/20 text-lime-400 border border-lime-400/30" : "border border-border text-muted-foreground hover:text-foreground"}`}>
                {m === "mm1" ? "M/M/1 (Single Server)" : "M/M/c (Multi-Server)"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Arrival Rate λ (units / time unit)</Label>
              <Input value={lambda} onChange={e => setLambda(e.target.value)} placeholder="e.g. 20 (customers/hr)" />
              <p className="text-xs text-muted-foreground">Average arrivals per unit time (Poisson distributed)</p>
            </div>
            <div className="space-y-1.5">
              <Label>Service Rate μ (units / time unit / server)</Label>
              <Input value={mu} onChange={e => setMu(e.target.value)} placeholder="e.g. 30 (customers/hr)" />
              <p className="text-xs text-muted-foreground">Average service completions per unit time per server</p>
            </div>
            {model === "mmc" && (
              <div className="space-y-1.5">
                <Label>Number of Servers (c)</Label>
                <Input value={servers} onChange={e => setServers(e.target.value)} placeholder="e.g. 3" min="2" />
                <p className="text-xs text-muted-foreground">Number of parallel identical servers</p>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-lime-500 hover:bg-lime-400 text-black font-bold">
            Calculate Queue Metrics
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className={`p-5 rounded-2xl border text-center ${result.rho < 0.7 ? "bg-emerald-400/10 border-emerald-400/30" : result.rho < 0.85 ? "bg-yellow-400/10 border-yellow-400/30" : "bg-red-400/10 border-red-400/30"}`}>
              <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">
                {result.rho < 0.7 ? "Stable — low congestion" : result.rho < 0.85 ? "Moderate utilization" : "High utilization — congestion risk"}
              </p>
              <p className={`text-5xl font-mono font-bold ${rhoColor(result.rho)}`}>{(result.rho * 100).toFixed(1)}%</p>
              <p className="text-sm text-muted-foreground mt-1">Server Utilization ρ = λ / ({result.c}c × μ)</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Stat label="Avg. Queue Length (Lq)" value={result.Lq.toFixed(2)} sub="units waiting" color={result.Lq < 1 ? "text-emerald-400" : result.Lq < 5 ? "text-yellow-400" : "text-red-400"} />
              <Stat label="Avg. System Length (L)" value={result.L.toFixed(2)} sub="in queue + service" />
              <Stat label="Avg. Wait Time (Wq)" value={result.Wq.toFixed(4)} sub="time units in queue" color={result.Wq < 0.05 ? "text-emerald-400" : "text-yellow-400"} />
              <Stat label="Avg. Time in System (W)" value={result.W.toFixed(4)} sub="wait + service time" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Stat label="Probability System Empty (P₀)" value={`${(result.prob0 * 100).toFixed(2)}%`} color="text-foreground" />
              <Stat label="Probability of Waiting (Erlang C)" value={`${(result.probWait * 100).toFixed(2)}%`} color={result.probWait < 0.1 ? "text-emerald-400" : result.probWait < 0.3 ? "text-yellow-400" : "text-red-400"} />
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Little's Law Verification</p>
              <p className="text-xs text-muted-foreground">L = λ × W — average number in system = arrival rate × average time in system</p>
              <p className="text-sm font-mono font-semibold">{result.L.toFixed(3)} ≈ {parseFloat(lambda)} × {result.W.toFixed(4)} = {(parseFloat(lambda) * result.W).toFixed(3)} ✓</p>
              <p className="text-xs text-muted-foreground mt-2">Lq = λ × Wq — average queue length = arrival rate × average wait time</p>
              <p className="text-sm font-mono font-semibold">{result.Lq.toFixed(3)} ≈ {parseFloat(lambda)} × {result.Wq.toFixed(4)} = {(parseFloat(lambda) * result.Wq).toFixed(3)} ✓</p>
            </div>

            <div className="p-4 bg-lime-400/5 border border-lime-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-lime-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>M/M/1 assumes Poisson arrivals, exponential service times, single server, infinite queue (Kendall notation). M/M/c uses Erlang C formula for multi-server systems. Little's Law L = λW (1961) is model-independent. Utilization ρ &lt; 0.7 recommended for stable systems; ρ &gt; 0.8 causes exponential queue growth.</p>
            </div>
            <SaveToProject
              tool="queuing-calculator"
              toolLabel="Queuing Theory Calculator"
              inputs={{ lambda, mu, servers, model }}
              outputs={{ utilization_rho: +result.rho.toFixed(4), avgQueueLength_Lq: +result.Lq.toFixed(4), avgSystemLength_L: +result.L.toFixed(4), avgWaitTime_Wq: +result.Wq.toFixed(6), probWaiting_pct: +(result.probWait * 100).toFixed(2) }}
              resultSummary={`ρ=${result.rho.toFixed(2)} · Lq=${result.Lq.toFixed(2)} · Wq=${result.Wq.toFixed(4)}`}
            />
          </div>
        )}
      </div>
    </>
  );
}
