/**
 * PlatformLogin — Single Shared Hub Sign-In Portal.
 *
 * Authenticates against the local Hub's `platform_users` table (offline, zero
 * internet or emailed verification codes). Verifies the issued JWT via
 * `GET /api/platform/me` before committing browser storage so Guardian Posse
 * Grid, Jacob Evidence, and Guardian QS on the same Hub origin share one
 * verified local session.
 *
 * Local Hub accounts remain strictly separate from cloud Clerk workspaces.
 */
import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { API_BASE } from "@/lib/api";

interface HubUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

const HUB_TOKEN_KEYS = ["platform_token", "gp_token", "gp_session_token"] as const;

function getStoredToken(): string | null {
  try {
    return localStorage.getItem("platform_token");
  } catch {
    return null;
  }
}

export function safeHubReturnPath(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
  return trimmed;
}

function readRequestedReturnPath(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = safeHubReturnPath(params.get("returnTo"));
    if (fromQuery) return fromQuery;
    return safeHubReturnPath(sessionStorage.getItem("local-hub-return-path"));
  } catch {
    return null;
  }
}

function commitVerifiedHubSession(token: string, user: HubUser) {
  for (const key of HUB_TOKEN_KEYS) {
    localStorage.setItem(key, token);
  }
  localStorage.setItem("platform_user", JSON.stringify(user));
  window.dispatchEvent(new CustomEvent("gp-auth-changed"));
  window.dispatchEvent(new Event("gp-local-operator-changed"));
}

function clearHubSession() {
  for (const key of HUB_TOKEN_KEYS) {
    localStorage.removeItem(key);
  }
  localStorage.removeItem("platform_user");
  window.dispatchEvent(new CustomEvent("gp-auth-changed"));
  window.dispatchEvent(new Event("gp-local-operator-changed"));
}

