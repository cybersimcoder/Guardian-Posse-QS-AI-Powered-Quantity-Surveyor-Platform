import { useCallback, useEffect, useRef, useState } from "react";
import { authenticateLocalAccount, ensureLocalOperatorSession, isLocalOperatorAccessEnabled, LOCAL_OPERATOR_CHANGED_EVENT } from "@workspace/api-client-react";
import { getApiBase } from "./api";
import { localHubRequestCredentials } from "./localHubTransport";

type LocalUser = { id: string; email: string; name: string; role: string };
export interface LocalHubSession {
  user: LocalUser | null;
  loaded: boolean;
  setupComplete: boolean | null;
  error: string | null;
  refresh: () => Promise<void>;
  authenticate: (mode: "login" | "setup", fields: Record<string, string>) => Promise<void>;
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
const DATABASE_REASONS: Record<string, string> = {
  database_not_running: "The Hub's database is not running or cannot be reached. Close and reopen the app; if it persists, restart the computer and open the app again.",
  database_login_refused: "The Hub's database refused the saved login. The database settings in .env.offline need to be repaired.",
  database_missing: "The Hub's database has not been created. Re-run the installer's first-run setup.",
  schema_missing: "The Hub's database exists but its account tables are missing. Re-run the installer's first-run setup.",
  database_error: "The Hub's database reported an error. Check the app's server log.",
};

async function failureDetail(response: { json: () => Promise<unknown> }): Promise<string> {
  try {
    const body = await response.json();
    const reason = (body as { reason?: unknown } | null)?.reason;
    return typeof reason === "string" && DATABASE_REASONS[reason] ? ` ${DATABASE_REASONS[reason]}` : "";
  } catch {
    return "";
  }
}

export function useLocalHubSession(): LocalHubSession {
  const [user, setUser] = useState<LocalUser | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [setupComplete, setSetupComplete] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const alive = useRef(true);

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
        // Login-free Hub computer: recover/renew the device session; never fall to sign-in.
        const operator = await ensureLocalOperatorSession(`${getApiBase()}/api`);
        if (!alive.current || revision !== generation.current) return;
        setUser(checkedUser(operator));
        setSetupComplete(true);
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
        if (!response.ok) throw new Error(`Local account setup check failed (HTTP ${response.status}).${await failureDetail(response)}`);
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
      throw new Error(response.status === 409
        ? "Local account setup is already complete. Retry the account check and sign in."
          : response.status >= 500
          ? `Local ${mode === "setup" ? "setup" : "sign-in"} failed (HTTP ${response.status}).${await failureDetail(response)}`
          : `Local ${mode === "setup" ? "setup" : "sign-in"} failed (HTTP ${response.status}). Check your details.`);
    }
    const data = await response.json();
    if (typeof data.token !== "string" || !data.token) throw new Error("The Hub did not issue a local session.");
    // Verify the new session on the server before exposing any signed-in UI.
    const verified = await localFetch(`${getApiBase()}/api/platform/me`, {
      headers: { Authorization: `Bearer ${data.token}` }, cache: "no-store",
    });
    if (!verified.ok) throw new Error(`The new local session could not be verified (HTTP ${verified.status}).`);
    const verifiedUser = checkedUser((await verified.json()).user);
    if (!alive.current || revision !== generation.current) return;
    localStorage.setItem("platform_token", data.token);
    window.dispatchEvent(new Event("gp:local-session-change"));
    setUser(verifiedUser);
    setSetupComplete(true);
    setLoaded(true);
    setError(null);
  }, [refresh]);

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

  return { user, loaded, setupComplete, error, refresh, authenticate, signOut };
}