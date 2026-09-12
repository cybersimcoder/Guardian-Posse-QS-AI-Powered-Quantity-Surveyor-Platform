import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  BriefcaseBusiness,
  CalendarDays,
  FileArchive,
  FileCheck2,
  FileStack,
  Gauge,
  Network,
  PackageCheck,
  Radar,
  ScrollText,
  ShieldCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type WorkflowItem = { name: string; path: string; icon: LucideIcon };
type WorkflowGroup = { label: string; description: string; items: WorkflowItem[] };

export const WORKFLOW_GROUPS: WorkflowGroup[] = [
  {
    label: "Portfolio",
    description: "Project delivery and controlled records",
    items: [
      { name: "Program", path: "/program", icon: BriefcaseBusiness },
      { name: "Data Hub", path: "/project-data-hub", icon: Network },
      { name: "Calendar", path: "/calendar", icon: CalendarDays },
      { name: "Schedule Snapshot", path: "/schedule-snapshot", icon: CalendarDays },
      { name: "Site Intelligence", path: "/site-intelligence", icon: Radar },
      { name: "Knowledge Graph", path: "/knowledge-graph", icon: Network },
      { name: "Reports", path: "/reports", icon: ScrollText },
      { name: "Documents", path: "/documents", icon: FileArchive },
    ],
  },
  {
    label: "Controlled Documents",
    description: "Licensed nuclear planning and regulatory submissions",
    items: [
      { name: "PSDAR Builder", path: "/psdar-builder", icon: FileStack },
      { name: "LTP Builder", path: "/ltp-builder", icon: FileStack },
      { name: "LTP Checklist", path: "/lt-checklist", icon: FileCheck2 },
      { name: "Funding Plan", path: "/funding-plan", icon: BriefcaseBusiness },
      { name: "Certifications", path: "/certifications-5082", icon: FileCheck2 },
      { name: "Termination Report", path: "/license-termination-report", icon: ScrollText },
      { name: "Amendment Request", path: "/license-amendment-request", icon: ScrollText },
      { name: "PSDAR Update", path: "/psdar-annual-update", icon: FileCheck2 },
      { name: "NRC Review", path: "/nrc-compliance-review", icon: ShieldCheck },
    ],
  },
  {
    label: "Evidence",
    description: "Human-reviewed compliance evidence",
    items: [
      { name: "Evidence Center", path: "/evidence-collection-center", icon: FileCheck2 },
      { name: "CMMC Evidence", path: "/cmmc-evidence", icon: ShieldCheck },
      { name: "Evidence Packages", path: "/evidence-packages", icon: PackageCheck },
      { name: "CMMC Monitor", path: "/cmmc-monitor", icon: Radar },
      { name: "AI Risk Register", path: "/ai-risk-register", icon: ShieldCheck },
      { name: "SIEM Bridge", path: "/siem-bridge", icon: Network },
      { name: "CyberDoc Upload", path: "/cyber-doc-upload", icon: FileStack },
      { name: "Evidence Relay", path: "/evidence-relay", icon: Network },
    ],
  },
  {
    label: "Assurance",
    description: "Continuous posture and governance reporting",
    items: [
      { name: "Governance Operations", path: "/governance-operations", icon: ShieldCheck },
      { name: "Compliance Monitor", path: "/cpm-dashboard", icon: Gauge },
      { name: "Security Reporting", path: "/scr-dashboard", icon: FileStack },
      { name: "GRC Hub", path: "/grcm-dashboard", icon: ShieldCheck },
      { name: "Project Controls Hub", path: "/project-controls-hub", icon: BriefcaseBusiness },
    ],
  },
] ;

export const WORKFLOW_PATHS = new Set<string>(WORKFLOW_GROUPS.flatMap(group => group.items.map(item => item.path)));

export function isWorkspaceWorkflow(location: string): boolean {
  return WORKFLOW_PATHS.has(location.replace(/\/$/, "") || "/");
}

export function WorkflowShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const currentGroup = WORKFLOW_GROUPS.find(group => group.items.some(item => item.path === location)) ?? WORKFLOW_GROUPS[0];
  const currentItem = currentGroup.items.find(item => item.path === location);

  return (
    <div className="mx-auto w-full max-w-[1800px] pb-12">
      <header className="mb-5 overflow-hidden rounded-xl border border-border/80 bg-card/75 shadow-sm backdrop-blur">
        <div className="flex flex-col gap-3 border-b border-border/70 px-4 py-4 sm:flex-row sm:items-end sm:justify-between md:px-5">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-primary">Guardian QS workflow</p>
            <h1 className="mt-1 font-display text-xl font-semibold text-foreground sm:text-2xl">
              {currentItem?.name ?? currentGroup.label}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">{currentGroup.description}</p>
          </div>
          <div className="inline-flex w-fit items-center gap-2 rounded-md border border-primary/25 bg-primary/8 px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-primary">
            <ShieldCheck className="h-3.5 w-3.5" />
            Evidence requires human review
          </div>
        </div>
        <nav aria-label="Portfolio and compliance workflows" className="overflow-x-auto px-3 py-2 custom-scrollbar md:px-4">
          <div className="flex min-w-max items-center gap-1">
            {WORKFLOW_GROUPS.map(group => (
              <div key={group.label} className="flex items-center gap-1 border-r border-border/70 pr-2 last:border-r-0">
                <span className="px-1 font-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground/60">
                  {group.label}
                </span>
                {group.items.map(item => {
                  const active = location === item.path;
                  return (
                    <Link
                      key={item.path}
                      href={item.path}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-2 text-[11px] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                        active
                          ? "border-primary/35 bg-primary/12 text-primary"
                          : "border-transparent text-muted-foreground hover:border-border hover:bg-background/40 hover:text-foreground"
                      )}
                    >
                      <item.icon className="h-3.5 w-3.5" />
                      {item.name}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </nav>
      </header>
      <div className="workflow-content min-w-0">{children}</div>
    </div>
  );
}