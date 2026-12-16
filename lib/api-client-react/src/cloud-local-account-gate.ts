import { createElement as h, Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { setCloudPlatformSessionTokenProvider } from "./custom-fetch";

type Environment = Record<string, string | undefined>;
// @ts-ignore -- the consuming Vite app supplies import.meta.env.
const environment = (): Environment => import.meta.env as Environment;
const TOKEN = "platform_token";
const ROLES = new Set(["viewer", "operator", "admin", "superAdmin"]);
type User = { id: string; name: string; email: string; role: string; active: true };
type State = { user?: User; checking?: boolean; error?: string };
type Cache = { cancelQueries: () => Promise<unknown>; clear: () => void };

export function isCloudLocalAccountBuild(env: Environment = environment()): boolean {
  return env.VITE_GP_CLOUD_LOCAL_AUTH === "password"
    && env.VITE_GP_AUTH_MODE === "local"
    && env.VITE_GP_LOCAL_OPERATOR_ACCESS !== "loopback";
}

export function checkedCloudLocalUser(data: unknown): User {
  const user = (data as { user?: Partial<User> } | null)?.user;
  if (!user || typeof user.id !== "string" || !user.id
      || typeof user.email !== "string" || !user.email
      || typeof user.name !== "string" || !user.name
      || typeof user.role !== "string" || !ROLES.has(user.role) || user.active !== true) {
    throw new Error("The VM did not verify an active local account.");
  }
  return user as User;
}

async function api(base: string, route: string, token?: string, body?: unknown) {
  const url = `${base.replace(/\/$/, "")}/platform/${route}`;
  if (new URL(url, window.location.origin).origin !== window.location.origin) {
    throw new Error("The VM identity service must use the same origin.");
  }
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 12_000);
  try {
    const reply = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      credentials: "omit", cache: "no-store", redirect: "error", signal: abort.signal,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!reply.ok) throw new Error(reply.status === 401 || reply.status === 403
      ? "Sign-in was not accepted. Check your credentials or sign in again."
      : `The VM identity service is unavailable (${reply.status}). No access was granted.`);
    return await reply.json();
  } finally { clearTimeout(timer); }
}

