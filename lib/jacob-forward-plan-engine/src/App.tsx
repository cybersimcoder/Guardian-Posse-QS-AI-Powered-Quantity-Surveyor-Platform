import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LocalOperatorGate, CloudLocalAccountGate } from '@workspace/api-client-react';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { FpeShell } from '@/components/fpe/shell';

import Dashboard from '@/pages/dashboard';
import ProjectsList from '@/pages/projects-list';
import ProjectOverview from '@/pages/project-overview';
import ActivityRegister from '@/pages/activity-register';
import VarianceAnalysis from '@/pages/variance-analysis';
import Interrelations from '@/pages/interrelations';
import Simulation from '@/pages/simulation';
import ForwardPlan from '@/pages/forward-plan';
import ExportCenter from '@/pages/export-center';
import Upgrades from '@/pages/upgrades';
import AiGovernor from '@/pages/ai-governor';
import SpendForensics from '@/pages/spend-forensics';
import ActionQueue from '@/pages/action-queue';
import AgenticIntelligence from '@/pages/agentic-intelligence';
import ProductRevenue from '@/pages/product-revenue';
import ClientPortfolio from '@/pages/client-portfolio';
import HarvestDemo from '@/pages/harvest-demo';
import ProjectIntelligence from '@/pages/project-intelligence';
import PiConnect from '@/pages/pi-connect';
import BaselineStudio from '@/pages/baseline-studio';
import PiFleet from '@/pages/pi-fleet';
import PiFleetDefense from '@/pages/pi-fleet-defense';
import X326Sample from '@/pages/x326-sample';

const queryClient = new QueryClient();

function Router() {
  return (
    <FpeShell>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/samples/x326" component={X326Sample} />
        <Route path="/projects" component={ProjectsList} />
        <Route path="/projects/:id" component={ProjectOverview} />
        <Route path="/projects/:id/activities" component={ActivityRegister} />
        <Route path="/projects/:id/variance" component={VarianceAnalysis} />
        <Route path="/projects/:id/interrelations" component={Interrelations} />
        <Route path="/projects/:id/simulation" component={Simulation} />
        <Route path="/projects/:id/forward-plan" component={ForwardPlan} />
        <Route path="/projects/:id/ai-governer" component={AiGovernor} />
        <Route path="/projects/:id/harvest-demo" component={HarvestDemo} />
        <Route path="/projects/:id/spend-forensics" component={SpendForensics} />
        <Route path="/projects/:id/actions" component={ActionQueue} />
        <Route path="/projects/:id/export" component={ExportCenter} />
        <Route path="/intelligence" component={ProjectIntelligence} />
        <Route path="/upgrades" component={Upgrades} />
        <Route path="/pi-connect" component={PiConnect} />
        <Route path="/pi-fleet/defense-case" component={PiFleetDefense} />
        <Route path="/pi-fleet" component={PiFleet} />
        <Route path="/baseline-studio" component={BaselineStudio} />
        <Route path="/agentic" component={AgenticIntelligence} />
        <Route path="/revenue" component={ProductRevenue} />
        <Route path="/clients" component={ClientPortfolio} />
        <Route component={NotFound} />
      </Switch>
    </FpeShell>
  );
}

function App() {
  return (
    <LocalOperatorGate apiUrl={`${window.location.origin}/api`} appName="Guardian Posse — Forward Plan Engine">
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </LocalOperatorGate>
  );
}

export default function CloudReadyApp() {
  return <CloudLocalAccountGate appName="Forward Plan Engine" queryClient={queryClient}><App /></CloudLocalAccountGate>;
}
