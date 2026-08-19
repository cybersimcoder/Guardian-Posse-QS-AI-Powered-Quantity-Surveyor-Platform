interface BrownFederalSubscriptionRequiredProps {
  markSrc: string;
  demoHref: string;
  billingPortalHref: string;
  loading: boolean;
  error: string | null;
  onSubscribe: () => void;
  onSignOut: () => void;
}

export default function BrownFederalSubscriptionRequired({
  markSrc,
  demoHref,
  billingPortalHref,
  loading,
  error,
  onSubscribe,
  onSignOut,
}: BrownFederalSubscriptionRequiredProps) {
  return (
    <main className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-[#050D1A] p-8 text-center text-white">
      <div className="pointer-events-none absolute inset-0 opacity-70" style={{
        backgroundImage: "radial-gradient(circle, rgba(26,111,214,0.10) 1px, transparent 1px)",
        backgroundSize: "28px 28px",
      }} />
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1A6FD6]/10 blur-[130px]" />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border border-[#1A6FD6]/20 bg-[#0A1628]/80 px-7 py-9 shadow-2xl backdrop-blur">
        <a href={demoHref} aria-label="Return to Brown Federal public demonstration">
          <img src={markSrc} alt="Brown Federal Services" className="h-16 w-16 object-contain drop-shadow-lg" />
        </a>
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6A9ED8]">
            Brown Federal Services
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Workspace subscription required</h1>
        </div>
        <p className="text-sm leading-relaxed text-[#7A9ABE]">
          Your account is authenticated, but an active workspace subscription is required to open connected telemetry.
        </p>

        {error && <p className="text-xs text-amber-400">{error}</p>}

        <button
          type="button"
          onClick={onSubscribe}
          disabled={loading}
          className="w-full rounded-lg bg-[#1A6FD6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2680E8] disabled:opacity-60"
        >
          {loading ? "Opening secure checkout…" : "Activate workspace subscription"}
        </button>
        <a
          href={billingPortalHref}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-[#7A9ABE] underline transition-colors hover:text-white"
        >
          Already subscribed? Manage billing →
        </a>
        <button
          type="button"
          onClick={onSignOut}
          className="text-sm text-[#7A9ABE] underline transition-colors hover:text-white"
        >
          Sign out
        </button>
      </div>
    </main>
  );
}