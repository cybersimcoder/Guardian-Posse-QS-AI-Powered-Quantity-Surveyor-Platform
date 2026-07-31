import { Link } from "wouter";
import { useGetCnDashboard, useGetCnUsage } from "@workspace/api-client-react";
import {
  FolderOpen,
  FilePlus2,
  CheckCircle2,
  Clock,
  Zap,
  ArrowRight,
  AlertTriangle,
  FileText,
  FileCheck2,
  FileSearch2,
  Scale,
} from "lucide-react";
import { cn } from "@/lib/utils";

const TYPE_ICONS: Record<string, React.ElementType> = {
  clinical_note: FileText,
  prior_auth: Scale,
  appeal: FileSearch2,
  summary: FileCheck2,
};

const TYPE_LABELS: Record<string, string> = {
  clinical_note: "Clinical Note",
  prior_auth: "Prior Auth",
  appeal: "Appeal",
  summary: "Summary",
};

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-amber-100 text-amber-700",
  approved: "bg-emerald-100 text-emerald-700",
  exported: "bg-blue-100 text-blue-700",
};

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  color = "teal",
}: {
  icon: React.ElementType;
  label: string;
  value: number | string;
  sub?: string;
  color?: string;
}) {
  const colors: Record<string, string> = {
    teal: "bg-teal-50 text-teal-600",
    amber: "bg-amber-50 text-amber-600",
    emerald: "bg-emerald-50 text-emerald-600",
    blue: "bg-blue-50 text-blue-600",
  };
  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
          <p className="text-3xl font-bold text-foreground mt-1">{value}</p>
          {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
        </div>
        <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center", colors[color])}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}

export function Dashboard() {
  const { data: dash, isLoading } = useGetCnDashboard();
  const { data: usage } = useGetCnUsage();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const usagePct = usage?.usagePercent ?? 0;

  return (
    <div className="p-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
        <p className="text-sm text-muted-foreground mt-1">Your clinical documentation workspace</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard icon={FolderOpen} label="Total Cases" value={dash?.totalCases ?? 0} color="teal" />
        <StatCard icon={FileText} label="All Documents" value={dash?.totalOutputs ?? 0} color="blue" />
        <StatCard
          icon={Clock}
          label="Pending Approval"
          value={dash?.pendingApprovals ?? 0}
          sub="require your review"
          color="amber"
        />
        <StatCard
          icon={CheckCircle2}
          label="Approved This Month"
          value={dash?.approvedThisMonth ?? 0}
          color="emerald"
        />
      </div>

      {/* AI Usage meter */}
      <div className="bg-card border border-border rounded-xl p-5 mb-8">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">AI Request Usage</span>
            <span
              className={cn(
                "text-xs px-2 py-0.5 rounded-full font-medium",
                usage?.tier === "pro" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
              )}
            >
              {usage?.tier === "pro" ? "Pro" : "Free"}
            </span>
          </div>
          <span className="text-sm font-semibold text-foreground">
            {usage?.requestsUsed ?? 0} / {usage?.requestsCap ?? 20}
          </span>
        </div>
        <div className="w-full bg-muted rounded-full h-2">
          <div
            className={cn(
              "h-2 rounded-full transition-all",
              usagePct >= 90 ? "bg-red-500" : usagePct >= 70 ? "bg-amber-500" : "bg-primary",
            )}
            style={{ width: `${usagePct}%` }}
          />
        </div>
        <div className="flex justify-between mt-1.5">
          <span className="text-xs text-muted-foreground">{usagePct}% used</span>
          <span className="text-xs text-muted-foreground">Resets {usage?.resetDate ?? "—"}</span>
        </div>
        {usagePct >= 90 && (
          <div className="flex items-center gap-2 mt-3 text-xs text-amber-600 bg-amber-50 px-3 py-2 rounded-md">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Approaching monthly limit — upgrade to Pro for 200 requests/month
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Recent Cases */}
        <div className="bg-card border border-border rounded-xl">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">Recent Cases</h2>
            <Link href="/cases">
              <span className="text-xs text-primary hover:underline flex items-center gap-1 cursor-pointer">
                View all <ArrowRight className="w-3 h-3" />
              </span>
            </Link>
          </div>
          <div className="divide-y divide-border">
            {dash?.recentCases?.length === 0 && (
              <div className="px-5 py-6 text-center text-sm text-muted-foreground">
                No cases yet.{" "}
                <Link href="/cases">
                  <span className="text-primary hover:underline cursor-pointer">Create your first case →</span>
                </Link>
              </div>
            )}
            {dash?.recentCases?.map((c) => (
              <Link key={c.id} href={`/cases/${c.id}`}>
                <div className="px-5 py-3.5 hover:bg-muted/50 transition-colors cursor-pointer">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-foreground truncate">{c.name}</span>
                    {(c.pendingApprovals ?? 0) > 0 && (
                      <span className="ml-2 text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full shrink-0">
                        {c.pendingApprovals} pending
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {c.outputCount} document{c.outputCount !== 1 ? "s" : ""} ·{" "}
                    {new Date(c.updatedAt).toLocaleDateString()}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Recent Documents */}
        <div className="bg-card border border-border rounded-xl">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h2 className="text-sm font-semibold text-foreground">Recent Documents</h2>
          </div>
          <div className="divide-y divide-border">
            {dash?.recentOutputs?.length === 0 && (
              <div className="px-5 py-6 text-center text-sm text-muted-foreground">
                No documents yet.{" "}
                <Link href="/generate">
                  <span className="text-primary hover:underline cursor-pointer">Generate your first document →</span>
                </Link>
              </div>
            )}
            {dash?.recentOutputs?.map((o) => {
              const Icon = TYPE_ICONS[o.type] ?? FileText;
              return (
                <Link key={o.id} href={`/cases/${o.caseId}`}>
                  <div className="px-5 py-3.5 hover:bg-muted/50 transition-colors cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 rounded-md bg-primary/8 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-foreground">
                            {TYPE_LABELS[o.type] ?? o.type}
                          </span>
                          <span
                            className={cn(
                              "text-xs px-2 py-0.5 rounded-full font-medium",
                              STATUS_COLORS[o.status] ?? "bg-muted text-muted-foreground",
                            )}
                          >
                            {o.status}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {new Date(o.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div className="mt-6 flex gap-3">
        <Link href="/generate">
          <div className="flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors cursor-pointer">
            <FilePlus2 className="w-4 h-4" />
            New Document
          </div>
        </Link>
        <Link href="/cases">
          <div className="flex items-center gap-2 px-4 py-2.5 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium hover:bg-secondary/80 transition-colors cursor-pointer">
            <FolderOpen className="w-4 h-4" />
            All Cases
          </div>
        </Link>
      </div>
    </div>
  );
}
