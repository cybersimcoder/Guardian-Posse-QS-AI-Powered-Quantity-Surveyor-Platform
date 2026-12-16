import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mail, KeyRound, Loader2, CheckCircle2, AlertCircle, Shield } from 'lucide-react';
import { getApiBase } from '@/lib/api';
import { authRetryDelayMs, hasClerkProviderConfig, setToken } from '@/lib/auth';

interface Props {
  open: boolean;
  onClose: () => void;
  clerkEnabled?: boolean;
  onClerkSignIn?: () => void;
  onSignedIn?: () => void;
}

type Step = 'email' | 'otp' | 'done';

let otpCooldownUntil = 0;

export default function SignInModal({
  open,
  onClose,
  clerkEnabled = hasClerkProviderConfig(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY),
  onClerkSignIn,
  onSignedIn,
}: Props) {
  const [step, setStep]       = useState<Step>('email');
  const [email, setEmail]     = useState('');
  const [code, setCode]       = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(() =>
    Math.max(0, Math.ceil((otpCooldownUntil - Date.now()) / 1000)),
  );
  const requestInFlightRef = useRef(false);
  const requestGenerationRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);
  const cooldownUntilRef = useRef(otpCooldownUntil);
  const mountedRef = useRef(true);
  const completionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function updateCooldownFromTimestamp() {
    cooldownUntilRef.current = Math.max(cooldownUntilRef.current, otpCooldownUntil);
    const remainingMs = cooldownUntilRef.current - Date.now();
    if (remainingMs <= 0) {
      cooldownUntilRef.current = 0;
      otpCooldownUntil = 0;
    }
    const seconds = Math.max(0, Math.ceil(Math.max(0, remainingMs) / 1000));
    if (mountedRef.current) setCooldownSeconds(seconds);
    return seconds;
  }

  function applyOtpCooldown(
    response: Response,
    body: { retryAfterMs?: unknown },
    message: (seconds: number) => string,
    showError: boolean,
  ) {
    const delayMs = authRetryDelayMs(response, body) ?? 60_000;
    otpCooldownUntil = Math.max(otpCooldownUntil, Date.now() + delayMs);
    cooldownUntilRef.current = Math.max(cooldownUntilRef.current, otpCooldownUntil);
    const seconds = updateCooldownFromTimestamp();
    if (showError && mountedRef.current) setError(message(seconds));
  }

  useEffect(() => {
    if (!open || cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      updateCooldownFromTimestamp();
    }, 250);
    return () => window.clearInterval(timer);
  }, [open, cooldownSeconds > 0]);

  useEffect(() => {
    if (open) updateCooldownFromTimestamp();
  }, [open]);

  useEffect(() => () => {
    mountedRef.current = false;
    requestGenerationRef.current += 1;
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    requestInFlightRef.current = false;
    if (completionTimerRef.current) clearTimeout(completionTimerRef.current);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (open) updateCooldownFromTimestamp();
    else {
      invalidatePendingRequest();
      if (completionTimerRef.current) clearTimeout(completionTimerRef.current);
      completionTimerRef.current = null;
      setLoading(false);
    }
  }, [open]);

  function invalidatePendingRequest() {
    requestGenerationRef.current += 1;
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    requestInFlightRef.current = false;
  }

  function reset() {
    if (completionTimerRef.current) clearTimeout(completionTimerRef.current);
    completionTimerRef.current = null;
    invalidatePendingRequest();
    setStep('email');
    setEmail('');
    setCode('');
    setError(null);
    setLoading(false);
    setIsAdmin(false);
    updateCooldownFromTimestamp();
  }

  function handleClose() {
    reset();
    onClose();
  }

  function handleClerkSignIn() {
    if (onClerkSignIn) {
      onClerkSignIn();
      return;
    }
    const basePath = (import.meta.env.BASE_URL ?? '').replace(/\/$/, '');
    window.location.assign(`${basePath}/sign-in`);
  }

  async function sendOtp(e: React.FormEvent) {
    e.preventDefault();
    if (requestInFlightRef.current || Date.now() < cooldownUntilRef.current) return;
    const trimmed = email.trim().toLowerCase();
    if (!trimmed.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    requestInFlightRef.current = true;
    const requestId = ++requestGenerationRef.current;
    const controller = new AbortController();
    requestControllerRef.current = controller;
    const isCurrentRequest = () =>
      requestGenerationRef.current === requestId && !controller.signal.aborted;
    setLoading(true);
    setError(null);
    try {
      const base = getApiBase();
      const res = await fetch(`${base}/api/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
        signal: controller.signal,
      });
      const body = await res.json() as { sent?: boolean; error?: string; retryAfterMs?: number; retryAfter?: string | number };
      if (res.status === 429) {
        applyOtpCooldown(res, body, seconds =>
          `Too many code requests. Please wait ${seconds} seconds before requesting another code.`,
        isCurrentRequest());
      }
      if (!isCurrentRequest()) return;
      if (!res.ok) {
        if (res.status !== 429) {
          setError(body.error ?? `Server error (HTTP ${res.status})`);
        }
        return;
      }
      setStep('otp');
    } catch (err) {
      if (isCurrentRequest()) {
        setError(err instanceof Error ? err.message : 'Network error — could not reach the API.');
      }
    } finally {
      if (requestGenerationRef.current === requestId) {
        requestInFlightRef.current = false;
        requestControllerRef.current = null;
        setLoading(false);
      }
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (requestInFlightRef.current || Date.now() < cooldownUntilRef.current) return;
    const trimmedCode = code.trim();
    if (trimmedCode.length !== 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    requestInFlightRef.current = true;
    const requestId = ++requestGenerationRef.current;
    const controller = new AbortController();
    requestControllerRef.current = controller;
    const isCurrentRequest = () =>
      requestGenerationRef.current === requestId && !controller.signal.aborted;
    setLoading(true);
    setError(null);
    try {
      const base = getApiBase();
      const res = await fetch(`${base}/api/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code: trimmedCode }),
        signal: controller.signal,
      });
      const body = await res.json() as {
        token?: string;
        isAdmin?: boolean;
        error?: string;
        retryAfterMs?: number;
        retryAfter?: string | number;
      };
      if (res.status === 429) {
        applyOtpCooldown(res, body, seconds =>
          `Too many verification attempts. Please wait ${seconds} seconds before trying again.`,
        isCurrentRequest());
      }
      if (!isCurrentRequest()) return;
      if (!res.ok) {
        if (res.status !== 429) setError(body.error ?? `Server error (HTTP ${res.status})`);
        return;
      }
      if (!body.token) {
        setError('Sign-in succeeded but no token was returned. Please try again.');
        return;
      }
      setToken(body.token);
      setIsAdmin(!!body.isAdmin);
      setStep('done');
      if (onSignedIn) {
        onSignedIn();
        return;
      }
      // Auto-close after 1.5 s
      completionTimerRef.current = setTimeout(() => { reset(); onClose(); }, 1500);
    } catch (err) {
      if (isCurrentRequest()) {
        setError(err instanceof Error ? err.message : 'Network error — could not reach the API.');
      }
    } finally {
      if (requestGenerationRef.current === requestId) {
        requestInFlightRef.current = false;
        requestControllerRef.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm"
            onClick={handleClose}
          />

          {/* Panel */}
          <motion.div
            key="panel"
            initial={{ opacity: 0, y: -20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
          >
            <div
              className="relative w-full max-w-sm bg-card border border-border rounded-xl shadow-2xl p-6 pointer-events-auto"
              onClick={e => e.stopPropagation()}
            >
              {/* Close */}
              <button
                onClick={handleClose}
                className="absolute top-3 right-3 p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Header */}
              <div className="flex items-center gap-3 mb-5">
                <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <Shield className="w-4.5 h-4.5 text-primary" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-foreground">Sign In</div>
                  <div className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">
                    Compliance Dashboard
                  </div>
                </div>
              </div>

              {/* Step: email */}
              {step === 'email' && (
                <div className="space-y-4">
                  <a
                    href={`/guardianposse-grid/platform-login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`}
                    data-testid="button-hub-portal-signin"
                    className="w-full flex items-center justify-center gap-2 py-2.5 bg-primary text-primary-foreground text-sm font-semibold rounded hover:opacity-90 transition-opacity"
                  >
                    <Shield className="w-4 h-4" />
                    Sign in via Hub Portal (offline — no code)
                  </a>
                  <div className="flex items-center gap-3 text-[10px] text-muted-foreground/70 uppercase tracking-wider">
                    <span className="h-px bg-border/70 flex-1" />
                    or sign in online (requires internet)
                    <span className="h-px bg-border/70 flex-1" />
                  </div>
                  {clerkEnabled && (
                    <>
                      <button
                        type="button"
                        onClick={handleClerkSignIn}
                        className="w-full flex items-center justify-center gap-2 py-2.5 border border-border/70 bg-background text-sm font-semibold rounded hover:bg-muted/40 transition-colors"
                      >
                        Continue with Google
                      </button>
                      <div className="flex items-center gap-3 text-[10px] text-muted-foreground/70 uppercase tracking-wider">
                        <span className="h-px bg-border/70 flex-1" />
                        or email verification code (internet)
                        <span className="h-px bg-border/70 flex-1" />
                      </div>
                    </>
                  )}
                  <form onSubmit={sendOtp} className="space-y-4">
                  <div>
                    <label className="block text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1.5">
                      Email address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/50" />
                      <input
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="engineer@company.example"
                        autoFocus
                        className="w-full pl-9 pr-3 py-2.5 bg-background border border-border/70 rounded text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/60 transition-colors"
                        disabled={loading}
                      />
                    </div>
                  </div>

                  {error && (
                    <div role="alert" className="flex items-start gap-2 text-xs text-red-400 bg-red-900/20 border border-red-700/30 rounded px-3 py-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || cooldownSeconds > 0 || !email.trim()}
                    className="w-full flex items-center justify-center gap-2 py-2.5 bg-primary text-primary-foreground text-sm font-semibold rounded hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                    {loading ? 'Sending…' : cooldownSeconds > 0 ? `Try again in ${cooldownSeconds}s` : 'Send verification code'}
                  </button>

                  <p className="text-[10px] text-muted-foreground/60 text-center">
                    A 6-digit code will be sent to your email. Admin access requires an authorised address.
                  </p>
                  </form>
                </div>
              )}

              {/* Step: otp */}
              {step === 'otp' && (
                <form onSubmit={verifyOtp} className="space-y-4">
                  <p className="text-xs text-muted-foreground">
                    A 6-digit code was sent to{' '}
                    <span className="text-foreground font-mono">{email}</span>.
                    Enter it below.
                  </p>

                  <div>
                    <label className="block text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1.5">
                      Verification code
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/50" />
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={6}
                        value={code}
                        onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        autoFocus
                        className="w-full pl-9 pr-3 py-2.5 bg-background border border-border/70 rounded text-sm text-foreground font-mono tracking-widest placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/60 transition-colors"
                        disabled={loading}
                      />
                    </div>
                  </div>

                  {error && (
                    <div role="alert" className="flex items-start gap-2 text-xs text-red-400 bg-red-900/20 border border-red-700/30 rounded px-3 py-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || cooldownSeconds > 0 || code.length !== 6}
                    className="w-full flex items-center justify-center gap-2 py-2.5 bg-primary text-primary-foreground text-sm font-semibold rounded hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    {loading ? 'Verifying…' : cooldownSeconds > 0 ? `Try again in ${cooldownSeconds}s` : 'Verify & sign in'}
                  </button>

                  <button
                    type="button"
                    onClick={() => { setStep('email'); setCode(''); setError(null); }}
                    className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors py-1"
                  >
                    ← Use a different email
                  </button>
                </form>
              )}

              {/* Step: done */}
              {step === 'done' && (
                <div className="flex flex-col items-center gap-3 py-4">
                  <CheckCircle2 className="w-10 h-10 text-emerald-400" />
                  <div className="text-sm font-semibold text-foreground">Signed in</div>
                  <div className="text-xs text-muted-foreground text-center">
                    {isAdmin
                      ? 'Admin access granted — the POAM note form is now active.'
                      : 'Signed in successfully.'}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
