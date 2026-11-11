/**
 * AcceptInvite — new user sets their name and password from an invite link.
 *
 * URL: /accept-invite?token=<plaintext-32-byte-hex>
 * No Clerk required — fully offline.
 */
import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { API_BASE } from "@/lib/api";

export default function AcceptInvite() {
  const [, navigate] = useLocation();
  const [deploymentName, setDeploymentName] = useState("Guardian Posse Hub");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tokenMissing, setTokenMissing] = useState(false);

  const token = new URLSearchParams(window.location.search).get("token") ?? "";

  useEffect(() => {
    if (!token) { setTokenMissing(true); return; }
    fetch(`${API_BASE}platform/setup-status`)
      .then(r => r.json())
      .then((d: { deploymentName?: string }) => {
        if (d.deploymentName) setDeploymentName(d.deploymentName);
      })
      .catch(() => {});
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) { setError("Passwords do not match."); return; }
    if (password.length < 12) { setError("Password must be at least 12 characters."); return; }
    if (!/[A-Z]/.test(password)) { setError("Must include at least one uppercase letter."); return; }
    if (!/[0-9]/.test(password)) { setError("Must include at least one number."); return; }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}platform/accept-invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, name, password }),
      });
      const body = await res.json();
      if (!res.ok) {
        const msgs: Record<string, string> = {
          invite_invalid_or_expired: "This invite link has expired or is no longer valid. Contact your Hub administrator for a new one.",
          invite_already_used: "This invite link has already been used. Please sign in or contact your administrator.",
          email_already_registered: "An account with this email already exists. Please sign in.",
          weak_password: body.message ?? "Password does not meet requirements.",
        };
        setError(msgs[body.error] ?? body.message ?? "Account creation failed.");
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

  if (tokenMissing) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 text-center">
        <div className="text-red-400 text-sm mb-2">Invalid invite link — no token found.</div>
        <p className="text-xs text-muted-foreground">Contact your Hub administrator for a new invite link.</p>
        <button onClick={() => navigate("/platform-login")} className="mt-4 text-xs text-primary hover:underline">Go to sign-in →</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 py-12">
      <div className="mb-8 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-lg border-2 border-primary/60 bg-primary/10 mb-4">
          <svg className="w-7 h-7 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
          </svg>
        </div>
        <h1 className="font-serif text-2xl md:text-3xl font-bold text-foreground">You've been invited</h1>
        <p className="text-sm text-muted-foreground mt-1">Create your account on <span className="text-foreground">{deploymentName}</span></p>
      </div>

      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 border border-border bg-card px-6 py-7 rounded-lg">
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Your Full Name</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              required
              autoFocus
              autoComplete="name"
              placeholder="Your full name"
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
          {loading ? "Creating account…" : "Create My Account →"}
        </button>

        <p className="text-[11px] text-center text-muted-foreground">
          Your account is stored locally in your organization's Hub — no external services required.
        </p>
      </form>
    </div>
  );
}
