import { useEffect, useState } from "react";

/**
 * Whether the AI backend is currently pointed at a local model (Ollama /
 * LM Studio / mlx_lm.server), which can take up to ~2 minutes per response —
 * versus the hosted API, which usually responds in a few seconds.
 *
 * Fetched once from the public, non-secret `/api/ai-config` endpoint and
 * cached at module scope (it doesn't change during a session), so every
 * AI panel in this artifact can show the "this may take a while"
 * expectation immediately on click instead of only after the fact.
 *
 * `apiBase` should be the SAME base URL the caller uses for its own AI
 * request (e.g. the `API_BASE` a panel already computes) so the mode
 * check always hits the same backend the real request will.
 *
 * The cache/in-flight dedup below is keyed by `apiBase` (not a single
 * global) so a session that ever talks to more than one backend can't
 * have the first-resolved backend's mode leak into a lookup for another.
 */
const cache = new Map<string, boolean>();
const inFlight = new Map<string, Promise<boolean>>();

async function fetchIsLocalAiMode(apiBase: string): Promise<boolean> {
  if (cache.has(apiBase)) return cache.get(apiBase)!;
  if (inFlight.has(apiBase)) return inFlight.get(apiBase)!;

  const promise = (async () => {
    try {
      const res = await fetch(`${apiBase}/ai-config`);
      if (!res.ok) return false;
      const data = await res.json();
      const isLocal = data?.isLocal === true;
      cache.set(apiBase, isLocal);
      return isLocal;
    } catch {
      // Network hiccup or offline — default to the hosted-model assumption
      // (no long-wait warning).
      return false;
    } finally {
      inFlight.delete(apiBase);
    }
  })();

  inFlight.set(apiBase, promise);
  return promise;
}

/**
 * React hook: resolves to `true` once we know the backend is local-model.
 * Pass the same `apiBase` your component already uses for its own AI
 * request so the mode check and the actual request always target the
 * same backend (see module doc above).
 */
export function useIsLocalAiMode(apiBase: string): boolean {
  const [isLocal, setIsLocal] = useState(cache.get(apiBase) ?? false);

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
