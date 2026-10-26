/**
 * PlatformSetup — first-boot setup wizard.
 *
 * Shown automatically when the Hub has no registered users yet.
 * Creates the first superAdmin account entirely offline — no Clerk needed.
 */
import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { API_BASE } from "@/lib/api";

export default function PlatformSetup() {
  const [, navigate] = useLocation();
  const [checking, setChecking] = useState(true);
  const [deploymentName, setDeploymentName] = useState("Guardian Posse Hub");
  const [adminName, setAdminName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch(`${API_BASE}platform/setup-status`)
      .then(r => r.json())
      .then((d: { setupComplete: boolean; deploymentName?: string }) => {
        if (d.setupComplete) {
          navigate("/platform-login");
        } else {
          if (d.deploymentName) setDeploymentName(d.deploymentName);
          setChecking(false);
        }
      })
      .catch(() => setChecking(false));
  }, [navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) { setError("Passwords do not match."); return; }
    if (password.length < 12) { setError("Password must be at least 12 characters."); return; }
    if (!/[A-Z]/.test(password)) { setError("Password must contain at least one uppercase letter."); return; }
    if (!/[0-9]/.test(password)) { setError("Password must contain at least one number."); return; }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}platform/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name: adminName, password, deploymentName }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.message ?? body.error ?? "Setup failed. Please try again.");
        return;
      }
      localStorage.setItem("platform_token", body.token);
      localStorage.setItem("platform_user", JSON.stringify(body.user));
      navigate("/user-management");
    } catch {
      setError("Network error — check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 py-12">
      {/* Header */}
      <div className="mb-8 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-lg border-2 border-primary/60 bg-primary/10 mb-4">
          <svg className="w-7 h-7 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.955 11.955 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
          </svg>
        </div>
        <h1 className="font-serif text-2xl md:text-3xl font-bold text-foreground">Hub First-Time Setup</h1>
        <p className="text-sm text-muted-foreground mt-1">Create your administrator account to activate this Hub.</p>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="w-full max-w-md space-y-4 border border-border bg-card px-6 py-7 rounded-lg">
        <div>
          <label className="block text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1.5">
            Deployment Name
          </label>
          <input
            type="text"
            value={deploymentName}
            onChange={e => setDeploymentName(e.target.value)}
            placeholder="e.g. Acme Corp Guardian Hub"
            maxLength={80}
            className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
          />
          <p className="text-[11px] text-muted-foreground mt-1">Shown on the login page for your team.</p>
        </div>

        <div className="border-t border-border pt-4">
          <p className="text-xs font-mono uppercase tracking-widest text-primary/80 mb-3">Administrator Account</p>
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Full Name</label>
              <input
                type="text"
                value={adminName}
                onChange={e => setAdminName(e.target.value)}
                required
                autoComplete="name"
                placeholder="Your full name"
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="admin@yourorganization.com"
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                autoComplete="new-password"
                placeholder="Min 12 chars · 1 uppercase · 1 number"
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Confirm Password</label>
              <input
                type="password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                required
                autoComplete="new-password"
                placeholder="Repeat password"
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="border border-red-500/40 bg-red-500/10 px-3 py-2 rounded text-sm text-red-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 px-4 bg-primary text-primary-foreground text-sm font-semibold rounded hover:bg-primary/90 disabled:opacity-60 disabled:cursor-wait transition-colors"
        >
          {loading ? "Creating account…" : "Create Admin Account →"}
        </button>

        <p className="text-[11px] text-center text-muted-foreground">
          This account is stored locally in your Hub's database — no internet connection required.
          After setup you can invite additional team members from the User Management page.
        </p>
      </form>
    </div>
  );
}
