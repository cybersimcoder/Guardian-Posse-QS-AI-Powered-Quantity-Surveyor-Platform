import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk, useUser } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { Switch, Route, Router as WouterRouter, Redirect, useLocation } from "wouter";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SdvosbBadge } from "@/components/SdvosbBadge";
import { isAdminEmail } from "@workspace/admin-emails";
import NotFound from "@/pages/not-found";

import Home from "@/pages/Home";
import Jobs from "@/pages/Jobs";
import Legal from "@/pages/legal";
import Match from "@/pages/Match";
import Vertical from "@/pages/Vertical";
import Bundle from "@/pages/Bundle";
import HowItWorks from "@/pages/HowItWorks";
import Scouts from "@/pages/app/Scouts";
import ScoutDetail from "@/pages/app/ScoutDetail";
import Inbox from "@/pages/app/Inbox";
import Sources from "@/pages/app/Sources";
import Feedback from "@/pages/app/Feedback";
import Finder from "@/pages/app/Finder";
import Pipeline from "@/pages/app/Pipeline";
import ResumeVault from "@/pages/app/ResumeVault";
import Scorecard from "@/pages/app/Scorecard";
import Calls from "@/pages/app/Calls";
import MoodBoards from "@/pages/app/MoodBoards";
import MoodBoard from "@/pages/app/MoodBoard";

