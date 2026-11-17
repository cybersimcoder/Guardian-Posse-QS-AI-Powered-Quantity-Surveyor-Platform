import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/authContext";
import { sendCmRequest } from "@/lib/cm-request";

export function useCmRequest() {
  const auth = useAuth();
  const current = useRef(auth);
  const mounted = useRef(true);
  current.current = auth;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  return (url: string, init: { method: "POST" | "DELETE"; body?: string }) => {
    const session = () => {
      const a = current.current;
      return mounted.current && a.isLoaded && a.isSignedIn && a.userId && a.userEmail && a.authSource
        ? { identity: `${a.authSource}:${a.userId}`, actor: a.userEmail, epoch: a.apiSessionEpoch } : null;
    };
    if (auth.apiSessionStatus !== "ready") return Promise.reject(new Error("CM account session is not ready. Nothing sent."));
    try {
      return sendCmRequest(url, init, {
        session, token: async () => current.current.getApiToken?.() ?? null,
        storage: window.sessionStorage, fetch: window.fetch.bind(window), crypto: window.crypto,
      });
    } catch {
      return Promise.reject(new Error("CM operation key storage is unavailable. Nothing sent."));
    }
  };
}
