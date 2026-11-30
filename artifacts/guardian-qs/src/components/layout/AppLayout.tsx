import { useReducedMotion } from "framer-motion";
import { motion } from "framer-motion";
import { Link, useLocation, useSearch } from "wouter";
import { jacobReturnPath } from "@/lib/jacob-navigation";
import { ShieldCheck, ArrowLeft } from "lucide-react";
import "@/pages/JacobEntry.css";
import { VoiceChatWidget } from "@/components/VoiceChatWidget";
import { VerificationBar } from "@/components/VerificationBar";
import { CalcPinButton } from "@/components/CalcPinButton";
import { AmbientStage } from "@/components/branding/AmbientStage";
import { StageHeader } from "@/components/branding/StageHeader";
import { GlobalNav } from "@/components/layout/GlobalNav";
import { BreadcrumbBar } from "@/components/layout/BreadcrumbBar";
import { ProjectShell } from "@/components/layout/ProjectShell";
import { isWorkspaceWorkflow, WorkflowShell } from "@/components/layout/WorkflowShell";
import { useRef, useEffect } from "react";
import { isPcmNuclearRoute } from "@/lib/pcmThemeScope";
import "@workspace/brand-tokens/pcm-theme.css";

function shouldSuppressAmbient(location: string): boolean {
  if (location.startsWith("/calc/")) return true;
  if (location === "/intelligence") return true;
  if (location === "/roles" || location.startsWith("/roles/")) return true;
  return false;
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const search = useSearch();
  const reduce = useReducedMotion();
  const projectMatch = location.match(/^\/projects\/([^/]+)(?:\/|$)/);
  const projectId = projectMatch?.[1];
  const isProjectRoute = Boolean(projectId);
  const workspaceChildren = isProjectRoute && projectId
    ? <ProjectShell projectId={projectId}>{children}</ProjectShell>
    : isWorkspaceWorkflow(location)
      ? <WorkflowShell>{children}</WorkflowShell>
      : children;
  const mainRef = useRef<HTMLElement>(null);

  // Scroll to top on every route change
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [location]);

  return (
    <div className={`qs-forest-shell ${isPcmNuclearRoute(location) ? "gp-pcm-theme gp-pcm-calculators " : ""}flex flex-col h-screen overflow-hidden bg-background text-foreground font-sans selection:bg-primary/30 selection:text-primary`}>

      {/* ── Global top navigation (replaces sidebar + TopNav) ────────────────── */}
      <GlobalNav />

      {/* ── Verification bar (below nav, above breadcrumb) ──────────────────── */}
      {location !== "/" && <VerificationBar />}

      {/* ── Breadcrumb ──────────────────────────────────────────────────────── */}
      <BreadcrumbBar />

      {/* ── Main scrollable area ────────────────────────────────────────────── */}
      <main ref={mainRef} className="gp-forest-stage flex-1 overflow-y-auto p-4 md:p-8 relative">
        {!shouldSuppressAmbient(location) && <AmbientStage intensity="subtle" />}
        <StageHeader />
        {location !== "/jacob" && location !== "/" && (
          <div className="relative z-10 mb-3 flex justify-end">
            <Link href={jacobReturnPath(location, search)} className="jx-return" data-testid="link-return-jacob">
              <ArrowLeft className="w-3 h-3" aria-hidden="true" /> Jacob
            </Link>
          </div>
        )}

        {reduce ? (
          <div>
            {workspaceChildren}
          </div>
        ) : (
          <motion.div
            key={location}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: "easeOut", delay: 0.05 }}
          >
            {workspaceChildren}
          </motion.div>
        )}

        <footer className="mt-12 pt-6 border-t border-border/50 flex flex-col sm:flex-row items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="inline-flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
              <div className="leading-tight text-left">
                <div className="text-[11px] font-bold tracking-wider text-foreground">SDVOSB</div>
                <div className="text-[9px] font-mono uppercase tracking-wide text-muted-foreground">Service-Disabled Veteran-Owned Small Business</div>
              </div>
            </div>
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">Guardian Posse, LLC · Russellville, AR</p>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">
            <Link href="/legal?tab=privacy" className="hover:text-primary transition-colors">Privacy Policy</Link>
            <span>·</span>
            <Link href="/legal?tab=terms" className="hover:text-primary transition-colors">Terms of Service</Link>
          </div>
        </footer>
      </main>

      <VoiceChatWidget projectId={projectId} />
      <CalcPinButton />
    </div>
  );
}