export default function PlatformLogin() {
  const [, navigate] = useLocation();
  const [deploymentName, setDeploymentName] = useState("Guardian Posse Hub");
  const [signedInUser, setSignedInUser] = useState<HubUser | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  const basePrefix = import.meta.env.BASE_URL.replace(/\/$/, "");

  function redirectAfterLogin(target: string | null) {
    try {
      sessionStorage.removeItem("local-hub-return-path");
    } catch { /* ignore */ }
    if (!target) return;
    // Cross-app paths (Evidence or QS Hub) live outside Grid's wouter base
    // prefix and require full same-origin navigation.
    if (
      target.startsWith("/ai-governance-evidence") ||
      target === "/local-access" ||
      target.startsWith("/local-access/") ||
      target === "/hub-governance" ||
      target.startsWith("/hub-governance/") ||
      target === "/audit-evidence" ||
      target.startsWith("/audit-evidence/")
    ) {
      window.location.assign(target);
      return;
    }
    const inner = basePrefix && target.startsWith(`${basePrefix}/`)
      ? target.slice(basePrefix.length) || "/"
      : target;
    if (inner !== "/platform-login") {
      navigate(inner);
    }
  }

  useEffect(() => {
    const token = getStoredToken();
    Promise.all([
      fetch(`${API_BASE}platform/setup-status`, { cache: "no-store" }).then(r => r.json()).catch(() => null),
      token
        ? fetch(`${API_BASE}platform/me`, {
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}` },
          }).then(r => (r.ok ? r.json() : null)).catch(() => null)
        : Promise.resolve(null),
    ]).then(([status, me]) => {
      if (status && !status.setupComplete) {
        navigate("/platform-setup");
        return;
      }
      if (status?.deploymentName) setDeploymentName(status.deploymentName);
      if (me?.user && token) {
        commitVerifiedHubSession(token, me.user as HubUser);
        const returnTo = readRequestedReturnPath();
        if (returnTo && returnTo !== "/platform-login" && returnTo !== `${basePrefix}/platform-login`) {
          redirectAfterLogin(returnTo);
          return;
        }
        setSignedInUser(me.user as HubUser);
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
      if (!res.ok || !body?.token) {
        setError(
          res.status === 401
            ? "Incorrect email or password."
            : body.message ?? body.error ?? "Sign-in failed.",
        );
        return;
      }
      // Verify the issued token against /api/platform/me before committing
      // shared Hub storage keys across Grid, Evidence, and QS.
      const verifyRes = await fetch(`${API_BASE}platform/me`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${body.token}` },
      });
      const verifyBody = verifyRes.ok ? await verifyRes.json().catch(() => null) : null;
      if (!verifyRes.ok || !verifyBody?.user) {
        setError("The Hub could not verify the new session. Please try again.");
        return;
      }
      commitVerifiedHubSession(body.token, verifyBody.user as HubUser);
      const returnTo = readRequestedReturnPath();
      if (returnTo && returnTo !== "/platform-login" && returnTo !== `${basePrefix}/platform-login`) {
        redirectAfterLogin(returnTo);
        return;
      }
      setSignedInUser(verifyBody.user as HubUser);
    } catch {
      setError("Network error — check your Hub connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleSignOut() {
    clearHubSession();
    setSignedInUser(null);
    setPassword("");
    setError(null);
  }

  if (checking) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  if (signedInUser) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 py-12" data-testid="hub-portal-signed-in">
        <div className="w-full max-w-md border border-border bg-card px-6 py-7 rounded-lg space-y-5">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-emerald-400">Shared Hub Session Active</p>
            <h1 className="font-serif text-2xl font-bold text-foreground mt-1">{deploymentName}</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Signed in locally as <span className="text-foreground font-medium">{signedInUser.email}</span> ({signedInUser.role}).
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Open Hub Apps</p>
            {(() => {
              const isMultiPortHub = typeof window !== "undefined" && window.location.port === "5176";
              const host = typeof window !== "undefined" ? `${window.location.protocol}//${window.location.hostname}` : "";
              const evidenceHref = isMultiPortHub ? `${host}:5179/ai-governance-evidence/` : "/ai-governance-evidence/";
              const qsHref = isMultiPortHub ? `${host}:5173/local-access` : "/local-access";
              return (
                <>
                  <a href={`${basePrefix || "/guardianposse-grid"}/`} data-testid="hub-portal-open-grid"
                    className="block w-full text-center py-2.5 px-4 bg-primary text-primary-foreground text-sm font-semibold rounded hover:bg-primary/90 transition-colors">
                    Open Guardian Posse Grid →
                  </a>
                  <a href={evidenceHref} data-testid="hub-portal-open-evidence"
                    className="block w-full text-center py-2.5 px-4 border border-border bg-background text-sm font-semibold rounded hover:bg-muted/40 transition-colors">
                    Open Jacob Evidence →
                  </a>
                  <a href={qsHref} data-testid="hub-portal-open-qs"
                    className="block w-full text-center py-2.5 px-4 border border-border bg-background text-sm font-semibold rounded hover:bg-muted/40 transition-colors">
                    Open Guardian QS Hub →
                  </a>
                </>
              );
            })()}
            <a href={`${basePrefix || "/guardianposse-grid"}/user-management`}
              className="block w-full text-center py-2 px-4 text-xs text-muted-foreground hover:text-foreground underline">
              Manage Hub Users
            </a>
          </div>

          <p className="text-[11px] text-muted-foreground/80 leading-relaxed">
            No internet or verification code required. Local Hub accounts stay separate from cloud Clerk workspaces.
          </p>

          <button
            type="button"
            onClick={handleSignOut}
            data-testid="hub-portal-sign-out"
            className="w-full py-2 px-4 border border-red-500/40 text-red-300 text-xs font-semibold rounded hover:bg-red-500/10 transition-colors"
          >
            Sign out of Hub
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 py-12" data-testid="hub-portal-login">
      <div className="mb-8 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-lg border-2 border-primary/60 bg-primary/10 mb-4">
          <svg className="w-7 h-7 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
          </svg>
        </div>
        <h1 className="font-serif text-2xl md:text-3xl font-bold text-foreground">{deploymentName}</h1>
        <p className="text-sm text-muted-foreground mt-1">Sign in to your local Hub account</p>
        <p className="text-xs text-muted-foreground/80 mt-0.5">Shared Hub Sign-In Portal · Grid, Evidence &amp; QS</p>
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
          <div role="alert" className="border border-red-500/40 bg-red-500/10 px-3 py-2 rounded text-sm text-red-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 px-4 bg-primary text-primary-foreground text-sm font-semibold rounded hover:bg-primary/90 disabled:opacity-60 disabled:cursor-wait transition-colors"
        >
          {loading ? "Signing in…" : "Sign In to Hub →"}
        </button>

        <p className="text-[11px] text-center text-muted-foreground">
          Don't have an account?{" "}
          <span className="text-primary/70">Contact your Hub administrator to receive an invite link.</span>
        </p>
      </form>

      <p className="mt-6 text-[11px] text-muted-foreground/70 text-center max-w-xs">
        Offline Hub sign-in — no internet connection or emailed verification code required. Local Hub accounts stay separate from cloud Clerk workspaces.
      </p>
    </div>
  );
}
