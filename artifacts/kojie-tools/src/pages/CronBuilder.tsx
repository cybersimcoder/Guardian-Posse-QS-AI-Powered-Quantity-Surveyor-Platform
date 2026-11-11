import { useState, useMemo } from "react";
import { Clock, Copy, Check, Calendar } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const PRESETS = [
  { label: "Every minute",    expr: "* * * * *",    desc: "Runs every minute" },
  { label: "Every 5 minutes", expr: "*/5 * * * *",  desc: "Runs every 5 minutes" },
  { label: "Every 15 min",    expr: "*/15 * * * *", desc: "Runs every 15 minutes" },
  { label: "Hourly",          expr: "0 * * * *",    desc: "At minute 0 of every hour" },
  { label: "Every 6 hours",   expr: "0 */6 * * *",  desc: "At minute 0, every 6 hours" },
  { label: "Daily midnight",  expr: "0 0 * * *",    desc: "At midnight every day" },
  { label: "Daily 8 AM",      expr: "0 8 * * *",    desc: "At 8:00 AM every day" },
  { label: "Weekdays 9 AM",   expr: "0 9 * * 1-5",  desc: "At 9:00 AM Monday–Friday" },
  { label: "Weekly Sunday",   expr: "0 0 * * 0",    desc: "At midnight every Sunday" },
  { label: "Monthly 1st",     expr: "0 0 1 * *",    desc: "At midnight on the 1st of each month" },
  { label: "Quarterly",       expr: "0 0 1 1,4,7,10 *", desc: "1st of Jan, Apr, Jul, Oct" },
  { label: "Yearly",          expr: "0 0 1 1 *",    desc: "At midnight January 1st" },
];

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function pad(n: number) { return String(n).padStart(2, "0"); }

function describeField(val: string, unit: string, names?: string[]): string {
  if (val === "*") return `every ${unit}`;
  if (val.startsWith("*/")) {
    const step = parseInt(val.slice(2));
    return `every ${step} ${unit}s`;
  }
  if (val.includes(",")) {
    const parts = val.split(",").map(v => names ? (names[parseInt(v)] ?? v) : v);
    return parts.join(", ");
  }
  if (val.includes("-")) {
    const [a, b] = val.split("-");
    const an = names ? (names[parseInt(a)] ?? a) : a;
    const bn = names ? (names[parseInt(b)] ?? b) : b;
    return `${an}–${bn}`;
  }
  return names && !isNaN(parseInt(val)) ? (names[parseInt(val)] ?? val) : val;
}

function describeCron(expr: string): string {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return "Invalid cron expression (need 5 fields)";
  const [min, hr, dom, mon, dow] = parts;

  const mDesc = describeField(min, "minute");
  const hDesc = describeField(hr, "hour");
  const domDesc = describeField(dom, "day-of-month");
  const monDesc = describeField(mon, "month", MONTHS);
  const dowDesc = describeField(dow, "weekday", DAYS_OF_WEEK);

  if (min === "0" && hr !== "*" && dom === "*" && mon === "*" && dow === "*") {
    return `At ${pad(parseInt(hr))}:00, every day`;
  }
  if (min === "0" && hr !== "*" && dom === "*" && mon === "*" && dow !== "*") {
    return `At ${pad(parseInt(hr))}:00 on ${dowDesc}`;
  }
  return `At ${mDesc} past ${hDesc}, on ${domDesc} of ${monDesc}, on ${dowDesc}`;
}

function getNextRuns(expr: string, count = 10): Date[] {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return [];
  const [minF, hrF, domF, monF, dowF] = parts;

  function matchField(val: number, field: string, max: number): boolean {
    if (field === "*") return true;
    if (field.startsWith("*/")) {
      const step = parseInt(field.slice(2));
      return val % step === 0;
    }
    if (field.includes(",")) return field.split(",").some(v => parseInt(v) === val);
    if (field.includes("-")) {
      const [a, b] = field.split("-").map(Number);
      return val >= a && val <= b;
    }
    return parseInt(field) === val;
  }

  const now = new Date();
  const results: Date[] = [];
  const cur = new Date(now);
  cur.setSeconds(0, 0);
  cur.setMinutes(cur.getMinutes() + 1);

  let tries = 0;
  while (results.length < count && tries < 600000) {
    tries++;
    const min = cur.getMinutes();
    const hr = cur.getHours();
    const dom = cur.getDate();
    const mon = cur.getMonth() + 1;
    const dow = cur.getDay();

    if (
      matchField(mon, monF, 12) &&
      matchField(dom, domF, 31) &&
      matchField(dow, dowF, 6) &&
      matchField(hr, hrF, 23) &&
      matchField(min, minF, 59)
    ) {
      results.push(new Date(cur));
    }
    cur.setMinutes(cur.getMinutes() + 1);
  }
  return results;
}

