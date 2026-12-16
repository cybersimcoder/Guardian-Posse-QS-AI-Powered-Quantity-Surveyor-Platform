import { createContext, useContext, useEffect, useRef, useState } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk, useUser } from "@clerk/react";
import { CloudLocalAccountGate, isCloudLocalAccountBuild } from "@workspace/api-client-react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { deviceOperator } from "@/lib/device-mode";
import { DeviceAccountNotice } from "@/components/DeviceAccountNotice";
import { PaywallGate } from "./components/PaywallGate";
import { shadcn } from "@clerk/themes";
import { Switch, Route, Router as WouterRouter, Redirect, useLocation } from "wouter";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SdvosbBadge } from "@/components/SdvosbBadge";
import { setSession, clearSession } from "@/lib/auth";
import { exchangeWorkspaceSession } from "@/lib/session-exchange";
import { API_BASE } from "@/lib/api";
import NotFound from "@/pages/not-found";

import Home from "@/pages/Home";
import OfflineRecruitingEntry from "@/pages/OfflineRecruitingEntry";
import Jobs from "@/pages/Jobs";
import Legal from "@/pages/legal";
import Match from "@/pages/Match";
import Vertical from "@/pages/Vertical";
import Bundle from "@/pages/Bundle";
import HowItWorks from "@/pages/HowItWorks";
import Scouts from "@/pages/app/Scouts";
import ScoutDetail from "@/pages/app/ScoutDetail";
import { LegacyInboxRedirect } from "@/pages/app/DraftReviews";
import Sources from "@/pages/app/Sources";
import Feedback from "@/pages/app/Feedback";
import Finder from "@/pages/app/Finder";
import Pipeline from "@/pages/app/Pipeline";
import ResumeVault from "@/pages/app/ResumeVault";
import StaffedEmployees from "@/pages/app/StaffedEmployees";
import Scorecard from "@/pages/app/Scorecard";
import Calls from "@/pages/app/Calls";
import MoodBoards from "@/pages/app/MoodBoards";
import MoodBoard from "@/pages/app/MoodBoard";
import CandidatePacks from "@/pages/app/CandidatePacks";
import CandidatePack from "@/pages/app/CandidatePack";
import ComplianceBrief from "@/pages/app/ComplianceBrief";
import SpiderClawPage from "@/pages/app/SpiderClaw";
import SpiderClawDeploy from "@/pages/app/SpiderClawDeploy";
import SpiderClawPosture from "@/pages/app/SpiderClawPosture";
import SpiderClawOps from "@/pages/app/SpiderClawOps";
import SpiderClawPipeline from "@/pages/app/SpiderClawPipeline";
import BrownAi from "@/pages/BrownAi";
import AiRiskRegister from "@/pages/app/AiRiskRegister";
import MorningBrief from "@/pages/app/MorningBrief";
import DraftReviews from "@/pages/app/DraftReviews";
import Readiness from "@/pages/app/Readiness";
import PersonalFunnel from "@/pages/app/PersonalFunnel";

const queryClient = new QueryClient();

const clerkPubKey = import.meta.env.DEV ? import.meta.env.VITE_CLERK_PUBLISHABLE_KEY : publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

// Managed configuration supplies the proxy only where it is supported.
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL || undefined;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

