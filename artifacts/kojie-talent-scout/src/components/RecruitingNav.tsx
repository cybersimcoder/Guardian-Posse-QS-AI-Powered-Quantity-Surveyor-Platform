import { useEffect, useState } from "react";
import { ChevronRight, Globe2, Users, Inbox } from "lucide-react";
import { recruitingHeaders, getRecruitingSessionId } from "@/lib/recruitingApi";
import { useSession } from "@/lib/auth";
import { getGetMyRecruitingFunnelUrl, type RecruitingPersonalFunnel } from "@workspace/api-client-react";
import { personalFunnelPath } from "@/lib/personalFunnelViews";

const fields = ["approvedJobs", "activeScouts", "inboxPending", "inboxSent", "inboxReplies"] as const;
type Stats = Record<(typeof fields)[number], number>;
type Snapshot = { owner: string; token: string | null; scope: string; stats: Stats & Partial<RecruitingPersonalFunnel>; at: number };
const BASE = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");

function parseStats(value: unknown): Stats {
  if (!value || typeof value !== "object" || !fields.every(field => Number.isSafeInteger((value as Stats)[field]) && (value as Stats)[field] >= 0)) throw Error("Invalid count response");
  return Object.fromEntries(fields.map(field => [field, (value as Stats)[field]])) as Stats;
}

/** Separate personal and public snapshots; reset on account or scope changes.
 * Unavailable is distinct from a verified zero. Counts are not outcome KPIs.
 */
export function RecruitingNav({ current }: { current?: "moderation" | "board" | "scouts" | "inbox" }) {
  const session = useSession();
  const owner = session?.email.toLowerCase() ?? `guest:${getRecruitingSessionId()}`;
  const token = session?.token ?? null;
  const [view, setView] = useState<"personal" | "platform">("personal");
  const personal = !!session && view === "personal";
  const scope = personal ? "personal" : "platform";
  const scopeLabel = personal ? "Personal" : "Platform-wide";
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failure, setFailure] = useState<{ owner: string; token: string | null; scope: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const mine = snapshot?.owner === owner && snapshot.token === token && snapshot.scope === scope ? snapshot : null;
  const failed = failure?.owner === owner && failure.token === token && failure.scope === scope;

  useEffect(() => {
    let cancelled = false;
    let poll: ReturnType<typeof setTimeout>;
    let active: AbortController | undefined;
    const load = async () => {
      const controller = new AbortController();
      active = controller;
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        // Both are owned by the API artifact's registered /api prefix, not the
        // frontend path or the historical /api-server alias.
        const response = await fetch(personal ? getGetMyRecruitingFunnelUrl() : "/api/recruiting/nav-stats", {
          headers: recruitingHeaders(token ? { Authorization: `Bearer ${token}` } : undefined),
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) {
          if (!cancelled && [401, 403].includes(response.status)) setSnapshot(null);
          throw Error("Counts unavailable");
        }
        const body = await response.json();
        const stats: Stats & Partial<RecruitingPersonalFunnel> = parseStats(body);
        if (personal) {
          if (body.scope !== "personal" || !Number.isSafeInteger(body.pendingModeration) || body.pendingModeration < 0
            || typeof body.capturedAt !== "string" || !Number.isFinite(Date.parse(body.capturedAt))
            || Date.parse(body.capturedAt) < Date.now() - 60_000 || Date.parse(body.capturedAt) > Date.now() + 10_000) {
            throw Error("Invalid or stale personal snapshot");
          }
          Object.assign(stats, { pendingModeration: body.pendingModeration, capturedAt: body.capturedAt });
        }
        if (!cancelled) { setSnapshot({ owner, token, scope, stats, at: personal ? Date.parse(body.capturedAt) : Date.now() }); setFailure(null); }
      } catch {
        if (!cancelled) setFailure({ owner, token, scope });
      } finally {
        clearTimeout(timeout);
        if (!cancelled) poll = setTimeout(load, 30_000);
      }
    };
    void load();
    return () => { cancelled = true; clearTimeout(poll); active?.abort(); };
  }, [owner, token, retry, personal, scope]);

  const state = failed ? mine ? `Last known ${scopeLabel.toLowerCase()} counts · refresh failed` : `${scopeLabel} counts unavailable` : mine ? `${scopeLabel} recruiting counts · refresh every 30s` : `Loading ${scopeLabel.toLowerCase()} recruiting counts`;

  const stats = mine?.stats;
  const steps = personal ? [
    { key: "moderation", icon: Globe2, label: "My pending jobs", count: stats?.pendingModeration, href: personalFunnelPath("pendingModeration") },
    { key: "board", icon: Globe2, label: "My live jobs", count: stats?.approvedJobs, href: personalFunnelPath("approvedJobs") },
    { key: "scouts", icon: Users, label: "My active scouts", count: stats?.activeScouts, href: personalFunnelPath("activeScouts") },
    { key: "inbox", icon: Inbox, label: "My drafts", count: stats?.inboxPending, href: personalFunnelPath("inboxPending") },
    { key: "sent", icon: Inbox, label: "My sent messages", count: stats?.inboxSent, href: personalFunnelPath("inboxSent") },
    { key: "replies", icon: Inbox, label: "My inbound replies", count: stats?.inboxReplies, href: personalFunnelPath("inboxReplies") },
  ] : [
    { key: "board", icon: Globe2, label: "Public board", count: stats?.approvedJobs, href: "/jobs" },
    { key: "scouts", icon: Users, label: "Active scouts", count: stats?.activeScouts, href: "/app/scouts" },
    { key: "inbox", icon: Inbox, label: "Draft Reviews", count: stats ? stats.inboxPending + stats.inboxSent + stats.inboxReplies : undefined, href: "/app/reviews?section=email" },
  ];
  return <section className="mb-5" aria-label="Recruiting funnel">
    {session && <div className="flex gap-3 mb-2 text-xs" aria-label="Count scope">
      <button aria-pressed={personal} onClick={() => setView("personal")}>My funnel</button>
      <button aria-pressed={!personal} onClick={() => setView("platform")}>Platform-wide</button>
    </div>}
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
    {personal && <details className="mt-2 text-xs text-muted-foreground">
      <summary>What these counts mean</summary>
      <p>Current state across your retained records, with no date cutoff; boot-seeded demos excluded.
        Pending jobs await moderation. Live jobs are approved and open or published.
        Active scouts exclude paused and archived scouts. Drafts await review; approved drafts are not sends.
        Sent counts outbound sent/replied rows with a recorded send time. Replies count inbound rows, not people.
        Messages require both scout and contact ownership. These are separate row counts, not conversion rates or wins.
        This view does not change approvals or history.</p>
    </details>}
  </section>;
}
