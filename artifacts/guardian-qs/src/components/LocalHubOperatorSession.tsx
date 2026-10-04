import { useEffect, useState, type ReactNode } from "react";
import { AuthContext, useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { readHubOperatorJSON } from "@/lib/hub-operator-read";

/** Read-only, page-local bridge for legacy native providers. No login mutation. */
export function LocalHubOperatorSession({ children }: { children: ReactNode }) {
  const parent = useAuth();
  const apiBase = getApiBase();
  const [session, setSession] = useState<{
    token: string | null; user: { id: string; email: string } | null;
    loaded: boolean; error: string | null;
  }>({ token: null, user: null, loaded: false, error: null });
  useEffect(() => {
    let alive = true, revision = 0;
    let active: AbortController | null = null;
    async function check() {
      const current = ++revision;
      active?.abort();
      const controller = new AbortController();
      active = controller;
      const token = localStorage.getItem("platform_token");
      if (!token) {
        setSession({ token: null, user: null, loaded: true, error: null });
        return;
      }
      // Cached claims are never an identity. Hide data on a token transition.
      setSession(previous => previous.token === token ? previous :
        { token: null, user: null, loaded: false, error: null });
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const data = await readHubOperatorJSON(apiBase, "/platform/me", async () => token,
          controller.signal, false, "omit") as { user?: { id?: unknown; email?: unknown; active?: unknown } };
        const user = data?.user;
        if (!user || typeof user.id !== "string" || !user.id || user.id.length > 512 ||
            typeof user.email !== "string" || user.email.length > 512 || user.active !== true)
          throw Error("Local account response is incomplete or inactive.");
        if (alive && current === revision && localStorage.getItem("platform_token") === token)
          setSession({ token, user: { id: user.id, email: user.email }, loaded: true, error: null });
      } catch {
        if (alive && current === revision)
          setSession({ token: null, user: null, loaded: true,
            error: "Local session verification failed. No operator evidence is authorized by this view." });
      } finally { clearTimeout(timer); }
    }
    const changed = () => { void check(); };
    void check();
    window.addEventListener("focus", changed);
    window.addEventListener("storage", changed);
    const interval = setInterval(changed, 60000);
    return () => {
      alive = false; revision++; active?.abort(); clearInterval(interval);
      window.removeEventListener("focus", changed);
      window.removeEventListener("storage", changed);
    };
  }, [apiBase]);
  const valid = !!session.user && !!session.token &&
    localStorage.getItem("platform_token") === session.token;
  // Structural extension is compatible with the baseline context interface.
  const value = {
      authSource: "platform" as const,
      userEmail: valid ? session.user!.email : "", userId: valid ? session.user!.id : undefined,
      isLoaded: session.loaded, isSignedIn: valid,
      apiSessionStatus: (!session.loaded ? "loading" : valid ? "ready" : "error") as "loading" | "ready" | "error",
      signOut: parent.signOut,
      getApiToken: async () => {
        if (!valid || localStorage.getItem("platform_token") !== session.token)
          throw Error("Local operator session changed; revalidation required");
        return session.token;
      },
  };
  return (
    <AuthContext.Provider value={value}>
      <p className="mb-3 text-xs text-slate-400" data-testid="local-operator-session">
        {valid ? "Existing local account verified by this Hub. This is not physical-host or enforcement acceptance." :
          session.error ?? (session.loaded ? "Sign in through the existing local Hub account to read operator evidence." : "Checking the existing local Hub session…")}
      </p>
      {children}
    </AuthContext.Provider>
  );
}