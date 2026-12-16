import { useState, useEffect, useRef } from 'react';
import { LocalOperatorGate, isLocalOperatorAccessEnabled } from '@workspace/api-client-react';
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk, useUser } from '@clerk/react';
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
import { observeHandoff, observeProtectedGate } from '@/lib/sessionHandoffDiagnostics';
import { clerkProxyUrlForEnvironment, ClerkExchangeError, SessionStorageError, clerkExchangeFailureMessage, clearToken, decodeTokenPayload, exchangeClerkSession, getToken, hasClerkProviderConfig, setToken, tokenSecondsUntilExpiry } from '@/lib/auth';
import { getApiBase } from '@/lib/api';

import Home from '@/pages/Home';
import Dashboard from '@/pages/Dashboard';
import ProjectGovernance from '@/pages/ProjectGovernance';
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
import EvidenceOrientation from '@/pages/EvidenceOrientation';
import EvidenceWorkspace from '@/pages/EvidenceWorkspace';
import PlatformReadiness from '@/pages/PlatformReadiness';
import JacobEvidence from '@/pages/JacobEvidence';
import NotFound from '@/pages/not-found';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const configuredClerkKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
const deviceOperator = isLocalOperatorAccessEnabled();
const clerkPubKey = !deviceOperator && hasClerkProviderConfig(configuredClerkKey) && configuredClerkKey
  ? (import.meta.env.DEV ? configuredClerkKey : publishableKeyFromHost(window.location.hostname, configuredClerkKey))
  : undefined;
const clerkProxyUrl = clerkProxyUrlForEnvironment(import.meta.env.DEV, import.meta.env.VITE_CLERK_PROXY_URL);
const MAX_CLERK_AUTO_RETRIES = 3;
const CLERK_RETRY_DELAY_MS = 5_000;
// Browsers clamp larger setTimeout delays to ~1 ms. API sessions last 30 days,
// so a long expiry needs bounded checkpoints, not one overflowing timer.
const MAX_SESSION_REFRESH_TIMER_MS = 2_147_483_647;
let clerkSessionFailure: { userId: string; message: string } | null = null;
// A cached bearer alone never proves a fresh browser handoff. Keep the live
// verification across route mounts, but not across reloads or account changes.
let activeVerifiedClerkToken: string | null = null;

function clearClerkSessionFailure(userId?: string) {
  if (!clerkSessionFailure || (userId && clerkSessionFailure.userId !== userId)) return;
  const previous = clerkSessionFailure;
  clerkSessionFailure = null;
  window.dispatchEvent(new CustomEvent('gp-auth-session-status', {
    detail: { userId: previous.userId, message: null },
  }));
}

function retainClerkSessionFailure(userId: string, message: string) {
  clerkSessionFailure = { userId, message };
  window.dispatchEvent(new CustomEvent('gp-auth-session-status', {
    detail: { userId, message },
  }));
}

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || '/'
    : path;
}

