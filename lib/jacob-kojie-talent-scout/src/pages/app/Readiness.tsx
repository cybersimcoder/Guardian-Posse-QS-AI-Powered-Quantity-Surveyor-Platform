import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/auth";
import { getRecruiterReadiness, verifyRecruiterMailboxAccess, type RecruiterReadiness } from "@/lib/api";

const SCOPE_LABEL: Record<RecruiterReadiness["scope"], string> = {
  preview: "Preview environment (not live)",
  published: "Live / published deployment",
  native: "Native / device build",
};
const SUMMARY_LABEL: Record<RecruiterReadiness["summaryState"], string> = {
  blocked: "Blocked",
  pending: "Pending",
  observations_current: "Tracked observations current",
};
const CHECK_LABEL = { passed: "Passed", blocked: "Blocked", pending: "Pending", not_applicable: "Not applicable" } as const;
const MAILBOX_LABEL: Record<RecruiterReadiness["mailbox"]["authenticationStatus"], string> = {
  not_configured: "Not configured",
  not_verified: "Not verified",
  verified: "Authentication verified",
  failed: "Authentication failed",
  stale: "Stale - recheck needed",
};

function fmt(iso: string | null | undefined) {
  if (!iso) return "never";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "unknown" : d.toLocaleString();
}

export default function Readiness() {
  const session = useSession();
  const qc = useQueryClient();
  const identity = session?.email ?? "anonymous";
  const key = ["recruiter", "readiness", identity];
  const isAdmin = session?.isAdmin === true;

  const q = useQuery({
    queryKey: key,
    queryFn: getRecruiterReadiness,
    enabled: isAdmin,
    refetchOnMount: "always",
    refetchInterval: 30_000,
    retry: false,
  });

  const check = useMutation({
    mutationFn: verifyRecruiterMailboxAccess,
    onSuccess: (data) => qc.setQueryData(key, data),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  if (!isAdmin) {
    return (
      <AppLayout>
        <div role="alert" data-testid="readiness-denied" className="space-y-2">
          <h1 className="text-3xl font-display font-bold">Readiness</h1>
          <p className="text-sm text-muted-foreground">Access denied. Production readiness is visible to administrators only.</p>
        </div>
      </AppLayout>
    );
  }

  // Never present cached data as current when the latest refresh failed.
  const data = q.isError ? undefined : q.data;
  const stale = q.isError && q.data;

  return (
    <AppLayout>
      <div className="space-y-6">
        <header>
          <h1 className="text-3xl font-display font-bold">Readiness</h1>
          <p className="text-sm text-muted-foreground max-w-2xl mt-1">
            Tracked production checks and the evidence behind each. This is not a production-ready certificate.
          </p>
        </header>

        {q.isLoading && <div role="status" data-testid="readiness-loading" className="text-sm text-muted-foreground">Loading readiness observations...</div>}

        {q.isError && (
          <div role="alert" data-testid="readiness-error" className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm">
            <p className="font-semibold">Readiness could not be refreshed.</p>
            <p className="mt-1">{(q.error as Error)?.message || "Request failed"}</p>
            {stale && <p className="mt-1 text-muted-foreground">Previously loaded results are hidden because they may no longer be current.</p>}
            <Button size="sm" variant="outline" className="mt-3" data-testid="button-readiness-retry" onClick={() => q.refetch()}>Retry</Button>
          </div>
        )}

        {data && (
          <>
            <Card className="p-5 bg-card border-border space-y-2" data-testid="readiness-summary">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="font-mono" data-testid="readiness-scope">{SCOPE_LABEL[data.scope]}</Badge>
                <Badge variant="outline" className="font-mono" data-testid="readiness-summary-state">{SUMMARY_LABEL[data.summaryState]}</Badge>
              </div>
              <p className="text-xs text-muted-foreground font-mono">Observed {fmt(data.observedAt)}</p>
              {data.scope !== "published" && (
                <p className="text-sm" data-testid="readiness-scope-note">
                  These observations describe the {data.scope} scope only and do not show the state of the live published app.
                </p>
              )}
              {data.summaryState === "observations_current" && (
                <p className="text-sm text-muted-foreground">Only the tracked checks below are current. Untracked areas are not covered.</p>
              )}
            </Card>

            <Card className="p-5 bg-card border-border">
              <h2 className="font-display font-bold mb-3">Checks</h2>
              {data.checks.length === 0 ? (
                <p data-testid="readiness-checks-empty" className="text-sm text-muted-foreground italic">No checks are reported for this scope.</p>
              ) : (
                <ul className="space-y-3">
                  {data.checks.map((c) => (
                    <li key={c.id} data-testid={`check-${c.id}`} className="rounded-md border border-border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{c.title}</span>
                        <Badge variant="outline" className="font-mono" data-testid={`check-status-${c.id}`}>{CHECK_LABEL[c.status]}</Badge>
                      </div>
                      <p className="text-sm mt-1">{c.detail}</p>
                      {c.status !== "passed" && c.status !== "not_applicable" && (
                        <p className="text-sm mt-1"><span className="text-muted-foreground">Next step: </span>{c.nextStep}</p>
                      )}
                      <p className="text-[11px] font-mono text-muted-foreground mt-1">Evidence: {c.evidenceSource} - checked {fmt(c.checkedAt)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5 bg-card border-border space-y-3">
              <h2 className="font-display font-bold">Mailbox access</h2>
              <p className="text-sm" data-testid="mailbox-status">
                {MAILBOX_LABEL[data.mailbox.authenticationStatus]}
                {data.mailbox.configured ? "" : " (mailbox not configured)"}
              </p>
              <p className="text-xs text-muted-foreground font-mono">Last checked {fmt(data.mailbox.lastCheckedAt)}</p>
              <p className="text-xs text-muted-foreground">
                The check authenticates over SMTP and confirms read-only IMAP access. It sends no email, downloads no messages, and never asks for secrets. It does not verify delivery.
              </p>
              <Button
                data-testid="button-mailbox-check"
                disabled={check.isPending || !data.mailbox.configured}
                onClick={() => { if (!check.isPending) check.mutate(); }}
              >
                {check.isPending ? "Checking..." : "Run mailbox check"}
              </Button>
              {check.isError && (
                <p role="alert" data-testid="mailbox-check-error" className="text-sm text-destructive">
                  {(check.error as Error)?.message || "Mailbox check failed"}
                </p>
              )}
            </Card>

            <Card className="p-5 bg-card border-border" data-testid="readiness-cleanup">
              <h2 className="font-display font-bold mb-3">Cleanup</h2>
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                {([
                  ["Approved scouts", data.cleanup.approvedScouts], ["Archived scouts", data.cleanup.archivedScouts],
                  ["Missing scouts", data.cleanup.missingScouts], ["Remaining scouts", data.cleanup.remainingScouts],
                  ["Approved jobs", data.cleanup.approvedJobs], ["Closed jobs", data.cleanup.closedJobs],
                  ["Missing jobs", data.cleanup.missingJobs], ["Remaining jobs", data.cleanup.remainingJobs],
                  ["Active operator scouts", data.cleanup.activeOperatorScouts],
                ] as const).map(([l, v]) => (
                  <div key={l}><dt className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{l}</dt><dd className="text-xl font-bold">{v}</dd></div>
                ))}
              </dl>
            </Card>

            <Card className="p-5 bg-card border-border" data-testid="readiness-limitations">
              <h2 className="font-display font-bold mb-2">Limitations</h2>
              {data.limitations.length === 0 ? (
                <p className="text-sm text-muted-foreground italic">The backend reported no limitations.</p>
              ) : (
                <ul className="list-disc pl-5 space-y-1 text-sm">{data.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
              )}
            </Card>
          </>
        )}
      </div>
    </AppLayout>
  );
}
