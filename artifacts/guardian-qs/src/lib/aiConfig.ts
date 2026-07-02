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
 *
 * The cache/in-flight dedup below is keyed by `apiBase` (not a single
 * global) since a session could in principle talk to more than one
 * backend (e.g. a component overriding `VITE_API_URL`) — keying prevents
 * the first-resolved backend's mode from leaking into a lookup for a
 * different backend.
 */
const cache = new Map<string, boolean>();
const inFlight = new Map<string, Promise<boolean>>();

const DEFAULT_API_BASE = `${getApiBase()}/api`;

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
      // (no long-wait warning). Worst case the button falls back to the
      // existing elapsed-time escalation.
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
 * request so the mode check and the actual draft call always target the
 * same backend (see module doc above).
 *
 * Pattern for any NEW AI-calling panel (button, modal, chat widget, page,
 * etc.): call `useIsLocalAiMode(apiBase)` next to your other state, then
 * branch your loading/analyzing copy on it, e.g.
 *
 *   const isLocalAiMode = useIsLocalAiMode(`${API_BASE}/api`);
 *   const loadingMessage = isLocalAiMode
 *     ? "Running on a local AI model — this can take up to 2 minutes."
 *     : "Working…";
 *
 * There is no lint rule enforcing this — grep for `useIsLocalAiMode` before
 * shipping a new AI panel to confirm you've wired it in, and check the
 * existing call sites (AIAssistButton, GenerateClaimModal, AiAssistModal,
 * AIInsightPanel, SchedulesChat/schedule-intelligence, NewProjectModal,
 * project/ask.tsx, VoiceChatWidget) for reference.
 */
export function useIsLocalAiMode(apiBase: string = DEFAULT_API_BASE): boolean {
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