// No key means a configuration screen, never anonymous recruiting access.

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/favicon.svg`,
  },
  variables: {
    colorPrimary: "hsl(var(--primary))",
    colorForeground: "hsl(0 0% 100%)",
    colorMutedForeground: "hsl(210 30% 97%)",
    colorDanger: "hsl(0 84% 60%)",
    colorBackground: "hsl(var(--card))",
    colorInput: "hsl(var(--muted))",
    colorInputForeground: "hsl(0 0% 100%)",
    colorNeutral: "hsl(var(--border))",
    fontFamily: "'Raleway', sans-serif",
    borderRadius: "0.375rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-card rounded-2xl w-[420px] max-w-full overflow-hidden border border-border shadow-sm",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-[hsl(0_0%_100%)] font-serif",
    headerSubtitle: "text-[hsl(210_30%_97%)]",
    socialButtonsBlockButtonText: "text-[hsl(0_0%_100%)]",
    formFieldLabel: "text-[hsl(0_0%_100%)]",
    footerActionLink: "text-primary font-medium",
    footerActionText: "text-[hsl(210_30%_97%)]",
    dividerText: "text-[hsl(210_30%_97%)]",
    identityPreviewEditButton: "text-primary",
    formFieldSuccessText: "text-[hsl(0_0%_100%)]",
    alertText: "text-[hsl(0_0%_100%)]",
    logoImage: "h-9 w-auto",
    formButtonPrimary: "bg-primary hover:bg-primary/90 text-primary-foreground",
    formFieldInput: "bg-muted border-border text-[hsl(0_0%_100%)]",
  },
};

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center gap-8 ts-pcm-grid bg-background px-4 py-12 overflow-hidden">
      <div className="pointer-events-none absolute inset-0 opacity-[0.04]" style={{
        backgroundImage: "linear-gradient(to right, rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.5) 1px, transparent 1px)",
        backgroundSize: "40px 40px",
      }} />
      <div className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/10 blur-[140px] rounded-full" />

      <a href={basePath || "/"} className="relative z-10 flex flex-col items-center gap-2 text-center">
        <img src={`${basePath}/guardian-posse-logo.png`} alt="Guardian Posse" className="w-12 h-12 object-contain" />
        <span className="font-serif font-semibold text-xl tracking-tight text-white">Jacob Talent Scout</span>
        <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-white/50">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          Guardian Posse™ · AI Recruiting Platform
        </span>
      </a>

      <div className="relative z-10 w-full max-w-[420px]">{children}</div>
      <SdvosbBadge className="relative z-10" />
    </div>
  );
}

function ClerkLoadingCard({ delayed }: { delayed: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="w-[420px] max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-card px-8 py-9 text-center shadow-sm"
    >
      <div className="mx-auto mb-5 h-10 w-10 rounded-xl border border-[hsl(186_100%_50%)]/30 bg-primary/10 p-2">
        <img src={`${basePath}/favicon.svg`} alt="" className="h-full w-full object-contain" />
      </div>
      <h1 className="font-serif text-xl font-semibold text-white">
        {delayed ? "Secure sign-in is taking longer than expected" : "Loading secure sign-in"}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-white/65">
        {delayed
          ? "The authentication service may be restarting. Retry now, or return to the public job board while it comes back online."
          : "Connecting to the protected Talent Scout workspace…"}
      </p>
      {delayed ? (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex-1 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            Retry sign-in
          </button>
          <a
            href={`${basePath}/jobs`}
            className="flex-1 rounded-md border border-white/15 px-4 py-2.5 text-sm font-semibold text-white/80 transition-colors hover:border-white/30 hover:text-white"
          >
            Browse jobs
          </a>
        </div>
      ) : (
        <div className="mx-auto mt-6 h-1.5 w-36 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-primary" />
        </div>
      )}
    </div>
  );
}

function SignInPage() {
  const { isLoaded } = useUser();
  const [delayed, setDelayed] = useState(false);

  useEffect(() => {
    if (isLoaded) return;
    const timeout = window.setTimeout(() => setDelayed(true), 8_000);
    return () => window.clearTimeout(timeout);
  }, [isLoaded]);

  return (
    <AuthShell>
      {!isLoaded && <ClerkLoadingCard delayed={delayed} />}
      <div className={isLoaded ? "block" : "hidden"}>
        <SignIn
          routing="path"
          path={`${basePath}/sign-in`}
          signUpUrl={`${basePath}/sign-up`}
          forceRedirectUrl={`${basePath}/app/morning-brief`}
        />
      </div>
    </AuthShell>
  );
}

function SignUpPage() {
  const { isLoaded } = useUser();
  const [delayed, setDelayed] = useState(false);

  useEffect(() => {
    if (isLoaded) return;
    const timeout = window.setTimeout(() => setDelayed(true), 8_000);
    return () => window.clearTimeout(timeout);
  }, [isLoaded]);

  return (
    <AuthShell>
      {!isLoaded && <ClerkLoadingCard delayed={delayed} />}
      <div className={isLoaded ? "block" : "hidden"}>
        <SignUp
          routing="path"
          path={`${basePath}/sign-up`}
          signInUrl={`${basePath}/sign-in`}
          forceRedirectUrl={`${basePath}/app/morning-brief`}
        />
      </div>
    </AuthShell>
  );
}

type ApiSessionState = { userId: string | null; status: "idle" | "pending" | "ready" | "error"; error?: string };
const ApiSessionContext = createContext<{
  state: ApiSessionState;
  retry: () => void;
}>({ state: { userId: null, status: "idle" }, retry: () => {} });

function ClerkSessionBridge({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser();
  const [state, setState] = useState<ApiSessionState>({ userId: null, status: "idle" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isLoaded) return;
    clearSession();
    if (!user?.id) {
      setState({ userId: null, status: "idle" });
      return;
    }
    let active = true;
    const controller = new AbortController();
    const userId = user.id;
    setState({ userId, status: "pending" });
    exchangeWorkspaceSession(API_BASE.replace(/\/$/, ""), controller.signal)
      .then((data) => {
        if (!active) return;
        if (typeof data?.token !== "string" || typeof data?.email !== "string" || typeof data?.isAdmin !== "boolean") {
          throw new Error("Session exchange returned an invalid response");
        }
        setSession({ token: data.token, email: data.email, isAdmin: data.isAdmin });
        setState({ userId, status: "ready" });
      })
      .catch((error: unknown) => {
        if (active) setState({ userId, status: "error",
          error: error instanceof Error ? error.message : "Workspace session unavailable." });
      });
    return () => { active = false; controller.abort(); };
  }, [isLoaded, user?.id, attempt]);

  return (
    <ApiSessionContext.Provider value={{ state, retry: () => setAttempt(n => n + 1) }}>
      {children}
    </ApiSessionContext.Provider>
  );
}

function WaitingForClerk() {
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setDelayed(true), 8_000);
    return () => window.clearTimeout(timer);
  }, []);
  return <AuthShell><ClerkLoadingCard delayed={delayed} /></AuthShell>;
}

function Protected({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser();
  const { state, retry } = useContext(ApiSessionContext);

  if (!isLoaded) return <WaitingForClerk />;

  if (!user) {
    const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
    const next = window.location.pathname.replace(base, "") + window.location.search;
    const dest = next && next !== "/sign-in" ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in";
    return <Redirect to={dest} />;
  }

  if (state.userId !== user.id || state.status === "idle" || state.status === "pending") {
    return <div role="status" className="p-8 text-center text-muted-foreground">Verifying your workspace session…</div>;
  }
  if (state.status === "error") {
    return (
      <div role="alert" className="mx-auto max-w-lg p-8 text-center">
        <h1 className="text-xl font-semibold">Your sign-in could not be verified by the workspace</h1>
        <p className="mt-2 text-sm text-muted-foreground">{state.error || "Your account is signed in, but the API session is unavailable. Please retry."}</p>
        <button type="button" className="mt-5 rounded-md bg-primary px-4 py-2 text-primary-foreground" onClick={retry}>
          Retry verification
        </button>
      </div>
    );
  }

  return (
    <PaywallGate productKey="talent-scout" incrementOnMount>
      {children}
    </PaywallGate>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        qc.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, qc]);

  return null;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/offline-recruiting" component={OfflineRecruitingEntry} />
      <Route path="/jobs" component={Jobs} />
      <Route path="/match" component={Match} />
      <Route path="/legal" component={Legal} />
      <Route path="/vertical/:slug">{(params) => <Vertical slug={params.slug} />}</Route>
      <Route path="/compliance-and-cleared-hiring" component={Bundle} />
      <Route path="/bundle" component={Bundle} />
      <Route path="/how-it-works" component={HowItWorks} />
      <Route path="/brown-ai" component={BrownAi} />
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      <Route path="/app">{() => <Redirect to="/app/morning-brief" />}</Route>
      <Route path="/app/scouts">{() => <Protected><Scouts /></Protected>}</Route>
      <Route path="/app/my-funnel/:view">{params => <Protected><PersonalFunnel view={params.view} /></Protected>}</Route>
      <Route path="/app/scouts/:id">{(params) => <Protected><ScoutDetail id={Number(params.id)} /></Protected>}</Route>
      <Route path="/app/inbox">{() => <Protected><LegacyInboxRedirect /></Protected>}</Route>
      <Route path="/app/reviews">{() => <Protected><DraftReviews /></Protected>}</Route>
      <Route path="/app/readiness">{() => <Protected><Readiness /></Protected>}</Route>
      <Route path="/app/sources">{() => <Protected><Sources /></Protected>}</Route>
      <Route path="/app/feedback">{() => <Protected><Feedback /></Protected>}</Route>
      <Route path="/app/finder">{() => <Protected><Finder /></Protected>}</Route>
      <Route path="/app/pipeline">{() => <Protected><Pipeline /></Protected>}</Route>
      <Route path="/app/employees">{() => <Protected><StaffedEmployees /></Protected>}</Route>
      <Route path="/app/vault">{() => <Protected><ResumeVault /></Protected>}</Route>
      <Route path="/app/scorecard">{() => <Protected><Scorecard /></Protected>}</Route>
      <Route path="/app/morning-brief">{() => <Protected><MorningBrief /></Protected>}</Route>
      <Route path="/app/calls">{() => <Protected><Calls /></Protected>}</Route>
      <Route path="/app/mood-boards">{() => <Protected><MoodBoards /></Protected>}</Route>
      <Route path="/app/mood-boards/:id">{(params) => <Protected><MoodBoard id={Number(params.id)} /></Protected>}</Route>
      <Route path="/app/candidate-packs">{() => <Protected><CandidatePacks /></Protected>}</Route>
      <Route path="/app/candidate-packs/:id">{(params) => <Protected><CandidatePack id={Number(params.id)} /></Protected>}</Route>
      <Route path="/app/compliance-brief">{() => <Protected><ComplianceBrief /></Protected>}</Route>
      <Route path="/app/spiderclaw">{() => <Protected><SpiderClawPage /></Protected>}</Route>
      <Route path="/app/spiderclaw-deploy">{() => <Protected><SpiderClawDeploy /></Protected>}</Route>
      <Route path="/app/spiderclaw-posture">{() => <Protected><SpiderClawPosture /></Protected>}</Route>
      <Route path="/app/spiderclaw-ops">{() => <Protected><SpiderClawOps /></Protected>}</Route>
      <Route path="/app/spiderclaw-pipeline">{() => <Protected><SpiderClawPipeline /></Protected>}</Route>
      <Route path="/app/risk-register">{() => <Protected><AiRiskRegister /></Protected>}</Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey!}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: "Access Jacob Talent Scout",
            subtitle: "Sign in to manage your recruiting scouts",
          },
        },
        signUp: {
          start: {
            title: "Create your account",
            subtitle: "Start finding and tracking top talent",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <ClerkQueryClientCacheInvalidator />
          <ClerkSessionBridge><Router /></ClerkSessionBridge>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function DeviceRouter() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/offline-recruiting" component={OfflineRecruitingEntry} />
      <Route path="/jobs" component={Jobs} />
      <Route path="/match" component={Match} />
      <Route path="/legal" component={Legal} />
      <Route path="/vertical/:slug">{(params) => <Vertical slug={params.slug} />}</Route>
      <Route path="/compliance-and-cleared-hiring" component={Bundle} />
      <Route path="/bundle" component={Bundle} />
      <Route path="/how-it-works" component={HowItWorks} />
      <Route path="/brown-ai" component={BrownAi} />
      <Route path="/sign-in/*?" component={DeviceAccountNotice} />
      <Route path="/sign-up/*?" component={DeviceAccountNotice} />
      <Route path="/app/readiness" component={DeviceAccountNotice} />
      <Route path="/app/*?" component={DeviceAccountNotice} />
      <Route component={NotFound} />
    </Switch>
  );
}

/** Hub computer: public surfaces render outside Clerk; /app/* is a restricted notice. */
export function DeviceApp() {
  return (
    <WouterRouter base={basePath}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <a href={`${basePath}/offline-recruiting`} className="block border-b px-6 py-3 text-sm font-semibold">
            Offline recruiting: résumé profiles, role matching, and unsent drafts with LSOA + CRM
          </a>
          <DeviceRouter />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </WouterRouter>
  );
}

function App() {
  if (deviceOperator || isCloudLocalAccountBuild()) return <DeviceApp />;
  if (!clerkPubKey) return <main className="mx-auto max-w-xl space-y-4 p-8" role="status">
    <h1 className="text-2xl font-semibold">Talent Scout needs cloud login</h1>
    <p>Recruiting accounts and protected records require a configured Clerk identity.
      A local Hub account does not transfer ownership or unlock these records.</p>
    <p>Local Hub sign-in remains available in Guardian QS under Local account setup / sign-in.
      Ask the administrator to configure cloud login securely.</p>
    <button onClick={() => window.location.reload()}>Retry after configuration is restored</button>
  </main>;
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default function CloudReadyApp() {
  return <CloudLocalAccountGate appName="Kojie Talent Scout" queryClient={queryClient}><App /></CloudLocalAccountGate>;
}
