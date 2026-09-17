import { useState, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { ShieldCheck } from 'lucide-react';

import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import SignInModal from '@/components/SignInModal';
import { getToken } from '@/lib/auth';

import Home from '@/pages/Home';
import Dashboard from '@/pages/Dashboard';
import Registry from '@/pages/Registry';
import Packages from '@/pages/Packages';
import Verticals from '@/pages/Verticals';
import Primitives from '@/pages/Primitives';
import About from '@/pages/About';
import LiveEvidence from '@/pages/LiveEvidence';
import Collect from '@/pages/Collect';
import RelayPacks from '@/pages/RelayPacks';
import EvidenceCollectionCenter from '@/pages/EvidenceCollectionCenter';
import FedRampEvidence from '@/pages/FedRampEvidence';
import NercCipEvidence from '@/pages/NercCipEvidence';
import NistAiRmf from '@/pages/NistAiRmf';
import Soc2Evidence from '@/pages/Soc2Evidence';
import BuyingTriggers from '@/pages/BuyingTriggers';
import ComplianceOverview from '@/pages/ComplianceOverview';
import EvidenceHubCenter from '@/pages/EvidenceHubCenter';
import HipaaEvidence from '@/pages/HipaaEvidence';
import CmmcEvidence from '@/pages/CmmcEvidence';
import CmmcMonitor from '@/pages/CmmcMonitor';
import CmmcScoreCard from '@/pages/CmmcScoreCard';
import NuclearCompliance from '@/pages/NuclearCompliance';
import AgentActivityLedger from '@/pages/AgentActivityLedger';
// Moved from Guardian QS
import SpiderclawCompliancePortal from '@/pages/SpiderclawCompliancePortal';
import SpiderclawComplianceRepo from '@/pages/SpiderclawComplianceRepo';
import ComplianceEvidenceAuditPanel from '@/pages/ComplianceEvidenceAuditPanel';
import ZeroClawCompliance from '@/pages/ZeroClawCompliance';
import ComplianceAutomation from '@/pages/ComplianceAutomation';
import GuardianGovernor from '@/pages/GuardianGovernor';
// Hak5 evidence tools — login-required
import Hak5BunnyWizard from '@/pages/Hak5BunnyWizard';
import CuiEnclave from '@/pages/CuiEnclave';
// New framework evidence pages
import PciDssEvidence from '@/pages/PciDssEvidence';
import Iso27001Evidence from '@/pages/Iso27001Evidence';
import Nist800171Evidence from '@/pages/Nist800171Evidence';
import GapAnalysis from '@/pages/GapAnalysis';
import CatoMonitor from '@/pages/CatoMonitor';
import EvidenceProvenance from '@/pages/EvidenceProvenance';
import ExecutiveReport from '@/pages/ExecutiveReport';
import OscalSsp from '@/pages/OscalSsp';
import AssessmentReadiness from '@/pages/AssessmentReadiness';
import FrameworkOperations from '@/pages/FrameworkOperations';
import ReportStudio from '@/pages/ReportStudio';
import GeospatialIntegration from '@/pages/GeospatialIntegration';
import ConnectionFabric from '@/pages/ConnectionFabric';
import NotFound from '@/pages/not-found';

const queryClient = new QueryClient();

/** Wraps a page component — renders a sign-in wall if the user is not logged in. */
function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const [token, setToken] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    const sync = () => setToken(getToken());
    sync();
    window.addEventListener('gp-auth-changed', sync);
    return () => window.removeEventListener('gp-auth-changed', sync);
  }, []);

  if (!token) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-6 px-4 py-20">
        <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
          <ShieldCheck className="w-8 h-8 text-primary" />
        </div>
        <div className="text-center space-y-2 max-w-sm">
          <h2 className="text-xl font-bold tracking-tight">Sign in required</h2>
          <p className="text-muted-foreground text-sm leading-relaxed">
            This compliance tool is available after signing in to your Guardian Posse account.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity"
        >
          Sign In
        </button>
        <SignInModal open={modalOpen} onClose={() => setModalOpen(false)} />
      </div>
    );
  }

  return <Component />;
}

function Router() {
  return (
    <>
      <Navigation />
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/dashboard">
          {() => <ProtectedRoute component={Dashboard} />}
        </Route>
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
        <Route path="/evidence-hub" component={EvidenceHubCenter} />
        <Route path="/hipaa" component={HipaaEvidence} />
        <Route path="/cmmc-l2" component={CmmcEvidence} />
        <Route path="/cmmc-monitor" component={CmmcMonitor} />
        <Route path="/score/:token" component={CmmcScoreCard} />
        <Route path="/nuclear-compliance">
          {() => <ProtectedRoute component={NuclearCompliance} />}
        </Route>
        {/* SpiderClaw compliance suite — require sign-in */}
        <Route path="/live-evidence">
          {() => <ProtectedRoute component={LiveEvidence} />}
        </Route>
        <Route path="/spiderclaw-compliance-portal">
          {() => <ProtectedRoute component={SpiderclawCompliancePortal} />}
        </Route>
        <Route path="/agent-activity">
          {() => <ProtectedRoute component={AgentActivityLedger} />}
        </Route>
        <Route path="/spiderclaw-compliance-repo">
          {() => <ProtectedRoute component={SpiderclawComplianceRepo} />}
        </Route>
        <Route path="/ai-governor">
          {() => <ProtectedRoute component={GuardianGovernor} />}
        </Route>
        <Route path="/compliance-evidence-audit">
          {() => <ProtectedRoute component={ComplianceEvidenceAuditPanel} />}
        </Route>
        <Route path="/zeroclaw-compliance">
          {() => <ProtectedRoute component={ZeroClawCompliance} />}
        </Route>
        <Route path="/compliance-automation">
          {() => <ProtectedRoute component={ComplianceAutomation} />}
        </Route>
        {/* Hak5 Device Intelligence — login-required */}
        <Route path="/hak5-pentest">
          {() => <ProtectedRoute component={Hak5BunnyWizard} />}
        </Route>
        <Route path="/cui-enclave">
          {() => <ProtectedRoute component={CuiEnclave} />}
        </Route>
        {/* New framework evidence pages */}
        <Route path="/pci-dss" component={PciDssEvidence} />
        <Route path="/iso-27001" component={Iso27001Evidence} />
        <Route path="/nist-800-171" component={Nist800171Evidence} />
        <Route path="/gap-analysis" component={GapAnalysis} />
        <Route path="/cato-monitor" component={CatoMonitor} />
        <Route path="/evidence-provenance" component={EvidenceProvenance} />
        <Route path="/executive-report" component={ExecutiveReport} />
        <Route path="/oscal-ssp" component={OscalSsp} />
        <Route path="/assessment-readiness" component={AssessmentReadiness} />
        <Route path="/framework-operations" component={FrameworkOperations} />
        <Route path="/report-studio" component={ReportStudio} />
        <Route path="/geospatial-integration" component={GeospatialIntegration} />
        <Route path="/connection-fabric">
          {() => <ProtectedRoute component={ConnectionFabric} />}
        </Route>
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
