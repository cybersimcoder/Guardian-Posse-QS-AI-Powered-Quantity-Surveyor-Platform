import { useEffect, useState } from "react";
import { ChevronRight, ShieldCheck, Globe2, Users, Inbox } from "lucide-react";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";

type Stats = {
  pendingModeration: number;
  approvedJobs: number;
  activeScouts: number;
  inboxPending: number;
  inboxSent: number;
  inboxReplies: number;
};

const EMPTY: Stats = {
  pendingModeration: 0, approvedJobs: 0, activeScouts: 0,
  inboxPending: 0, inboxSent: 0, inboxReplies: 0,
};

/**
 * Cross-app recruiting nav strip.
 *
 * Renders the four-step funnel — Moderation → Public Board → Scouts → Inbox —
 * with live counts on every chip. Mounted in three places so the user always
 * sees the same numbers regardless of which surface they're on:
 *   • guardian-qs Recruiting Moderation page
 *   • talent-scout AppLayout (above the per-page content)
 *   • talent-scout public Jobs page
 */
export function RecruitingNav({ current }: { current?: "moderation" | "board" | "scouts" | "inbox" }) {
  const [s, setS] = useState<Stats>(EMPTY);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch(`${API_BASE}/api/recruiting/nav-stats`, { headers: apiHeaders() })
        .then((r) => (r.ok ? r.json() : EMPTY))
        .then((d) => { if (!cancelled) { setS({ ...EMPTY, ...d }); setLoaded(true); } })
        .catch(() => { if (!cancelled) setLoaded(true); });
    };
    load();
    const t = setInterval(load, 30_000);
    return () => { cancelled = true; clearInterval(t); };
  }, []);

  const steps = [
    { key: "moderation", icon: ShieldCheck, label: "Pending review",  count: s.pendingModeration, sub: "submissions",
      href: "/guardian-qs/recruiting-moderation", accent: "amber" as const },
    { key: "board",      icon: Globe2,      label: "Public board",     count: s.approvedJobs,       sub: "approved jobs",
      href: "/talent-scout/jobs",                  accent: "teal" as const },
    { key: "scouts",     icon: Users,       label: "Active scouts",    count: s.activeScouts,       sub: "sequences",
      href: "/talent-scout/app/scouts",            accent: "teal" as const },
    { key: "inbox",      icon: Inbox,       label: "Inbox",            count: s.inboxPending + s.inboxSent + s.inboxReplies,
      sub: `${s.inboxPending} pending · ${s.inboxSent} sent · ${s.inboxReplies} replies`,
      href: "/talent-scout/app/inbox",             accent: "teal" as const },
  ];

  return (
    <div className="mb-5 -mx-1">
      <div className="flex items-center gap-1 sm:gap-2 flex-wrap text-[12px]">
        {steps.map((step, i) => {
          const isCurrent = current === step.key;
          const Icon = step.icon;

          const baseStyle = step.accent === "amber"
            ? { border: "1px solid rgba(242,169,0,0.40)", background: "rgba(242,169,0,0.07)", color: "rgba(255,220,120,0.90)" }
            : { border: "1px solid rgba(0,229,255,0.25)", background: "rgba(0,229,255,0.06)", color: "rgba(140,240,255,0.90)" };

          const curStyle = isCurrent
            ? { boxShadow: step.accent === "amber" ? "0 0 16px rgba(242,169,0,0.20)" : "0 0 16px rgba(0,229,255,0.16)",
                borderColor: step.accent === "amber" ? "rgba(242,169,0,0.70)" : "rgba(0,229,255,0.55)" }
            : {};

          return (
            <div key={step.key} className="flex items-center gap-1 sm:gap-2">
              <a
                href={step.href}
                className="flex items-center gap-2 px-3 py-2 rounded-lg transition-all hover:brightness-110"
                style={{ ...baseStyle, ...curStyle }}
                title={`${step.label} — ${step.sub}`}
              >
                <Icon className="w-3.5 h-3.5 opacity-90" />
                <span className="font-mono tabular-nums text-base font-semibold leading-none">
                  {loaded ? step.count : "·"}
                </span>
                <span className="hidden sm:inline text-[11px] uppercase tracking-wider opacity-85">
                  {step.label}
                </span>
              </a>
              {i < steps.length - 1 && (
                <ChevronRight className="w-3.5 h-3.5" style={{ color: "rgba(255,255,255,0.25)" }} />
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-1.5 text-[10px] font-mono uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.30)" }}>
        Recruiting funnel · counts refresh every 30s · click any chip to jump
      </p>
    </div>
  );
}
