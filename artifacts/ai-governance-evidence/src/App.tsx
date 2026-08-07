import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, Router as WouterRouter } from 'wouter';

import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import Home from '@/pages/Home';
import Dashboard from '@/pages/Dashboard';
import Registry from '@/pages/Registry';
import Packages from '@/pages/Packages';
import Verticals from '@/pages/Verticals';
import Primitives from '@/pages/Primitives';
import About from '@/pages/About';
import Collect from '@/pages/Collect';
import RelayPacks from '@/pages/RelayPacks';
import EvidenceCollectionCenter from '@/pages/EvidenceCollectionCenter';
import FedRampEvidence from '@/pages/FedRampEvidence';
import NercCipEvidence from '@/pages/NercCipEvidence';
import NistAiRmf from '@/pages/NistAiRmf';
import Soc2Evidence from '@/pages/Soc2Evidence';
import BuyingTriggers from '@/pages/BuyingTriggers';
import ComplianceOverview from '@/pages/ComplianceOverview';
import CmmcEvidence from '@/pages/CmmcEvidence';
import CmmcMonitor from '@/pages/CmmcMonitor';
import CmmcScoreCard from '@/pages/CmmcScoreCard';
import NotFound from '@/pages/not-found';

const queryClient = new QueryClient();

function Router() {
  return (
    <>
      <Navigation />
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/dashboard" component={Dashboard} />
        <Route path="/registry" component={Registry} />
        <Route path="/packages" component={Packages} />
        <Route path="/verticals" component={Verticals} />
        <Route path="/primitives" component={Primitives} />
        <Route path="/collect" component={Collect} />
        <Route path="/packs" component={RelayPacks} />
        <Route path="/evidence-collection-center" component={EvidenceCollectionCenter} />
        <Route path="/fedramp" component={FedRampEvidence} />
        <Route path="/nerc-cip" component={NercCipEvidence} />
        <Route path="/nist-ai-rmf" component={NistAiRmf} />
        <Route path="/soc2" component={Soc2Evidence} />
        <Route path="/buying-triggers" component={BuyingTriggers} />
        <Route path="/compliance-overview" component={ComplianceOverview} />
        <Route path="/cmmc-l2" component={CmmcEvidence} />
        <Route path="/cmmc-monitor" component={CmmcMonitor} />
        <Route path="/score/:token" component={CmmcScoreCard} />
        <Route path="/about" component={About} />
        <Route component={NotFound} />
      </Switch>
      <Footer />
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
