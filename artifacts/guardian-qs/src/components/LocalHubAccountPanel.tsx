import { useState } from "react";
import { isLocalOperatorAccessEnabled, LocalAccountRecovery } from "@workspace/api-client-react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";

export function LocalHubAccountPanel({ collapseVerifiedRecovery = false }: { collapseVerifiedRecovery?: boolean }) {
  const { localHub } = useAuth();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!localHub) return null;
  if (!localHub.loaded) return <p role="status">Checking the local Hub account…</p>;
  if (isLocalOperatorAccessEnabled()) {
    const needsFirstAdmin = localHub.setupComplete === false;
    return <section className="space-y-3">
      {needsFirstAdmin && <div role="status" className="rounded border border-amber-400/50 bg-amber-950/30 p-4 text-sm text-amber-100">
        <strong>No local Hub administrator is set up yet.</strong> Create the first local administrator account below without Clerk or internet access. Installation-operator access does not replace a human administrator.
      </div>}
      {localHub.user && <p>Verified local session: {localHub.user.email} · {localHub.user.role}</p>}
      {localHub.error && <p role="alert">{localHub.error}</p>}
      {collapseVerifiedRecovery && localHub.user && !localHub.error && !needsFirstAdmin ? (
        <details>
          <summary className="cursor-pointer underline">Verify or switch local account</summary>
          <LocalAccountRecovery apiUrl={`${getApiBase()}/api`} onVerified={() => { void localHub.refresh(); }} />
        </details>
      ) : <LocalAccountRecovery apiUrl={`${getApiBase()}/api`} onVerified={() => { void localHub.refresh(); }} />}
    </section>;
  }
  if (localHub.user) return <div className="flex items-center gap-4 rounded border border-white/20 p-4">
    <span>Local Hub session: {localHub.user.email} · {localHub.user.role}</span>
    {isLocalOperatorAccessEnabled()
      ? <span className="text-sm">Installation operator on the Hub computer. Administrator and high-risk actions need a separate verified account.</span>
      : <button type="button" onClick={localHub.signOut} className="underline">Sign out locally</button>}
  </div>;
  const setup = localHub.setupComplete === false;
  return <section className="rounded border border-amber-400/40 bg-slate-900 p-5 space-y-3" aria-label="Local Hub account">
    <h2 className="text-lg font-semibold">{setup ? "Set up the first local Hub administrator" : "Sign in to this local Hub"}</h2>
    <p className="text-sm text-slate-300">Local authentication does not need Clerk or internet access. It does not grant cloud workspace access.</p>
    {setup && <p className="text-sm text-amber-200">Creating this account writes the first administrator to this Hub’s configured database. Confirm this is the intended Hub before proceeding. It does not enroll Pis or replace any node keys.</p>}
    {localHub.error && <p role="alert">{localHub.error}</p>}
    {error && <p role="alert">{error}</p>}
    <form className="grid max-w-md gap-3" onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      setError(null);
      if (setup && password !== confirm) { setError("Passwords do not match."); return; }
      setBusy(true);
      try {
        await localHub.authenticate(setup ? "setup" : "login", setup ? { email, name, password } : { email, password });
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "Local authentication failed.");
      } finally {
        setPassword(""); setConfirm(""); setBusy(false);
      }
    }}>
      {setup && <label>Name<input className="block w-full rounded bg-slate-800 p-2" value={name} onChange={e => setName(e.target.value)} required autoComplete="name" /></label>}
      <label>Email<input className="block w-full rounded bg-slate-800 p-2" type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="username" /></label>
      <label>Password<input className="block w-full rounded bg-slate-800 p-2" type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={setup ? 12 : undefined} autoComplete={setup ? "new-password" : "current-password"} /></label>
      {setup && <label>Confirm password<input className="block w-full rounded bg-slate-800 p-2" type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required autoComplete="new-password" /></label>}
      <button className="rounded bg-amber-400 p-2 font-semibold text-slate-950 disabled:opacity-50" disabled={busy}>{busy ? "Checking…" : setup ? "Create first local administrator" : "Sign in locally"}</button>
    </form>
    <button type="button" className="text-sm underline" disabled={busy} onClick={() => { void localHub.refresh(); }}>Retry local account check</button>
    <p className="text-xs text-slate-400">Enter credentials only here, never in chat. Private-LAN HTTP does not authenticate or encrypt transport; use an approved HTTPS endpoint or a secured SSH tunnel for remote sign-in.</p>
  </section>;
}