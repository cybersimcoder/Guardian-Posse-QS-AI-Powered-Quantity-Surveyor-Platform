import { deviceOperator } from "@/lib/device-mode";
import { CloudLocalAccountGate, isCloudLocalAccountBuild } from "@workspace/api-client-react";
import { DeviceAccountNotice } from "@/components/DeviceAccountNotice";
import { ClerkProvider, SignIn, SignUp, Show } from "@clerk/react";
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
import AiGovernance from "@/pages/AiGovernance";
import GovernerBridge from "@/pages/GovernerBridge";
import SecureLawInfrastructure from "@/pages/SecureLawInfrastructure";
import ContractReview from "@/pages/ContractReview";
import MutationAnalysis from "@/pages/MutationAnalysis";
import TaxIntelligence from "@/pages/TaxIntelligence";
import HipaaContracts from "@/pages/HipaaContracts";

const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

// Missing hosted identity must render a usable diagnostic, not crash at import.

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

function AuthShell({ children }: { children: import("react").ReactNode }) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center gap-8 bg-background px-4 py-12 overflow-hidden">
      <div className="pointer-events-none absolute inset-0 opacity-[0.04]" style={{
        backgroundImage: "linear-gradient(to right, rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.5) 1px, transparent 1px)",
        backgroundSize: "40px 40px",
      }} />
      <div className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/10 blur-[140px] rounded-full" />

      <a href={basePath || "/"} className="relative z-10 flex flex-col items-center gap-2 text-center" data-testid="link-auth-logo">
        <img src={`${basePath}/guardian-posse-logo.png`} alt="Guardian Posse" className="w-12 h-12 object-contain" />
        <span className="font-serif font-semibold text-xl tracking-tight text-foreground">Verified Legal AI</span>
        <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse motion-reduce:animate-none" />
          Guardian Posse™ · Nucleus PCM Verified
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
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} forceRedirectUrl={`${basePath}/demo`} />
    </AuthShell>
  );
}

function SignUpPage() {
  return (
    <AuthShell>
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} forceRedirectUrl={`${basePath}/demo`} />
    </AuthShell>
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

function TaxIntelligenceGate() {
  return (
    <>
      <Show when="signed-in">
        <TaxIntelligence />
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
      <Route path="/ai-governance" component={AiGovernance} />
      <Route path="/governer-bridge" component={GovernerBridge} />
      <Route path="/secure-law-infrastructure" component={SecureLawInfrastructure} />
      <Route path="/contract-review"   component={ContractReview} />
      <Route path="/mutation-analysis" component={MutationAnalysis} />
      <Route path="/tax-intelligence"  component={TaxIntelligenceGate} />
      <Route path="/hipaa-contracts"  component={HipaaContracts} />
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
      publishableKey={clerkPubKey!}
      proxyUrl={import.meta.env.PROD ? clerkProxyUrl : undefined}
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

function DeviceRouter() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/legal" component={Legal} />
      <Route path="/process" component={Process} />
      <Route path="/certification" component={Certification} />
      <Route path="/verify" component={Verify} />
      <Route path="/demo">{() => <DeviceAccountNotice feature="The live demo" />}</Route>
      <Route path="/corpus">{() => <DeviceAccountNotice feature="The evidence corpus" />}</Route>
      <Route path="/replay">{() => <DeviceAccountNotice feature="Session replay" />}</Route>
      <Route path="/tax-intelligence">{() => <DeviceAccountNotice feature="Tax intelligence" />}</Route>
      <Route path="/sign-in/*?">{() => <DeviceAccountNotice feature="Account access" />}</Route>
      <Route path="/sign-up/*?">{() => <DeviceAccountNotice feature="Account access" />}</Route>
      <Route path="/ai-governance" component={AiGovernance} />
      <Route path="/governer-bridge" component={GovernerBridge} />
      <Route path="/secure-law-infrastructure" component={SecureLawInfrastructure} />
      <Route path="/contract-review" component={ContractReview} />
      <Route path="/mutation-analysis" component={MutationAnalysis} />
      <Route path="/hipaa-contracts" component={HipaaContracts} />
      <Route component={NotFound} />
    </Switch>
  );
}

/** Hub computer: public surfaces render outside Clerk; account-bound routes are restricted notices. */
export function DeviceApp() {
  return (
    <>
      <div className="pcm-grid-bg" aria-hidden="true" />
      <WouterRouter base={basePath}>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <DeviceRouter />
            <Toaster />
          </TooltipProvider>
        </QueryClientProvider>
      </WouterRouter>
    </>
  );
}

function App() {
  if (deviceOperator || isCloudLocalAccountBuild()) return <DeviceApp />;
  if (!clerkPubKey) return <main className="mx-auto max-w-xl space-y-4 p-8" role="status">
    <h1 className="text-2xl font-semibold">Verified Legal AI needs cloud login</h1>
    <p>This application's protected legal evidence requires a configured Clerk identity.
      Local Hub accounts do not grant access to cloud-owned evidence.</p>
    <p>Your local Hub account remains available in Guardian QS under Local account setup / sign-in.
      Ask the administrator to provision cloud login for this application; do not paste keys into chat.</p>
    <button onClick={() => window.location.reload()}>Retry after configuration is restored</button>
  </main>;
  return (
    <>
      <div className="pcm-grid-bg" aria-hidden="true" />
      <WouterRouter base={basePath}>
        <ClerkProviderWithRoutes />
      </WouterRouter>
    </>
  );
}

export default function CloudReadyApp() {
  return <CloudLocalAccountGate appName="Verified Legal AI" queryClient={queryClient}><App /></CloudLocalAccountGate>;
}
