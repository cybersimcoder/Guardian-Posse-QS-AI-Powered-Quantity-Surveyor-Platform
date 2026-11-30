import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TalentScoutLogo } from "@/components/Logo";
import { sendOtp, verifyOtp } from "@/lib/api";
import { setSession } from "@/lib/auth";
import { Shield, AlertCircle } from "lucide-react";
import { SdvosbBadge } from "@/components/SdvosbBadge";

export default function Auth() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, setLocation] = useLocation();

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await sendOtp(email.trim().toLowerCase());
      setStep("code");
    } catch (err: any) {
      setError(err?.message ?? "Could not send the code. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const normalized = email.trim().toLowerCase();
      const result = await verifyOtp(normalized, code.trim());
      if (!result.token) {
        setError("Verification succeeded but no session token was returned. Please contact support.");
        return;
      }
      // Access gate: only emails on the approved list can enter.
      if (!result.isAdmin) {
        setError(
          "Your email is not on the access list. Contact kojie@guardianposse.com or Brown Federal Services to request access.",
        );
        return;
      }
      setSession({ token: result.token, email: normalized, isAdmin: !!result.isAdmin });
      // Honor ?next=<path> so users bounced through auth land on the page
      // they originally requested (e.g. /app/finder from a Jobs "Find people"
      // click, or /vertical/medical from a vertical-page CTA). Whitelist the
      // path prefixes that can be restored — anything else falls back to the
      // default /app/scouts landing — and reject double-slash to block open
      // redirects like //evil.com.
      const params = new URLSearchParams(window.location.search);
      const rawNext = params.get("next") || "";
      const allowedPrefixes = ["/app/", "/vertical/"];
      const safeNext =
        !rawNext.includes("//") && allowedPrefixes.some((p) => rawNext.startsWith(p))
          ? rawNext
          : "/app/scouts";
      setLocation(safeNext);
    } catch (err: any) {
      setError(err?.message ?? "Verification failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <SiteMeta
        title="Sign in — Talent Scout | Career Changers, Veterans & Specialists Welcome"
        description="Sign in to Talent Scout with an emailed code, no password. All backgrounds welcome to explore and apply, including career changers, veterans, and experienced specialists."
        path="/sign-in"
      />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[300px] bg-primary/[0.07] blur-[120px] rounded-full pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        <div className="flex justify-center mb-10">
          <Link href="/">
            <TalentScoutLogo />
          </Link>
        </div>

        <div className="glass-panel border border-border rounded-xl p-8 shadow-xl">
          <div className="mb-6">
            <h1 className="text-xl font-display font-bold mb-1">Sign in</h1>
            <p className="text-xs text-muted-foreground mb-2" data-testid="text-welcome-auth">
              Career changers, veterans, and experienced specialists are welcome here.
            </p>
            <p className="text-sm text-muted-foreground">
              {step === "email"
                ? "We'll email you a 6-digit sign-in code. No password."
                : `Enter the 6-digit code we just sent to ${email}.`}
            </p>
          </div>

          <div className="bg-primary/10 border border-primary/20 rounded-md p-3 mb-6 flex items-start gap-3">
            <Shield className="w-4 h-4 text-primary mt-0.5 shrink-0" />
            <p className="text-xs text-primary/90 font-mono leading-relaxed">
              Access by invitation. Contact kojie@guardianposse.com or your BFS team lead to get on the list.
            </p>
          </div>

          {error && (
            <div className="bg-destructive/10 border border-destructive/30 rounded-md p-3 mb-6 flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
              <p className="text-xs text-destructive font-sans leading-relaxed">{error}</p>
            </div>
          )}

          {step === "email" ? (
            <form onSubmit={handleEmailSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-muted-foreground">Work email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="bg-background border-border h-12"
                  autoFocus
                />
              </div>
              <Button type="submit" className="w-full h-12 text-base" disabled={loading || !email}>
                {loading ? "Sending code…" : "Send sign-in code"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleCodeSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="code" className="text-muted-foreground">6-digit code</Label>
                <Input
                  id="code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  required
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="bg-background border-border h-12 font-mono tracking-[0.5em] text-center text-lg"
                  maxLength={6}
                  autoFocus
                />
              </div>
              <Button type="submit" className="w-full h-12 text-base" disabled={loading || code.length !== 6}>
                {loading ? "Verifying…" : "Verify & sign in"}
              </Button>
              <button
                type="button"
                onClick={() => { setStep("email"); setCode(""); setError(null); }}
                className="text-xs text-muted-foreground hover:text-foreground font-mono w-full text-center"
              >
                Use a different email
              </button>
            </form>
          )}
        </div>

        <div className="flex justify-center mt-8">
          <SdvosbBadge />
        </div>
        <p className="text-center text-xs text-muted-foreground mt-6 font-mono">
          Passwordless OTP via Resend · 15-minute code TTL · 30-day session
        </p>
      </div>
    </div>
  );
}
