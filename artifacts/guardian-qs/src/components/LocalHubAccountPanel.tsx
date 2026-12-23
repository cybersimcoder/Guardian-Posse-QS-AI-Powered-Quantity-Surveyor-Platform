import { useState } from "react";
import { isLocalOperatorAccessEnabled, LocalAccountRecovery, OtpAuthQrCode } from "@workspace/api-client-react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";

export function LocalHubAccountPanel({ collapseVerifiedRecovery = false }: { collapseVerifiedRecovery?: boolean }) {
  const { localHub } = useAuth();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [mfaPrompted, setMfaPrompted] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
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
  if (localHub.mfaPending) {
    const pending = localHub.mfaPending;
    const isEnroll = pending.kind === "enroll";
    return <section className="rounded border border-amber-400/40 bg-slate-900 p-5 space-y-3" aria-label="Local Hub MFA verification">
      <h2 className="text-lg font-semibold">
        {isEnroll ? "Set up offline authenticator MFA (required)" : "Enter your offline authenticator code"}
      </h2>
      <p className="text-sm text-slate-300">
        {isEnroll
          ? `Privileged Hub access for ${pending.email} requires offline RFC 6238 TOTP MFA (CMMC IA.L2-3.5.3). Add this setup key to any authenticator app or hardware OATH-TOTP token (no internet required), save your one-time recovery codes, then confirm with a 6-digit code.`
          : `Enter the 6-digit code from your authenticator app or hardware token for ${pending.email}.`}
      </p>
      {isEnroll && pending.manualEntryKey && (
        <div className="space-y-2 rounded border border-slate-700 bg-slate-950 p-3 text-xs">
          {pending.otpauthUri && (
            <div className="flex justify-center py-2">
              <OtpAuthQrCode uri={pending.otpauthUri} size={200} />
            </div>
          )}
          <div>
            <span className="text-slate-400">Manual setup key (Base32):</span>
            <code className="mt-1 block break-all font-mono text-amber-300">{pending.manualEntryKey}</code>
          </div>
          {pending.otpauthUri && (
            <div>
              <span className="text-slate-400">otpauth URI:</span>
              <code className="mt-1 block break-all font-mono text-slate-300">{pending.otpauthUri}</code>
            </div>
          )}
          {pending.recoveryCodes && pending.recoveryCodes.length > 0 && (
            <div>
              <span className="text-slate-400">One-time offline recovery codes (shown once — store offline):</span>
              <div className="mt-1 grid grid-cols-2 gap-1 font-mono text-emerald-300">
                {pending.recoveryCodes.map(rc => <span key={rc}>{rc}</span>)}
              </div>
            </div>
          )}
        </div>
      )}
      {localHub.error && <p role="alert">{localHub.error}</p>}
      {error && <p role="alert">{error}</p>}
      <form className="grid max-w-md gap-3" onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        setError(null);
        setBusy(true);
        try {
          if (isEnroll) {
            await localHub.confirmMfaEnrollment?.(mfaCode.trim());
          } else if (useRecovery) {
            await localHub.verifyMfa?.({ recoveryCode: mfaCode.trim() });
          } else {
            await localHub.verifyMfa?.({ code: mfaCode.trim() });
          }
          setMfaCode("");
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : "MFA verification failed.");
        } finally {
          setBusy(false);
        }
      }}>
        <label>
          {!isEnroll && useRecovery ? "One-time recovery code (XXXX-XXXX)" : "6-digit authenticator code"}
          <input
            className="block w-full rounded bg-slate-800 p-2 font-mono tracking-widest"
            value={mfaCode}
            onChange={e => setMfaCode(e.target.value)}
            required
            autoComplete="one-time-code"
            placeholder={!isEnroll && useRecovery ? "XXXX-XXXX" : "123456"}
          />
        </label>
        <button className="rounded bg-amber-400 p-2 font-semibold text-slate-950 disabled:opacity-50" disabled={busy}>
          {busy ? "Verifying…" : isEnroll ? "Confirm and enable MFA" : "Verify and sign in"}
        </button>
      </form>
      <div className="flex gap-4 text-sm">
        {!isEnroll && (
          <button type="button" className="underline" onClick={() => { setUseRecovery(v => !v); setMfaCode(""); setError(null); }}>
            {useRecovery ? "Use 6-digit authenticator code" : "Use an offline recovery code"}
          </button>
        )}
        <button type="button" className="underline text-slate-400" onClick={() => { setMfaCode(""); setUseRecovery(false); setError(null); localHub.cancelMfa?.(); }}>
          Cancel
        </button>
      </div>
    </section>;
  }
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
      let keepPasswordForMfa = false;
      try {
        await localHub.authenticate(
          setup ? "setup" : "login",
          setup
            ? { email, name, password }
            : { email, password, ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}) },
        );
        setTotpCode("");
        setMfaPrompted(false);
      } catch (failure) {
        const code = (failure as Error & { code?: string })?.code;
        if (code === "mfa_required" || code === "mfa_invalid_code" || code === "mfa_code_replayed") {
          setMfaPrompted(true);
          keepPasswordForMfa = true;
        }
        setError(failure instanceof Error ? failure.message : "Local authentication failed.");
      } finally {
        if (!keepPasswordForMfa) setPassword("");
        setConfirm("");
        setBusy(false);
      }
    }}>
      {setup && <label>Name<input className="block w-full rounded bg-slate-800 p-2" value={name} onChange={e => setName(e.target.value)} required autoComplete="name" /></label>}
      <label>Email<input className="block w-full rounded bg-slate-800 p-2" type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="username" /></label>
      <label>Password<input className="block w-full rounded bg-slate-800 p-2" type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={setup ? 12 : undefined} autoComplete={setup ? "new-password" : "current-password"} /></label>
      {setup && <label>Confirm password<input className="block w-full rounded bg-slate-800 p-2" type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required autoComplete="new-password" /></label>}
      {!setup && (mfaPrompted || totpCode.length > 0) && (
        <label>
          6-digit Authenticator Code (TOTP)
          <input
            className="block w-full rounded bg-slate-800 p-2 font-mono tracking-widest"
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={totpCode}
            onChange={e => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="123456"
            autoComplete="one-time-code"
            required={mfaPrompted}
          />
        </label>
      )}
      <button className="rounded bg-amber-400 p-2 font-semibold text-slate-950 disabled:opacity-50" disabled={busy}>{busy ? "Checking…" : setup ? "Create first local administrator" : mfaPrompted ? "Verify code & sign in" : "Sign in locally"}</button>
      {!setup && !mfaPrompted && (
        <button
          type="button"
          className="text-left text-xs text-slate-300 underline"
          onClick={() => setMfaPrompted(true)}
        >
          Have a 6-digit authenticator code? Enter TOTP
        </button>
      )}
    </form>
    <button type="button" className="text-sm underline" disabled={busy} onClick={() => { void localHub.refresh(); }}>Retry local account check</button>
    <p className="text-xs text-slate-400">Enter credentials only here, never in chat. Private-LAN HTTP does not authenticate or encrypt transport; use an approved HTTPS endpoint or a secured SSH tunnel for remote sign-in.</p>
  </section>;
}