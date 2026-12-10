import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SignInModal from './SignInModal';
import { getToken } from '@/lib/auth';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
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

  it('honors OTP throttling and blocks duplicate submits until the cooldown expires', async () => {
    vi.useFakeTimers();
    let resolveFirstRequest!: (response: {
      ok: boolean;
      status: number;
      headers: { get: (name: string) => string | null };
      json: () => Promise<{ error?: string; retryAfterMs?: number; sent?: boolean }>;
    }) => void;
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise(resolve => { resolveFirstRequest = resolve; }))
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ sent: true }) });
    vi.stubGlobal('fetch', fetchMock);

    const onClose = vi.fn();
    const { rerender } = render(<SignInModal open onClose={onClose} clerkEnabled={false} />);
    fireEvent.change(screen.getByPlaceholderText('engineer@company.example'), { target: { value: 'user@example.test' } });
    const emailForm = screen.getByRole('button', { name: /send verification code/i }).closest('form')!;

    fireEvent.submit(emailForm);
    fireEvent.submit(emailForm);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFirstRequest({
        ok: false,
        status: 429,
        headers: { get: (name: string) => name.toLowerCase() === 'retry-after' ? '4' : null },
        json: async () => ({ error: 'too_many_requests', retryAfterMs: 8_000 }),
      });
      await Promise.resolve();
    });
    expect(screen.getByText(/too many code requests/i)).toBeTruthy();
    const retryButton = screen.getByRole('button', { name: 'Try again in 8s' }) as HTMLButtonElement;
    expect(retryButton.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    rerender(<SignInModal open={false} onClose={onClose} clerkEnabled={false} />);
    rerender(<SignInModal open onClose={onClose} clerkEnabled={false} />);
    expect((screen.getByRole('button', { name: 'Try again in 8s' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByPlaceholderText('engineer@company.example'), { target: { value: 'user@example.test' } });
    const reopenedForm = screen.getByRole('button', { name: /try again in/i }).closest('form')!;
    await act(async () => { fireEvent.submit(reopenedForm); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(7_000); });
    expect((screen.getByRole('button', { name: /try again in/i }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(screen.getByRole('button', { name: /send verification code/i })).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });

    await act(async () => {
      fireEvent.submit(screen.getByRole('button', { name: /send verification code/i }).closest('form')!);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/a 6-digit code was sent/i)).toBeTruthy();
  });

  it('honors a verify-OTP 429 cooldown and rejects programmatic resubmits', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ sent: true }) })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: { get: (name: string) => name.toLowerCase() === 'retry-after' ? '4' : null },
        json: async () => ({ error: 'too_many_requests', retryAfterMs: 4_500 }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<SignInModal open onClose={vi.fn()} clerkEnabled={false} />);
    fireEvent.change(screen.getByPlaceholderText('engineer@company.example'), { target: { value: 'user@example.test' } });
    await act(async () => {
      fireEvent.submit(screen.getByRole('button', { name: /send verification code/i }).closest('form')!);
      await Promise.resolve();
      await Promise.resolve();
    });
    fireEvent.change(screen.getByPlaceholderText('123456'), { target: { value: '123456' } });
    const verifyForm = screen.getByRole('button', { name: /verify & sign in/i }).closest('form')!;
    await act(async () => {
      fireEvent.submit(verifyForm);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByRole('alert').textContent).toMatch(/too many verification attempts/i);
    const verifyButton = screen.getByRole('button', { name: /try again in 5s/i }) as HTMLButtonElement;
    expect(verifyButton.disabled).toBe(true);
    await act(async () => { fireEvent.submit(verifyForm); });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await act(async () => { await vi.advanceTimersByTimeAsync(6_000); });
    expect((screen.getByRole('button', { name: /verify & sign in/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('aborts a pending verification on close and ignores its late success after reopening', async () => {
    let resolveVerify!: (response: { ok: boolean; json: () => Promise<{ token: string; isAdmin: boolean }> }) => void;
    let verifySignal: AbortSignal | undefined;
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/send-otp')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ sent: true }) });
      }
      verifySignal = init?.signal as AbortSignal | undefined;
      return new Promise(resolve => { resolveVerify = resolve; });
    });
    vi.stubGlobal('fetch', fetchMock);

    function ModalHarness() {
      const [open, setOpen] = React.useState(true);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Reopen modal</button>
          <SignInModal open={open} onClose={() => setOpen(false)} clerkEnabled={false} />
        </>
      );
    }

    render(<ModalHarness />);
    fireEvent.change(screen.getByPlaceholderText('engineer@company.example'), { target: { value: 'user@example.test' } });
    await act(async () => {
      fireEvent.submit(screen.getByRole('button', { name: /send verification code/i }).closest('form')!);
      await Promise.resolve();
      await Promise.resolve();
    });
    fireEvent.change(screen.getByPlaceholderText('123456'), { target: { value: '123456' } });
    fireEvent.submit(screen.getByRole('button', { name: /verify & sign in/i }).closest('form')!);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(verifySignal?.aborted).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Reopen modal' }));

    await act(async () => {
      resolveVerify({ ok: true, json: async () => ({ token: 'late-otp-session-token', isAdmin: false }) });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(getToken()).toBeNull();
    expect(screen.queryByText('Signed in')).toBeNull();
    expect(screen.getByPlaceholderText('engineer@company.example')).toBeTruthy();
  });
});