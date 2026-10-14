import { useEffect, useRef, useState, type ComponentType } from "react";
import { SignInButton } from "@clerk/react";
import { AlertCircle, Loader2, Lock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { retryClerkSession, useGpAuthState } from "@/lib/gp-auth";

interface CrmDataRouteProps {
  component: ComponentType;
  clerkAvailable: boolean;
}

function SessionStatus({ clerkAvailable }: { clerkAvailable: boolean }) {
  const auth = useGpAuthState();
  const retryAvailable = auth.status === "error" || auth.status === "loading" && !!auth.subject;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (auth.retryAt == null || auth.retryAt <= Date.now()) return;
    const timer = setTimeout(() => setNow(Date.now()), auth.retryAt - Date.now() + 1);
    return () => clearTimeout(timer);
  }, [auth.retryAt]);
  const retryWait = auth.retryAt != null && auth.retryAt > now;

  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-3 border border-border/40 bg-card/20 p-6 text-center" role="status" data-testid="crm-auth-gate">
      {auth.status === "error"
        ? <AlertCircle className="h-7 w-7 text-red-400" />
        : auth.status === "signed-out"
          ? <Lock className="h-7 w-7 text-primary" />
          : <Loader2 className="h-7 w-7 animate-spin text-primary" />}
      <div className="space-y-1">
        <p className="font-mono text-sm text-foreground">
          {auth.status === "signed-out"
            ? "Sign in to access Guardian CRM data."
            : auth.status === "error"
              ? "The Guardian Platform session could not be verified."
              : "Verifying Guardian Platform session…"}
        </p>
        {auth.error && <p className="font-mono text-xs text-red-400">{auth.error}</p>}
      </div>
      {auth.status === "signed-out" && clerkAvailable && (
        <SignInButton mode="modal">
          <Button variant="outline" className="font-mono" data-testid="button-crm-sign-in">SIGN IN</Button>
        </SignInButton>
      )}
      {retryAvailable && (
        <Button
          variant="outline"
          className="font-mono"
          onClick={retryClerkSession}
          disabled={retryWait}
          data-testid="button-crm-auth-retry"
        >
          <RefreshCw className="mr-2 h-4 w-4" /> {retryWait ? "RETRY AVAILABLE SHORTLY" : "RETRY SESSION"}
        </Button>
      )}
      {auth.status === "error" && !auth.subject && clerkAvailable && (
        <Button
          variant="outline"
          className="font-mono"
          onClick={() => window.location.reload()}
          data-testid="button-crm-reload-sign-in"
        >
          RELOAD CRM SIGN-IN
        </Button>
      )}
      {auth.status === "signed-out" && !clerkAvailable && (
        <p className="font-mono text-xs text-muted-foreground">Sign in to Guardian Platform, then return here.</p>
      )}
    </div>
  );
}

/**
 * Keep CRM query-bearing pages out of the tree until a verified GP session is
 * ready. The page key is the stable auth principal, never the rotating token.
 */
export function CrmDataRoute({ component: Page, clerkAvailable }: CrmDataRouteProps) {
  const auth = useGpAuthState();
  const lastReadyPrincipal = useRef<string | null>(null);
  const principal = auth.subject ?? (auth.status === "ready" ? "platform" : null);

  if (auth.status === "ready" && principal) lastReadyPrincipal.current = principal;
  const canRetainPage = (auth.status === "loading" || auth.status === "error")
    && principal !== null
    && lastReadyPrincipal.current === principal;

  if (auth.status === "ready" && principal) {
    return (
      <div className="relative min-h-64">
        <Page key={principal} />
      </div>
    );
  }

  if (canRetainPage && principal) {
    return (
      <div className="relative min-h-64">
        <Page key={principal} />
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/90 p-4 backdrop-blur-sm">
          <SessionStatus clerkAvailable={clerkAvailable} />
        </div>
      </div>
    );
  }

  return <SessionStatus clerkAvailable={clerkAvailable} />;
}
