import { useState } from "react";
import { useRoute, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Calculator, FolderOpen, Workflow as WorkflowIcon, Gauge } from "lucide-react";
import { getRoleBySlug } from "@/lib/roleLandings";
import { apiHeaders, getApiBase } from "@/lib/api";

interface ProjectSummary {
  id: number;
  name: string;
}

/**
 * Per-role landing page.
 *
 * Layout: hero with role color → 4 sections:
 *   1) Daily Calculators — direct /calc/<path> links.
 *   2) Project Pages — pages live under /projects/:id/<page>. We fetch the
 *      user's projects and offer a picker. If the user has no projects, we
 *      show an honest empty state (no faked deep-link).
 *   3) Recommended Workflow Kit — link to the project (picker again) where
 *      the kit can be attached via WorkflowKitsCard. Omitted entirely if the
 *      role has no clear kit fit.
 *   4) Key Metrics — narrative bullets (no fake numbers).
 */
export default function RoleLanding() {
  const [, params] = useRoute("/roles/:slug");
  const [, navigate] = useLocation();
  const role = params?.slug ? getRoleBySlug(params.slug) : undefined;

  const { data: projects, isLoading: projectsLoading } = useQuery<ProjectSummary[]>({
    queryKey: ["projects-list-for-role"],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/projects`, { headers: apiHeaders() });
      if (!r.ok) return [];
      const rows = await r.json();
      return Array.isArray(rows) ? rows.map((p: any) => ({ id: p.id, name: p.name })) : [];
    },
    enabled: !!role,
  });

  const [selectedProjectId, setSelectedProjectId] = useState<string>("");

  if (!role) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        <div className="text-center space-y-3">
          <p className="text-sm text-muted-foreground">Role not found.</p>
          <button
            type="button"
            onClick={() => navigate("/roles")}
            className="text-xs font-mono uppercase tracking-wider px-3 py-1.5 rounded border border-border hover:border-[#00c8a0] hover:text-[#00c8a0]"
          >
            ← All roles
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        {/* ── Back ──────────────────────────────────────────────────────── */}
        <button
          type="button"
          onClick={() => navigate("/roles")}
          className="text-xs font-mono uppercase tracking-wider text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          data-testid="link-back-roles"
        >
          <ChevronLeft className="w-3 h-3" /> All roles
        </button>

        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <header
          className="rounded-lg border bg-card p-6 space-y-2"
          style={{ borderLeftWidth: "4px", borderLeftColor: role.color }}
        >
          <p
            className="text-[10px] font-mono uppercase tracking-wider"
            style={{ color: role.color }}
          >
            Role · {role.shortName} · Actor node in the domain ontology
          </p>
          <h1 className="text-3xl font-cormorant font-semibold">{role.name}</h1>
          <p className="text-sm font-medium text-foreground/80">{role.tagline}</p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            {role.description}
          </p>
        </header>

        {/* ── Daily Calculators ─────────────────────────────────────────── */}
        <section className="rounded-lg border border-border bg-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <Calculator className="w-4 h-4" style={{ color: role.color }} aria-hidden />
            <p className="text-sm font-bold">Daily Calculators</p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {role.dailyCalcs.map((c) => (
              <li key={c.path}>
                <button
                  type="button"
                  onClick={() => navigate(`/calc${c.path}`)}
                  className="w-full text-left p-2.5 rounded border border-border hover:border-[#00c8a0] hover:bg-[#00c8a0]/5 transition-colors flex items-center justify-between gap-2"
                  data-testid={`role-calc-${c.path.slice(1)}`}
                >
                  <span className="text-sm">{c.label}</span>
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Project Pages ─────────────────────────────────────────────── */}
        <section className="rounded-lg border border-border bg-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <FolderOpen className="w-4 h-4" style={{ color: role.color }} aria-hidden />
            <p className="text-sm font-bold">Project Pages</p>
          </div>

          {projectsLoading ? (
            <p className="text-xs text-muted-foreground italic">Loading projects…</p>
          ) : (!projects || projects.length === 0) ? (
            <p className="text-xs text-muted-foreground italic">
              No projects available — create or join a project to use these pages.
            </p>
          ) : (
            <>
              <label htmlFor="role-project-picker" className="text-xs text-muted-foreground block mb-1.5">
                Open these pages for project:
              </label>
              <select
                id="role-project-picker"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full mb-3 px-2 py-1.5 rounded border border-border bg-background text-sm focus:border-[#00c8a0] focus:outline-none"
                data-testid="select-role-project"
              >
                <option value="">— Select a project —</option>
                {projects.map((p) => (
                  <option key={p.id} value={String(p.id)}>{p.name}</option>
                ))}
              </select>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {role.projectPages.map((p) => (
                  <li key={p.path}>
                    <button
                      type="button"
                      disabled={!selectedProjectId}
                      onClick={() => navigate(`/projects/${selectedProjectId}${p.path}`)}
                      className="w-full text-left p-2 rounded border border-border text-sm flex items-center justify-between gap-2 hover:border-[#00c8a0] hover:bg-[#00c8a0]/5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-border disabled:hover:bg-transparent"
                      data-testid={`role-page-${p.path.slice(1)}`}
                    >
                      <span>{p.label}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* ── Recommended Workflow Kit ─────────────────────────────────── */}
        {role.recommendedKit && (
          <section className="rounded-lg border border-border bg-card p-5">
            <div className="flex items-center gap-2 mb-3">
              <WorkflowIcon className="w-4 h-4" style={{ color: role.color }} aria-hidden />
              <p className="text-sm font-bold">Recommended Workflow Kit</p>
            </div>
            <p className="text-sm">
              <span className="font-mono">{role.recommendedKit.slug}</span> —{" "}
              {role.recommendedKit.name}
            </p>
            <p className="text-xs text-muted-foreground mt-1.5">
              Attach this kit from a project's dashboard (Workflow Kits card) to give
              the team an ordered checklist of calcs.
            </p>
          </section>
        )}

        {/* ── Key Metrics ───────────────────────────────────────────────── */}
        <section className="rounded-lg border border-border bg-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <Gauge className="w-4 h-4" style={{ color: role.color }} aria-hidden />
            <p className="text-sm font-bold">What You Track</p>
          </div>
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            {role.keyMetrics.map((m) => (
              <li key={m} className="flex items-start gap-2">
                <span className="text-[#00c8a0] mt-0.5">·</span>
                <span>{m}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
