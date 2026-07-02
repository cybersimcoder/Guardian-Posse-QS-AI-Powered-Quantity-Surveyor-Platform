import { useEffect, useState } from "react";
import { getApiBase } from "@/lib/api";

/**
 * Whether the AI backend is currently pointed at a local model (Ollama /
 * LM Studio / mlx_lm.server), which can take up to ~2 minutes per draft —
 * versus the hosted API, which usually responds in a few seconds.
 *
 * Fetched once from the public, non-secret `/api/ai-config` endpoint and
 * cached at module scope (it doesn't change during a session), so every
 * AI-Draft-style button across the app can show the "this may take a
 * while" expectation immediately on click instead of only after the fact.
 *
 * `apiBase` should be the SAME base URL the caller uses for its own AI
 * request (e.g. the `API_BASE` a component already computes for
 * `/document-assist`) so the mode check always hits the same backend the
 * draft request will — components that read `VITE_API_URL` for their own
 * calls should pass that value through here rather than relying on the
 * `getApiBase()` default, which ignores that override.
 */
let cached: boolean | null = null;
let inFlight: Promise<boolean> | null = null;

const DEFAULT_API_BASE = `${getApiBase()}/api`;

async function fetchIsLocalAiMode(apiBase: string): Promise<boolean> {
  if (cached !== null) return cached;
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const res = await fetch(`${apiBase}/ai-config`);
      if (!res.ok) return false;
      const data = await res.json();
      const isLocal = data?.isLocal === true;
      cached = isLocal;
      return isLocal;
    } catch {
      // Network hiccup or offline — default to the hosted-model assumption
      // (no long-wait warning). Worst case the button falls back to the
      // existing elapsed-time escalation.
      return false;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

/**
 * React hook: resolves to `true` once we know the backend is local-model.
 * Pass the same `apiBase` your component already uses for its own AI
 * request so the mode check and the actual draft call always target the
 * same backend (see module doc above).
 */
export function useIsLocalAiMode(apiBase: string = DEFAULT_API_BASE): boolean {
  const [isLocal, setIsLocal] = useState(cached ?? false);

  useEffect(() => {
    let cancelled = false;
    fetchIsLocalAiMode(apiBase).then((val) => {
      if (!cancelled) setIsLocal(val);
    });
    return () => {
      cancelled = true;
    };
  }, [apiBase]);

  return isLocal;
}