/** Wraps a page component — renders a sign-in wall if the user is not logged in. */
function ProtectedRoute({ component: Component, clerkSubject, clerkLoaded = true, clerkMode = false }: {
  component: React.ComponentType;
  clerkSubject?: string;
  clerkLoaded?: boolean;
  clerkMode?: boolean;
}) {
  const [token, setToken] = useState<string | null>(getToken);
  const [verifiedClerkToken, setVerifiedClerkToken] = useState(() => activeVerifiedClerkToken);
  const [modalOpen, setModalOpen] = useState(false);
  const [, setLocation] = useLocation();
  const [exchangeError, setExchangeError] = useState<string | null>(() =>
    clerkLoaded && clerkSubject && clerkSessionFailure?.userId === clerkSubject
      ? clerkSessionFailure.message
      : null,
  );

  useEffect(() => {
    const sync = () => {
      const currentToken = getToken();
      setToken(currentToken);
      setVerifiedClerkToken(activeVerifiedClerkToken);
    };
    sync();
    window.addEventListener('gp-auth-changed', sync);
    window.addEventListener('gp-auth-session-verified', sync);
    const handleError = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; message?: string }>).detail;
      if (!clerkSubject || detail?.userId !== clerkSubject) return;
      setExchangeError(detail.message ?? 'Could not establish a verified API session.');
    };
    const sessionStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; message?: string | null }>).detail;
      if (clerkSubject && detail?.userId === clerkSubject) setExchangeError(detail.message ?? null);
    };
    const clearError = () => {
      if (getToken()) setExchangeError(null);
    };
    window.addEventListener('gp-auth-session-error', handleError);
    window.addEventListener('gp-auth-session-status', sessionStatus);
    window.addEventListener('gp-auth-changed', clearError);
    return () => {
      window.removeEventListener('gp-auth-changed', sync);
      window.removeEventListener('gp-auth-session-verified', sync);
      window.removeEventListener('gp-auth-session-error', handleError);
      window.removeEventListener('gp-auth-session-status', sessionStatus);
      window.removeEventListener('gp-auth-changed', clearError);
    };
  }, [clerkSubject]);

  useEffect(() => {
    setExchangeError(clerkLoaded && clerkSubject && clerkSessionFailure?.userId === clerkSubject
      ? clerkSessionFailure.message
      : null);
  }, [clerkSubject, clerkLoaded]);

  const tokenClaims = token ? decodeTokenPayload(token) : null;
  const validToken = clerkLoaded && !!tokenClaims?.exp && tokenClaims.exp > Math.floor(Date.now() / 1000) &&
    (clerkSubject
      ? tokenClaims.source === 'clerk' && tokenClaims.clerkUserId === clerkSubject && token === verifiedClerkToken
      : !clerkMode || tokenClaims.source !== 'clerk');
  useEffect(() => {
    observeProtectedGate(validToken ? 'ready' : 'waiting');
    return () => observeProtectedGate('not-mounted');
  }, [validToken]);
  if (!validToken) {
    if (deviceOperator) {
      // Shared device gate renews the grant; never show human sign-in here.
      return <div role="status" data-testid="device-session-renewing" className="min-h-[70vh] flex items-center justify-center">Renewing Hub computer access…</div>;
    }
    if (clerkMode && !clerkLoaded) {
      return <div role="status" className="min-h-[70vh] flex items-center justify-center">Checking your signed-in account…</div>;
    }
    if (clerkSubject) {
      return (
        <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 px-4 py-20">
          <h2 className="text-xl font-bold tracking-tight">
            {exchangeError ? 'Verified session unavailable' : 'Finishing sign-in…'}
          </h2>
          {exchangeError && <p role="alert" className="max-w-md text-center text-sm text-red-400">{exchangeError}</p>}
          {!exchangeError && <p role="status" className="text-sm text-muted-foreground">Establishing your verified API session.</p>}
          {exchangeError && <button onClick={() => window.dispatchEvent(new CustomEvent('gp-auth-session-retry'))}
            className="rounded border border-border px-4 py-2 text-sm">Retry session</button>}
          <button onClick={() => window.dispatchEvent(new CustomEvent('gp-auth-signout-request'))}
            className="rounded border border-border px-4 py-2 text-sm">Sign out</button>
        </div>
      );
    }
    if (import.meta.env.VITE_GP_AUTH_MODE === 'local') {
      const localHref = typeof window !== 'undefined' && window.location.pathname.startsWith('/guardian-qs')
        ? '/guardian-qs/local-account'
        : '/local-account';
      return (
        <div className="min-h-[70vh] flex flex-col items-center justify-center gap-6 px-4 py-20">
          <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
            <ShieldCheck className="w-8 h-8 text-primary" />
          </div>
          <div className="text-center space-y-2 max-w-sm">
            <h2 className="text-xl font-bold tracking-tight">Local Hub sign-in required</h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Sign in with your local Hub account to open Evidence Collection offline. No internet or email code is required.
            </p>
          </div>
          <a
            href={localHref}
            className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity"
          >
            Open Local Hub Sign-In
          </a>
        </div>
      );
    }
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-6 px-4 py-20">
        <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
          <ShieldCheck className="w-8 h-8 text-primary" />
        </div>
        <div className="text-center space-y-2 max-w-sm">
          <h2 className="text-xl font-bold tracking-tight">Sign in required</h2>
          <p className="text-muted-foreground text-sm leading-relaxed">
            Sign in to your Guardian Posse account to open this tool. Access remains limited to the projects and evidence you are authorized to see.
          </p>
        </div>
        <button
          onClick={() => clerkPubKey ? setLocation('/sign-in') : setModalOpen(true)}
          className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity"
        >
          Sign In
        </button>
        <SignInModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          clerkEnabled={!!clerkPubKey}
          onClerkSignIn={() => { setModalOpen(false); setLocation('/sign-in'); }}
          onSignedIn={() => { setModalOpen(false); setLocation('/auth/complete', { replace: true }); }}
        />
      </div>
    );
  }

  return <div data-testid="auth-protected-ready"><Component /></div>;
}

