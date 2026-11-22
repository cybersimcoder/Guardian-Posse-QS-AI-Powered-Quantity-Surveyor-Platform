import { useQuery } from '@tanstack/react-query';
import { getWhiteLabelPilotWorkspace } from '@workspace/api-client-react';
import { useCustomerSession } from '@/lib/customer-api';

export default function PilotWorkspace() {
  const session = useCustomerSession();
  const owner = session.userId;
  const result = useQuery({
    queryKey: ['white-label-pilot', owner],
    enabled: session.isLoaded && session.isSignedIn && !!owner,
    retry: false,
    gcTime: 0,
    refetchInterval: 15_000,
    refetchOnWindowFocus: 'always',
    queryFn: async ({ signal }) => {
      const token = await session.getToken();
      if (!token || session.currentUserId() !== owner) throw new Error('Session changed');
      const data = await getWhiteLabelPilotWorkspace({ signal, cache: 'no-store', headers: { Authorization: `Bearer ${token}` } });
      if (session.currentUserId() !== owner) throw new Error('Session changed');
      return data;
    },
  });
  const data = session.isSignedIn && owner && !result.isError ? result.data : undefined;
  return <main className="min-h-screen bg-[#f4f3ef] px-5 py-10 text-[#1b1f21]">
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold">Private staging pilot</p>
        {session.isLoaded && (owner
          ? <button className="rounded border px-4 py-2" data-testid="button-pilot-sign-out" onClick={() => void session.signOut()}>Sign out</button>
          : <button className="rounded border px-4 py-2" data-testid="button-pilot-sign-in" onClick={session.openSignIn}>Sign in</button>)}
      </header>
      <h1 className="text-3xl font-semibold" data-testid="text-pilot-workspace">{data?.workspace.name ?? 'Customer workspace'}</h1>
      {!session.isLoaded ? <p role="status">Loading sign-in…</p>
        : !session.isSignedIn ? <p>{session.needsVerification ? 'Verify your primary email to continue.' : 'Sign in with the invited owner account.'}</p>
        : result.isError ? <p role="alert">Workspace unavailable or access denied. No evidence is shown.</p>
        : !data ? <p role="status">Checking workspace access…</p>
        : <section className="rounded-xl border border-black/15 bg-white p-5">
          <h2 className="text-xl font-semibold">Read-only evidence</h2>
          <p className="mt-2 text-sm">{data.hubAssigned ? 'One Hub credential is assigned.' : 'No current Hub credential is assigned.'} This does not prove Hub health or release readiness.</p>
          {!data.evidence.length ? <p className="mt-4 text-sm">No checkpointed evidence is available.</p>
            : <ul className="mt-4 divide-y divide-black/10">
              {data.evidence.map(entry => <li key={entry.id} className="space-y-1 py-3 text-sm" data-testid={`pilot-evidence-${entry.id}`}>
                <p><strong>{entry.kind.replaceAll('-', ' ')}</strong> · {entry.outcome} · {entry.hubId}</p>
                <p>Observed {entry.observedAt} · received {entry.receivedAt}</p>
                <p>Hub signature verified at ingest. Not independent verification of the reported outcome.</p>
                <p className="break-all font-mono text-xs">{entry.id} · {entry.digest}</p>
              </li>)}
            </ul>}
        </section>}
    </div>
  </main>;
}
