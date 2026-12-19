import { Component, lazy, Suspense, type ComponentType, type ReactNode } from "react";
import { useLocation } from "wouter";
import { JacobHostProvider, JacobWorkspaceShell, useJacobDocumentModule } from "@workspace/jacob-shell";
import { JACOB_MODULES, type JacobModuleId } from "@workspace/jacob-shell/areas";
import { useAuth } from "@/lib/authContext";
import { useAgentChoice } from "@/lib/agent-choice";
import jillArtwork from "@/assets/jill-companion.webp";
import gpArtwork from "@/assets/gp-companion.webp";
import { LiveAgentActivity } from "@/components/LiveAgentActivity";
import { renderGovernedCloudAssistant } from "@/components/GovernedCloudAssistant";
import { hubAuth } from "@/lib/hub-auth-mode";

const modules: Record<JacobModuleId, ReturnType<typeof lazy<ComponentType>>> = {
  "ai-governance-evidence": lazy(() => import("@workspace/jacob-ai-governance-evidence/app")),
  "autospec": lazy(() => import("@workspace/jacob-autospec/app")),
  "forward-plan-engine": lazy(() => import("@workspace/jacob-forward-plan-engine/app")),
  "guardian-crm": lazy(() => import("@workspace/jacob-guardian-crm/app")),
  "guardianposse-grid": lazy(() => import("@workspace/jacob-guardianposse-grid/app")),
  "kojie-talent-scout": lazy(() => import("@workspace/jacob-kojie-talent-scout/app")),
  "kojie-tools": lazy(() => import("@workspace/jacob-kojie-tools/app")),
  "lsoa-desktop-agent": lazy(() => import("@workspace/jacob-lsoa-desktop-agent/app")),
  "sovereign-wl-composer": lazy(() => import("@workspace/jacob-sovereign-wl-composer/app")),
  "verified-legal-ai": lazy(() => import("@workspace/jacob-verified-legal-ai/app")),
};

export function findJacobModule(path: string) {
  return JACOB_MODULES.find(module => path === module.path || path.startsWith(`${module.path}/`));
}

class ModuleErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: Error) { return { error: error.message }; }
  render() {
    if (this.state.error) return <div role="alert" className="p-6 space-y-3">
      <h1 className="text-xl font-semibold">This tool could not load</h1>
      <p>No replacement data will be shown. Return to Jacob or reload this tool.</p>
      <button onClick={() => window.location.reload()} className="underline">Reload this tool</button>
    </div>;
    return this.props.children;
  }
}

export function JacobModuleFrame({ moduleId, clerkProvided, clerkPublishableKey }: { moduleId: JacobModuleId; clerkProvided: boolean; clerkPublishableKey?: string }) {
  const { agent, chooseAgent, error: agentError } = useAgentChoice();
  const [location] = useLocation();
  const auth = useAuth();
  const identityKey = auth.isLoaded
    ? JSON.stringify([auth.authSource ?? null, auth.userId ?? null, auth.isSignedIn, auth.apiSessionIdentity ?? auth.apiSessionEpoch ?? 0])
    : null;
  useJacobDocumentModule(moduleId);
  const Module = modules[moduleId];
  return <JacobHostProvider clerkProvided={clerkProvided} clerkPublishableKey={clerkPublishableKey} identityKey={identityKey}
    renderCloudAssistant={hubAuth.local ? null : renderGovernedCloudAssistant}>
    <JacobWorkspaceShell currentPath={location} accountLabel={auth.userEmail}
      agent={agent} agentArtwork={jillArtwork} gpArtwork={gpArtwork} onAgentChange={chooseAgent}
      onSignOut={auth.isSignedIn ? auth.signOut : undefined}
      onSignIn={!auth.isSignedIn ? auth.requestSignIn : undefined}>
      <LiveAgentActivity />
      <section className={`flex-1 overflow-auto ${["guardianposse-grid", "kojie-tools"].includes(moduleId) ? "gp-pcm-theme" : ""}`}
        aria-label={JACOB_MODULES.find(module => module.id === moduleId)?.title}
        data-jacob-module={moduleId} data-testid={`jacob-module-${moduleId}`}>
        {agentError && <p role="status" className="m-3 rounded border p-3">{agentError}</p>}
        <ModuleErrorBoundary key={`${moduleId}:${identityKey ?? "loading"}`}>
          <Suspense fallback={<p role="status" className="p-6">Opening your tool…</p>}>
            <Module />
          </Suspense>
        </ModuleErrorBoundary>
      </section>
    </JacobWorkspaceShell>
  </JacobHostProvider>;
}
