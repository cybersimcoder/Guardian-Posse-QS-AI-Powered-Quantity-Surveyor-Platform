import React from "react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  LayoutDashboard, Activity, ShieldCheck, Database,
  FileText, Wrench, Lock, CheckCircle2, FileSearch, Folder, FileSignature,
  Menu, ChevronDown
} from "lucide-react";

export const PROJECT_WORKFLOW_GROUPS = [
  {
    label: "Overview",
    items: [
      { name: "Dashboard", suffix: "", icon: LayoutDashboard },
      { name: "Project Photos", suffix: "/photos", icon: Folder },
      { name: "Ask Intelligence", suffix: "/ask", icon: Activity },
    ]
  },
  {
    label: "Delivery Controls",
    items: [
      { name: "Controls Hub", suffix: "/controls", icon: Activity },
      { name: "Timeline", suffix: "/timeline", icon: Activity },
      { name: "Measurements", suffix: "/measurements", icon: Database },
      { name: "Progress Claims", suffix: "/claims", icon: FileText },
      { name: "Baselines", suffix: "/baselines", icon: FileSignature },
      { name: "Baseline Compare", suffix: "/baseline-compare", icon: FileSearch },
      { name: "Monte Carlo", suffix: "/monte-carlo", icon: Activity },
      { name: "Variations", suffix: "/variations", icon: Wrench },
      { name: "Risk Register", suffix: "/risk", icon: ShieldCheck },
      { name: "Predictive Signals", suffix: "/predictive-signals", icon: Activity },
      { name: "Issue Log", suffix: "/issue-log", icon: FileText },
      { name: "Submittal Register", suffix: "/submittals", icon: Folder },
      { name: "RFI Log", suffix: "/rfi-log", icon: FileText },
      { name: "Risk Report", suffix: "/risk-report", icon: FileText },
      { name: "Project Report", suffix: "/report", icon: FileText },
      { name: "Supply Chain", suffix: "/supply-chain", icon: FileText },
      { name: "Intel Notes", suffix: "/intel-notes", icon: FileText },
    ]
  },
  {
    label: "Asset & Maintenance",
    items: [
      { name: "Asset Register", suffix: "/asset-register", icon: Database },
      { name: "Tag Register", suffix: "/tag-register", icon: Database },
      { name: "Loop Datasheets", suffix: "/loop-datasheets", icon: FileText },
      { name: "Loop Performance", suffix: "/loop-performance", icon: Activity },
      { name: "Work Orders", suffix: "/work-orders", icon: Wrench },
      { name: "PM Schedules", suffix: "/pm-schedules", icon: Folder },
      { name: "Parts Inventory", suffix: "/parts-inventory", icon: Database },
      { name: "OEE Dashboard", suffix: "/oee-dashboard", icon: Activity },
    ]
  },
  {
    label: "Radiological Compliance",
    items: [
      { name: "RWP", suffix: "/rwp", icon: ShieldCheck },
      { name: "ALARA", suffix: "/alara", icon: ShieldCheck },
      { name: "Air Monitoring", suffix: "/air-monitoring", icon: Activity },
      { name: "MARSSIM", suffix: "/marssim", icon: ShieldCheck },
      { name: "MARSAME", suffix: "/marsame", icon: ShieldCheck },
      { name: "Survey Plan", suffix: "/survey-plan", icon: FileText },
      { name: "Survey Units", suffix: "/survey-units", icon: Folder },
      { name: "FSSR", suffix: "/fssr", icon: FileText },
      { name: "Characterization", suffix: "/char-survey", icon: Activity },
      { name: "Waste Characterization", suffix: "/waste-char", icon: Database },
      { name: "LLRW Manifest", suffix: "/llrw-manifest", icon: FileText },
      { name: "Remediation", suffix: "/remediation-verify", icon: CheckCircle2 },
      { name: "Restricted Release", suffix: "/restricted-release", icon: ShieldCheck },
      { name: "Contingency Plan", suffix: "/contingency-plan", icon: FileText },
      { name: "Annual Report", suffix: "/rp-annual-report", icon: FileText },
    ]
  },
  {
    label: "Controlled Documents",
    items: [
      { name: "HSA", suffix: "/hsa", icon: FileText },
      { name: "DWP", suffix: "/dwp", icon: FileText },
      { name: "Monthly Report", suffix: "/monthly-report", icon: FileText },
    ]
  },
  {
    label: "Assurance",
    items: [
      { name: "Compliance Trail", suffix: "/compliance-trail", icon: ShieldCheck },
      { name: "CM Vault", suffix: "/cm-vault", icon: Lock },
      { name: "Cybersecurity", suffix: "/cybersecurity", icon: Lock },
      { name: "PCM CMII", suffix: "/pcm-cmii", icon: ShieldCheck },
      { name: "PCM Spine", suffix: "/pcm-spine", icon: ShieldCheck },
      { name: "Project Enclave", suffix: "/enclave", icon: Lock },
    ]
  }
] as const;

