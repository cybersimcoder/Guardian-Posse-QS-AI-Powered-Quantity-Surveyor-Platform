import { Redirect, useLocation, useSearch } from "wouter";
import { AppLayout } from "@/components/layout/AppLayout";
import { ReviewsView } from "@/pages/app/OutreachReviews";
import { InboxView } from "@/pages/app/Inbox";
import { legacyInboxToReviews, parseSection, type WorkspaceSection } from "@/lib/reviewRoutes";

export function LegacyInboxRedirect() {
  const search = useSearch();
  return <Redirect to={legacyInboxToReviews(search)} replace />;
}

export default function DraftReviews() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const section = parseSection(search);
  const go = (next: WorkspaceSection) => {
    if (next !== section) navigate(`/app/reviews?section=${next}`);
  };
  const tabs: { key: WorkspaceSection; label: string; hint: string }[] = [
    { key: "reviews", label: "Review", hint: "Human review of drafts. Approval never sends." },
    { key: "email", label: "Email workflow", hint: "Found, send, sent, replies. Sending is a separate action." },
  ];
  return (
    <AppLayout>
      <div className="mb-6">
        <h1 className="text-3xl font-display font-bold text-white">Draft Reviews</h1>
        <div role="tablist" aria-label="Draft Reviews sections" className="mt-4 inline-flex gap-1 rounded-lg border border-border/50 bg-muted/50 p-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={section === t.key}
              title={t.hint}
              onClick={() => go(t.key)}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${section === t.key ? "bg-[#00E5FF]/15 text-[#00E5FF]" : "text-white/80 hover:text-white"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {section === "reviews" ? <ReviewsView /> : <InboxView />}
    </AppLayout>
  );
}
