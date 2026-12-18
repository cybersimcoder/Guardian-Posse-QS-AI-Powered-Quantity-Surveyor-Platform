import { Switch, Route, Redirect, Router as WouterRouter } from "wouter";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ClerkProvider, useAuth, useClerk, useUser } from "@clerk/react";
import { shadcn } from "@clerk/themes";
import { crmClerkConfig } from "@/lib/clerk-config";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { Layout } from "@/components/layout/Layout";
import { CrmDataRoute } from "@/components/CrmDataRoute";
import {
  clearGpSession,
  getGpSessionIdentity,
  getGpSessionToken,
  isConfirmedClerkActorChange,
  setClerkAuthMode,
  setClerkIdentityLoaded,
  useGpAuthState,
} from "@/lib/gp-auth";
import { CrmAccountProvider, type CrmAccountInfo } from "@/lib/crm-account-context";
import { setCrmSessionTokenProvider, LocalOperatorGate, isLocalOperatorAccessEnabled, CloudLocalAccountGate } from "@workspace/api-client-react";

import Dashboard from "@/pages/Dashboard";
import ContactList from "@/pages/ContactList";
import ContactDetail from "@/pages/ContactDetail";
import ClientList from "@/pages/ClientList";
import DealList from "@/pages/DealList";
import DealDetail from "@/pages/DealDetail";
import PipelineView from "@/pages/Pipeline";
import AuditTrail from "@/pages/AuditTrail";
import PreMeetingBrief from "@/pages/PreMeetingBrief";
import WorkOrderList from "@/pages/WorkOrderList";
import WorkOrderDetail from "@/pages/WorkOrderDetail";
import CommunicationHub from "@/pages/CommunicationHub";
import CMProcess from "@/pages/CMProcess";
import MeetingLog from "@/pages/MeetingLog";
import MeetingDetail from "@/pages/MeetingDetail";
import LeadPipeline from "@/pages/LeadPipeline";
import SalesAi from "@/pages/SalesAi";
import StrategyImportReview from "@/pages/StrategyImportReview";
import FollowUps from "@/pages/FollowUps";
import RecruitingModeration from "@/pages/RecruitingModeration";
import SecureCommsHub from "@/pages/SecureCommsHub";
import DocIntelligenceBridge from "@/pages/DocIntelligenceBridge";
import CMStandards from "@/pages/CMStandards";
import PlatformAlignment from "@/pages/PlatformAlignment";
import ProjectHub from "@/pages/ProjectHub";
import ProjectDetail from "@/pages/ProjectDetail";
import AgentCommsSlack from "@/pages/AgentCommsSlack";
import PiNodeStatusEditor from "@/pages/PiNodeStatusEditor";
import SovereignPiFleet from "@/pages/SovereignPiFleet";
import OfflineRecruiting from "@/pages/OfflineRecruiting";
import CandidateList from "@/pages/CandidateList";
import CandidateDetail from "@/pages/CandidateDetail";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  const clerkAvailable = Boolean(clerkPubKey);
  return (
    <Layout>
      <Switch>
        <Route path="/"><CrmDataRoute component={Dashboard} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/contacts"><CrmDataRoute component={ContactList} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/contacts/:id"><CrmDataRoute component={ContactDetail} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/candidates"><CrmDataRoute component={CandidateList} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/candidates/:id"><CrmDataRoute component={CandidateDetail} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/clients"><CrmDataRoute component={ClientList} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/clients/:id"><CrmDataRoute component={ClientList} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/deals"><CrmDataRoute component={DealList} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/deals/:id"><CrmDataRoute component={DealDetail} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/pipeline"><CrmDataRoute component={PipelineView} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/activities"><Redirect to="/audit" /></Route>
        <Route path="/audit"><CrmDataRoute component={AuditTrail} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/brief"><CrmDataRoute component={PreMeetingBrief} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/work-orders"><CrmDataRoute component={WorkOrderList} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/work-orders/:id"><CrmDataRoute component={WorkOrderDetail} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/meetings"><CrmDataRoute component={MeetingLog} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/meetings/:id"><CrmDataRoute component={MeetingDetail} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/communications"><CrmDataRoute component={CommunicationHub} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/cm-process" component={CMProcess} />
        <Route path="/leads"><CrmDataRoute component={LeadPipeline} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/sales-ai"><CrmDataRoute component={SalesAi} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/follow-ups"><CrmDataRoute component={FollowUps} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/strategy-import-review"><CrmDataRoute component={StrategyImportReview} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/recruiting-moderation"><CrmDataRoute component={RecruitingModeration} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/secure-comms"><CrmDataRoute component={SecureCommsHub} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/doc-intelligence"><CrmDataRoute component={DocIntelligenceBridge} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/cm-standards" component={CMStandards} />
        <Route path="/platform-alignment" component={PlatformAlignment} />
        <Route path="/projects"><CrmDataRoute component={ProjectHub} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/projects/:id"><CrmDataRoute component={ProjectDetail} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/agent-comms"><CrmDataRoute component={AgentCommsSlack} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/pi-node-status"><CrmDataRoute component={PiNodeStatusEditor} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/sovereign-pi"><CrmDataRoute component={SovereignPiFleet} clerkAvailable={clerkAvailable} /></Route>
        <Route path="/offline-recruiting"><CrmDataRoute component={OfflineRecruiting} clerkAvailable={clerkAvailable} /></Route>
        {/* Convention Tracker was retired; its leads now live in Lead Pipeline. */}
        <Route path="/convention"><Redirect to="/leads" /></Route>
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

const localOperator = isLocalOperatorAccessEnabled();
const { publishableKey: clerkPubKey, proxyUrl: clerkProxyUrl } = crmClerkConfig({
  hostname: window.location.hostname,
  configuredKey: import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined,
  configuredProxy: import.meta.env.VITE_CLERK_PROXY_URL as string | undefined,
  development: import.meta.env.DEV,
  localOperator,
});
setCrmSessionTokenProvider(getGpSessionToken);
setClerkAuthMode(Boolean(clerkPubKey));

// ── Clerk cookie → verified API session lifecycle ────────────────────────────
function ClerkExchangeEffect() {
  const { user, isLoaded } = useUser();
  const { getToken } = useAuth();
  const subject = user?.id ?? null;
  const previousSubject = useRef<string | null | undefined>(undefined);

  useLayoutEffect(() => {
    if (isConfirmedClerkActorChange(isLoaded, previousSubject.current, subject)) {
      void queryClient.cancelQueries();
      queryClient.clear();
    }
    if (isLoaded) previousSubject.current = subject;
    setClerkIdentityLoaded(isLoaded, subject, () => getToken({ skipCache: true }));
  }, [isLoaded, subject, getToken]);

  return null;
}

function ClerkAccountBridge({ children }: { children: ReactNode }) {
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();
  const auth = useGpAuthState();
  const tokenIdentity = auth.status === "ready" ? getGpSessionIdentity(auth.token) : null;
  const isSignedIn = Boolean(user?.id) || auth.status === "ready";
  const status: CrmAccountInfo["status"] = !isLoaded
    ? "loading"
    : isSignedIn
      ? "signed-in"
      : "signed-out";
  const displayName = user?.fullName?.trim() || tokenIdentity?.name || null;
  const email = user?.primaryEmailAddress?.emailAddress?.trim() || tokenIdentity?.email || null;
  const role = tokenIdentity?.role || null;
  const value: CrmAccountInfo = {
    status,
    displayName,
    email,
    role,
    onSignOut: isSignedIn
      ? async () => {
          void queryClient.cancelQueries();
          queryClient.clear();
          clearGpSession();
          await signOut({ redirectUrl: "/" });
        }
      : null,
  };
  return <CrmAccountProvider value={value}>{children}</CrmAccountProvider>;
}

function App() {
  const inner = (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );

  if (localOperator) {
    return <LocalOperatorGate apiUrl={`${(import.meta.env.VITE_API_BASE as string | undefined) ?? ""}/api`} appName="Guardian CRM">{inner}</LocalOperatorGate>;
  }
  if (!clerkPubKey) return inner;

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={{ baseTheme: shadcn }}
      afterSignOutUrl="/"
    >
      <ClerkExchangeEffect />
      <ClerkAccountBridge>{inner}</ClerkAccountBridge>
    </ClerkProvider>
  );
}

export default function CloudReadyApp() {
  return <CloudLocalAccountGate appName="Guardian CRM" queryClient={queryClient}><App /></CloudLocalAccountGate>;
}