function ClerkProtectedRoute({ component }: { component: React.ComponentType }) {
  const { user, isLoaded } = useUser();
  return <ProtectedRoute component={component} clerkSubject={user?.id} clerkLoaded={isLoaded} clerkMode />;
}

function ClerkSignInPage() {
  const { user, isLoaded } = useUser();
  const [, setLocation] = useLocation();
  useEffect(() => {
    if (isLoaded && user?.id) setLocation('/auth/complete', { replace: true });
  }, [isLoaded, user?.id, setLocation]);
  if (isLoaded && user?.id) return <div role="status">Finishing sign-in…</div>;
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-12">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`}
        forceRedirectUrl={`${basePath}/auth/complete`} fallbackRedirectUrl={`${basePath}/auth/complete`} />
    </div>
  );
}

function ClerkSignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-12">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`}
        forceRedirectUrl={`${basePath}/auth/complete`} fallbackRedirectUrl={`${basePath}/auth/complete`} />
    </div>
  );
}

function CompletionStatus({ clerkSubject, clerkLoaded = true, clerkMode = false, signOut }: {
  clerkSubject?: string;
  clerkLoaded?: boolean;
  clerkMode?: boolean;
  signOut?: () => void;
}) {
  const [token, setCurrentToken] = useState(getToken);
  const [error, setError] = useState<string | null>(() =>
    clerkLoaded && clerkSubject && clerkSessionFailure?.userId === clerkSubject
      ? clerkSessionFailure.message
      : null,
  );
  const [, setLocation] = useLocation();

  useEffect(() => {
    const syncToken = () => setCurrentToken(getToken());
    const sessionError = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; message?: string | null }>).detail;
      if (!clerkSubject || detail?.userId !== clerkSubject) return;
      setError(detail.message ?? null);
    };
    window.addEventListener('gp-auth-changed', syncToken);
    window.addEventListener('gp-auth-session-error', sessionError);
    window.addEventListener('gp-auth-session-status', sessionError);
    // The lifecycle may have written the session between render and subscription.
    syncToken();
    return () => {
      window.removeEventListener('gp-auth-changed', syncToken);
      window.removeEventListener('gp-auth-session-error', sessionError);
      window.removeEventListener('gp-auth-session-status', sessionError);
    };
  }, [clerkSubject]);

  useEffect(() => {
    setError(clerkLoaded && clerkSubject && clerkSessionFailure?.userId === clerkSubject
      ? clerkSessionFailure.message
      : null);
  }, [clerkSubject, clerkLoaded]);

  const claims = token ? decodeTokenPayload(token) : null;
  const tokenIsFresh = !!claims?.exp && claims.exp > Math.floor(Date.now() / 1000);
  const verified = clerkLoaded && tokenIsFresh && (
    clerkSubject
      ? claims?.source === 'clerk' && claims.clerkUserId === clerkSubject
      : !clerkMode || claims?.source !== 'clerk'
  );
  const signedOutWithoutSession = clerkLoaded && clerkMode && !clerkSubject && !verified && !error;
  useEffect(() => {
    if (verified) setLocation('/dashboard', { replace: true });
  }, [verified, setLocation]);

  useEffect(() => {
    if (!clerkMode || !clerkLoaded || !clerkSubject || verified || error) return;
    // Also bound waits before an exchange starts (identity reconciliation), not
    // only the request itself. This state must never be an indefinite spinner.
    const timer = window.setTimeout(() => {
      retainClerkSessionFailure(clerkSubject,
        'The verified session handoff did not complete. Retry the session, or sign out and sign in again.');
    }, 20_000);
    return () => window.clearTimeout(timer);
  }, [clerkMode, clerkLoaded, clerkSubject, verified, error]);

  if (verified) return <div role="status">Opening your verified dashboard…</div>;
  if (signedOutWithoutSession) {
    return (
      <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">No active sign-in session</h1>
        <p role="status" className="max-w-md text-sm text-muted-foreground">
          Sign in to establish a verified API session, or return to the public home page.
        </p>
        <button onClick={() => setLocation('/sign-in')}
          className="rounded border border-border px-4 py-2 text-sm">Sign in</button>
        <button onClick={() => setLocation('/', { replace: true })}
          className="rounded border border-border px-4 py-2 text-sm">Public home</button>
      </main>
    );
  }
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-bold">
        {!clerkLoaded ? 'Checking your signed-in account…' : error ? 'Could not finish sign-in' : 'Finishing sign-in…'}
      </h1>
      {!clerkLoaded
        ? <p role="status" className="max-w-md text-sm text-muted-foreground">Waiting for Clerk to confirm the active account.</p>
        : error
        ? <p role="alert" className="max-w-md text-sm text-red-400">{error}</p>
        : <p role="status" className="max-w-md text-sm text-muted-foreground">
            {clerkSubject ? 'Waiting for a verified API session for your signed-in account.' : 'Verifying your sign-in session.'}
          </p>}
      {clerkLoaded && clerkSubject && <button onClick={() => { setError(null); window.dispatchEvent(new CustomEvent('gp-auth-session-retry')); }}
        className="rounded border border-border px-4 py-2 text-sm">Retry session</button>}
      <button onClick={() => {
        if (clerkMode && signOut) signOut();
        else clearToken();
        setLocation('/', { replace: true });
      }} className="rounded border border-border px-4 py-2 text-sm">Sign out</button>
    </main>
  );
}

