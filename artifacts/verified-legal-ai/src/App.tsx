import { ClerkProvider, SignIn, SignUp, Show } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { Switch, Route, Redirect, useLocation, Router as WouterRouter } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { SdvosbBadge } from "@/components/SdvosbBadge";
import Home from "@/pages/Home";
import Legal from "@/pages/Legal";
import Demo from "@/pages/Demo";
import Corpus from "@/pages/Corpus";
import Replay from "@/pages/Replay";
import Process from "@/pages/Process";
import Certification from "@/pages/Certification";
import Verify from "@/pages/Verify";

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
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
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
    fontFamily: "'Inter', sans-serif",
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

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-background px-4">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} forceRedirectUrl={`${basePath}/demo`} />
      <SdvosbBadge />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-background px-4">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} forceRedirectUrl={`${basePath}/demo`} />
      <SdvosbBadge />
    </div>
  );
}

function DemoGate() {
  return (
    <>
      <Show when="signed-in">
        <Demo />
      </Show>
      <Show when="signed-out">
        <Redirect to="/sign-in" />
      </Show>
    </>
  );
}

function CorpusGate() {
  return (
    <>
      <Show when="signed-in">
        <Corpus />
      </Show>
      <Show when="signed-out">
        <Redirect to="/sign-in" />
      </Show>
    </>
  );
}

function ReplayGate() {
  return (
    <>
      <Show when="signed-in">
        <Replay />
      </Show>
      <Show when="signed-out">
        <Redirect to="/sign-in" />
      </Show>
    </>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/legal" component={Legal} />
      <Route path="/process" component={Process} />
      <Route path="/certification" component={Certification} />
      <Route path="/verify" component={Verify} />
      <Route path="/demo" component={DemoGate} />
      <Route path="/corpus" component={CorpusGate} />
      <Route path="/replay" component={ReplayGate} />
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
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
            title: "Access the verification workspace",
            subtitle: "Sign in to run live verification demos",
          },
        },
        signUp: {
          start: {
            title: "Create your access",
            subtitle: "Get into the Verified Legal AI demo",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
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
