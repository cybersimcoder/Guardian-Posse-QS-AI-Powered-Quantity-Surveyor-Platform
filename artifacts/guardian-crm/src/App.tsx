import { Switch, Route, Router as WouterRouter } from "wouter";
import { useEffect, useRef } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ClerkProvider, useUser } from "@clerk/react";
import { shadcn } from "@clerk/themes";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { Layout } from "@/components/layout/Layout";
import { setClerkAuthMode, setClerkIdentityLoaded } from "@/lib/gp-auth";

import Dashboard from "@/pages/Dashboard";
import ContactList from "@/pages/ContactList";
import ContactDetail from "@/pages/ContactDetail";
import ClientList from "@/pages/ClientList";
import DealList from "@/pages/DealList";
import DealDetail from "@/pages/DealDetail";
import PipelineView from "@/pages/Pipeline";
import ActivityFeed from "@/pages/ActivityFeed";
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
import ConventionHub from "@/pages/ConventionHub";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/contacts" component={ContactList} />
        <Route path="/contacts/:id" component={ContactDetail} />
        <Route path="/clients" component={ClientList} />
        <Route path="/clients/:id" component={ClientList} />
        <Route path="/deals" component={DealList} />
        <Route path="/deals/:id" component={DealDetail} />
        <Route path="/pipeline" component={PipelineView} />
        <Route path="/activities" component={ActivityFeed} />
        <Route path="/audit" component={AuditTrail} />
        <Route path="/brief" component={PreMeetingBrief} />
        <Route path="/work-orders" component={WorkOrderList} />
        <Route path="/work-orders/:id" component={WorkOrderDetail} />
        <Route path="/meetings" component={MeetingLog} />
        <Route path="/meetings/:id" component={MeetingDetail} />
        <Route path="/communications" component={CommunicationHub} />
        <Route path="/cm-process" component={CMProcess} />
        <Route path="/leads">{() => clerkPubKey ? <LeadPipeline /> : <div className="p-8 text-muted-foreground text-sm">Admin sign-in required to view lead pipeline.</div>}</Route>
        <Route path="/sales-ai" component={SalesAi} />
        <Route path="/recruiting-moderation" component={RecruitingModeration} />
        <Route path="/secure-comms" component={SecureCommsHub} />
        <Route path="/doc-intelligence" component={DocIntelligenceBridge} />
        <Route path="/cm-standards" component={CMStandards} />
        <Route path="/platform-alignment" component={PlatformAlignment} />
        <Route path="/projects" component={ProjectHub} />
        <Route path="/projects/:id" component={ProjectDetail} />
        <Route path="/agent-comms" component={AgentCommsSlack} />
        <Route path="/pi-node-status" component={PiNodeStatusEditor} />
        <Route path="/sovereign-pi" component={SovereignPiFleet} />
        <Route path="/convention" component={ConventionHub} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
setClerkAuthMode(Boolean(clerkPubKey));

// ── Clerk cookie → verified API session lifecycle ────────────────────────────
function ClerkExchangeEffect() {
  const { user, isLoaded } = useUser();
  const subject = user?.id ?? null;
  const previousSubject = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (previousSubject.current !== undefined && previousSubject.current !== subject) {
      queryClient.clear();
    }
    if (isLoaded) previousSubject.current = subject;
    setClerkIdentityLoaded(isLoaded, subject);
  }, [isLoaded, subject]);

  return null;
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

  if (!clerkPubKey) return inner;

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      appearance={{ baseTheme: shadcn }}
      afterSignOutUrl="/"
    >
      <ClerkExchangeEffect />
      {inner}
    </ClerkProvider>
  );
}

export default App;
