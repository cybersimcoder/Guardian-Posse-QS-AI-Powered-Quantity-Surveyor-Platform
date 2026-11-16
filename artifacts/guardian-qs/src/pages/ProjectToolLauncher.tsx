/**
 * ProjectToolLauncher — standalone entry point for project-scoped HP tools.
 *
 * Fetches the user's projects and:
 *   1 project  → auto-redirects to /projects/{id}/{tool}
 *   2+ projects → shows a fast project-picker
 *   0 projects  → prompts to create a project first
 */

import { useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import { PROJECT_NUCLEAR_TOOLS } from "@/lib/project-nuclear-tools";
import { Radiation, ClipboardList, Activity, FileCheck2, BarChart3, FolderOpen, PlusCircle, ChevronRight, Loader2 } from "lucide-react";

const API_BASE = getApiBase();

const TOOL_META: Record<string, { title: string; icon: React.ElementType; desc: string; reg: string; color: string }> = {
  rwp: {
    title: "Radiation Work Permit",
    icon: ClipboardList,
    desc: "Issue and manage RWPs with radiological hazards, PPE, dose-rate limits, and stay-time controls.",
    reg: "10 CFR 835.901 · DOE-HDBK-1130",
    color: "#f59e0b",
  },
  alara: {
    title: "ALARA Dose Tracking",
    icon: Activity,
    desc: "Log dose events, track worker quarterly/annual dose, and project 5-year TEDE against action levels.",
    reg: "10 CFR 20.1101 · 10 CFR 835.101",
    color: "#38bdf8",
  },
  marssim: {
    title: "MARSSIM Survey",
    icon: Radiation,
    desc: "Radiation survey management — scan logging, hot-zone classification, compliance status by survey class.",
    reg: "NUREG-1575 Rev 1 · EPA 402-R-97-016",
    color: "#f97316",
  },
  fssr: {
    title: "Final Status Survey Report",
    icon: FileCheck2,
    desc: "Generate MARSSIM-oriented FSSR with executive summary, release criteria, methodology, and statistical tests.",
    reg: "NUREG-1575 · 10 CFR 20.1402",
    color: "#34d399",
  },
};

interface Project {
  id: number;
  name: string;
  site?: string;
  status?: string;
  updatedAt?: string;
}

interface ProjectToolLauncherProps {
  tool: keyof typeof TOOL_META;
}

export default function ProjectToolLauncher({ tool }: ProjectToolLauncherProps) {
  const selected = PROJECT_NUCLEAR_TOOLS.find(item => item.suffix === `/${tool}`);
  if (!selected) {
    return <div role="alert">Unknown nuclear workflow. Choose a tool from the Nuclear menu.</div>;
  }
  return <ProjectToolLauncherContent tool={tool} />;
}

function ProjectToolLauncherContent({ tool }: ProjectToolLauncherProps) {
  const [, navigate] = useLocation();
  const selected = PROJECT_NUCLEAR_TOOLS.find(item => item.suffix === `/${tool}`)!;
  const meta = TOOL_META[tool] ?? {
    title: selected.name,
    icon: selected.icon,
    desc: `Open ${selected.name} for the project you select. Existing project records remain in their original project.`,
    reg: "Project-scoped nuclear workflow",
    color: "#f59e0b",
  };
  const ToolIcon = meta.icon;

  const { data: projects, isLoading, error } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/projects`, { headers: apiHeaders() });
      if (!res.ok) throw new Error("Failed to load projects");
      return res.json();
    },
  });

  // Auto-redirect when exactly one project
  useEffect(() => {
    if (projects && projects.length === 1) {
      navigate(`/projects/${projects[0].id}/${tool}`, { replace: true });
    }
  }, [projects, tool, navigate]);

  // ── Loading ─────────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background text-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading projects…</p>
      </div>
    );
  }

  if (error || !projects) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background text-foreground">
        <p className="text-sm text-destructive">Could not load projects. Please try again.</p>
        <button onClick={() => window.location.reload()} className="text-xs text-primary underline">Retry</button>
      </div>
    );
  }

  // Single project — redirect in progress (show brief transition)
  if (projects.length === 1) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background text-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Opening {meta.title}…</p>
      </div>
    );
  }

  // ── No projects ──────────────────────────────────────────────────────────────
  if (projects.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-background text-foreground px-6">
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: meta.color + "18", border: `1px solid ${meta.color}35` }}>
          <ToolIcon className="h-8 w-8" style={{ color: meta.color }} />
        </div>
        <div className="text-center">
          <h1 className="text-2xl font-display font-bold mb-2">{meta.title}</h1>
          <p className="text-muted-foreground max-w-sm">{meta.desc}</p>
          <p className="text-xs font-mono mt-2 text-muted-foreground/60">{meta.reg}</p>
        </div>
        <div className="flex flex-col items-center gap-3">
          <p className="text-sm text-muted-foreground">Create a project first to use this tool.</p>
          <a
            href="/dashboard"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-background font-semibold text-sm hover:opacity-90 transition-opacity"
          >
            <PlusCircle className="h-4 w-4" />
            Create a Project
          </a>
        </div>
      </div>
    );
  }

  // ── Multi-project picker ──────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <div className="sticky top-0 z-10 border-b border-border/50 bg-background/90 backdrop-blur-sm">
        <div className="max-w-2xl mx-auto px-5 py-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: meta.color + "18", border: `1px solid ${meta.color}35` }}>
            <ToolIcon className="h-4.5 w-4.5" style={{ color: meta.color }} />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight">{meta.title}</h1>
            <p className="text-[11px] font-mono text-muted-foreground/70">{meta.reg}</p>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-5 py-8">
        {/* Tool description */}
        <div className="mb-6 p-4 rounded-xl border border-border/40 bg-card/50">
          <p className="text-sm text-muted-foreground leading-relaxed">{meta.desc}</p>
        </div>

        {/* Project picker */}
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-4 flex items-center gap-2">
          <FolderOpen className="h-4 w-4 text-primary" />
          Select a project
        </h2>
        <div className="space-y-2">
          {projects
            .slice()
            .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
            .map((project) => (
              <a
                key={project.id}
                href={`/projects/${project.id}/${tool}`}
                className="flex items-center gap-4 p-4 rounded-xl border border-border/50 bg-card/50 hover:border-border hover:bg-card transition-all group"
              >
                <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-primary/10 border border-primary/20">
                  <BarChart3 className="h-4.5 w-4.5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate group-hover:text-white transition-colors">{project.name}</div>
                  {project.site && (
                    <div className="text-[11px] text-muted-foreground truncate">{project.site}</div>
                  )}
                  {project.status && (
                    <div className="text-[10px] font-mono text-primary/70 mt-0.5">{project.status}</div>
                  )}
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
              </a>
            ))}
        </div>

        {/* Quick create */}
        <div className="mt-6 pt-4 border-t border-border/30">
          <a
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
          >
            <PlusCircle className="h-4 w-4" />
            Start a new project
          </a>
        </div>
      </div>
    </div>
  );
}