/** Password-authenticated private VM only; never requests a Hub operator grant. */
export function CloudLocalAccountGate({ apiUrl = "/api", appName, queryClient, children }: {
  apiUrl?: string; appName: string; queryClient?: Cache; children: ReactNode;
}) {
  const env = environment();
  const requested = Boolean(env.VITE_GP_CLOUD_LOCAL_AUTH);
  const enabled = isCloudLocalAccountBuild(env);
  const revision = useRef(0);
  const signature = useRef("");
  const [state, setState] = useState<State>({ checking: true });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  const settle = useCallback(async (next: State, generation: number, token?: string) => {
    if (generation !== revision.current) return;
    const identity = next.user ? JSON.stringify(next.user) : "";
    if (signature.current !== identity) {
      await queryClient?.cancelQueries();
      if (generation !== revision.current) return;
      queryClient?.clear();
      signature.current = identity;
    }
    if (generation !== revision.current) return;
    if (token && next.user) localStorage.setItem(TOKEN, token);
    setState(next);
  }, [queryClient]);

  const verify = useCallback(async (force = false) => {
    if (submitting.current && !force) return;
    const generation = ++revision.current;
    try {
      const token = localStorage.getItem(TOKEN);
      if (!token) { await settle({}, generation); return; }
      const user = checkedCloudLocalUser(await api(apiUrl, "me", token));
      await settle({ user }, generation);
    } catch {
      await settle({ error: "The VM session could not be verified. Sign in again or retry." }, generation);
    }
  }, [apiUrl, settle]);

  const signOut = useCallback(async () => {
    const generation = ++revision.current;
    localStorage.removeItem(TOKEN);
    localStorage.removeItem("platform_user");
    setPassword("");
    await settle({}, generation);
  }, [settle]);

  useEffect(() => {
    if (!enabled) return;
    // Every generated/shared request uses only the current VM platform token.
    setCloudPlatformSessionTokenProvider(() => localStorage.getItem(TOKEN));
    void verify();
    const onStorage = (event: StorageEvent) => { if (event.key === TOKEN || event.key === null) void verify(true); };
    const onFocus = () => { void verify(); };
    const onSignOut = () => { void signOut(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    window.addEventListener("gp-auth-signout-request", onSignOut);
    const interval = setInterval(onFocus, 60_000);
    return () => {
      ++revision.current;
      clearInterval(interval);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("gp-auth-signout-request", onSignOut);
      setCloudPlatformSessionTokenProvider(null);
    };
  }, [enabled, verify, signOut]);

  if (!requested) return h(Fragment, null, children);
  if (!enabled) return h("main", { role: "alert", style: { padding: 32 } },
    h("h1", null, "Private VM sign-in needs configuration"),
    h("p", null, "Password identity cannot be combined with a Hub login-free grant. No access was granted."));
  if (state.checking) return h("main", { role: "status", style: { padding: 32 } }, "Verifying your VM session…");
  if (state.user) return h(Fragment, null,
    h("aside", { "aria-label": "Private VM account",
      title: "API permissions and cloud-owned records remain separately scoped.", style: {
      display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between",
      position: "fixed", bottom: 12, right: 12, zIndex: 2147483000,
      maxWidth: "calc(100vw - 24px)", overflowWrap: "anywhere",
      padding: "10px 16px", borderRadius: 8, background: "#10283c", color: "#f8fafc", font: "14px system-ui",
    } },
    h("span", null, `Private VM · ${state.user.name} · ${state.user.role}`),
    h("button", { type: "button", onClick: () => { void signOut(); } }, "Sign out")),
    h(Fragment, { key: `${state.user.id}:${state.user.role}` }, children));

  const submit = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    if (busy) return;
    const generation = ++revision.current;
    submitting.current = true;
    setBusy(true);
    try {
      const login = await api(apiUrl, "login", undefined, { email: email.trim(), password });
      if (typeof login?.token !== "string" || !login.token) throw new Error("No VM session was issued.");
      const user = checkedCloudLocalUser(await api(apiUrl, "me", login.token));
      await settle({ user }, generation, login.token);
    } catch (error) {
      await settle({ error: error instanceof Error ? error.message : "Sign-in failed. No access was granted." }, generation);
    } finally {
      submitting.current = false;
      setPassword("");
      setBusy(false);
    }
  };
  const inputStyle = { width: "100%", padding: "10px 12px", border: "1px solid #94a3b8", borderRadius: 6, color: "#0f172a", background: "#fff" };
  return h("main", { style: { minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, background: "#0f172a", color: "#f8fafc", fontFamily: "system-ui" } },
    h("section", { style: { width: "100%", maxWidth: 430, padding: 28, border: "1px solid #334155", borderRadius: 12, background: "#142235" } },
      h("p", { style: { color: "#67e8f9", fontSize: 13 } }, "Guardian Posse · Private VM"),
      h("h1", { style: { fontSize: 24, margin: "12px 0" } }, `Sign in to ${appName}`),
      h("p", { style: { fontSize: 14, marginBottom: 20 } }, "Use your VM-local account. Hosted accounts and login-free Hub access do not apply."),
      h("form", { onSubmit: submit, style: { display: "grid", gap: 16 } },
        h("label", null, "Email", h("input", { type: "email", name: "email", autoComplete: "username", required: true, value: email,
          onChange: (event: { target: { value: string } }) => setEmail(event.target.value), style: inputStyle })),
        h("label", null, "Password", h("input", { type: "password", name: "password", autoComplete: "current-password", required: true, value: password,
          onChange: (event: { target: { value: string } }) => setPassword(event.target.value), style: inputStyle })),
        state.error && h("p", { role: "alert" }, state.error),
        h("button", { type: "submit", disabled: busy, style: { padding: 12, background: "#0891b2", color: "#fff", border: 0, borderRadius: 6 } },
          busy ? "Verifying…" : "Sign in")),
      h("button", { type: "button", disabled: busy, onClick: () => { void verify(); }, style: { marginTop: 16 } }, "Retry session check"),
      h("p", { style: { fontSize: 12, marginTop: 20 } }, "Only an authorized VM administrator can create the first account. This page cannot enroll an administrator.")));
}
