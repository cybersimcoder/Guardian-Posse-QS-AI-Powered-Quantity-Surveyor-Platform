import { useState, useEffect, useRef } from 'react';
import { ClerkProvider, SignIn, SignUp, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import { ShieldCheck } from 'lucide-react';

import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import SignInModal from '@/components/SignInModal';
import { clerkProxyUrlForEnvironment, ClerkExchangeError, clearToken, decodeTokenPayload, exchangeClerkSession, getToken, hasClerkProviderConfig, setToken, tokenSecondsUntilExpiry } from '@/lib/auth';
import { getApiBase } from '@/lib/api';

import Home from '@/pages/Home';
import Dashboard from '@/pages/Dashboard';
import Registry from '@/pages/Registry';
import Packages from '@/pages/Packages';
import Verticals from '@/pages/Verticals';
import Primitives from '@/pages/Primitives';
import About from '@/pages/About';
import LiveEvidence from '@/pages/LiveEvidence';
import Collect from '@/pages/Collect';
import RelayPacks from '@/pages/RelayPacks';
import EvidenceCollectionCenter from '@/pages/EvidenceCollectionCenter';
import FedRampEvidence from '@/pages/FedRampEvidence';
import NercCipEvidence from '@/pages/NercCipEvidence';
import NistAiRmf from '@/pages/NistAiRmf';
import Soc2Evidence from '@/pages/Soc2Evidence';
import BuyingTriggers from '@/pages/BuyingTriggers';
import ComplianceOverview from '@/pages/ComplianceOverview';
import EvidenceHubCenter from '@/pages/EvidenceHubCenter';
import HipaaEvidence from '@/pages/HipaaEvidence';
import CmmcEvidence from '@/pages/CmmcEvidence';
import CmmcMonitor from '@/pages/CmmcMonitor';
import CmmcScoreCard from '@/pages/CmmcScoreCard';
import NuclearCompliance from '@/pages/NuclearCompliance';
import AgentActivityLedger from '@/pages/AgentActivityLedger';
// Moved from Guardian QS
import SpiderclawCompliancePortal from '@/pages/SpiderclawCompliancePortal';
import SpiderclawComplianceRepo from '@/pages/SpiderclawComplianceRepo';
import ComplianceEvidenceAuditPanel from '@/pages/ComplianceEvidenceAuditPanel';
import ZeroClawCompliance from '@/pages/ZeroClawCompliance';
import ComplianceAutomation from '@/pages/ComplianceAutomation';
import GuardianGovernor from '@/pages/GuardianGovernor';
// Hak5 evidence tools — login-required
import Hak5BunnyWizard from '@/pages/Hak5BunnyWizard';
import CuiEnclave from '@/pages/CuiEnclave';
// New framework evidence pages
import PciDssEvidence from '@/pages/PciDssEvidence';
import Iso27001Evidence from '@/pages/Iso27001Evidence';
import Nist800171Evidence from '@/pages/Nist800171Evidence';
import GapAnalysis from '@/pages/GapAnalysis';
import CatoMonitor from '@/pages/CatoMonitor';
import EvidenceProvenance from '@/pages/EvidenceProvenance';
import ExecutiveReport from '@/pages/ExecutiveReport';
import OscalSsp from '@/pages/OscalSsp';
import AssessmentReadiness from '@/pages/AssessmentReadiness';
import FrameworkOperations from '@/pages/FrameworkOperations';
import ReportStudio from '@/pages/ReportStudio';
import GeospatialIntegration from '@/pages/GeospatialIntegration';
import ConnectionFabric from '@/pages/ConnectionFabric';
import NotFound from '@/pages/not-found';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const configuredClerkKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
const clerkPubKey = hasClerkProviderConfig(configuredClerkKey) && configuredClerkKey
  ? publishableKeyFromHost(window.location.hostname, configuredClerkKey)
  : undefined;
const clerkProxyUrl = clerkProxyUrlForEnvironment(import.meta.env.DEV, import.meta.env.VITE_CLERK_PROXY_URL);
const MAX_CLERK_AUTO_RETRIES = 3;
const CLERK_RETRY_DELAY_MS = 5_000;

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || '/'
    : path;
}

