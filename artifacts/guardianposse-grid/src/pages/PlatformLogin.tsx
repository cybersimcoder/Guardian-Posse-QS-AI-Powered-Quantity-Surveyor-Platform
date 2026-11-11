/**
 * PlatformLogin — local Hub sign-in page.
 *
 * Authenticates against the platform_users table (offline, no Clerk).
 * On success, stores the platform JWT in localStorage and redirects to home.
 */
import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { API_BASE } from "@/lib/api";

function getStoredToken() { return localStorage.getItem("platform_token"); }

function postLoginPath() {
  const requested = sessionStorage.getItem("local-hub-return-path");
  sessionStorage.removeItem("local-hub-return-path");
  return requested?.startsWith("/") && !requested.startsWith("//")
    ? requested
    : "/user-management";
}

export default function PlatformLogin() {
  const [, navigate] = useLocation();
  const [deploymentName, setDeploymentName] = useState("Guardian Posse Hub");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // Check setup status and current session in parallel
    Promise.all([
      fetch(`${API_BASE}platform/setup-status`).then(r => r.json()).catch(() => null),
      getStoredToken()
        ? fetch(`${API_BASE}platform/me`, {
            headers: { Authorization: `Bearer ${getStoredToken()}` },
          }).then(r => r.ok ? r.json() : null).catch(() => null)
        : Promise.resolve(null),
    ]).then(([status, me]) => {
      if (status && !status.setupComplete) {
        navigate("/platform-setup");
        return;
      }
      if (status?.deploymentName) setDeploymentName(status.deploymentName);
      if (me?.user) {
         navigate(postLoginPath());
        return;
      }
      setChecking(false);
    });
  }, [navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}platform/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(
          res.status === 401
            ? "Incorrect email or password."
            : body.message ?? body.error ?? "Sign-in failed.",
        );
        return;
      }
      localStorage.setItem("platform_token", body.token);
      localStorage.setItem("platform_user", JSON.stringify(body.user));
       navigate(postLoginPath());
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
      <div className="mb-8 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-lg border-2 border-primary/60 bg-primary/10 mb-4">
          <svg className="w-7 h-7 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
          </svg>
        </div>
        <h1 className="font-serif text-2xl md:text-3xl font-bold text-foreground">{deploymentName}</h1>
        <p className="text-sm text-muted-foreground mt-1">Sign in to your local Hub account</p>
      </div>

      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 border border-border bg-card px-6 py-7 rounded-lg">
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoFocus
              autoComplete="email"
              placeholder="you@yourorganization.com"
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
              autoComplete="current-password"
              placeholder="Your password"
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
          {loading ? "Signing in…" : "Sign In →"}
        </button>

        <p className="text-[11px] text-center text-muted-foreground">
          Don't have an account?{" "}
          <span className="text-primary/70">Contact your Hub administrator to receive an invite link.</span>
        </p>
      </form>

      <p className="mt-6 text-[11px] text-muted-foreground/60 text-center max-w-xs">
        This is an offline Hub account — no internet connection required. Authentication is handled locally by your Postgres database.
      </p>
    </div>
  );
}
