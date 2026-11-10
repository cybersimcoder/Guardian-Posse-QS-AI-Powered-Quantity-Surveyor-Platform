import { useEffect, useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import SiteMeta from "@/components/SiteMeta";
import { Link, useLocation } from "wouter";
import {
  Plus, HardHat, Camera, CheckCircle2, ArrowRight, Trash2,
  AlertTriangle, Brain, FolderOpen, Upload, Wifi, Shield,
  Zap, FileText, Star, Lock,
} from "lucide-react";
import { canSeeCommandMenu, verifiedLocalNavigationRole } from "@/lib/command-menu-access";
import { ProjectChainModel } from "@/components/ProjectChainModel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { NewProjectModal } from "@/components/NewProjectModal";
import { useAuth, isOfflineMode } from "@/lib/authContext";
import { getApiBase, apiHeaders } from "@/lib/api";
import { NucleusStatus } from "@/components/NucleusStatus";
import { NucleusCodecPanel } from "@/components/NucleusCodecPanel";
import KevAlertBanner from "@/components/KevAlertBanner";
import { consumeStartProjectIntent } from "@/lib/startProjectIntent";

const API_BASE = getApiBase();
const KNOWLEDGE_BANK_KEY = "kojie_knowledge_bank";

export default function Dashboard() {
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [showNewProject, setShowNewProject] = useState(false);
  // Deep link from the public home page: /dashboard?start=project (or the
  // intent stored before sign-in) opens the real create dialog once.
  useEffect(() => {
    if (consumeStartProjectIntent()) {
      setShowNewProject(true);
      if (window.location.search.includes("start=")) {
        const url = new URL(window.location.href);
        url.searchParams.delete("start");
        window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      }
    }
  }, []);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const auth = useAuth();
  const { userEmail } = auth;
  const localMode = isOfflineMode || auth.authSource === "platform";
  const localRole = verifiedLocalNavigationRole(auth);
  const canAdminister = canSeeCommandMenu(auth, isOfflineMode);

  const hasKnowledge = !!localStorage.getItem(KNOWLEDGE_BANK_KEY);

  const { data: projects = [], isLoading, isError } = useQuery<any[]>({
    queryKey: ["/api/projects", userEmail],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/projects`, {
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load projects");
      return res.json();
    },
    enabled: !!userEmail,
    retry: false,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${API_BASE}/api/projects/${id}`, {
        method: "DELETE",
        headers: apiHeaders(),
      });
      if (!res.ok) throw new Error("Delete failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects", userEmail] });
      setDeleteTarget(null);
    },
  });

  const handleProjectCreated = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/projects", userEmail] });
  };

  const demoMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API_BASE}/api/demo/seed`, {
        method:  "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body:    JSON.stringify({ email: userEmail }),
      });
      if (!res.ok) throw new Error("seed_failed");
      return (await res.json()) as { projectId: number; existed: boolean };
    },
    onSuccess: ({ projectId }) => {
      navigate(`/projects/${projectId}`);
    },
  });

  return (
    <>
      <SiteMeta
        title="Guardian QS — MARSSIM Final Status Survey & Nuclear D&D Project Management"
        description="Guardian QS is the only purpose-built MARSSIM Final Status Survey (FSS) management platform with multi-agent AI verification, built on a typed domain ontology that maps lifecycle phases, engineering roles, and field-readiness onto 274 audited calculators. Manages DCGL compliance, ALARA dose tracking, photo documentation, progress claims, license termination plans, and risk registers for NRC-regulated decommissioning projects under 10 CFR 20.1402."
        keywords="MARSSIM FSS software, nuclear decommissioning project management, DCGL compliance tracking, NUREG-1575, 10 CFR 20.1402, license termination plan, ALARA dose tracking, NRC licence termination, multi-agent AI verification"
        path="/"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Guardian QS",
            "applicationCategory": "BusinessApplication",
            "operatingSystem": "Web",
            "url": "https://kojie.works/guardian-qs/",
            "description": "AI-powered nuclear decommissioning project management with MARSSIM FSS, DCGL compliance, ALARA dose tracking, license termination, and 4-agent AI consensus verification.",
            "publisher": {
              "@type": "Organization",
              "name": "Guardian Posse, LLC",
              "url": "https://kojie.works",
            },
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD", "description": "Free tier available" },
          },
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": "Guardian QS — Verified AI Systems",
            "url": "https://kojie.works/guardian-qs/",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" },
          },
        ]}
      />
    <div className="space-y-8 animate-in fade-in duration-500">
      {localMode && <nav aria-label="Local Hub account and administration" className="flex flex-wrap items-center gap-4 rounded-xl border border-border px-4 py-3 text-sm">
        <span>{localRole ? `Verified local role: ${localRole}` : "Local account verification required"}</span>
        <Link href="/local-account" className="underline">Verify or switch local account</Link>
        <Link href="/admin" className="underline">{canAdminister ? "Local Admin Panel" : "Administrator access recovery"}</Link>
      </nav>}
      <p className="text-sm text-muted-foreground">
        Open a project below to show its MARSSIM, MARSAME, ALARA and other project tabs.
        Installation administration is available separately through Command and Admin Panel.
      </p>
      {/* Partner-facing entry: links to the Intelligence Layer showcase */}
      <Link
        href="/intelligence"
        data-testid="dashboard-intelligence-cta"
        className="block rounded-2xl border border-[#FFB800]/30 bg-gradient-to-br from-[#FFB800]/6 via-transparent to-primary/5 px-6 py-5 hover:border-[#FFB800]/55 transition-colors group"
      >
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="text-[10px] tracking-[0.2em] text-[#FFB800] mb-1.5">GUARDIAN POSSE™ · AI-VERIFIED NUCLEAR D&amp;D</div>
            <div className="font-display text-xl text-foreground">
              Engineering reports you can <em className="text-[#FFB800] not-italic">prove</em>, not just print.
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              Four AI models check every number · traceable receipts · 263 calculators · 30+ regulations
            </div>
          </div>
          <div className="text-sm font-mono text-primary group-hover:translate-x-1 transition-transform">
            See how it works →
          </div>
        </div>
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">Your Projects</h1>
          <p className="text-muted-foreground mt-1">
            Start or open a nuclear D&D project to access your schedule, MARSSIM surveys, compliance tools, and 263 engineering calculators — all in one place.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {hasKnowledge && (
            <div
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary/10 border border-primary/30 text-xs text-primary font-mono cursor-pointer"
              onClick={() => setShowNewProject(true)}
            >
              <Brain className="w-3.5 h-3.5" />
              Knowledge Ready
            </div>
          )}
          {/* Primary CTA — always visible so users immediately see the
             drill-down entry point, even before any projects exist or when
             the projects fetch errors out. Big, branded, top-right. */}
          <Button
            size="lg"
            data-testid="dashboard-start-project"
            className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold tracking-wide shadow-lg shadow-primary/30 px-5 py-6 text-sm sm:text-base"
            onClick={() => setShowNewProject(true)}
          >
            <Plus className="w-5 h-5 mr-2" />
            START A PROJECT
          </Button>
        </div>
      </div>

      {/* ── MARSSIM / MARSAME Quick Access ─────────────────────────────────────
           Pinned above everything — so the daily workflow is one click away.
           Pulls the first project ID once loaded; falls back to /projects. */}
      {(() => {
        const firstId = !isLoading && projects.length > 0 ? (projects[0] as any).id : null;
        const marssimHref = firstId ? `/projects/${firstId}/marssim?tab=marssim` : "/projects";
        const marsameHref = firstId ? `/projects/${firstId}/marssim?tab=marsame` : "/projects";
        return (
          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href={marssimHref}
              className="flex-1 flex items-center gap-4 px-5 py-4 rounded-2xl border border-cyan-500/40 bg-cyan-500/8 hover:bg-cyan-500/15 hover:border-cyan-400/60 transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
                <HardHat className="w-5 h-5 text-cyan-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-cyan-300 font-mono tracking-wide">MARSSIM Survey</div>
                <div className="text-[11px] text-muted-foreground/70 mt-0.5">Final Status Survey · NRC NUREG-1575 · WRS / Sign Test</div>
              </div>
              <ArrowRight className="w-4 h-4 text-cyan-400/50 group-hover:text-cyan-400 group-hover:translate-x-0.5 transition-all shrink-0" />
            </Link>

            <Link
              href={marsameHref}
              className="flex-1 flex items-center gap-4 px-5 py-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/8 hover:bg-emerald-500/15 hover:border-emerald-400/60 transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-emerald-300 font-mono tracking-wide">MARSAME Planner</div>
                <div className="text-[11px] text-muted-foreground/70 mt-0.5">Equipment / Materials Release · NUREG-1575 Supplement</div>
              </div>
              <ArrowRight className="w-4 h-4 text-emerald-400/50 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0" />
            </Link>
          </div>
        );
      })()}

      {/* Nucleus Codec — encoder/decoder liveness indicator + live demo (S-07, DE.CM-1) */}
      <div className="space-y-3 mb-4">
        <NucleusStatus />
        <NucleusCodecPanel />
      </div>

      {/* gpcybersecurity.com Hot Relay — CISA KEV live threat feed (FAM-KEV) */}
      <div className="mb-4">
        <KevAlertBanner />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 bg-card rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center py-24 text-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-destructive/10 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7 text-destructive" />
          </div>
          <p className="text-muted-foreground text-sm max-w-md">
            Could not load your project list. Refresh to retry — or use{" "}
            <span className="text-primary font-semibold">Start a Project</span>{" "}
            above to begin a new one right now.
          </p>
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          onNewProject={() => setShowNewProject(true)}
          onExploreDemo={() => demoMutation.mutate()}
          isDemoLoading={demoMutation.isPending}
          userEmail={userEmail}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projects.map((project: any) => (
            <div key={project.id} className="relative group">
              <Link href={`/projects/${project.id}`} className="block h-full">
                <div className="h-full rounded-xl border border-border/40 bg-card/70 backdrop-blur-sm hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/8 transition-all duration-200 overflow-hidden flex flex-col relative">
                  {/* Signature top bar */}
                  <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#FFB800] via-primary to-cyan-500 opacity-60 group-hover:opacity-100 transition-opacity" />

                  <div className="p-5 flex-1 flex flex-col">
                    {/* Header row */}
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                          <HardHat className="w-4.5 h-4.5 text-primary" />
                        </div>
                        <div>
                          <div className="text-[9px] font-mono uppercase tracking-[0.15em] text-muted-foreground/60">Project</div>
                          <div className={`text-[9px] font-mono font-bold uppercase tracking-widest px-1.5 py-0.5 rounded-sm ${
                            project.status === "active"
                              ? "bg-emerald-500/10 text-emerald-400"
                              : project.status === "planning"
                              ? "bg-blue-500/10 text-blue-400"
                              : "bg-primary/10 text-primary"
                          }`}>
                            {(project.status || "active").replace("_", " ")}
                          </div>
                        </div>
                      </div>
                      <span className="text-[9px] font-mono text-muted-foreground/40">ID-{project.id}</span>
                    </div>

                    {/* Project name + client */}
                    <h3 className="text-base font-display font-bold text-foreground mb-0.5 group-hover:text-primary transition-colors leading-tight">
                      {project.name}
                    </h3>
                    {project.clientName && project.clientName !== "DEMO_PROJECT" && (
                      <p className="text-[11px] text-muted-foreground/60 font-mono mb-4">{project.clientName}</p>
                    )}

                    {/* Stats grid */}
                    <div className="grid grid-cols-2 gap-2 mb-4 mt-auto">
                      <div className="p-2.5 rounded-lg bg-background/40 border border-border/30">
                        <div className="flex items-center gap-1 text-[9px] text-muted-foreground/60 font-mono uppercase tracking-wider mb-1">
                          <Camera className="w-3 h-3" /> Photos
                        </div>
                        <div className="text-sm font-mono font-bold text-foreground">
                          {(project.photoCount ?? 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-background/40 border border-border/30">
                        <div className="flex items-center gap-1 text-[9px] text-muted-foreground/60 font-mono uppercase tracking-wider mb-1">
                          <CheckCircle2 className="w-3 h-3" /> Complete
                        </div>
                        <div className="text-sm font-mono font-bold text-primary">
                          {project.overallCompletion ?? 0}%
                        </div>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="space-y-1.5">
                      <Progress value={project.overallCompletion ?? 0} className="h-1" />
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-mono text-muted-foreground/40 uppercase tracking-wider">Completion</span>
                        <ArrowRight className="w-3 h-3 text-muted-foreground/30 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                      </div>
                    </div>
                  </div>
                </div>
              </Link>

              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setDeleteTarget({ id: project.id, name: project.name });
                }}
                className="absolute top-3 right-3 w-7 h-7 rounded-md bg-destructive/10 border border-destructive/20 text-destructive flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 hover:bg-destructive hover:text-white z-10 shadow-md"
                title="Delete project"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}

          <button
            onClick={() => setShowNewProject(true)}
            className="group border-2 border-dashed border-border hover:border-primary/40 rounded-2xl p-6 flex flex-col items-center justify-center gap-3 transition-all duration-300 hover:bg-primary/5 min-h-[200px]"
          >
            <div className="w-12 h-12 rounded-xl border-2 border-dashed border-border group-hover:border-primary/40 flex items-center justify-center transition-all duration-300">
              <Plus className="w-6 h-6 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
            <div className="text-center">
              <p className="text-sm font-bold text-muted-foreground group-hover:text-foreground transition-colors">
                Add New Project
              </p>
              <p className="text-xs text-muted-foreground/60 mt-1">AI-assisted configuration</p>
              {hasKnowledge && (
                <p className="text-xs text-primary mt-1 font-mono">Knowledge Bank ready</p>
              )}
            </div>
          </button>
        </div>
      )}

      {/* Use the same verified authority as Command and the sidebar. */}
      {canAdminister && (
        <div className="pt-6 border-t border-border/40">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-400/80">
              {localMode && localRole !== "superAdmin" ? "Administrator Command" : "Superadmin Command"}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => navigate("/kojie")}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-amber-500/30 bg-amber-500/8 text-amber-400 text-xs font-mono font-bold hover:bg-amber-500/15 hover:border-amber-500/50 transition-all"
            >
              <Star className="w-3.5 h-3.5" />
              Kojie Hub
              <span className="text-[9px] opacity-50 font-normal">Pi cards · scripts</span>
            </button>
            <button
              onClick={() => navigate("/spiderclaw-v2")}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-cyan-500/30 bg-cyan-500/8 text-cyan-400 text-xs font-mono font-bold hover:bg-cyan-500/15 hover:border-cyan-500/50 transition-all"
            >
              <Shield className="w-3.5 h-3.5" />
              SpiderClaw V2
              <span className="text-[9px] opacity-50 font-normal">cross-platform sovereignty</span>
            </button>
            <button
              onClick={() => navigate("/spiderclaw-agent-hub")}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-violet-500/30 bg-violet-500/8 text-violet-400 text-xs font-mono font-bold hover:bg-violet-500/15 hover:border-violet-500/50 transition-all"
            >
              <Brain className="w-3.5 h-3.5" />
              Agent Hub
            </button>
            <button
              onClick={() => navigate("/admin")}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-500/30 bg-slate-500/8 text-slate-400 text-xs font-mono font-bold hover:bg-slate-500/15 hover:border-slate-500/50 transition-all"
            >
              <Lock className="w-3.5 h-3.5" />
              Admin Panel
            </button>
          </div>
        </div>
      )}

      {/* ── GP Platform Chain Model ───────────────────────────────────────── */}
      <div className="pt-6 border-t border-border/40">
        <ProjectChainModel projects={projects} />
      </div>

      <Dialog open={!!deleteTarget} onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-xl text-destructive">
              <AlertTriangle className="w-5 h-5" />
              Delete Project
            </DialogTitle>
          </DialogHeader>
          <div className="py-3">
            <p className="text-sm text-muted-foreground">
              Are you sure you want to permanently delete{" "}
              <span className="font-bold text-foreground">"{deleteTarget?.name}"</span>? This will remove all
              project data, photos, measurements, and survey records. This action cannot be undone.
            </p>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              className="border-border text-xs"
            >
              Cancel
            </Button>
            <Button
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 text-xs"
            >
              {deleteMutation.isPending ? "Deleting…" : "Yes, Delete Project"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NewProjectModal
        open={showNewProject}
        onClose={() => setShowNewProject(false)}
        onCreated={handleProjectCreated}
      />
    </div>
    </>
  );
}

function EmptyState({
  onNewProject,
  onExploreDemo,
  isDemoLoading,
  userEmail,
}: {
  onNewProject: () => void;
  onExploreDemo: () => void;
  isDemoLoading: boolean;
  userEmail: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center gap-8 max-w-2xl mx-auto">
      <div className="relative">
        <div className="w-24 h-24 rounded-3xl bg-primary/10 border border-primary/20 flex items-center justify-center">
          <FolderOpen className="w-12 h-12 text-primary" />
        </div>
        <div className="absolute -top-2 -right-2 w-8 h-8 rounded-xl bg-secondary/20 border border-secondary/30 flex items-center justify-center">
          <Zap className="w-4 h-4 text-secondary" />
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-3xl font-display font-black text-foreground">
          Your workspace is ready.
        </h2>
        <p className="text-muted-foreground text-base leading-relaxed max-w-lg">
          Welcome to Guardian Posse™. Create your first project, add the data you have approved, and the connected
          tools in that project can work with it — or explore a fully-loaded demo project to see it in action.
        </p>
        {userEmail && (
          <p className="text-xs font-mono text-muted-foreground/60">
            Signed in as {userEmail}
          </p>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-md">
        <Button
          className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90 font-bold tracking-wide shadow-lg shadow-primary/20 px-6 py-6 text-base"
          onClick={onNewProject}
        >
          <Plus className="w-5 h-5 mr-2" />
          Create Your First Project
        </Button>

        <Button
          variant="outline"
          className="flex-1 border-primary/30 text-primary hover:bg-primary/10 hover:border-primary/60 font-semibold px-6 py-6 text-base"
          onClick={onExploreDemo}
          disabled={isDemoLoading}
        >
          {isDemoLoading ? (
            <>
              <span className="w-4 h-4 mr-2 border-2 border-primary/50 border-t-primary rounded-full animate-spin" />
              Loading Demo…
            </>
          ) : (
            <>
              <Brain className="w-5 h-5 mr-2" />
              Explore Demo Project
            </>
          )}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground/50 -mt-4">
        The demo loads a real nuclear D&D project — Elk Creek Generating Station — with live AI insights across all 9 modules.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full pt-2">
        <OnboardingCard
          icon={Upload}
          title="Upload Photos"
          description="Drag-and-drop site photos — the AI reads them immediately for quantity surveying."
        />
        <OnboardingCard
          icon={Wifi}
          title="Connect Integrations"
          description="Link Multivista, Procore, or direct LSC lab data feeds for live survey data."
        />
        <OnboardingCard
          icon={Zap}
          title="MARSSIM Surveys"
          description="Configure DCGL values, survey units, and isotope sets for NRC-ready FSS reports."
        />
      </div>

      <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-card border border-border/50 text-xs text-muted-foreground">
        <Shield className="w-4 h-4 text-primary shrink-0" />
        <span>
          Your projects are private to your account — no other user can see your data.
          All API calls are logged and audited in real time by Guardian Posse Security.
        </span>
      </div>
    </div>
  );
}

function OnboardingCard({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col gap-3 p-5 bg-card border border-border/50 rounded-2xl text-left">
      <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center">
        <Icon className="w-5 h-5 text-primary" />
      </div>
      <div>
        <p className="text-sm font-bold text-foreground mb-1">{title}</p>
        <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
      </div>
    </div>
  );
}
