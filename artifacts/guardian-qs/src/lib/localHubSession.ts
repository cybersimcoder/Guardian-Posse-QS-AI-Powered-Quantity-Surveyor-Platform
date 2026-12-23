import { useCallback, useEffect, useRef, useState } from "react";
import { authenticateLocalAccount, ensureLocalOperatorSession, isLocalOperatorAccessEnabled, LOCAL_OPERATOR_CHANGED_EVENT } from "@workspace/api-client-react";
import { getApiBase } from "./api";
import { localHubRequestCredentials } from "./localHubTransport";

type LocalUser = { id: string; email: string; name: string; role: string; mfaEnabled?: boolean };
export type LocalMfaPendingState =
  | { kind: "challenge"; token: string; email: string }
  | {
      kind: "enroll";
      token: string;
      email: string;
      manualEntryKey?: string;
      otpauthUri?: string;
      recoveryCodes?: string[];
    };

export interface LocalHubSession {
  user: LocalUser | null;
  loaded: boolean;
  setupComplete: boolean | null;
  error: string | null;
  mfaPending?: LocalMfaPendingState | null;
  refresh: () => Promise<void>;
  authenticate: (mode: "login" | "setup", fields: Record<string, string>) => Promise<void>;
  verifyMfa?: (input: { code?: string; recoveryCode?: string }) => Promise<void>;
  confirmMfaEnrollment?: (code: string) => Promise<void>;
  cancelMfa?: () => void;
  signOut: () => void;
}

function checkedUser(value: unknown): LocalUser {
  const user = value as Partial<LocalUser> | null;
  if (!user || typeof user.id !== "string" || typeof user.email !== "string" ||
      typeof user.name !== "string" || !["viewer", "operator", "admin", "superAdmin"].includes(user.role ?? "")) {
    throw new Error("The Hub returned an invalid account response.");
  }
  return user as LocalUser;
}

async function localFetch(url: string, options: RequestInit) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, {
      ...options,
      credentials: localHubRequestCredentials(
        url, window.location.href, import.meta.env.VITE_GP_SANDBOX_TRANSPORT,
      ),
      signal: controller.signal,
    });
    // Keep the timeout active while reading the identity response, not just headers.
    const data = response.ok ? await response.json() : null;
    return { ok: response.ok, status: response.status, json: async () => data };
  }
  finally { clearTimeout(timer); }
}

