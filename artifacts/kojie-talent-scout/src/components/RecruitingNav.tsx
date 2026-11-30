import { useEffect, useState } from "react";
import { ChevronRight, Globe2, Users, Inbox } from "lucide-react";
import { API_BASE, recruitingHeaders, getRecruitingSessionId } from "@/lib/recruitingApi";
import { useSession } from "@/lib/auth";

const fields = ["approvedJobs", "activeScouts", "inboxPending", "inboxSent", "inboxReplies"] as const;
type Stats = Record<(typeof fields)[number], number>;
type Snapshot = { owner: string; token: string | null; stats: Stats; at: number };
const BASE = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");

function parseStats(value: unknown): Stats {
  if (!value || typeof value !== "object" || !fields.every(field => Number.isSafeInteger((value as Stats)[field]) && (value as Stats)[field] >= 0)) throw Error("Invalid count response");
  return Object.fromEntries(fields.map(field => [field, (value as Stats)[field]])) as Stats;
}

/** Public platform-wide counts; reset the request lifecycle on account changes.
 * Unavailable is distinct from a verified zero, and these are not personal KPIs.
 */
export function RecruitingNav({ current }: { current?: "moderation" | "board" | "scouts" | "inbox" }) {
  const session = useSession();
  const owner = session?.email.toLowerCase() ?? `guest:${getRecruitingSessionId()}`;
  const token = session?.token ?? null;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failure, setFailure] = useState<{ owner: string; token: string | null } | null>(null);
  const [retry, setRetry] = useState(0);
  const mine = snapshot?.owner === owner && snapshot.token === token ? snapshot : null;
  const failed = failure?.owner === owner && failure.token === token;

  useEffect(() => {
    let cancelled = false;
    let poll: ReturnType<typeof setTimeout>;
    let active: AbortController | undefined;
    const load = async () => {
      const controller = new AbortController();
      active = controller;
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        const response = await fetch(`${API_BASE}/api/recruiting/nav-stats`, { headers: recruitingHeaders(), signal: controller.signal });
        if (!response.ok) {
          if (!cancelled && [401, 403].includes(response.status)) setSnapshot(null);
          throw Error("Counts unavailable");
        }
        const stats = parseStats(await response.json());
        if (!cancelled) { setSnapshot({ owner, token, stats, at: Date.now() }); setFailure(null); }
      } catch {
        if (!cancelled) setFailure({ owner, token });
      } finally {
        clearTimeout(timeout);
        if (!cancelled) poll = setTimeout(load, 30_000);
      }
    };
    void load();
    return () => { cancelled = true; clearTimeout(poll); active?.abort(); };
  }, [owner, token, retry]);

  const stats = mine?.stats;
  const steps = [
    { key: "board", icon: Globe2, label: "Public board", count: stats?.approvedJobs, href: "/jobs" },
    { key: "scouts", icon: Users, label: "Active scouts", count: stats?.activeScouts, href: "/app/scouts" },
    { key: "inbox", icon: Inbox, label: "Draft Reviews", count: stats ? stats.inboxPending + stats.inboxSent + stats.inboxReplies : undefined, href: "/app/reviews?section=email" },
  ];
  const state = failed ? mine ? "Last known platform-wide counts · refresh failed" : "Platform-wide counts unavailable" : mine ? "Platform-wide recruiting counts · refresh every 30s" : "Loading platform-wide recruiting counts";
  return <section className="mb-5" aria-label="Recruiting funnel">
    <div className="flex items-center gap-2 flex-wrap">
      {steps.map((step, index) => <div key={step.key} className="flex items-center gap-2">
        <a href={`${BASE}${step.href}`} aria-current={current === step.key ? "page" : undefined}
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm border border-border text-foreground hover:border-primary"
          title={`${step.label} — ${state}`}>
          <step.icon className="h-4 w-4" aria-hidden="true" />
          <span className="font-mono tabular-nums">{step.count ?? (failed ? "—" : "…")}</span>
          <span>{step.label}</span>
        </a>
        {index < steps.length - 1 && <ChevronRight className="h-3 w-3 text-muted-foreground" aria-hidden="true" />}
      </div>)}
    </div>
    <p className="mt-2 text-xs text-muted-foreground" role="status">
      {state}{mine && failed ? ` · observed ${new Date(mine.at).toLocaleTimeString()}` : ""}
      {failed && <button className="ml-2 underline text-foreground" onClick={() => setRetry(value => value + 1)}>Retry counts</button>}
    </p>
  </section>;
}
