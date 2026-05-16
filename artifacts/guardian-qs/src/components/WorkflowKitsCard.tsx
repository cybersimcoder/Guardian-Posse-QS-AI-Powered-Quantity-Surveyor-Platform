import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Workflow, Plus, X, ChevronRight, Loader2 } from "lucide-react";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

// ── Types mirroring /api/calc-workflows responses ───────────────────────────
interface WorkflowStep {
  id: number;
  workflowId: number;
  calcPath: string;
  label: string | null;
  sortOrder: number;
}
interface AttachedKit {
  attachmentId: number;
  workflowId: number;
  slug: string;
  name: string;
  description: string;
  discipline: string;
  steps: WorkflowStep[];
}
interface LibraryKit {
  id: number;
  slug: string;
  name: string;
  description: string;
  discipline: string;
  stepCount: number;
  isSeed: boolean;
}

/**
 * Workflow Kits card — shown on the project dashboard underneath Pinned
 * Calculators. Attached kits render as a stack of cards, each with a clickable
 * horizontal chip row that launches the calculator under /calc/<path>.
 * v1: curated kits only (no per-step progress yet — coming in v2).
 */
export function WorkflowKitsCard({ projectId }: { projectId: string }) {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [picking, setPicking] = useState(false);

  const attachedQuery = useQuery<AttachedKit[]>({
    queryKey: ["project-workflows", Number(projectId)],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/projects/${projectId}/workflows`, {
        headers: apiHeaders(),
      });
      if (!r.ok) throw new Error("failed to load workflows");
      return r.json();
    },
  });

  // Library is only fetched when the user opens the picker — keeps the
  // dashboard initial-load lean since most projects won't use this card daily.
  const libraryQuery = useQuery<LibraryKit[]>({
    queryKey: ["calc-workflow-library"],
    enabled: picking,
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/calc-workflows`, { headers: apiHeaders() });
      if (!r.ok) throw new Error("failed to load library");
      return r.json();
    },
  });

  const attachMut = useMutation({
    mutationFn: async (workflowId: number) => {
      const r = await fetch(`${getApiBase()}/api/projects/${projectId}/workflows`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ workflowId }),
      });
      if (!r.ok) throw new Error("attach failed");
      return r.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project-workflows", Number(projectId)] });
      setPicking(false);
      toast({ title: "Workflow kit attached" });
    },
    onError: () => toast({ title: "Failed to attach kit", variant: "destructive" }),
  });

  const detachMut = useMutation({
    mutationFn: async (workflowId: number) => {
      const r = await fetch(
        `${getApiBase()}/api/projects/${projectId}/workflows/${workflowId}`,
        { method: "DELETE", headers: apiHeaders() },
      );
      if (!r.ok) throw new Error("detach failed");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["project-workflows", Number(projectId)] });
      toast({ title: "Workflow kit detached" });
    },
  });

  const attached = attachedQuery.data ?? [];
  const attachedIds = new Set(attached.map((k) => k.workflowId));
  const available = (libraryQuery.data ?? []).filter((k) => !attachedIds.has(k.id));

  return (
    <div className="rounded-lg border border-border bg-card p-5">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Workflow className="w-4 h-4 text-[#00c8a0]" aria-hidden />
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold text-foreground">Workflow Kits</p>
              {attached.length > 0 && (
                <span className="text-xs text-muted-foreground font-mono">
                  ({attached.length})
                </span>
              )}
            </div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/70">
              Procedure node · domain ontology
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setPicking((p) => !p)}
          className="text-xs font-mono uppercase tracking-wider px-2.5 py-1 rounded border border-border hover:border-[#00c8a0] hover:text-[#00c8a0] transition-colors flex items-center gap-1"
          data-testid="button-toggle-kit-picker"
        >
          <Plus className="w-3 h-3" />
          {picking ? "Close" : "Add kit"}
        </button>
      </div>

      {/* ── Picker (collapsible) ───────────────────────────────────────── */}
      {picking && (
        <div className="mb-4 rounded border border-dashed border-border bg-background/40 p-3">
          {libraryQuery.isLoading && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-3 h-3 animate-spin" /> Loading library…
            </div>
          )}
          {libraryQuery.data && available.length === 0 && (
            <p className="text-xs text-muted-foreground italic">
              All available kits are already attached to this project.
            </p>
          )}
          <ul className="space-y-1.5">
            {available.map((kit) => (
              <li key={kit.id}>
                <button
                  type="button"
                  onClick={() => attachMut.mutate(kit.id)}
                  disabled={attachMut.isPending}
                  className="w-full text-left flex items-center justify-between gap-3 px-2 py-1.5 rounded hover:bg-muted/40 transition-colors"
                  data-testid={`button-attach-kit-${kit.slug}`}
                >
                  <span className="min-w-0">
                    <span className="text-sm text-foreground block truncate">{kit.name}</span>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                      {kit.discipline} · {kit.stepCount} steps
                    </span>
                  </span>
                  <Plus className="w-3.5 h-3.5 text-[#00c8a0] shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Attached kits list ─────────────────────────────────────────── */}
      {attachedQuery.isLoading && (
        <div className="text-xs text-muted-foreground flex items-center gap-2">
          <Loader2 className="w-3 h-3 animate-spin" /> Loading workflows…
        </div>
      )}
      {!attachedQuery.isLoading && attached.length === 0 && !picking && (
        <p className="text-xs text-muted-foreground italic">
          No workflow kits attached yet. Use <span className="font-mono">Add kit</span> to bundle a
          curated set of calculators for this project.
        </p>
      )}
      <div className="space-y-3">
        {attached.map((kit) => (
          <article
            key={kit.attachmentId}
            className="rounded border border-border bg-background/40 p-3"
            data-testid={`kit-${kit.slug}`}
          >
            <header className="flex items-start justify-between gap-3 mb-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm font-semibold text-foreground">{kit.name}</h4>
                  <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#00c8a0]/10 text-[#00c8a0] border border-[#00c8a0]/30">
                    {kit.discipline}
                  </span>
                </div>
                {kit.description && (
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    {kit.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => detachMut.mutate(kit.workflowId)}
                disabled={detachMut.isPending}
                className="text-muted-foreground hover:text-destructive transition-colors shrink-0"
                title="Detach kit"
                aria-label={`Detach ${kit.name}`}
                data-testid={`button-detach-kit-${kit.slug}`}
              >
                <X className="w-4 h-4" />
              </button>
            </header>
            <ol className="flex flex-wrap items-center gap-1.5">
              {kit.steps.map((step, idx) => (
                <li key={step.id} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => navigate(`/calc${step.calcPath}`)}
                    className="text-xs font-mono px-2 py-1 rounded border border-border hover:border-[#00c8a0] hover:text-[#00c8a0] transition-colors flex items-center gap-1.5"
                    data-testid={`step-${kit.slug}-${idx}`}
                  >
                    <span className="text-[10px] text-muted-foreground">{idx + 1}.</span>
                    {step.label ?? step.calcPath.replace(/^\//, "")}
                  </button>
                  {idx < kit.steps.length - 1 && (
                    <ChevronRight className="w-3 h-3 text-muted-foreground/50" />
                  )}
                </li>
              ))}
            </ol>
          </article>
        ))}
      </div>
    </div>
  );
}