function ClerkCompletionPage() {
  const { user, isLoaded } = useUser();
  const clerk = useClerk();
  const { signOut } = clerk;
  return <CompletionStatus clerkSubject={user?.id} clerkLoaded={isLoaded} clerkMode signOut={() => {
    clearToken({ requestClerkSignOut: false });
    void signOut({ redirectUrl: basePath || '/' });
  }} />;
}

function OfflineCompletionPage() {
  return <CompletionStatus />;
}

function ClerkHomeRoute() {
  const { user, isLoaded } = useUser();
  return <HomeRoute clerkSubject={user?.id} clerkLoaded={isLoaded} clerkMode />;
}

function OfflineHomeRoute() {
  return <HomeRoute />;
}

function OfflineProtectedRoute({ component }: { component: React.ComponentType }) {
  return <ProtectedRoute component={component} />;
}

function AuthRoute({ clerk, component }: { clerk: boolean; component: React.ComponentType }) {
  return clerk ? <ClerkProtectedRoute component={component} /> : <OfflineProtectedRoute component={component} />;
}

function AuthHomeRoute({ clerk }: { clerk: boolean }) {
  return clerk ? <ClerkHomeRoute /> : <OfflineHomeRoute />;
}

function HomeRoute({ clerkSubject, clerkLoaded = true, clerkMode = false }: {
  clerkSubject?: string;
  clerkLoaded?: boolean;
  clerkMode?: boolean;
}) {
  const [, setLocation] = useLocation();
  const token = getToken();
  const claims = token ? decodeTokenPayload(token) : null;
  const valid = !!claims?.exp && claims.exp > Math.floor(Date.now() / 1000);
  const matchesSubject = clerkSubject
    ? claims?.source === 'clerk' && claims.clerkUserId === clerkSubject
    : !clerkMode || claims?.source !== 'clerk';
  const accepted = clerkLoaded && valid && matchesSubject;
  const shouldComplete = clerkLoaded && !!clerkSubject && !accepted;
  useEffect(() => {
    if (shouldComplete) setLocation('/auth/complete', { replace: true });
    else if (accepted) setLocation('/dashboard', { replace: true });
  }, [shouldComplete, accepted, setLocation]);
  if (!clerkLoaded) return <Home />;
  if (shouldComplete || accepted) return <div role="status">Opening your verified workspace…</div>;
  return <Home />;
}

/** Preserve Clerk's callback suffix and browser state when upgrading legacy auth URLs. */
function LegacyClerkRedirect({ kind }: { kind: 'sign-in' | 'sign-up' }) {
  const [, setLocation] = useLocation();

  useEffect(() => {
    const legacyPath = `${basePath}/auth/${kind}`;
    const pathname = window.location.pathname;
    const suffix = pathname.startsWith(legacyPath) ? pathname.slice(legacyPath.length) : '';
    const target = `/${kind}${suffix}${window.location.search}${window.location.hash}`;
    setLocation(target, { replace: true });
  }, [kind, setLocation]);

  return <div role="status">Redirecting to secure {kind}…</div>;
}

