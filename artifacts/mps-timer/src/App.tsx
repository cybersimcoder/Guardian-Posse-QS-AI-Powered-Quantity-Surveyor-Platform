import { useEffect, useState } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useUser } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { Switch, Route, useLocation, Router as WouterRouter, Redirect } from "wouter";
import { api, type MpsUser, type MpsEmployee } from "./lib/api";
import { Dashboard } from "./pages/Dashboard";
import { Clock } from "lucide-react";

// REQUIRED — copy verbatim. Resolves the key from window.location.hostname so the
// same build serves multiple Clerk custom domains.
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

// REQUIRED — copy verbatim. Empty in dev (Clerk hits dev FAPI directly),
// auto-set in prod. Do NOT gate on PROD / NODE_ENV.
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
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
    socialButtonsPlacement: "top" as const,
    socialButtonsVariant: "blockButton" as const,
  },
  variables: {
    colorPrimary: "#8b5cf6",
    colorForeground: "#f1f5f9",
    colorMutedForeground: "#a5b4fc",
    colorDanger: "#fca5a5",
    colorBackground: "#1a1525",
    colorInput: "rgba(15,15,22,0.6)",
    colorInputForeground: "#f1f5f9",
    colorNeutral: "rgba(148,163,184,0.18)",
    fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
    borderRadius: "12px",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-gradient-to-br from-[#1e1e28] to-[#14141c] rounded-2xl w-[440px] max-w-full overflow-hidden border border-white/10 shadow-2xl",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-white text-xl font-bold",
    headerSubtitle: "text-violet-200/80 text-sm",
    socialButtonsBlockButton: "!bg-white/5 !border !border-white/10 hover:!bg-white/10",
    socialButtonsBlockButtonText: "!text-white !font-medium",
    formFieldLabel: "text-violet-200 !text-xs font-semibold uppercase tracking-wider",
    formFieldInput: "!bg-black/30 !border !border-white/10 !text-white",
    formButtonPrimary: "!bg-gradient-to-br !from-violet-500 !to-indigo-600 hover:!opacity-90 !text-white !font-semibold !shadow-lg !shadow-violet-900/40",
    footerActionLink: "!text-violet-300 hover:!text-violet-200",
    footerActionText: "!text-slate-400",
    footerAction: "!text-slate-400",
    dividerLine: "!bg-white/10",
    dividerText: "!text-violet-300/70",
    identityPreviewEditButton: "!text-violet-300 hover:!text-violet-200",
    formFieldSuccessText: "!text-emerald-300",
    alertText: "!text-rose-200",
    alert: "!bg-rose-500/10 !border !border-rose-500/30",
    otpCodeFieldInput: "!bg-black/30 !border !border-white/10 !text-white",
    formFieldRow: "",
    main: "",
    logoBox: "",
    logoImage: "w-10 h-10",
  },
};

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-900/40">
          <Clock className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-white leading-tight">MPS Time Tracker</h1>
          <p className="text-xs text-violet-300/70 leading-tight">Track project hours, exact to the second.</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function SignInPage() {
  return (
    <AuthShell>
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </AuthShell>
  );
}

function SignUpPage() {
  return (
    <AuthShell>
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </AuthShell>
  );
}

// Once Clerk says signed-in, fetch our local /mps/me to get role + employee.
function AuthedShell() {
  const { isLoaded } = useUser();
  const [user, setUser] = useState<MpsUser | null>(null);
  const [employee, setEmployee] = useState<MpsEmployee | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;
    api.me().then(d => {
      if (cancelled) return;
      setUser(d.user);
      setEmployee(d.employee);
    }).catch(e => {
      if (!cancelled) setError(e?.message ?? "Failed to load profile");
    });
    return () => { cancelled = true; };
  }, [isLoaded]);

  if (!isLoaded || (!user && !error)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-violet-200 text-sm">Loading…</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="mps-card p-6 max-w-md text-center">
          <p className="text-rose-300 text-sm">{error}</p>
        </div>
      </div>
    );
  }

  return <Dashboard user={user!} employee={employee} />;
}

function HomeGate() {
  return (
    <>
      <Show when="signed-in"><AuthedShell /></Show>
      <Show when="signed-out"><Redirect to="/sign-in" /></Show>
    </>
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
          start: { title: "Welcome back", subtitle: "Sign in to your tracker" },
        },
        signUp: {
          start: { title: "Create your account", subtitle: "Start tracking project hours" },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <Switch>
        <Route path="/" component={HomeGate} />
        <Route path="/sign-in/*?" component={SignInPage} />
        <Route path="/sign-up/*?" component={SignUpPage} />
      </Switch>
    </ClerkProvider>
  );
}

export default function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}
