import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch, Router as WouterRouter, Redirect, useLocation } from "wouter";
import { Layout } from "@/components/Layout";
import { Dashboard } from "@/pages/Dashboard";
import { Cases } from "@/pages/Cases";
import { CaseWorkspace, GeneratePage } from "@/pages/CaseWorkspace";
import { AuditLog } from "@/pages/AuditLog";
import NotFound from "@/pages/not-found";
import { Stethoscope } from "lucide-react";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

// REQUIRED — copy verbatim. Resolves the key from window.location.hostname so the
// same build serves multiple Clerk custom domains.
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

// REQUIRED — copy verbatim. Empty in dev (Clerk hits dev FAPI directly), auto-set in prod.
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

// Clerk passes full paths to routerPush/routerReplace, but wouter's
// setLocation prepends the base — strip it to avoid doubling.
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
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#0f766e",
    colorForeground: "#f0fdfa",
    colorMutedForeground: "#99f6e4",
    colorDanger: "#f87171",
    colorBackground: "#134e4a",
    colorInput: "#0f3d39",
    colorInputForeground: "#f0fdfa",
    colorNeutral: "#115e59",
    fontFamily: "Inter, system-ui, sans-serif",
    borderRadius: "0.5rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[#0f3d39] rounded-2xl w-[440px] max-w-full overflow-hidden shadow-2xl border border-teal-800/40",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-white font-bold",
    headerSubtitle: "text-teal-200/80",
    socialButtonsBlockButtonText: "text-white",
    formFieldLabel: "text-teal-100",
    footerActionLink: "text-teal-300 hover:text-teal-100",
    footerActionText: "text-teal-200/70",
    dividerText: "text-teal-200/60",
    identityPreviewEditButton: "text-teal-300",
    formFieldSuccessText: "text-teal-300",
    alertText: "text-red-300",
    logoBox: "mb-2",
    logoImage: "w-10 h-10",
    socialButtonsBlockButton: "border-teal-700 hover:bg-teal-800/60",
    formButtonPrimary: "bg-teal-600 hover:bg-teal-500 text-white",
    formFieldInput: "bg-[#0a2e2b] border-teal-700 text-white",
    footerAction: "border-t border-teal-800/40",
    dividerLine: "bg-teal-800/40",
    alert: "border-red-800/40 bg-red-900/20",
    otpCodeFieldInput: "bg-[#0a2e2b] border-teal-700 text-white",
    formFieldRow: "",
    main: "",
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#042f2e] px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="flex items-center justify-center gap-2.5 mb-3">
            <div className="w-10 h-10 rounded-xl bg-teal-700 flex items-center justify-center">
              <Stethoscope className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold text-white tracking-tight">ClaraNotes</span>
          </div>
          <p className="text-teal-200/70 text-sm">Clinical Documentation AI</p>
        </div>
        <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
      </div>
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#042f2e] px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="flex items-center justify-center gap-2.5 mb-3">
            <div className="w-10 h-10 rounded-xl bg-teal-700 flex items-center justify-center">
              <Stethoscope className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold text-white tracking-tight">ClaraNotes</span>
          </div>
          <p className="text-teal-200/70 text-sm">Clinical Documentation AI</p>
        </div>
        <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
      </div>
    </div>
  );
}

/** Invalidates react-query cache whenever the signed-in user changes. */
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

/** Home route: signed-in → Dashboard, signed-out → landing page. */
function HomeRoute() {
  return (
    <>
      <Show when="signed-in">
        <Layout>
          <Dashboard />
        </Layout>
      </Show>
      <Show when="signed-out">
        <LandingPage />
      </Show>
    </>
  );
}

/** Simple landing page for unauthenticated visitors. */
function LandingPage() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#042f2e] px-6 text-center">
      <div className="w-14 h-14 rounded-2xl bg-teal-700 flex items-center justify-center mb-6">
        <Stethoscope className="w-7 h-7 text-white" />
      </div>
      <h1 className="text-3xl font-bold text-white mb-2 tracking-tight">ClaraNotes</h1>
      <p className="text-teal-200/70 mb-8 max-w-sm leading-relaxed text-sm">
        AI-assisted clinical documentation. Draft SOAP notes, prior authorizations, and appeal letters — reviewed and approved by you.
      </p>
      <div className="flex gap-3">
        <a
          href={`${basePath}/sign-in`}
          className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold transition-colors"
        >
          Sign in
        </a>
        <a
          href={`${basePath}/sign-up`}
          className="px-5 py-2.5 rounded-lg border border-teal-700 hover:bg-teal-800/50 text-teal-100 text-sm font-semibold transition-colors"
        >
          Create account
        </a>
      </div>
      <p className="mt-10 text-xs text-teal-200/40 max-w-xs leading-relaxed">
        Sample data only — do not enter real patient PHI. AI-generated drafts require clinician review before clinical use.
      </p>
    </div>
  );
}

/** Protected route: renders children when signed in, redirects to "/" when not. */
function Protected({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Show when="signed-in">
        <Layout>{children}</Layout>
      </Show>
      <Show when="signed-out">
        <Redirect to="/" />
      </Show>
    </>
  );
}

function AppRoutes() {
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
            title: "Welcome back",
            subtitle: "Sign in to access your ClaraNotes account",
          },
        },
        signUp: {
          start: {
            title: "Create your account",
            subtitle: "Start documenting smarter with AI assistance",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <ClerkQueryClientCacheInvalidator />
          <Switch>
            <Route path="/" component={HomeRoute} />
            {/* REQUIRED: /*? matches bare URL and Clerk OAuth sub-paths */}
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            <Route path="/cases">
              <Protected><Cases /></Protected>
            </Route>
            <Route path="/cases/:id">
              {(params: { id: string }) => (
                <Protected><CaseWorkspace caseId={Number(params.id)} /></Protected>
              )}
            </Route>
            <Route path="/generate">
              <Protected><GeneratePage /></Protected>
            </Route>
            <Route path="/audit">
              <Protected><AuditLog /></Protected>
            </Route>
            <Route component={NotFound} />
          </Switch>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

export default function App() {
  return (
    <WouterRouter base={basePath}>
      <AppRoutes />
    </WouterRouter>
  );
}
