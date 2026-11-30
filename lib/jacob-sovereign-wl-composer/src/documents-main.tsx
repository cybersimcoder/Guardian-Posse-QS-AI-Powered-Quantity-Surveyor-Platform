import { useMemo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ClerkProvider, SignIn, useAuth } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import DocumentWorkspace from '@/documents/DocumentWorkspace';
import '@/documents/documents.css';

// Fixed entry: ignore arbitrary redirect/next parameters, including stale shared-platform defaults.
const roomEntry = `${window.location.origin}${import.meta.env.BASE_URL}documents.html`;

let key: string | undefined;
let initFailed = false;
try {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="gp-documents-clerk-publishable-key"]')?.content?.trim();
  const configured = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;
  key = meta || (import.meta.env.DEV && configured ? publishableKeyFromHost(window.location.hostname, configured) : undefined) || undefined;
} catch { initFailed = true; }

const localization = {
  signIn: { start: { title: 'Sign in', subtitle: 'to open your document room' } },
  signUp: { start: { title: 'Create your account', subtitle: 'to open your document room' } },
};
const appearance = { layout: { logoPlacement: 'none' as const, logoImageUrl: '' } };

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="gpd gpd-shell" data-accent="navy">
      <header className="gpd-gate-head">
        <span className="gpd-mark" aria-hidden="true">GP</span>
        <span className="gpd-gate-brand">Guardian Posse <em>CMMC White Label</em></span>
      </header>
      {children}
    </div>
  );
}

function Closed({ id, title, body }: { id: string; title: string; body: string }) {
  return (
    <Frame>
      <main className="gpd-gate" role="alert" data-testid={id}>
        <div className="gpd-gate-card">
          <p className="gpd-eyebrow">Room closed</p>
          <h1>{title}</h1>
          <p>{body}</p>
          <button className="gpd-btn" onClick={() => window.location.reload()} data-testid="button-reload">Reload</button>
        </div>
      </main>
    </Frame>
  );
}

/** Clears all cached workspace data whenever the signed-in identity changes. */
function IdentityScope({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, userId } = useAuth();
  // Separate caches on the very first render after switching/expiring an identity.
  const qc = useMemo(() => new QueryClient({ defaultOptions: { queries: {
    retry: false, refetchOnWindowFocus: true,
  } } }), [userId, isSignedIn]);

  if (!isLoaded) {
    return (
      <Frame>
        <main className="gpd-gate" aria-busy="true" data-testid="status-auth-loading">
          <div className="gpd-gate-card gpd-skel-card"><div className="gpd-skel w40" /><div className="gpd-skel w80" /><div className="gpd-skel w60" /></div>
        </main>
      </Frame>
    );
  }
  if (!isSignedIn) {
    return (
      <Frame>
        <main className="gpd-gate gpd-gate-split" data-testid="view-signed-out">
          <section className="gpd-gate-copy">
            <p className="gpd-eyebrow">CMMC White Label · approved testers only</p>
            <h1>Every original file, and exactly who can open it.</h1>
            <p>Sign in with the email your organization's owner invited. Access is granted per file; nothing here is public.</p>
            <ul className="gpd-gate-list">
              <li>Plain text, CSV and PDF originals up to 10 MiB</li>
              <li>Non-CUI material only</li>
              <li>Every change recorded by the server</li>
            </ul>
          </section>
          <section className="gpd-gate-signin"><SignIn routing="hash" forceRedirectUrl={roomEntry} signUpForceRedirectUrl={roomEntry} /></section>
        </main>
      </Frame>
    );
  }
  return <QueryClientProvider key={userId} client={qc}>{children}</QueryClientProvider>;
}

function Root() {
  if (initFailed) return <Closed id="documents-init-failed" title="Document room unavailable" body="Sign-in could not start, so the document room stays closed. Reload the page or contact your administrator." />;
  if (!key) return <Closed id="documents-auth-unavailable" title="Sign-in unavailable" body="Identity sign-in is not configured for this deployment, so the document room stays closed. No demo data is shown. Contact your administrator." />;
  return (
    <ClerkProvider publishableKey={key} localization={localization} appearance={appearance} signInForceRedirectUrl={roomEntry} signUpForceRedirectUrl={roomEntry} afterSignOutUrl={roomEntry}>
      <IdentityScope><DocumentWorkspace /></IdentityScope>
    </ClerkProvider>
  );
}

createRoot(document.getElementById('root')!).render(<Root />);
