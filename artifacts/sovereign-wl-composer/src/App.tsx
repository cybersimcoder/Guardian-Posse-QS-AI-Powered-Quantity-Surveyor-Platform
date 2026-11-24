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
  Redirect,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

import { Shell } from '@/components/layout/shell';
import SetupPage from '@/pages/setup';
import BrandPage from '@/pages/customer-branding';
import CustomerAccessPage from '@/pages/customer-access';
import PiFleetPage from '@/pages/pi-fleet';
import LaunchPage from '@/pages/launch';
import CommunicationsPage from '@/pages/communications';
import NucleusVeriGatePage from '@/pages/nucleus-verigate';
import GovernancePage from '@/pages/governance';
import { RETIRED_COMPOSER_ROUTES } from '@/lib/production-navigation';

const queryClient = new QueryClient();

function Router() {
  return (
    <Shell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/"><Redirect to="/launch" replace /></Route>
          <Route path="/launch" component={LaunchPage} />
          <Route path="/governance" component={GovernancePage} />
          <Route path="/setup" component={SetupPage} />
          <Route path="/brand" component={BrandPage} />
          <Route path="/communications"><CommunicationsPage /></Route>
          <Route path="/nucleus-verigate" component={NucleusVeriGatePage} />
          <Route path="/customer-access" component={CustomerAccessPage} />
          <Route path="/pi-fleet" component={PiFleetPage} />
          {RETIRED_COMPOSER_ROUTES.map(({ path, destination }) =>
            <Route key={path} path={path}><Redirect to={destination} replace /></Route>)}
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
  const publishableKey = configuredKey
    ? (import.meta.env.DEV ? configuredKey : publishableKeyFromHost(window.location.hostname, configuredKey))
    : undefined;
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
        <LocalOperatorGate apiUrl="/api" appName="Guardian Posse Cloud Workspaces">{content}</LocalOperatorGate>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