/** Wraps a page component — renders a sign-in wall if the user is not logged in. */
function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const [token, setToken] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [, setLocation] = useLocation();

  useEffect(() => {
    const sync = () => {
      const currentToken = getToken();
      setToken(currentToken);
    };
    sync();
    window.addEventListener('gp-auth-changed', sync);
    return () => {
      window.removeEventListener('gp-auth-changed', sync);
    };
  }, []);

  if (!token) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-6 px-4 py-20">
        <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
          <ShieldCheck className="w-8 h-8 text-primary" />
        </div>
        <div className="text-center space-y-2 max-w-sm">
          <h2 className="text-xl font-bold tracking-tight">Sign in required</h2>
          <p className="text-muted-foreground text-sm leading-relaxed">
            This compliance tool is available after signing in to your Guardian Posse account.
          </p>
        </div>
        <button
          onClick={() => clerkPubKey ? setLocation('/auth/sign-in') : setModalOpen(true)}
          className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity"
        >
          Sign In
        </button>
        <SignInModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          clerkEnabled={!!clerkPubKey}
          onClerkSignIn={() => { setModalOpen(false); setLocation('/auth/sign-in'); }}
        />
      </div>
    );
  }

  return <Component />;
}

function ClerkSignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-12">
      <SignIn routing="path" path={`${basePath}/auth/sign-in`} signUpUrl={`${basePath}/auth/sign-up`} />
    </div>
  );
}

function ClerkSignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-12">
      <SignUp routing="path" path={`${basePath}/auth/sign-up`} signInUrl={`${basePath}/auth/sign-in`} />
    </div>
  );
}

function ClerkUnavailablePage() {
  const [modalOpen, setModalOpen] = useState(false);
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-6 px-4 py-20">
      <div className="max-w-md space-y-3 text-center">
        <h1 className="text-2xl font-bold">Clerk sign-in is unavailable</h1>
        <p role="alert" className="text-sm leading-relaxed text-muted-foreground">
          Clerk authentication is not configured in this environment. You can still sign in with an email verification code.
        </p>
      </div>
      <button
        onClick={() => setModalOpen(true)}
        className="rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
      >
        Continue with email
      </button>
      <SignInModal open={modalOpen} onClose={() => setModalOpen(false)} clerkEnabled={false} />
    </div>
  );
}

function ClerkSessionNotice() {
  const [message, setMessage] = useState<string | null>(null);
  const { user } = useUser();
  const [, setLocation] = useLocation();

  useEffect(() => {
    const handleSessionError = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      setMessage(detail?.message ?? 'Could not establish a verified API session.');
    };
    const handleAuthChanged = () => {
      if (getToken()) setMessage(null);
    };
    window.addEventListener('gp-auth-session-error', handleSessionError);
    window.addEventListener('gp-auth-changed', handleAuthChanged);
    return () => {
      window.removeEventListener('gp-auth-session-error', handleSessionError);
      window.removeEventListener('gp-auth-changed', handleAuthChanged);
    };
  }, []);

  if (!message) return null;
  return (
    <div role="alert" className="fixed right-4 top-20 z-[60] flex max-w-xl items-center gap-4 rounded-lg border border-red-500/30 bg-card p-4 shadow-xl">
      <p className="text-sm text-red-400">{message}</p>
      <button
        onClick={() => {
          if (user?.id) window.dispatchEvent(new CustomEvent('gp-auth-session-retry'));
          else setLocation('/auth/sign-in');
        }}
        className="shrink-0 rounded border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted/50"
      >
        {user?.id ? 'Retry session' : 'Sign in again'}
      </button>
    </div>
  );
}

