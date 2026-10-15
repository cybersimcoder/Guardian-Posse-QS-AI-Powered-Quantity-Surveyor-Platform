import { type ReactNode } from 'react';
import { ClerkProvider } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { CustomerClerkBridge } from '@/lib/customer-api';
import { LocalOperatorGate } from '@workspace/api-client-react';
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
import SetupPage from '@/pages/setup';
import AutomationsPage from '@/pages/automations';
import BrandPage from '@/pages/brand';
import CustomerAccessPage from '@/pages/customer-access';
import SecurityPage from '@/pages/security';
import PiFleetPage from '@/pages/pi-fleet';
import LaunchPage from '@/pages/launch';
import CompliancePage from '@/pages/compliance';

const queryClient = new QueryClient();

function Router() {
  return (
    <Shell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={OverviewPage} />
          <Route path="/launch" component={LaunchPage} />
          <Route path="/modules" component={ModulesPage} />
          <Route path="/setup" component={SetupPage} />
          <Route path="/automations" component={AutomationsPage} />
          <Route path="/brand" component={BrandPage} />
          <Route path="/customer-access" component={CustomerAccessPage} />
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
  // Native customer accounts must not wait on an optional hosted identity SDK.
  const configuredKey = import.meta.env.VITE_GP_AUTH_MODE === "local"
    ? undefined : import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
  const publishableKey = configuredKey ? publishableKeyFromHost(window.location.hostname, configuredKey) : undefined;
  // Managed preview talks directly to Clerk; the same-origin proxy exists only in production.
  const proxyUrl = import.meta.env.DEV ? undefined : import.meta.env.VITE_CLERK_PROXY_URL;
  const content = publishableKey
    ? <ClerkProvider publishableKey={publishableKey} proxyUrl={proxyUrl}>
        <CustomerClerkBridge><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router /></WouterRouter></CustomerClerkBridge>
      </ClerkProvider>
    : <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router /></WouterRouter>;
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <LocalOperatorGate apiUrl="/api" appName="White-label Composer">{content}</LocalOperatorGate>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
