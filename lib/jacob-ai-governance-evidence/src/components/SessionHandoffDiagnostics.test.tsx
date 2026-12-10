import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { SessionHandoffDiagnostics } from './SessionHandoffDiagnostics';
import { clearToken, setToken } from '@/lib/auth';
import { observeHandoff, observeProtectedGate } from '@/lib/sessionHandoffDiagnostics';

afterEach(() => { cleanup(); localStorage.clear(); });
const token = (subject: string, seconds = 3600) =>
  `header.${btoa(JSON.stringify({ source: 'clerk', clerkUserId: subject, exp: Math.floor(Date.now() / 1000) + seconds }))}.signature`;

describe('sign-in diagnostic visibility', () => {
  it('hides on successful sign-in on a public tool without a protected gate and returns on session loss', () => {
    observeProtectedGate('not-mounted');
    render(<SessionHandoffDiagnostics loaded subject="user_actor" sdkSubject="user_actor" page="other" />);
    expect(screen.getByTestId('session-handoff-diagnostics')).toBeTruthy();
    act(() => {
      setToken(token('user_actor'));
      observeHandoff('session-stored');
    });
    expect(screen.queryByTestId('session-handoff-diagnostics')).toBeNull();
    act(() => clearToken({ requestClerkSignOut: false }));
    expect(screen.getByTestId('session-handoff-diagnostics')).toBeTruthy();
  });

  it.each(['expired', 'other-account', 'sdk-mismatch', 'not-loaded'])('keeps diagnostics for %s', variant => {
    setToken(token(variant === 'other-account' ? 'user_other' : 'user_actor', variant === 'expired' ? -60 : 3600));
    render(<SessionHandoffDiagnostics loaded={variant !== 'not-loaded'} subject="user_actor"
      sdkSubject={variant === 'sdk-mismatch' ? 'user_other' : 'user_actor'} page="other" />);
    expect(screen.getByTestId('session-handoff-diagnostics')).toBeTruthy();
  });
});
