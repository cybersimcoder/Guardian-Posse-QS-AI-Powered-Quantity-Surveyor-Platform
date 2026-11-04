import { useEffect, useState, useSyncExternalStore } from 'react';
import { decodeTokenPayload, getToken } from '@/lib/auth';
import {
  observeCompletionMount,
  readHandoffDiagnostics,
  subscribeHandoffDiagnostics,
} from '@/lib/sessionHandoffDiagnostics';

/** Safe enough to screenshot: no tokens, account IDs, emails, or roles. */
export function SessionHandoffDiagnostics({ loaded, subject, sdkSubject, page }: {
  loaded: boolean;
  subject?: string;
  sdkSubject?: string;
  page: 'completion' | 'dashboard' | 'other';
}) {
  const state = useSyncExternalStore(subscribeHandoffDiagnostics, readHandoffDiagnostics);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    observeCompletionMount();
    const began = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const token = getToken();
  const claims = token ? decodeTokenPayload(token) : null;
  const report = {
    check: 'handoff-D2',
    page,
    protectedGate: state.protectedGate,
    environment: import.meta.env.DEV ? 'development' : 'production',
    screenSeconds: seconds,
    stage: state.stage,
    attempts: state.attempts,
    cancellations: state.cancellations,
    completionMounts: state.completionMounts,
    httpStatus: state.httpStatus,
    clerkLoaded: loaded,
    hookAccountPresent: Boolean(subject),
    sdkAccountPresent: Boolean(sdkSubject),
    sdkMatchesHook: Boolean(subject && sdkSubject === subject),
    storedSessionPresent: Boolean(token),
    storedSessionFresh: Boolean(claims?.exp && claims.exp > Date.now() / 1000),
    storedSessionMatchesAccount: Boolean(subject && claims?.source === 'clerk' && claims.clerkUserId === subject),
    history: state.history,
  };
  // Public tool pages do not mount ProtectedRoute, so its gate may say
  // "not-mounted" even after a successful handoff. Use the matching, fresh
  // session only to hide diagnostics; this never grants application access.
  if (report.clerkLoaded && report.sdkMatchesHook &&
      report.storedSessionFresh && report.storedSessionMatchesAccount) return null;
  return (
    <details open={state.protectedGate !== 'ready'} className="w-full max-w-md rounded border border-border p-3 text-left text-xs text-muted-foreground">
      <summary className="cursor-pointer font-semibold">Sign-in diagnostics D2</summary>
      <pre data-testid="session-handoff-diagnostics" className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words">
        {JSON.stringify(report, null, 2)}
      </pre>
    </details>
  );
}
