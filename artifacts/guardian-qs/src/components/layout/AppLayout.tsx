import { useRef, useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowLeft } from "lucide-react";
import { JacobHostProvider, JacobWorkspaceShell, useJacobDocumentModule } from "@workspace/jacob-shell";
import { useSharedJacobClerk, useSharedJacobClerkKey } from "@workspace/jacob-shell/context";
import { JacobEngineeringLocale } from "@workspace/jacob-kojie-tools/locale";
import { jacobReturnPath } from "@/lib/jacob-navigation";
import { useAuth } from "@/lib/authContext";
import { useAgentChoice } from "@/lib/agent-choice";
import gpArtwork from "@/assets/gp-companion.png";
import jillArtwork from "@/assets/jill-companion.webp";
import "@/pages/JacobEntry.css";
import { VoiceChatWidget } from "@/components/VoiceChatWidget";
import { VerificationBar } from "@/components/VerificationBar";
import { CalcPinButton } from "@/components/CalcPinButton";
import { ProjectShell } from "@/components/layout/ProjectShell";
import { isWorkspaceWorkflow, WorkflowShell } from "@/components/layout/WorkflowShell";
import { isPcmNuclearRoute } from "@/lib/pcmThemeScope";
import { LiveAgentActivity } from "@/components/LiveAgentActivity";
import { renderGovernedCloudAssistant } from "@/components/GovernedCloudAssistant";
import { hubAuth } from "@/lib/hub-auth-mode";
import "@workspace/brand-tokens/pcm-theme.css";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  useJacobDocumentModule(location.startsWith("/calc/") ? "kojie-tools" : null);
  const search = useSearch();
  const reduce = useReducedMotion();
  const auth = useAuth();
  const { agent, name, chooseAgent, error: agentError } = useAgentChoice();
  const sharedClerk = useSharedJacobClerk();
  const sharedClerkKey = useSharedJacobClerkKey();
  const identityKey = auth.isLoaded
    ? JSON.stringify([auth.authSource ?? null, auth.userId ?? null, auth.isSignedIn, auth.apiSessionIdentity ?? auth.apiSessionEpoch ?? 0])
    : null;
  const projectMatch = location.match(/^\/projects\/([^/]+)(?:\/|$)/);
  const projectId = projectMatch?.[1];
  const workspaceChildren = projectId
    ? <ProjectShell projectId={projectId}>{children}</ProjectShell>
    : isWorkspaceWorkflow(location)
      ? <WorkflowShell>{children}</WorkflowShell>
      : children;
  const mainRef = useRef<HTMLElement>(null);

  // Scroll to top on every route change
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [location]);

  const accountLabel = auth.isSignedIn && auth.userEmail ? auth.userEmail : auth.isLoaded ? "Not signed in" : undefined;

  return (
    <JacobHostProvider clerkProvided={sharedClerk} clerkPublishableKey={sharedClerkKey} identityKey={identityKey}
      renderCloudAssistant={hubAuth.local ? null : renderGovernedCloudAssistant}>
    <div className={`qs-forest-shell ${isPcmNuclearRoute(location) ? "gp-pcm-theme gp-pcm-calculators " : ""}bg-background text-foreground font-sans selection:bg-primary/30 selection:text-primary`}>
      <JacobWorkspaceShell currentPath={location} accountLabel={accountLabel}
        agent={agent} agentArtwork={agent === "gp" ? gpArtwork : jillArtwork} onAgentChange={chooseAgent}
        onSignOut={auth.isSignedIn ? auth.signOut : undefined}
        onSignIn={!auth.isSignedIn ? auth.requestSignIn : undefined}>
        {location !== "/" && location !== "/jacob" && <VerificationBar />}
        <LiveAgentActivity />
        <main ref={mainRef} className="flex-1 overflow-y-auto p-4 md:p-8 relative">
          {hubAuth.local && auth.localHub?.loaded && auth.localHub.setupComplete === false && location !== "/local-account" && (
            <div role="status" data-testid="banner-local-first-admin" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/50 bg-amber-950/40 px-4 py-3 text-sm text-amber-100">
              <span>No local Hub administrator is set up yet. Create the first local administrator account offline to manage users and protected Hub controls.</span>
              <Link href="/local-account" className="rounded bg-amber-400 px-3 py-1.5 font-semibold text-slate-950 hover:bg-amber-300">
                Set up local account
              </Link>
            </div>
          )}
          {agentError && <p role="status" className="mb-3 rounded border p-3">{agentError}</p>}
          {location !== "/jacob" && location !== "/" && (
            <div className="relative z-10 mb-3 flex justify-start">
              <Link href={jacobReturnPath(location, search)} className="jx-return" data-testid="link-return-jacob">
                <ArrowLeft className="w-3 h-3" aria-hidden="true" /> {name}
              </Link>
            </div>
          )}

          {reduce ? (
            <div>{location.startsWith("/calc/") ? <JacobEngineeringLocale>{workspaceChildren}</JacobEngineeringLocale> : workspaceChildren}</div>
          ) : (
            <motion.div key={location} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: "easeOut" }}>
              {location.startsWith("/calc/") ? <JacobEngineeringLocale>{workspaceChildren}</JacobEngineeringLocale> : workspaceChildren}
            </motion.div>
          )}

          <footer className="mt-12 pt-4 border-t border-border/40 flex flex-wrap items-center justify-between gap-3 text-[10px] font-mono uppercase tracking-widest text-muted-foreground/70">
            <span>Guardian Posse, LLC · SDVOSB · Russellville, AR</span>
            <span className="flex gap-3">
              <Link href="/legal?tab=privacy" className="hover:text-primary transition-colors">Privacy</Link>
              <Link href="/legal?tab=terms" className="hover:text-primary transition-colors">Terms</Link>
            </span>
          </footer>
        </main>
      </JacobWorkspaceShell>

      <VoiceChatWidget projectId={projectId} />
      <CalcPinButton />
    </div>
    </JacobHostProvider>
  );
}
