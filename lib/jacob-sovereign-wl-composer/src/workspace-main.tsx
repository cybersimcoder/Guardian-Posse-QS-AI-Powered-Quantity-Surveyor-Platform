import { createRoot } from 'react-dom/client';
import { ClerkProvider } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { LocalOperatorGate } from '@workspace/api-client-react';
import LocalOperations from '@/components/launch/local-operations';
import { localConsoleEnabled } from '@/lib/launch-logic';
import { CustomerClerkBridge } from '@/lib/customer-api';
import WorkspaceRuntime from '@/components/launch/workspace-runtime';
import PilotWorkspace from '@/components/launch/pilot-workspace';
import LocalCompression from '@/components/launch/local-compression';
import { AppearanceControl, AppearanceProvider } from '@/components/layout/appearance';
import './index.css';

const queryClient = new QueryClient();
const pilot = import.meta.env.VITE_GP_WL_PILOT_BUILD === true;
const configured = import.meta.env.VITE_GP_AUTH_MODE === 'local' ? undefined : (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined);
let key: string | undefined;
let initFailed = false;
try {
  key = pilot
    ? document.querySelector<HTMLMetaElement>('meta[name="gp-pilot-clerk-publishable-key"]')?.content || undefined
    : configured ? publishableKeyFromHost(window.location.hostname, configured) : undefined;
} catch { initFailed = true; }
const localization = {
  signIn: { start: { title: 'Sign in', subtitle: 'to open your workspace' } },
  signUp: { start: { title: 'Create your account', subtitle: 'to open your workspace' } },
};
const appearance = { layout: { logoPlacement: 'none' as const, logoImageUrl: '' } };
const Closed = ({ title, body, id }: { title: string; body: string; id: string }) => <div className="min-h-[80dvh] flex items-center justify-center p-6 bg-background text-foreground" data-testid={id} role="alert"><div className="max-w-md text-center"><h1 className="text-2xl font-semibold">{title}</h1><p className="mt-3 text-sm text-muted-foreground">{body}</p></div></div>;
const Failure = () => <Closed id="runtime-init-failed" title="Workspace unavailable" body="Sign-in could not start, so the workspace stays closed. Reload the page or contact your administrator." />;
const proxyUrl = import.meta.env.DEV || pilot ? undefined : import.meta.env.VITE_CLERK_PROXY_URL;

const nativeConsole = !pilot && localConsoleEnabled(window.location.search, import.meta.env.VITE_GP_AUTH_MODE);
const nativeCompression = nativeConsole && new URLSearchParams(window.location.search).get('product') === 'nucleus';

createRoot(document.getElementById('root')!).render(
  <AppearanceProvider>
  <div className="flex justify-end border-b bg-card px-4 py-2"><AppearanceControl /></div>
  <ErrorBoundary FallbackComponent={Failure}>
    <QueryClientProvider client={queryClient}>
      {nativeConsole ? <LocalOperatorGate apiUrl="/api" appName="Installed system console">{nativeCompression ? <LocalCompression /> : <LocalOperations />}</LocalOperatorGate>
        : initFailed ? <Failure />
        : key
        ? <ClerkProvider publishableKey={key} proxyUrl={proxyUrl} localization={localization} appearance={appearance}><CustomerClerkBridge>{pilot ? <PilotWorkspace /> : <WorkspaceRuntime />}</CustomerClerkBridge></ClerkProvider>
        : <Closed id="runtime-unavailable" title="Sign-in unavailable" body="Identity sign-in is not configured for this deployment, so the workspace stays closed. Contact your administrator." />}
    </QueryClientProvider>
  </ErrorBoundary>,
  </AppearanceProvider>,
);