export default function CronBuilder() {
  const [expr, setExpr] = useState("0 8 * * 1-5");
  const [copied, setCopied] = useState(false);

  const description = useMemo(() => describeCron(expr), [expr]);
  const nextRuns = useMemo(() => getNextRuns(expr, 10), [expr]);
  const isValid = nextRuns.length > 0 || !expr.trim();

  const copy = () => {
    navigator.clipboard.writeText(expr);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const [min, hr, dom, mon, dow] = expr.trim().split(/\s+/);

  return (
    <>
      <SiteMeta
        title="Cron Expression Builder — Human Readable + Next Run Times | Kojie.works"
        description="Build, validate, and understand cron expressions. Get a human-readable description and preview the next 10 scheduled runs. Part of the commercially licensed calculator bundle."
        canonical="/cron-builder"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        {/* Header */}
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-cyan-400 uppercase tracking-widest mb-3">
            <Clock className="w-4 h-4" /> Software Engineering &amp; DevOps
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground mb-3">
            Cron Expression Builder
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl">
            Type or paste any cron expression — get a plain-English description and a preview of the next 10 scheduled runs.
            Includes 12 ready-made presets for common schedules.
          </p>
        </div>

        {/* Expression input */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className={`flex-1 flex items-center gap-3 rounded-lg border px-4 py-3 transition-colors ${
              isValid ? "border-cyan-500/40 bg-background" : "border-red-500/40 bg-background"
            }`}>
              <span className="text-xs font-mono text-muted-foreground uppercase">CRON</span>
              <input
                value={expr}
                onChange={e => setExpr(e.target.value)}
                className="flex-1 bg-transparent font-mono text-lg text-foreground outline-none tracking-widest"
                placeholder="* * * * *"
                spellCheck={false}
              />
            </div>
            <button onClick={copy} className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/20 transition-all">
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          {/* Field labels */}
          <div className="grid grid-cols-5 gap-2 text-center text-xs font-mono text-muted-foreground">
            {["Minute\n(0–59)", "Hour\n(0–23)", "Day\nof Month", "Month\n(1–12)", "Day\nof Week (0=Sun)"].map((l, i) => {
              const fields = expr.trim().split(/\s+/);
              return (
                <div key={i} className="flex flex-col items-center gap-1">
                  <span className={`font-bold text-sm ${
                    fields[i] && fields[i] !== "*" ? "text-cyan-400" : "text-foreground"
                  }`}>{fields[i] ?? "?"}</span>
                  <span className="whitespace-pre-line text-[13px] leading-tight">{l}</span>
                </div>
              );
            })}
          </div>

          {/* Human description */}
          <div className="rounded-lg bg-cyan-500/10 border border-cyan-500/20 px-4 py-3">
            <p className="text-xs font-mono text-cyan-400 uppercase tracking-wider mb-1">Description</p>
            <p className="text-sm text-foreground">{description}</p>
          </div>
        </div>

        {/* Presets */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-3">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">Common Presets</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PRESETS.map(p => (
              <button
                key={p.expr}
                onClick={() => setExpr(p.expr)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-lg border text-left transition-all ${
                  expr === p.expr
                    ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-300"
                    : "bg-background border-border hover:border-cyan-500/30 hover:bg-cyan-500/5"
                }`}
              >
                <div>
                  <div className="text-sm font-medium text-foreground">{p.label}</div>
                  <div className="text-[13px] text-muted-foreground">{p.desc}</div>
                </div>
                <code className="text-xs font-mono text-cyan-400 shrink-0 ml-3">{p.expr}</code>
              </button>
            ))}
          </div>
        </div>

        {/* Next runs */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">Next 10 Scheduled Runs</h2>
          </div>
          {nextRuns.length === 0 ? (
            <p className="text-sm text-muted-foreground">Invalid expression — check your cron syntax.</p>
          ) : (
            <div className="space-y-1">
              {nextRuns.map((d, i) => (
                <div key={i} className="flex items-center gap-3 py-1.5 border-b border-border/30">
                  <span className="text-xs font-mono text-muted-foreground w-5">#{i + 1}</span>
                  <span className="font-mono text-sm text-foreground">
                    {d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                  </span>
                  <span className="font-mono text-sm text-cyan-400">
                    {pad(d.getHours())}:{pad(d.getMinutes())}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Cheat sheet */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">Syntax Reference</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {[
              { sym: "*", desc: "Every value" },
              { sym: "*/n", desc: "Every n units (e.g. */5 = every 5 minutes)" },
              { sym: "a-b", desc: "Range from a to b (e.g. 1-5 = Mon–Fri)" },
              { sym: "a,b,c", desc: "Specific values (e.g. 1,3,5 = Mon,Wed,Fri)" },
              { sym: "0-6 (DOW)", desc: "0 = Sunday, 1 = Monday … 6 = Saturday" },
              { sym: "1-12 (Month)", desc: "1 = January … 12 = December" },
            ].map(r => (
              <div key={r.sym} className="flex gap-3">
                <code className="text-cyan-400 font-mono text-sm w-20 shrink-0">{r.sym}</code>
                <span className="text-muted-foreground">{r.desc}</span>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ */}
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-sm font-mono font-bold text-foreground uppercase tracking-wider">FAQ</h2>
          {[
            { q: "What is a cron expression?", a: "A cron expression is a 5-field string that defines a recurring schedule: minute, hour, day-of-month, month, and day-of-week. It's used by cron, Kubernetes CronJobs, GitHub Actions schedules, AWS EventBridge, Jenkins, and most CI/CD systems." },
            { q: "How do I run a job every 30 minutes?", a: "Use */30 * * * * — this runs at minute 0 and 30 of every hour. Be careful: */30 does NOT mean \"30 minutes after the last run\" — it always runs at clock-aligned times." },
            { q: "What's the difference between 0 and 7 for day-of-week?", a: "Both 0 and 7 represent Sunday in most cron implementations. Standard Unix cron uses 0–6; some systems also accept 7 for Sunday. Use 0 for broadest compatibility." },
            { q: "Can I combine ranges and step values?", a: "Yes — for example, 0-30/5 means every 5 minutes from minute 0 to minute 30. This is supported in most modern cron implementations." },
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
