import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

import { Shell } from '@/components/layout/shell';
import OverviewPage from '@/pages/overview';
import ModulesPage from '@/pages/modules';
import AutomationsPage from '@/pages/automations';
import BrandPage from '@/pages/brand';
import SecurityPage from '@/pages/security';
import PiFleetPage from '@/pages/pi-fleet';
import CompliancePage from '@/pages/compliance';

const queryClient = new QueryClient();

function Router() {
  return (
    <Shell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={OverviewPage} />
          <Route path="/modules" component={ModulesPage} />
          <Route path="/automations" component={AutomationsPage} />
          <Route path="/brand" component={BrandPage} />
          <Route path="/security" component={SecurityPage} />
          <Route path="/pi-fleet" component={PiFleetPage} />
          <Route path="/compliance" component={CompliancePage} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </Shell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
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
