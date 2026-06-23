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
    colorPrimary: "hsl(222 47% 11%)",
    colorForeground: "hsl(222 47% 11%)",
    colorMutedForeground: "hsl(215 19% 34%)",
    colorDanger: "hsl(0 84% 60%)",
    colorBackground: "hsl(0 0% 100%)",
    colorInput: "hsl(0 0% 100%)",
    colorInputForeground: "hsl(222 47% 11%)",
    colorNeutral: "hsl(214 32% 91%)",
    fontFamily: "'Inter', sans-serif",
    borderRadius: "0.375rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-white rounded-2xl w-[420px] max-w-full overflow-hidden border border-[hsl(214_32%_91%)] shadow-sm",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-[hsl(222_47%_11%)] font-serif",
    headerSubtitle: "text-[hsl(215_19%_34%)]",
    socialButtonsBlockButtonText: "text-[hsl(222_47%_11%)]",
    formFieldLabel: "text-[hsl(222_47%_11%)]",
    footerActionLink: "text-[hsl(222_47%_11%)] font-medium",
    footerActionText: "text-[hsl(215_19%_34%)]",
    dividerText: "text-[hsl(215_19%_34%)]",
    identityPreviewEditButton: "text-[hsl(222_47%_11%)]",
    formFieldSuccessText: "text-[hsl(222_47%_11%)]",
    alertText: "text-[hsl(222_47%_11%)]",
    logoImage: "h-9 w-auto",
    formButtonPrimary: "bg-[hsl(222_47%_11%)] hover:bg-[hsl(222_47%_11%)]/90 text-white",
    formFieldInput: "bg-white border-[hsl(214_32%_91%)] text-[hsl(222_47%_11%)]",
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
