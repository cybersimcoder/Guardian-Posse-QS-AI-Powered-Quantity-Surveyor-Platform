import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/authContext";

export function useCmRead() {
  const auth = useAuth();
  const current = useRef(auth);
  const mounted = useRef(true);
  current.current = auth;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const scopeOf = (a: typeof auth) => JSON.stringify([
    a.authSource, a.userId, a.userEmail, a.apiSessionEpoch, a.apiSessionStatus,
  ]);
  const scope = scopeOf(auth);
  const ready = (a: typeof auth) => !!(a.isLoaded && a.isSignedIn && a.userId &&
    a.userEmail && a.authSource && a.apiSessionStatus === "ready");
  const check = () => {
    if (!mounted.current || !ready(current.current) || scope !== scopeOf(current.current)) {
      throw new Error("CM account session changed or is unavailable. Reload after signing in.");
    }
  };
  const response = async (url: string, signal?: AbortSignal) => {
    check();
    const token = await current.current.getApiToken?.();
    check();
    if (!token) throw new Error("CM account token is unavailable.");
    const result = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }, credentials: "same-origin", cache: "no-store", signal,
    });
    check();
    if (!result.ok) throw new Error(`CM read unavailable (HTTP ${result.status}). No empty result inferred.`);
    return result;
  };
  return {
    scope, enabled: ready(auth),
    json: async <T,>(url: string, kind: "array" | "object" = "array", signal?: AbortSignal): Promise<T> => {
      const result: unknown = await (await response(url, signal)).json();
      check();
      if (kind === "array" ? !Array.isArray(result) :
        !result || typeof result !== "object" || Array.isArray(result) || "error" in result) {
        throw new Error("CM read returned an invalid record response.");
      }
      return result as T;
    },
    markdown: async (url: string) => {
      const result = await response(url);
      if (!result.headers.get("content-type")?.startsWith("text/markdown")) {
        throw new Error("CM export did not return a Markdown records report.");
      }
      const text = await result.text();
      check();
      return text;
    },
  };
}
