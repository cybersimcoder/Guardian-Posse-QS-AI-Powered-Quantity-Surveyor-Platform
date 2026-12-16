import { useState } from "react";
import { Heart, X, ChevronRight, Loader2, Globe } from "lucide-react";
import { API_BASE } from "@/lib/api";

const PRESETS = [
  { label: "$10",  cents: 1000 },
  { label: "$25",  cents: 2500 },
  { label: "$50",  cents: 5000 },
  { label: "$100", cents: 10000 },
  { label: "$250", cents: 25000 },
  { label: "Custom", cents: 0 },
];

export default function DonateButton({ className = "" }: { className?: string }) {
  const [open,    setOpen]    = useState(false);
  const [preset,  setPreset]  = useState<number | null>(null);
  const [custom,  setCustom]  = useState("");
  const [email,   setEmail]   = useState("");
  const [name,    setName]    = useState("");
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState<string | null>(null);

  const isCustom = preset === 0;
  const cents = isCustom
    ? Math.round(parseFloat(custom || "0") * 100)
    : preset ?? 0;

  async function handleDonate() {
    if (!cents || cents < 100) {
      setError("Please enter an amount of at least $1.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const apiBase = API_BASE.endsWith("/") ? API_BASE.slice(0, -1) : API_BASE;
      const res = await fetch(`${apiBase}/stripe/donate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: cents,
          email:  email.trim() || undefined,
          name:   name.trim()  || undefined,
          returnBase: window.location.origin,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Checkout failed");
      window.location.href = data.url;
    } catch (e: any) {
      setError(e.message ?? "Something went wrong. Please try again.");
      setLoading(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-5 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 transition-all ${className}`}
      >
        <Heart className="w-4 h-4 fill-rose-400/40" />
        Support the Mission
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-2xl border border-border bg-background shadow-2xl overflow-hidden">

            {/* Header */}
            <div className="bg-gradient-to-r from-rose-950/60 to-background border-b border-border px-6 py-5">
              <button
                onClick={() => setOpen(false)}
                className="absolute top-4 right-4 p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-3 mb-3">
                <div className="rounded-xl bg-rose-500/15 p-2.5">
                  <Globe className="w-5 h-5 text-rose-400" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground leading-tight">
                    Fund PCM<sup className="text-primary">RTOS</sup> Development
                  </h2>
                  <p className="text-xs text-muted-foreground">Guardian Posse, LLC</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground/90 leading-relaxed">
                This technology is a gift to the Nation. Every dollar accelerates the deployment
                of RTOS-speed AI governance on real critical infrastructure — fighter jets,
                nuclear plants, and autonomous platforms.
              </p>
            </div>

            {/* Body */}
            <div className="px-6 py-5 space-y-5">

              {/* Amount presets */}
              <div>
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/70 mb-3">
                  Choose an amount
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {PRESETS.map(({ label, cents: c }) => (
                    <button
                      key={label}
                      onClick={() => { setPreset(c); setError(null); }}
                      className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition-all ${
                        preset === c
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border bg-muted/10 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {isCustom && (
                  <div className="mt-3 relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm font-bold">$</span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      placeholder="Enter amount"
                      value={custom}
                      onChange={e => { setCustom(e.target.value); setError(null); }}
                      className="w-full pl-7 pr-3 py-2.5 rounded-lg border border-border bg-muted/10 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50 focus:bg-primary/5"
                    />
                  </div>
                )}
              </div>

              {/* Optional fields */}
              <div className="space-y-2">
                <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground/70">
                  Optional
                </p>
                <input
                  type="email"
                  placeholder="Email (for receipt)"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-border bg-muted/10 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50 focus:bg-primary/5"
                />
                <input
                  type="text"
                  placeholder="Your name (displayed as donor)"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-border bg-muted/10 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/50 focus:bg-primary/5"
                />
              </div>

              {error && (
                <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <button
                onClick={handleDonate}
                disabled={loading || (!preset && preset !== 0)}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-3 transition-all"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Heart className="w-4 h-4 fill-white/30" />
                    Donate
                    {cents >= 100 && (
                      <span className="ml-1 opacity-80">
                        ${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <p className="text-center text-[13px] text-muted-foreground/50">
                Secured by Stripe · One-time payment · No account required
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
