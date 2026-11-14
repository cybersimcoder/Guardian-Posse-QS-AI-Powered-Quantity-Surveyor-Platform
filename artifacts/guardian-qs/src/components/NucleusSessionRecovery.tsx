import { useEffect, useState } from "react";
import { useAuth } from "@/lib/authContext";

/** Account/API recovery is independent of run start/stop and codebook approval. */
export function NucleusSessionRecovery({ onRecovered }: { onRecovered?: () => void } = {}) {
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [awaiting, setAwaiting] = useState(false);
  useEffect(() => {
    if (!awaiting || busy || auth.apiSessionStatus === "loading") return;
    setAwaiting(false);
    if (auth.isSignedIn && auth.apiSessionStatus === "ready") onRecovered?.();
    else setFailed(true);
  }, [awaiting, busy, auth.apiSessionStatus, auth.isSignedIn, onRecovered]);
  async function reconnect() {
    setBusy(true); setFailed(false); setAwaiting(false);
    try {
      if (auth.reconnectApiSession) await auth.reconnectApiSession();
      else if (auth.getApiToken && !await auth.getApiToken()) throw Error("session_unavailable");
      else if (!auth.getApiToken) throw Error("recovery_unavailable");
      setAwaiting(true);
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  const messages = {
    sign_in_required: "Your sign-in needs attention. Sign in again, then reconnect API access.",
    session_expired: "Your API session expired. Sign in again or reconnect to continue.",
    access_denied: "Your account does not have access to this operation. Reconnecting will not grant additional permissions.",
    api_unavailable: "You may still be signed in. The API connection could not be established.",
    invalid_response: "The API session response could not be verified. No operation was authorized.",
    identity_changed: "The account changed. Reconnect using your current account.",
  };
  return (
    <section aria-label="Nucleus session connection" className="rounded-lg border border-cyan-500/25 bg-slate-950/40 p-3 text-xs space-y-2" data-testid="nucleus-session-recovery">
      <div className="font-semibold text-cyan-300">Account connection · separate from Nucleus run state</div>
      <p role="status">
        {auth.isLoaded === false ? "Checking your sign-in…"
          : auth.isSignedIn === false ? "Sign in to start a Nucleus operation. Stopping a run does not sign you out."
          : auth.apiSessionStatus === "loading" ? "Connecting your verified account to the API…"
          : auth.apiSessionStatus === "error" ? messages[auth.apiSessionError ?? "api_unavailable"]
          : auth.apiSessionStatus === "ready" ? "Account/API session connected. Each action still requires its own permissions."
          : "API access is verified before an operation starts."}
      </p>
      <div className="flex flex-wrap gap-3">
        {auth.requestSignIn && (auth.isSignedIn === false || auth.apiSessionError === "session_expired" || auth.apiSessionError === "sign_in_required") &&
          <button type="button" className="underline" onClick={auth.requestSignIn}>Sign in to continue</button>}
        <button type="button" disabled={busy || auth.isLoaded === false} onClick={() => void reconnect()} className="underline disabled:opacity-50">
          {busy ? "Reconnecting…" : auth.authSource === "platform" ? "Reconnect local Hub session" : "Reconnect API access"}
        </button>
      </div>
      {failed && <p role="alert">Could not reconnect. Your retained evidence was not deleted. Check sign-in and API availability.</p>}
    </section>
  );
}
