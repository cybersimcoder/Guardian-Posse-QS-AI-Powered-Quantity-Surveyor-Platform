import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Shield } from "lucide-react";

export default function Auth() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [, setLocation] = useLocation();

  const API_BASE = import.meta.env.BASE_URL.replace("/talent-scout/", "/api-server/api/");

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    // Stub request
    try {
      await fetch(`${API_BASE}auth/talent-scout/start`, { method: "POST" });
    } catch {
      // Ignore errors for now as per instructions
    }
    setTimeout(() => {
      setLoading(false);
      setStep("code");
    }, 1000);
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    // Stub request
    try {
      await fetch(`${API_BASE}auth/talent-scout/verify`, { method: "POST" });
    } catch {
      // Ignore errors
    }
    setTimeout(() => {
      setLoading(false);
      setLocation("/app/scouts");
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[400px] bg-primary/10 blur-[120px] rounded-full pointer-events-none" />
      
      <div className="w-full max-w-md relative z-10">
        <div className="text-center mb-10">
          <Link href="/" className="inline-block">
            <span className="font-display font-bold text-3xl tracking-wide">Kojie</span>
            <span className="text-sm font-sans text-muted-foreground uppercase tracking-widest ml-2">Scout</span>
          </Link>
        </div>

        <div className="glass-panel border border-border rounded-xl p-8 shadow-xl">
          <div className="bg-primary/10 border border-primary/20 rounded-md p-3 mb-8 flex items-start gap-3">
            <Shield className="w-5 h-5 text-primary mt-0.5 shrink-0" />
            <p className="text-sm text-primary/90 font-mono">
              Scaffold mode: Backend auth is not wired. You may enter any details to continue.
            </p>
          </div>

          {step === "email" ? (
            <form onSubmit={handleEmailSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-muted-foreground">Work Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="bg-background border-border h-12"
                />
              </div>
              <Button type="submit" className="w-full h-12 text-base" disabled={loading}>
                {loading ? "Sending..." : "Send Login Code"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleCodeSubmit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="code" className="text-muted-foreground">Verification Code</Label>
                <Input
                  id="code"
                  type="text"
                  required
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="bg-background border-border h-12 font-mono tracking-[0.5em] text-center text-lg"
                  maxLength={6}
                />
                <p className="text-xs text-muted-foreground text-center mt-2">
                  Sent to {email}
                </p>
              </div>
              <Button type="submit" className="w-full h-12 text-base" disabled={loading}>
                {loading ? "Verifying..." : "Verify & Login"}
              </Button>
            </form>
          )}
        </div>
        
        <p className="text-center text-xs text-muted-foreground mt-8 font-mono">
          Passwordless OTP — backend wiring pending.
        </p>
      </div>
    </div>
  );
}
