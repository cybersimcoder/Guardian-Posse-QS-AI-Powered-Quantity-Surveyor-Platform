import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { parseSignedPresence, type SignedPresenceRead } from '@/lib/signed-fleet-read';
import { CustomerApiError, type createCustomerApi } from '@/lib/customer-api';

type ReadState =
  | { kind: 'idle' | 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'snapshot'; snapshot: SignedPresenceRead };

export function SignedPresence({ api }: { api: Pick<ReturnType<typeof createCustomerApi>, 'signedFleet'> }) {
  const [state, setState] = useState<ReadState>({ kind: 'idle' });
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  async function refresh() {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setState({ kind: 'loading' });
    try {
      const snapshot = parseSignedPresence(await api.signedFleet(controller.signal));
      if (!controller.signal.aborted) setState({ kind: 'snapshot', snapshot });
    } catch (error) {
      if (!controller.signal.aborted) setState({
        kind: 'error',
        message: error instanceof CustomerApiError && [401, 403].includes(error.status)
          ? 'This session does not have access to signed fleet records. Sign in with the account that enrolled the device, then retry.'
          : 'The signed fleet check could not be completed. Retry when the fleet service is available. This does not determine whether Pi 1 is online.',
      });
    }
  }

  return <section className="rounded-xl border bg-card p-5" aria-labelledby="onboarding-pi-heading">
    <h2 id="onboarding-pi-heading" className="text-lg font-semibold">Check Pi presence</h2>
    <p className="mt-1 text-sm text-foreground/85">
      Look up Pi 1 by its enrolled node ID. This checks signed heartbeats for your account; it does not send a ping or confirm that a device belongs to this workspace.
    </p>
    <div className="mt-3 flex flex-wrap items-center gap-4">
      <button type="button" onClick={() => void refresh()} disabled={state.kind === 'loading'}
        className="rounded-md border px-3 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-60" data-testid="check-signed-presence">
        {state.kind === 'loading' ? 'Checking…' : 'Check signed heartbeats'}
      </button>
      <Link href="/pi-fleet" className="text-sm font-medium text-accent underline underline-offset-4">Open Pi fleet</Link>
    </div>
    <div aria-live="polite" className="mt-3 text-sm">
      {state.kind === 'error' && <p role="alert">{state.message}</p>}
      {state.kind === 'snapshot' && <div data-testid="signed-presence-snapshot">
        <p>Snapshot: {new Date(state.snapshot.capturedAt).toLocaleString()} · Freshness window: {state.snapshot.freshnessSeconds} seconds</p>
        {state.snapshot.nodes.length === 0 ? <p className="mt-2">No signed node records are visible to this account. That does not mean Pi 1 is offline.</p> :
          <ul className="mt-2 divide-y rounded-md border px-3">{state.snapshot.nodes.map(node =>
            <li key={node.nodeId} className="break-words py-2">
              <strong>{node.nodeId}</strong>{node.role && ` · ${node.role}`} · {node.status === 'online' ? 'Fresh at snapshot' : node.status === 'stale' ? 'Stale at snapshot' : node.status === 'revoked' ? 'Enrollment revoked; no active signed key' : 'Enrolled; no verified heartbeat'}
              {node.lastVerifiedAt && <span className="block">Last verified: {new Date(node.lastVerifiedAt).toLocaleString()}</span>}
            </li>
          )}</ul>}
      </div>}
    </div>
  </section>;
}
