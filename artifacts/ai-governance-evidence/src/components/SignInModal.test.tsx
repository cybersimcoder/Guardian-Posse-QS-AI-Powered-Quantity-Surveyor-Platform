import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SignInModal from './SignInModal';
import { getToken } from '@/lib/auth';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('SignInModal auth options', () => {
  it('keeps the email OTP flow available offline without rendering a Clerk provider action', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ sent: true }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'otp-session-token', isAdmin: false }) });
    vi.stubGlobal('fetch', fetchMock);

    render(<SignInModal open onClose={vi.fn()} clerkEnabled={false} />);
    expect(screen.queryByRole('button', { name: /continue with google/i })).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('engineer@company.example'), { target: { value: 'user@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: /send verification code/i }));
    await screen.findByText(/a 6-digit code was sent/i);
    fireEvent.change(screen.getByPlaceholderText('123456'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /verify & sign in/i }));

    await waitFor(() => expect(getToken()).toBe('otp-session-token'));
    expect(screen.getByText('Signed in')).toBeTruthy();
  });

  it('offers Clerk sign-in only when the configured provider route is available', () => {
    const onClerkSignIn = vi.fn();
    render(<SignInModal open onClose={vi.fn()} clerkEnabled onClerkSignIn={onClerkSignIn} />);
    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));
    expect(onClerkSignIn).toHaveBeenCalledOnce();
  });
});