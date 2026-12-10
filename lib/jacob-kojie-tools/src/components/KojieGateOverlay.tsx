import { useState, FormEvent } from "react";
import { Atom, CheckCircle2, Loader2, Mail, User } from "lucide-react";
import { useKojieGate } from "@/lib/kojie-gate";

// Full-screen overlay that gates access to kojie-tools free calculators
// until the visitor provides a (username, email) combination. Persists in
// localStorage + verifies server-side on every app load.
export function KojieGateOverlay({ children }: { children: React.ReactNode }) {
  const { state, claim } = useKojieGate();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ firstTime: boolean } | null>(null);

  // Loading state — render nothing visible to avoid flash of locked content,
  // but keep the app mounted underneath so HMR + state work.
  if (state === "loading") {
    return (
      <>
        <div className="fixed inset-0 z-[100] bg-background flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
        </div>
        <div aria-hidden className="opacity-0 pointer-events-none">{children}</div>
      </>
    );
  }

  if (state === "open") {
    return <>{children}</>;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const result = await claim(username, email);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // Brief success splash before unmount
    setSuccess({ firstTime: result.firstTime });
    setTimeout(() => { /* useKojieGate state already set to open */ }, 800);
  }

  return (
    <>
      {/* Locked content underneath, blurred — still mounted so route is ready */}
      <div aria-hidden className="opacity-0 pointer-events-none">{children}</div>

      <div
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kojie-gate-title"
      >
        <div className="w-full max-w-md bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
          {/* Header band */}
          <div className="bg-gradient-to-r from-emerald-500/15 via-emerald-500/5 to-transparent border-b border-border px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                <Atom className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h2 id="kojie-gate-title" className="font-display font-black text-lg tracking-wider leading-tight">
                  <span className="text-emerald-400">KOJIE</span>
                  <span className="text-foreground">.WORKS</span>
                </h2>
                <p className="text-[11px] text-muted-foreground font-mono uppercase tracking-wider">
                  Nuclear &amp; Engineering Calculators
                </p>
              </div>
            </div>
          </div>

          {success ? (
            <div className="px-6 py-10 text-center">
              <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-7 h-7 text-emerald-400" />
              </div>
              <p className="text-base font-semibold text-foreground mb-1">
                You're in, {username}.
              </p>
              <p className="text-sm text-muted-foreground">
                {success.firstTime
                  ? "We sent a welcome email to your inbox."
                  : "Welcome back."}
              </p>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="px-6 py-6 space-y-5">
              <div>
                <p className="text-sm text-foreground/90 leading-relaxed">
                  Used by returning and new accounts. Just choose a username — we'll
                  verify by email.
                </p>
                <p className="text-xs text-muted-foreground mt-2">
                  Same email with a different username works too; you'll get a fresh
                  welcome to that name.
                </p>
              </div>

              <div className="space-y-3">
                <label className="block">
                  <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">
                    Username
                  </span>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type="text"
                      required
                      autoFocus
                      autoComplete="username"
                      maxLength={40}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. j.collins"
                      className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-background border border-border focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 text-foreground placeholder:text-muted-foreground/60"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">
                    Email
                  </span>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-background border border-border focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 text-foreground placeholder:text-muted-foreground/60"
                    />
                  </div>
                </label>
              </div>

              {error && (
                <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !username.trim() || !email.trim()}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? "Verifying…" : "Enter the calculators"}
              </button>

              <p className="text-[11px] text-muted-foreground text-center leading-relaxed">
                By continuing you agree to receive a one-time welcome email. We use
                Resend for delivery and never share your address.
              </p>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