export const PROJECT_WORKFLOW_ROUTE_TEMPLATES = PROJECT_WORKFLOW_GROUPS.flatMap(group =>
  group.items.map(item => `/projects/:id${item.suffix}`)
);

export function ProjectShell({ projectId, children }: { projectId: string, children: React.ReactNode }) {
  const [location] = useLocation();

  const { data: project } = useQuery({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/projects/${projectId}`, { headers: apiHeaders() });
      if (!res.ok) throw new Error("Failed to load project");
      return res.json();
    },
    enabled: !!projectId,
  });

  const navGroups = PROJECT_WORKFLOW_GROUPS.map(group => ({
    ...group,
    items: group.items.map(item => ({
      ...item,
      path: `/projects/${projectId}${item.suffix}`,
    })),
  }));

  const currentItem = navGroups.flatMap(group => group.items).find(item =>
    location === item.path || location === `${item.path}/`
  );

  const workflowNav = (compact = false) => (
    <nav aria-label="Project workflows" className={compact ? "grid gap-2" : "flex flex-col gap-2"}>
      {navGroups.map((group, i) => {
        const groupActive = group.items.some(item => location === item.path || location === `${item.path}/`);
        return (
          <details key={group.label} open={groupActive || i === 0} className="group/nav rounded-lg">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-md px-2 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {group.label}
              <ChevronDown className="h-3 w-3 transition-transform group-open/nav:rotate-180" />
            </summary>
            <div className="mt-1 flex flex-col gap-1 pb-2">
              {group.items.map(item => {
                const active = location === item.path || location === `${item.path}/`;
                return (
                  <Link
                    key={item.path}
                    href={item.path}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      active
                        ? "border-primary/30 bg-primary/12 text-primary shadow-[inset_3px_0_0_hsl(var(--primary))]"
                        : "border-transparent text-foreground/65 hover:border-border hover:bg-card hover:text-foreground"
                    )}
                  >
                    <item.icon className={cn("h-3.5 w-3.5 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </div>
          </details>
        );
      })}
    </nav>
  );

  return (
    <div className="mx-auto flex h-full w-full max-w-[1800px] flex-col items-start gap-5 pb-12 lg:flex-row lg:gap-8">
      <section className="w-full rounded-xl border border-border/80 bg-card/75 p-4 shadow-sm backdrop-blur lg:hidden">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-primary">Project workspace</p>
            <h1 className="truncate font-display text-lg font-semibold text-foreground">{project?.name || "Loading project…"}</h1>
            <p className="mt-0.5 text-xs text-muted-foreground">{currentItem?.name ?? "Project overview"}</p>
          </div>
          <Menu className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        </div>
        <details className="mt-3 border-t border-border/70 pt-3">
          <summary className="cursor-pointer text-xs font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            Browse project workflows
          </summary>
          <div className="mt-3 max-h-[55vh] overflow-y-auto pr-1 custom-scrollbar">{workflowNav(true)}</div>
        </details>
      </section>

      <aside className="sticky top-4 hidden max-h-[calc(100vh-2rem)] w-[264px] flex-shrink-0 overflow-y-auto rounded-xl border border-border/70 bg-card/65 p-3 pb-6 shadow-sm backdrop-blur custom-scrollbar lg:block">
        <div className="mb-4 border-b border-border/70 px-2 pb-4">
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-primary">Project workspace</p>
          <h1 className="mt-1 truncate font-display text-lg font-semibold text-foreground">{project?.name || "Loading project…"}</h1>
          <p className="mt-1 text-[11px] text-muted-foreground">{currentItem?.name ?? "Project overview"}</p>
        </div>
        {workflowNav()}
      </aside>
      <div className="workflow-content flex w-full min-w-0 flex-1 flex-col gap-6">
        {children}
      </div>
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: hsl(var(--border));
          border-radius: 4px;
        }
        .custom-scrollbar:hover::-webkit-scrollbar-thumb {
          background: hsl(var(--muted-foreground)/0.5);
        }
      `}} />
    </div>
  )
}
