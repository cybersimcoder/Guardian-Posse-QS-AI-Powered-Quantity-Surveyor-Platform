import { useEffect, useState, useCallback } from "react";

// Public access gate for kojie-tools free calculators. Identity is a
// (username, email) combination — different username + same email is a new
// identity that gets its own welcome email.
//
// State machine:
//   "loading"  → checking localStorage / verifying with server
//   "blocked"  → no valid combo, show overlay
//   "open"     → combo verified, render the app

const KEY = "kojie_gate_v1";
const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = import.meta.env.PROD ? "" : BASE.replace("/kojie-tools", "/api-server");

export interface GateIdentity {
  username: string;
  email: string;
}

export type GateState = "loading" | "blocked" | "open";

function readStored(): GateIdentity | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.username === "string" && typeof parsed?.email === "string") {
      return { username: parsed.username, email: parsed.email };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearGate(): void {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new CustomEvent("kojie_gate_changed"));
}

export function useKojieGate() {
  const [state, setState] = useState<GateState>("loading");
  const [identity, setIdentity] = useState<GateIdentity | null>(null);

  // On mount, restore from localStorage and re-verify with server.
  // If the server says the combo no longer exists (admin revoked, DB reset),
  // we DON'T silently accept the cached state — we honestly re-prompt.
  useEffect(() => {
    let cancelled = false;
    const stored = readStored();
    if (!stored) {
      setState("blocked");
      return;
    }
    (async () => {
      try {
        const url = `${API_BASE}/api/kojie-gate/verify?username=${encodeURIComponent(stored.username)}&email=${encodeURIComponent(stored.email)}`;
        const r = await fetch(url);
        const data = await r.json();
        if (cancelled) return;
        if (data?.ok) {
          setIdentity(stored);
          setState("open");
        } else {
          // Stored combo no longer valid — clear and re-prompt
          localStorage.removeItem(KEY);
          setState("blocked");
        }
      } catch {
        // Network error: be conservative on the side of access (don't lock
        // a known user out because they're offline), but don't pretend we
        // verified. Keep them open with the cached identity.
        if (cancelled) return;
        setIdentity(stored);
        setState("open");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const claim = useCallback(async (username: string, email: string): Promise<{ ok: true; firstTime: boolean } | { ok: false; error: string }> => {
    const u = username.trim();
    const e = email.trim();
    try {
      const r = await fetch(`${API_BASE}/api/kojie-gate/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: u,
          email: e,
          referrer: document.referrer || undefined,
          utmSource: new URLSearchParams(window.location.search).get("utm_source") || undefined,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        return { ok: false, error: data?.message || data?.error || "Sign-in failed. Please try again." };
      }
      const id = { username: u, email: e };
      localStorage.setItem(KEY, JSON.stringify(id));
      setIdentity(id);
      setState("open");
      window.dispatchEvent(new CustomEvent("kojie_gate_changed"));
      return { ok: true, firstTime: !!data.firstTime };
    } catch (err: any) {
      return { ok: false, error: "Could not reach the server. Please check your connection." };
    }
  }, []);

  return { state, identity, claim };
}