/** Keep user-scoped API sessions and React Query data bound to one Clerk subject. */
function ClerkAuthLifecycle() {
  const { addListener, signOut } = useClerk();
  const { user, isLoaded } = useUser();
  const queryClient = useQueryClient();
  const previousUserIdRef = useRef<string | null | undefined>(undefined);
  const previousExchangeUserIdRef = useRef<string | null | undefined>(undefined);
  const currentClerkUserIdRef = useRef<string | null>(user?.id ?? null);
  const exchangeGenerationRef = useRef(0);
  const clerkSessionTokenRef = useRef<string | null>(null);
  const signOutRequestedRef = useRef(false);

  useEffect(() => {
    if (previousUserIdRef.current === undefined) previousUserIdRef.current = user?.id ?? null;
    const unsubscribe = addListener(({ user: changedUser }) => {
      const userId = changedUser?.id ?? null;
      currentClerkUserIdRef.current = userId;
      if (previousUserIdRef.current !== undefined && previousUserIdRef.current !== userId) {
        queryClient.clear();
        exchangeGenerationRef.current += 1;
        clearToken({ requestClerkSignOut: false });
      }
      previousUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  useEffect(() => {
    if (!isLoaded) return;
    const userId = user?.id ?? null;
    currentClerkUserIdRef.current = userId;
    const changedAccount = previousExchangeUserIdRef.current !== undefined &&
      previousExchangeUserIdRef.current !== userId;
    if (changedAccount) {
      queryClient.clear();
      clearToken({ requestClerkSignOut: false });
    }
    previousExchangeUserIdRef.current = userId;

    if (!userId) {
      clerkSessionTokenRef.current = null;
      return;
    }

    signOutRequestedRef.current = false;
    let active = true;
    let exchangeInFlight = false;
    let retriesStopped = false;
    let automaticRetryCount = 0;
    let refreshTimer: number | undefined;
    let reconcileTimer: number | undefined;

    const clearRefreshTimer = () => {
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      refreshTimer = undefined;
    };

    const exchangeSession = async () => {
      if (!active || signOutRequestedRef.current || exchangeInFlight || currentClerkUserIdRef.current !== userId) return;
      exchangeInFlight = true;
      retriesStopped = false;
      const requestGeneration = ++exchangeGenerationRef.current;
      const isCurrentRequest = () =>
        active &&
        !signOutRequestedRef.current &&
        exchangeGenerationRef.current === requestGeneration &&
        currentClerkUserIdRef.current === userId &&
        user?.id === userId;
      clearRefreshTimer();
      clerkSessionTokenRef.current = null;
      clearToken({ requestClerkSignOut: false });
      try {
        const token = await exchangeClerkSession(getApiBase());
        if (!isCurrentRequest()) return;
        const claims = decodeTokenPayload(token);
        if (claims?.source !== 'clerk' || claims.clerkUserId !== userId) {
          throw new ClerkExchangeError(403, 'clerk_subject_mismatch');
        }
        clerkSessionTokenRef.current = token;
        setToken(token);
        automaticRetryCount = 0;
      } catch (error) {
        if (isCurrentRequest()) {
          clerkSessionTokenRef.current = null;
          clearToken({ requestClerkSignOut: false });
          const status = error instanceof ClerkExchangeError ? error.status : undefined;
          const retryable = status === undefined || status === 408 || status === 429 || status >= 500;
          if (retryable && automaticRetryCount < MAX_CLERK_AUTO_RETRIES) {
            automaticRetryCount += 1;
            clearRefreshTimer();
            refreshTimer = window.setTimeout(() => {
              refreshTimer = undefined;
              if (active && !signOutRequestedRef.current &&
                currentClerkUserIdRef.current === userId && user?.id === userId) void exchangeSession();
            }, CLERK_RETRY_DELAY_MS);
          } else {
            retriesStopped = true;
            const message = error instanceof ClerkExchangeError && error.status === 403 &&
              error.message === 'verified_email_required'
              ? 'Verify an email address on your Clerk account, then retry the API session.'
              : error instanceof ClerkExchangeError && error.status === 401
                ? 'The Clerk session was not accepted by the API. Sign in again or retry.'
                : 'Could not establish a verified API session. Check the connection, then retry.';
            window.dispatchEvent(new CustomEvent('gp-auth-session-error', { detail: { message } }));
          }
        }
      } finally {
        if (exchangeGenerationRef.current === requestGeneration) exchangeInFlight = false;
        if (isCurrentRequest() && !retriesStopped && clerkSessionTokenRef.current) scheduleRefresh();
      }
    };

    const scheduleRefresh = () => {
      if (!active || signOutRequestedRef.current || exchangeInFlight || retriesStopped ||
        currentClerkUserIdRef.current !== userId) return;
      clearRefreshTimer();
      const token = getToken();
      if (!token || token !== clerkSessionTokenRef.current) {
        // A legacy/OTP token or a token from another source cannot stand in for
        // the currently signed-in Clerk account, even if its key is shared.
        void exchangeSession();
        return;
      }
      const secondsUntilExpiry = tokenSecondsUntilExpiry(token);
      if (secondsUntilExpiry === null) {
        void exchangeSession();
        return;
      }
      refreshTimer = window.setTimeout(
        () => { void exchangeSession(); },
        Math.max(0, (secondsUntilExpiry - 60) * 1000),
      );
    };

    const handleAuthChanged = () => {
      if (reconcileTimer !== undefined) window.clearTimeout(reconcileTimer);
      // clearToken dispatches this before the sign-out request event. Defer
      // reconciliation one task so an intentional logout cannot start a new
      // exchange in the gap before Clerk's signOut runs.
      reconcileTimer = window.setTimeout(() => {
        reconcileTimer = undefined;
        const currentToken = getToken();
        if (currentToken !== clerkSessionTokenRef.current) {
          if (retriesStopped) {
            if (currentToken) clearToken({ requestClerkSignOut: false });
            return;
          }
          clearRefreshTimer();
          scheduleRefresh();
        }
      }, 0);
    };
    const handleSessionRetry = () => {
      if (!active || signOutRequestedRef.current || currentClerkUserIdRef.current !== userId ||
        user?.id !== userId || exchangeInFlight) return;
      automaticRetryCount = 0;
      retriesStopped = false;
      clearRefreshTimer();
      void exchangeSession();
    };
    const handleSignOutIntent = () => {
      signOutRequestedRef.current = true;
      exchangeGenerationRef.current += 1;
      exchangeInFlight = false;
      clerkSessionTokenRef.current = null;
      clearRefreshTimer();
      if (reconcileTimer !== undefined) window.clearTimeout(reconcileTimer);
      reconcileTimer = undefined;
    };

    window.addEventListener('gp-auth-changed', handleAuthChanged);
    window.addEventListener('gp-auth-signout-request', handleSignOutIntent);
    window.addEventListener('gp-auth-session-retry', handleSessionRetry);
    // Always obtain a fresh Clerk-bound API token after the callback, reload,
    // or account change; never let a previously stored OTP token block it.
    void exchangeSession();
    return () => {
      active = false;
      exchangeGenerationRef.current += 1;
      clearRefreshTimer();
      if (reconcileTimer !== undefined) window.clearTimeout(reconcileTimer);
      window.removeEventListener('gp-auth-changed', handleAuthChanged);
      window.removeEventListener('gp-auth-signout-request', handleSignOutIntent);
      window.removeEventListener('gp-auth-session-retry', handleSessionRetry);
    };
  }, [isLoaded, user?.id, queryClient]);

  useEffect(() => {
    const handleSignOutRequest = () => {
      signOutRequestedRef.current = true;
      queryClient.clear();
      void signOut({ redirectUrl: basePath || '/' });
    };
    window.addEventListener('gp-auth-signout-request', handleSignOutRequest);
    return () => window.removeEventListener('gp-auth-signout-request', handleSignOutRequest);
  }, [queryClient, signOut]);

  return null;
}
const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
  },
  variables: {
    colorPrimary: 'hsl(43 74% 56%)',
    colorForeground: 'hsl(210 40% 98%)',
    colorMutedForeground: 'hsl(215 20% 65%)',
    colorDanger: 'hsl(0 84% 60%)',
    colorBackground: 'hsl(222 47% 11%)',
    colorInput: 'hsl(222 47% 8%)',
    colorInputForeground: 'hsl(210 40% 98%)',
    colorNeutral: 'hsl(217 33% 25%)',
    fontFamily: 'Inter, sans-serif',
    borderRadius: '0.75rem',
  },
};

function ClerkRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey!}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/auth/sign-in`}
      signUpUrl={`${basePath}/auth/sign-up`}
      localization={{
        signIn: { start: { title: 'Welcome back', subtitle: 'Sign in to your governance workspace' } },
        signUp: { start: { title: 'Create your account', subtitle: 'Secure access to AI governance evidence' } },
      }}
      routerPush={to => setLocation(stripBase(to))}
      routerReplace={to => setLocation(stripBase(to), { replace: true })}
    >
      <ClerkAuthLifecycle />
      <ClerkSessionNotice />
      <Switch>
        <Route path="/auth/sign-in" component={ClerkSignInPage} />
        <Route path="/auth/sign-in/*?" component={ClerkSignInPage} />
        <Route path="/auth/sign-up" component={ClerkSignUpPage} />
        <Route path="/auth/sign-up/*?" component={ClerkSignUpPage} />
        <Route path="/sign-in/*?" component={ClerkSignInPage} />
        <Route path="/sign-up/*?" component={ClerkSignUpPage} />
        <Route><Router /></Route>
      </Switch>
      <Toaster />
    </ClerkProvider>
  );
}

function Router() {
  return (
    <>
      <Navigation />
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/dashboard">
          {() => <ProtectedRoute component={Dashboard} />}
        </Route>
        <Route path="/registry" component={Registry} />
        <Route path="/packages" component={Packages} />
        <Route path="/verticals" component={Verticals} />
        <Route path="/primitives" component={Primitives} />
        <Route path="/collect" component={Collect} />
        <Route path="/packs" component={RelayPacks} />
        <Route path="/evidence-collection-center" component={EvidenceCollectionCenter} />
        <Route path="/fedramp" component={FedRampEvidence} />
        <Route path="/nerc-cip" component={NercCipEvidence} />
        <Route path="/nist-ai-rmf" component={NistAiRmf} />
        <Route path="/soc2" component={Soc2Evidence} />
        <Route path="/buying-triggers" component={BuyingTriggers} />
        <Route path="/compliance-overview" component={ComplianceOverview} />
        <Route path="/evidence-hub" component={EvidenceHubCenter} />
        <Route path="/hipaa" component={HipaaEvidence} />
        <Route path="/cmmc-l2" component={CmmcEvidence} />
        <Route path="/cmmc-monitor" component={CmmcMonitor} />
        <Route path="/score/:token" component={CmmcScoreCard} />
        <Route path="/nuclear-compliance">
          {() => <ProtectedRoute component={NuclearCompliance} />}
        </Route>
        {/* SpiderClaw compliance suite — require sign-in */}
        <Route path="/live-evidence">
          {() => <ProtectedRoute component={LiveEvidence} />}
        </Route>
        <Route path="/spiderclaw-compliance-portal">
          {() => <ProtectedRoute component={SpiderclawCompliancePortal} />}
        </Route>
        <Route path="/agent-activity">
          {() => <ProtectedRoute component={AgentActivityLedger} />}
        </Route>
        <Route path="/spiderclaw-compliance-repo">
          {() => <ProtectedRoute component={SpiderclawComplianceRepo} />}
        </Route>
        <Route path="/ai-governor">
          {() => <ProtectedRoute component={GuardianGovernor} />}
        </Route>
        <Route path="/compliance-evidence-audit">
          {() => <ProtectedRoute component={ComplianceEvidenceAuditPanel} />}
        </Route>
        <Route path="/zeroclaw-compliance">
          {() => <ProtectedRoute component={ZeroClawCompliance} />}
        </Route>
        <Route path="/compliance-automation">
          {() => <ProtectedRoute component={ComplianceAutomation} />}
        </Route>
        {/* Hak5 Device Intelligence — login-required */}
        <Route path="/hak5-pentest">
          {() => <ProtectedRoute component={Hak5BunnyWizard} />}
        </Route>
        <Route path="/cui-enclave">
          {() => <ProtectedRoute component={CuiEnclave} />}
        </Route>
        {/* New framework evidence pages */}
        <Route path="/pci-dss" component={PciDssEvidence} />
        <Route path="/iso-27001" component={Iso27001Evidence} />
        <Route path="/nist-800-171" component={Nist800171Evidence} />
        <Route path="/gap-analysis" component={GapAnalysis} />
        <Route path="/cato-monitor" component={CatoMonitor} />
        <Route path="/evidence-provenance" component={EvidenceProvenance} />
        <Route path="/executive-report" component={ExecutiveReport} />
        <Route path="/oscal-ssp" component={OscalSsp} />
        <Route path="/assessment-readiness" component={AssessmentReadiness} />
        <Route path="/framework-operations" component={FrameworkOperations} />
        <Route path="/report-studio" component={ReportStudio} />
        <Route path="/geospatial-integration" component={GeospatialIntegration} />
        <Route path="/connection-fabric">
          {() => <ProtectedRoute component={ConnectionFabric} />}
        </Route>
        <Route path="/about" component={About} />
        <Route component={NotFound} />
      </Switch>
      <Footer />
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={basePath}>
          {clerkPubKey
            ? <ClerkRoutes />
            : <>
                <Switch>
                  <Route path="/auth/sign-in" component={ClerkUnavailablePage} />
                  <Route path="/auth/sign-in/*?" component={ClerkUnavailablePage} />
                  <Route path="/auth/sign-up" component={ClerkUnavailablePage} />
                  <Route path="/auth/sign-up/*?" component={ClerkUnavailablePage} />
                  <Route path="/sign-in/*?" component={ClerkUnavailablePage} />
                  <Route path="/sign-up/*?" component={ClerkUnavailablePage} />
                  <Route path="*" component={Router} />
                </Switch>
                <Toaster />
              </>}
        </WouterRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