function ClerkUnavailablePage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [, setLocation] = useLocation();
  const isLocalHub = import.meta.env.VITE_GP_AUTH_MODE === 'local';
  if (isLocalHub) {
    const localHref = typeof window !== 'undefined' && window.location.pathname.startsWith('/guardian-qs')
      ? '/guardian-qs/local-account'
      : '/local-account';
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-6 px-4 py-20">
        <div className="max-w-md space-y-3 text-center">
          <h1 className="text-2xl font-bold">Use your local Hub account</h1>
          <p role="status" className="text-sm leading-relaxed text-muted-foreground">
            This Hub runs in offline local mode — email verification codes are not used here. Sign in with your local Hub account instead.
          </p>
        </div>
        <a
          href={localHref}
          className="rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          Open Local Hub Sign-In
        </a>
      </div>
    );
  }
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
      <SignInModal open={modalOpen} onClose={() => setModalOpen(false)} clerkEnabled={false}
        onSignedIn={() => { setModalOpen(false); setLocation('/auth/complete', { replace: true }); }} />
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
          else setLocation('/sign-in');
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
  const clerk = useClerk();
  const { addListener, signOut } = clerk;
  const clerkRef = useRef(clerk);
  clerkRef.current = clerk;
  const { getToken: getClerkToken } = useAuth();
  const getClerkTokenRef = useRef(getClerkToken);
  getClerkTokenRef.current = getClerkToken;
  const { user, isLoaded } = useUser();
  const queryClient = useQueryClient();
  const previousUserIdRef = useRef<string | null | undefined>(undefined);
  const observedClerkUserIdRef = useRef<string | null | undefined>(undefined);
  const [identityRevision, setIdentityRevision] = useState(0);
  const previousExchangeUserIdRef = useRef<string | null | undefined>(undefined);
  const currentClerkUserIdRef = useRef<string | null>(user?.id ?? null);
  const exchangeGenerationRef = useRef(0);
  const exchangeAbortControllerRef = useRef<AbortController | null>(null);
  const clerkSessionTokenRef = useRef<string | null>(null);
  const signOutRequestedRef = useRef(false);
  const retryHandlerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const retry = () => {
      if (signOutRequestedRef.current) return;
      if (retryHandlerRef.current) {
        // An active lifecycle owns its cooldown and in-flight deduplication.
        retryHandlerRef.current();
      } else {
        // Re-arm even when reconciliation returned before installing a handler.
        // The exchange effect still checks the live Clerk account below.
        setIdentityRevision(revision => revision + 1);
      }
    };
    window.addEventListener('gp-auth-session-retry', retry);
    return () => window.removeEventListener('gp-auth-session-retry', retry);
  }, []);

  useEffect(() => {
    if (previousUserIdRef.current === undefined) previousUserIdRef.current = user?.id ?? null;
    const unsubscribe = addListener(({ user: changedUser }) => {
      const userId = changedUser?.id ?? null;
      observedClerkUserIdRef.current = userId;
      currentClerkUserIdRef.current = userId;
      if (previousUserIdRef.current !== undefined && previousUserIdRef.current !== userId) {
        observeHandoff('sdk-account-transition');
        queryClient.clear();
        clearClerkSessionFailure();
        exchangeGenerationRef.current += 1;
        if (exchangeAbortControllerRef.current) observeHandoff('exchange-cancelled');
        exchangeAbortControllerRef.current?.abort();
        exchangeAbortControllerRef.current = null;
        clearToken({ requestClerkSignOut: false });
        // React can batch A -> null -> A into the same final useUser ID.
        // Recreate the exchange effect even then: its cancelled request may
        // otherwise retain a local in-flight latch forever.
        setIdentityRevision(revision => revision + 1);
      }
      previousUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  useEffect(() => {
    if (!isLoaded) {
      observeHandoff('waiting-for-clerk');
      return;
    }
    const userId = user?.id ?? null;
    // SDK notifications can precede React's useUser render. Never overwrite
    // the newer SDK identity with a stale hook value while reconciling.
    if (observedClerkUserIdRef.current !== undefined &&
        observedClerkUserIdRef.current !== userId) {
      // The listener snapshot can itself lag the hook (e.g. initial null
      // emission during SDK loading). Resolve disagreement with Clerk's live
      // resource, never permanently latch on an old notification or trust a
      // stale React render over a newer SDK account.
      if ((clerkRef.current.user?.id ?? null) !== userId) {
        observeHandoff('identity-reconciliation-deferred');
        return;
      }
      observedClerkUserIdRef.current = userId;
      previousUserIdRef.current = userId;
    }
    // A same-account SDK bounce must not undo an intentional sign-out.
    // A confirmed signed-out render (or a different account) may start a new
    // lifecycle later; merely restoring the previous subject may not.
    if (userId && signOutRequestedRef.current && previousExchangeUserIdRef.current === userId) return;
    currentClerkUserIdRef.current = userId;
    const changedAccount = previousExchangeUserIdRef.current !== undefined &&
      previousExchangeUserIdRef.current !== userId;
    if (changedAccount) {
      queryClient.clear();
      clearClerkSessionFailure();
      exchangeAbortControllerRef.current?.abort();
      exchangeAbortControllerRef.current = null;
      clearToken({ requestClerkSignOut: false });
    }
    previousExchangeUserIdRef.current = userId;

    if (!userId) {
      observeHandoff('signed-out');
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

    let retryNotBefore = 0;
    const exchangeSession = async () => {
      if (!active || signOutRequestedRef.current || exchangeInFlight || currentClerkUserIdRef.current !== userId) return;
      const retryWaitMs = retryNotBefore - Date.now();
      if (retryWaitMs > 0) {
        clearRefreshTimer();
        refreshTimer = window.setTimeout(() => {
          refreshTimer = undefined;
          void exchangeSession();
        }, retryWaitMs);
        return;
      }
      exchangeInFlight = true;
      retriesStopped = false;
      const requestGeneration = ++exchangeGenerationRef.current;
      const requestController = new AbortController();
      exchangeAbortControllerRef.current = requestController;
      const isCurrentRequest = () =>
        active &&
        !signOutRequestedRef.current &&
        exchangeGenerationRef.current === requestGeneration &&
        currentClerkUserIdRef.current === userId &&
        user?.id === userId;
      clearRefreshTimer();
      clerkSessionTokenRef.current = null;
      activeVerifiedClerkToken = null;
      try {
        // Storage can be denied in an embedded/private browser. Keep cleanup
        // inside the bounded failure path, not before its try/finally.
        clearToken({ requestClerkSignOut: false });
        observeHandoff('requesting-clerk-credential');
        const token = await exchangeClerkSession(
          getApiBase(), requestController.signal, () => getClerkTokenRef.current({ skipCache: true }),
        );
        if (!isCurrentRequest()) return;
        const claims = decodeTokenPayload(token);
        if (claims?.source !== 'clerk' || claims.clerkUserId !== userId) {
          throw new ClerkExchangeError(403, 'clerk_subject_mismatch');
        }
        clerkSessionTokenRef.current = token;
        activeVerifiedClerkToken = token;
        window.dispatchEvent(new Event('gp-auth-session-verified'));
        clearClerkSessionFailure(userId);
        setToken(token);
        observeHandoff('session-stored');
        automaticRetryCount = 0;
        retryNotBefore = 0;
      } catch (error) {
        if (isCurrentRequest()) {
          clerkSessionTokenRef.current = null;
          // Do not let cleanup hide the original failure or leave the UI pending.
          try { clearToken({ requestClerkSignOut: false }); } catch { /* Report below; never accept the failed session. */ }
          const status = error instanceof ClerkExchangeError ? error.status : undefined;
          const retryable = !(error instanceof SessionStorageError) &&
            (status === undefined || status === 408 || status === 429 || status >= 500);
          const retryAfterMs = typeof error === 'object' && error !== null &&
            'retryAfterMs' in error && typeof error.retryAfterMs === 'number'
            ? error.retryAfterMs
            : null;
          if (retryAfterMs !== null && retryAfterMs >= 0) {
            retryNotBefore = Math.max(retryNotBefore, Date.now() + retryAfterMs);
          }
          if (retryable && automaticRetryCount < MAX_CLERK_AUTO_RETRIES) {
            observeHandoff('retry-scheduled');
            retainClerkSessionFailure(userId, status === 408
              ? 'The sign-in request timed out. Retrying automatically; you can also sign out and try again.'
              : 'The API session is temporarily unavailable. Retrying automatically.');
            automaticRetryCount += 1;
            clearRefreshTimer();
            refreshTimer = window.setTimeout(() => {
              refreshTimer = undefined;
              if (active && !signOutRequestedRef.current &&
                currentClerkUserIdRef.current === userId && user?.id === userId) void exchangeSession();
            }, retryNotBefore > Date.now()
              ? Math.max(CLERK_RETRY_DELAY_MS, retryNotBefore - Date.now())
              : CLERK_RETRY_DELAY_MS);
          } else {
            observeHandoff('exchange-failed');
            retriesStopped = true;
            const message = clerkExchangeFailureMessage(error);
            retainClerkSessionFailure(userId, message);
            window.dispatchEvent(new CustomEvent('gp-auth-session-error', { detail: { userId, message } }));
          }
        }
      } finally {
        if (exchangeAbortControllerRef.current === requestController) {
          exchangeAbortControllerRef.current = null;
        }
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
      const refreshWaitMs = Math.max(0, (secondsUntilExpiry - 60) * 1000);
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        if (refreshWaitMs > MAX_SESSION_REFRESH_TIMER_MS) scheduleRefresh();
        else void exchangeSession();
      }, Math.min(refreshWaitMs, MAX_SESSION_REFRESH_TIMER_MS));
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
      clearClerkSessionFailure(userId);
      automaticRetryCount = 0;
      retriesStopped = false;
      clearRefreshTimer();
      void exchangeSession();
    };
    const handleSignOutIntent = () => {
      signOutRequestedRef.current = true;
      clearClerkSessionFailure(userId);
      exchangeGenerationRef.current += 1;
      exchangeAbortControllerRef.current?.abort();
      exchangeAbortControllerRef.current = null;
      exchangeInFlight = false;
      clerkSessionTokenRef.current = null;
      clearRefreshTimer();
      if (reconcileTimer !== undefined) window.clearTimeout(reconcileTimer);
      reconcileTimer = undefined;
    };

    window.addEventListener('gp-auth-changed', handleAuthChanged);
    window.addEventListener('gp-auth-signout-request', handleSignOutIntent);
    retryHandlerRef.current = handleSessionRetry;
    // Always obtain a fresh Clerk-bound API token after the callback, reload,
    // or account change; never let a previously stored OTP token block it.
    void exchangeSession();
    return () => {
      active = false;
      if (exchangeAbortControllerRef.current) observeHandoff('exchange-cancelled');
      exchangeGenerationRef.current += 1;
      exchangeAbortControllerRef.current?.abort();
      exchangeAbortControllerRef.current = null;
      clearRefreshTimer();
      if (reconcileTimer !== undefined) window.clearTimeout(reconcileTimer);
      window.removeEventListener('gp-auth-changed', handleAuthChanged);
      window.removeEventListener('gp-auth-signout-request', handleSignOutIntent);
      if (retryHandlerRef.current === handleSessionRetry) retryHandlerRef.current = null;
    };
  }, [isLoaded, user?.id, queryClient, identityRevision]);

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
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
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
        <Route path="/auth/sign-in/*?" component={() => <LegacyClerkRedirect kind="sign-in" />} />
        <Route path="/auth/sign-up/*?" component={() => <LegacyClerkRedirect kind="sign-up" />} />
        <Route path="/auth/complete" component={ClerkCompletionPage} />
        <Route path="/sign-in/*?" component={ClerkSignInPage} />
        <Route path="/sign-up/*?" component={ClerkSignUpPage} />
        <Route><Router clerkMode /></Route>
      </Switch>
      <Toaster />
    </ClerkProvider>
  );
}

function Router({ clerkMode = false }: { clerkMode?: boolean }) {
  return (
    <>
      <Navigation />
      <Switch>
        <Route path="/" component={() => <AuthHomeRoute clerk={clerkMode} />} />
        <Route path="/start" component={Home} />
        {!clerkMode && <Route path="/auth/complete" component={OfflineCompletionPage} />}
        <Route path="/dashboard">
          {() => <AuthRoute clerk={clerkMode} component={Dashboard} />}
        </Route>
        <Route path="/project-governance">
          {() => <AuthRoute clerk={clerkMode} component={ProjectGovernance} />}
        </Route>
        <Route path="/evidence" component={EvidenceOrientation} />
        <Route path="/evidence/workspace">
          {() => <AuthRoute clerk={clerkMode} component={EvidenceWorkspace} />}
        </Route>
        <Route path="/platform-readiness" component={PlatformReadiness} />
        <Route path="/registry" component={Registry} />
        <Route path="/packages" component={Packages} />
        <Route path="/verticals" component={Verticals} />
        <Route path="/primitives" component={Primitives} />
        <Route path="/collect">
          {() => <AuthRoute clerk={clerkMode} component={Collect} />}
        </Route>
        <Route path="/packs" component={RelayPacks} />
        <Route path="/evidence-collection-center">
          {() => <AuthRoute clerk={clerkMode} component={EvidenceCollectionCenter} />}
        </Route>
        <Route path="/fedramp" component={FedRampEvidence} />
        <Route path="/nerc-cip" component={NercCipEvidence} />
        <Route path="/nist-ai-rmf" component={NistAiRmf} />
        <Route path="/soc2" component={Soc2Evidence} />
        <Route path="/buying-triggers" component={BuyingTriggers} />
        <Route path="/compliance-overview" component={ComplianceOverview} />
        <Route path="/evidence-hub">
          {() => <AuthRoute clerk={clerkMode} component={EvidenceHubCenter} />}
        </Route>
        <Route path="/hipaa" component={HipaaEvidence} />
        <Route path="/cmmc-l2">
          {() => <AuthRoute clerk={clerkMode} component={CmmcEvidence} />}
        </Route>
        <Route path="/cmmc-monitor" component={CmmcMonitor} />
        <Route path="/score/:token" component={CmmcScoreCard} />
        <Route path="/nuclear-compliance">
          {() => <AuthRoute clerk={clerkMode} component={NuclearCompliance} />}
        </Route>
        {/* SpiderClaw compliance suite — require sign-in */}
        <Route path="/live-evidence">
          {() => <AuthRoute clerk={clerkMode} component={LiveEvidence} />}
        </Route>
        <Route path="/spiderclaw-compliance-portal">
          {() => <AuthRoute clerk={clerkMode} component={SpiderclawCompliancePortal} />}
        </Route>
        <Route path="/agent-activity">
          {() => <AuthRoute clerk={clerkMode} component={AgentActivityLedger} />}
        </Route>
        <Route path="/spiderclaw-compliance-repo">
          {() => <AuthRoute clerk={clerkMode} component={SpiderclawComplianceRepo} />}
        </Route>
        <Route path="/ai-governor">
          {() => <AuthRoute clerk={clerkMode} component={GuardianGovernor} />}
        </Route>
        <Route path="/compliance-evidence-audit">
          {() => <AuthRoute clerk={clerkMode} component={ComplianceEvidenceAuditPanel} />}
        </Route>
        <Route path="/zeroclaw-compliance">
          {() => <AuthRoute clerk={clerkMode} component={ZeroClawCompliance} />}
        </Route>
        <Route path="/compliance-automation">
          {() => <AuthRoute clerk={clerkMode} component={ComplianceAutomation} />}
        </Route>
        {/* Hak5 Device Intelligence — login-required */}
        <Route path="/hak5-pentest">
          {() => <AuthRoute clerk={clerkMode} component={Hak5BunnyWizard} />}
        </Route>
        <Route path="/cui-enclave">
          {() => <AuthRoute clerk={clerkMode} component={CuiEnclave} />}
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
          {() => <AuthRoute clerk={clerkMode} component={ConnectionFabric} />}
        </Route>
        <Route path="/jacob">
          {() => <AuthRoute clerk={clerkMode} component={JacobEvidence} />}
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
    <LocalOperatorGate apiUrl={`${window.location.origin}/api`} appName="AI Governance Evidence">
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={basePath}>
          {clerkPubKey
            ? <ClerkRoutes />
            : <>
                <Switch>
                  <Route path="/auth/sign-in/*?" component={() => <LegacyClerkRedirect kind="sign-in" />} />
                  <Route path="/auth/sign-up/*?" component={() => <LegacyClerkRedirect kind="sign-up" />} />
                  <Route path="/sign-in/*?" component={ClerkUnavailablePage} />
                  <Route path="/sign-up/*?" component={ClerkUnavailablePage} />
                  <Route path="*" component={() => <Router />} />
                </Switch>
                <Toaster />
              </>}
        </WouterRouter>
      </TooltipProvider>
    </QueryClientProvider>
    </LocalOperatorGate>
  );
}

export default App;
