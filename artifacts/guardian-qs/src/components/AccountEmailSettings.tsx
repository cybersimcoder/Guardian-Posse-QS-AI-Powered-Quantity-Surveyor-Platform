import { useState } from "react";
import { Link } from "wouter";
import { useAuth } from "@/lib/authContext";

/** Use the provider's verification flow, not an application-side email rewrite. */
export function AccountEmailSettings({ compact = false }: { compact?: boolean }) {
  const { authSource, isLoaded, isSignedIn, openAccountSettings } = useAuth();
  const [error, setError] = useState(false);
  const available = authSource === "clerk" && isLoaded && isSignedIn &&
    typeof openAccountSettings === "function";
  if (compact && !available) return null;
  if (!available) {
    if (authSource !== "clerk") return <p className="text-sm text-muted-foreground">
      Cloud sign-in email settings require configured hosted authentication.
      Local Hub accounts are separate; this page cannot change a cloud email.
    </p>;
    if (!isLoaded) return <p role="status">Checking your hosted account…</p>;
    if (!isSignedIn) return <p>
      <Link href="/sign-in" className="underline">Sign in to manage your email</Link>.
      Use your existing sign-in method; a Google-linked account does not require an application password.
    </p>;
    return <p role="alert">Account settings are unavailable. Reload after hosted authentication is restored.</p>;
  }
  return <div className={compact ? "text-xs" : "space-y-2"}>
    <button type="button"
      className="rounded border border-border px-2 py-1 text-sm hover:text-primary"
      onClick={() => {
        setError(false);
        try { openAccountSettings(); } catch { setError(true); }
      }}>
      Manage sign-in email
    </button>
    {!compact && <p className="text-sm text-muted-foreground">
      Open your Clerk profile to add and verify an email, then select your primary address if permitted.
      Changing an email does not migrate local Hub accounts or grant application permissions.
      Keep your existing verified address until workspace access has been checked.
    </p>}
    {error && <p role="alert">Account settings could not open. Reload and sign in again before retrying.</p>}
  </div>;
}