const queryClient = new QueryClient();

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/favicon.svg`,
  },
  variables: {
    colorPrimary: "hsl(186 100% 50%)",
    colorForeground: "hsl(0 0% 100%)",
    colorMutedForeground: "hsl(210 30% 88%)",
    colorDanger: "hsl(0 84% 60%)",
    colorBackground: "hsl(211 60% 14%)",
    colorInput: "hsl(205 45% 16%)",
    colorInputForeground: "hsl(0 0% 100%)",
    colorNeutral: "hsl(200 45% 22%)",
    fontFamily: "'Raleway', sans-serif",
    borderRadius: "0.375rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[hsl(211_60%_14%)] rounded-2xl w-[420px] max-w-full overflow-hidden border border-[hsl(200_45%_22%)] shadow-sm",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-[hsl(0_0%_100%)] font-serif",
    headerSubtitle: "text-[hsl(210_30%_88%)]",
    socialButtonsBlockButtonText: "text-[hsl(0_0%_100%)]",
    formFieldLabel: "text-[hsl(0_0%_100%)]",
    footerActionLink: "text-[hsl(186_100%_50%)] font-medium",
    footerActionText: "text-[hsl(210_30%_88%)]",
    dividerText: "text-[hsl(210_30%_88%)]",
    identityPreviewEditButton: "text-[hsl(186_100%_50%)]",
    formFieldSuccessText: "text-[hsl(0_0%_100%)]",
    alertText: "text-[hsl(0_0%_100%)]",
    logoImage: "h-9 w-auto",
    formButtonPrimary: "bg-[hsl(186_100%_50%)] hover:bg-[hsl(186_100%_50%)]/90 text-[hsl(211_76%_10%)]",
    formFieldInput: "bg-[hsl(205_45%_16%)] border-[hsl(200_45%_22%)] text-[hsl(0_0%_100%)]",
  },
};

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center gap-8 bg-[hsl(211_60%_10%)] px-4 py-12 overflow-hidden">
      <div className="pointer-events-none absolute inset-0 opacity-[0.04]" style={{
        backgroundImage: "linear-gradient(to right, rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.5) 1px, transparent 1px)",
        backgroundSize: "40px 40px",
      }} />
      <div className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[hsl(186_100%_50%)]/10 blur-[140px] rounded-full" />

      <a href={basePath || "/"} className="relative z-10 flex flex-col items-center gap-2 text-center">
        <img src={`${basePath}/favicon.svg`} alt="Kojie Talent Scout" className="w-12 h-12 object-contain" />
        <span className="font-serif font-semibold text-xl tracking-tight text-white">Kojie Talent Scout</span>
        <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-white/50">
          <span className="h-1.5 w-1.5 rounded-full bg-[hsl(186_100%_50%)] animate-pulse motion-reduce:animate-none" />
          Guardian Posse™ · Admin-Only Early Access
        </span>
      </a>

      <div className="relative z-10">{children}</div>
      <SdvosbBadge className="relative z-10" />
    </div>
  );
}

function SignInPage() {
  return (
    <AuthShell>
      <SignIn
        routing="path"
        path={`${basePath}/sign-in`}
        signUpUrl={`${basePath}/sign-up`}
        forceRedirectUrl={`${basePath}/app/scouts`}
      />
    </AuthShell>
  );
}

function SignUpPage() {
  return (
    <AuthShell>
      <SignUp
        routing="path"
        path={`${basePath}/sign-up`}
        signInUrl={`${basePath}/sign-in`}
        forceRedirectUrl={`${basePath}/app/scouts`}
      />
    </AuthShell>
  );
}

function AdminAccessDenied() {
  const { signOut } = useClerk();
  return (
    <div className="min-h-screen bg-[hsl(211_60%_10%)] flex flex-col items-center justify-center gap-6 p-8 text-center">
      <img src={`${basePath}/favicon.svg`} alt="Kojie" className="w-12 h-12 opacity-60" />
      <h1 className="text-xl font-semibold text-white">Admin-Only Early Access</h1>
      <p className="text-sm text-white/60 max-w-sm">
        Kojie Talent Scout is in admin-only early access. Your account is not on the early-access list.
        Contact <a href="mailto:kojie@kojie.works" className="text-[hsl(186_100%_50%)] underline">kojie@kojie.works</a> to request access.
      </p>
      <button
        type="button"
        onClick={() => signOut({ redirectUrl: basePath || "/" })}
        className="text-sm text-white/50 hover:text-white transition-colors font-mono underline"
      >
        Sign out
      </button>
    </div>
  );
}

function Protected({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser();

  if (!isLoaded) return null;

  if (!user) {
    const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
    const next = window.location.pathname.replace(base, "") + window.location.search;
    const dest = next && next !== "/sign-in" ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in";
    return <Redirect to={dest} />;
  }

  const email = user.primaryEmailAddress?.emailAddress ?? "";
  if (!isAdminEmail(email)) {
    return <AdminAccessDenied />;
  }

  return <>{children}</>;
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
      <Route path="/jobs" component={Jobs} />
      <Route path="/match" component={Match} />
      <Route path="/legal" component={Legal} />
      <Route path="/vertical/:slug">{(params) => <Vertical slug={params.slug} />}</Route>
      <Route path="/compliance-and-cleared-hiring" component={Bundle} />
      <Route path="/bundle" component={Bundle} />
      <Route path="/how-it-works" component={HowItWorks} />
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      <Route path="/app">{() => <Protected><Scouts /></Protected>}</Route>
      <Route path="/app/scouts">{() => <Protected><Scouts /></Protected>}</Route>
      <Route path="/app/scouts/:id">{(params) => <Protected><ScoutDetail id={Number(params.id)} /></Protected>}</Route>
      <Route path="/app/inbox">{() => <Protected><Inbox /></Protected>}</Route>
      <Route path="/app/sources">{() => <Protected><Sources /></Protected>}</Route>
      <Route path="/app/feedback">{() => <Protected><Feedback /></Protected>}</Route>
      <Route path="/app/finder">{() => <Protected><Finder /></Protected>}</Route>
      <Route path="/app/pipeline">{() => <Protected><Pipeline /></Protected>}</Route>
      <Route path="/app/vault">{() => <Protected><ResumeVault /></Protected>}</Route>
      <Route path="/app/scorecard">{() => <Protected><Scorecard /></Protected>}</Route>
      <Route path="/app/calls">{() => <Protected><Calls /></Protected>}</Route>
      <Route path="/app/mood-boards">{() => <Protected><MoodBoards /></Protected>}</Route>
      <Route path="/app/mood-boards/:id">{(params) => <Protected><MoodBoard id={Number(params.id)} /></Protected>}</Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: "Access Talent Scout",
            subtitle: "Sign in to manage your recruiting scouts",
          },
        },
        signUp: {
          start: {
            title: "Request Early Access",
            subtitle: "Admin approval required — contact kojie@kojie.works",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <ClerkQueryClientCacheInvalidator />
          <Router />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