/** Never trust cached user/email/role claims. Restore identity through /platform/me. */
export function useLocalHubSession(): LocalHubSession {
  const [user, setUser] = useState<LocalUser | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [setupComplete, setSetupComplete] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mfaPending, setMfaPending] = useState<LocalMfaPendingState | null>(null);
  const generation = useRef(0);
  const alive = useRef(true);

  const cancelMfa = useCallback(() => {
    setMfaPending(null);
    setError(null);
  }, []);

  const signOut = useCallback(() => {
    if (isLocalOperatorAccessEnabled()) return; // device session has no sign-out; the gate renews it
    generation.current++;
    localStorage.removeItem("platform_token");
    localStorage.removeItem("platform_user");
    window.dispatchEvent(new Event("gp:local-session-change"));
    setUser(null);
    setLoaded(true);
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    const revision = ++generation.current;
    try {
      if (isLocalOperatorAccessEnabled()) {
        // Login-free Hub computer: recover/renew the device session first; never fall to sign-in.
        // Only after renewal succeeds, inspect /platform/setup-status so a fresh Hub guides first-admin setup.
        const operator = await ensureLocalOperatorSession(`${getApiBase()}/api`);
        if (!alive.current || revision !== generation.current) return;
        const setupStatus = await localFetch(`${getApiBase()}/api/platform/setup-status`, {
          credentials: "omit", cache: "no-store",
        })
          .then(async (res) => {
            if (!res.ok) return null;
            const data = await res.json();
            return typeof data?.setupComplete === "boolean" ? data.setupComplete : null;
          })
          .catch(() => null);
        if (!alive.current || revision !== generation.current) return;
        setUser(checkedUser(operator));
        setSetupComplete(setupStatus);
        setError(null);
        return;
      }
      const token = localStorage.getItem("platform_token");
      if (token) {
        const response = await localFetch(`${getApiBase()}/api/platform/me`, {
          headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
        });
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            if (alive.current && revision === generation.current) {
              localStorage.removeItem("platform_token");
              window.dispatchEvent(new Event("gp:local-session-change"));
              localStorage.removeItem("platform_user");
            }
          }
          throw new Error(`Local session validation failed (HTTP ${response.status}). Sign in again or retry.`);
        }
        const data = await response.json();
        const verifiedUser = checkedUser(data.user);
        if (!alive.current || revision !== generation.current) return;
        setUser(verifiedUser);
        setSetupComplete(true);
      } else {
        const response = await localFetch(`${getApiBase()}/api/platform/setup-status`, { cache: "no-store" });
        if (!response.ok) throw new Error(`Local account setup check failed (HTTP ${response.status}).`);
        const data = await response.json();
        if (typeof data.setupComplete !== "boolean") throw new Error("Local account setup response is invalid.");
        if (!alive.current || revision !== generation.current) return;
        setUser(null);
        setSetupComplete(data.setupComplete);
      }
      setError(null);
    } catch (failure) {
      if (!alive.current || revision !== generation.current) return;
      setUser(null);
      setError(failure instanceof Error ? failure.message : "Local account check failed.");
    } finally {
      if (alive.current && revision === generation.current) setLoaded(true);
    }
  }, []);

  const completeSession = useCallback(async (token: string, revision: number) => {
    const verified = await localFetch(`${getApiBase()}/api/platform/me`, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
    });
    if (!verified.ok) throw new Error(`The new local session could not be verified (HTTP ${verified.status}).`);
    const verifiedUser = checkedUser((await verified.json()).user);
    if (!alive.current || revision !== generation.current) return;
    localStorage.setItem("platform_token", token);
    window.dispatchEvent(new Event("gp:local-session-change"));
    setMfaPending(null);
    setUser(verifiedUser);
    setSetupComplete(true);
    setLoaded(true);
    setError(null);
  }, []);

  const authenticate = useCallback(async (mode: "login" | "setup", fields: Record<string, string>) => {
    if (isLocalOperatorAccessEnabled() && mode === "login") {
      await authenticateLocalAccount(`${getApiBase()}/api`, { email: fields.email, password: fields.password });
      await refresh();
      return;
    }
    const revision = ++generation.current;
    const response = await localFetch(`${getApiBase()}/api/platform/${mode}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    if (!response.ok) {
      let body: { error?: string; message?: string } | null = null;
      try { body = await response.json(); } catch { body = null; }
      const err = new Error(
        response.status === 409
          ? "Local account setup is already complete. Retry the account check and sign in."
          : body?.message ?? `Local ${mode === "setup" ? "setup" : "sign-in"} failed (HTTP ${response.status}). Check your details.`,
      ) as Error & { code?: string };
      if (typeof body?.error === "string") err.code = body.error;
      throw err;
    }
    const data = await response.json();
    if (data?.mfaRequired === true && typeof data.mfaChallengeToken === "string") {
      if (!alive.current || revision !== generation.current) return;
      setMfaPending({ kind: "challenge", token: data.mfaChallengeToken, email: data.user?.email ?? fields.email ?? "" });
      setError(null);
      return;
    }
    if (data?.mfaEnrollmentRequired === true && typeof data.mfaEnrollToken === "string") {
      const startRes = await localFetch(`${getApiBase()}/api/platform/mfa/enroll/start`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mfaEnrollToken: data.mfaEnrollToken }),
      });
      if (!startRes.ok) throw new Error(`MFA enrollment could not start (HTTP ${startRes.status}).`);
      const startData = await startRes.json();
      if (!alive.current || revision !== generation.current) return;
      setMfaPending({
        kind: "enroll",
        token: data.mfaEnrollToken,
        email: data.user?.email ?? fields.email ?? "",
        manualEntryKey: startData?.manualEntryKey,
        otpauthUri: startData?.otpauthUri,
        recoveryCodes: Array.isArray(startData?.recoveryCodes) ? startData.recoveryCodes : [],
      });
      setSetupComplete(true);
      setError(null);
      return;
    }
    if (typeof data.token !== "string" || !data.token) throw new Error("The Hub did not issue a local session.");
    await completeSession(data.token, revision);
  }, [completeSession, refresh]);

  const verifyMfa = useCallback(async (input: { code?: string; recoveryCode?: string }) => {
    if (!mfaPending || mfaPending.kind !== "challenge") throw new Error("No MFA challenge is active.");
    const revision = ++generation.current;
    const response = await localFetch(`${getApiBase()}/api/platform/mfa/verify`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mfaChallengeToken: mfaPending.token, ...input }),
    });
    if (!response.ok) {
      throw new Error(response.status === 429
        ? "Too many failed MFA attempts. Try again later or ask a superAdmin to reset MFA."
        : `MFA verification failed (HTTP ${response.status}). Check your code and try again.`);
    }
    const data = await response.json();
    if (typeof data?.token !== "string" || !data.token) throw new Error("The Hub did not issue an MFA-verified session.");
    await completeSession(data.token, revision);
  }, [completeSession, mfaPending]);

  const confirmMfaEnrollment = useCallback(async (code: string) => {
    if (!mfaPending || mfaPending.kind !== "enroll") throw new Error("No MFA enrollment is active.");
    const revision = ++generation.current;
    const response = await localFetch(`${getApiBase()}/api/platform/mfa/enroll/confirm`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mfaEnrollToken: mfaPending.token, code }),
    });
    if (!response.ok) {
      throw new Error(`Invalid authenticator code (HTTP ${response.status}). Enter the current 6-digit code from your authenticator app.`);
    }
    const data = await response.json();
    if (typeof data?.token !== "string" || !data.token) throw new Error("The Hub did not issue an MFA-verified session.");
    await completeSession(data.token, revision);
  }, [completeSession, mfaPending]);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onFocus);
    window.addEventListener(LOCAL_OPERATOR_CHANGED_EVENT, onFocus);
    const timer = window.setInterval(onFocus, 60_000);
    return () => {
      alive.current = false;
      generation.current++;
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onFocus);
      window.removeEventListener(LOCAL_OPERATOR_CHANGED_EVENT, onFocus);
      window.clearInterval(timer);
    };
  }, [refresh]);

  return {
    user,
    loaded,
    setupComplete,
    error,
    mfaPending,
    refresh,
    authenticate,
    verifyMfa,
    confirmMfaEnrollment,
    cancelMfa,
    signOut,
  };
}