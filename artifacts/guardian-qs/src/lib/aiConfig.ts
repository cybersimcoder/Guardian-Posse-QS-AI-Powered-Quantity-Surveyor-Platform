import { useCallback, useEffect, useRef, useState } from "react";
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
 * Low-level primitive — most call sites should NOT use this directly.
 * Prefer `useAiLoadingMessage` (static fast/slow copy) or
 * `useEscalatingAiLoadingMessage` (copy that also escalates with elapsed
 * time) below, which always return the correctly-branched copy instead of
 * requiring every panel to hand-roll its own ternary. This is exported for
 * the rare case where a component needs the raw boolean for something other
 * than loading copy (e.g. gating a feature).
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

/**
 * The standard copy shown when a local model is doing the work. Exported so
 * every call site (and the static guard test in `__tests__/aiConfig.test.ts`)
 * uses the exact same wording rather than re-typing it.
 */
export const AI_SLOW_MODEL_NOTICE =
  "Running on a local AI model — this can take up to 2 minutes.";

/**
 * Shared wrapper hook for any AI-calling panel that just needs static
 * loading copy that changes depending on backend speed. THIS is the
 * mechanism new AI panels should reach for — it's shorter to use than
 * `useIsLocalAiMode` + a hand-written ternary, so there's no reason for a
 * new panel to skip the warning.
 *
 * Pass the same `apiBase` your component already uses for its own AI
 * request (see `useIsLocalAiMode` above for why).
 *
 *   const { loadingMessage } = useAiLoadingMessage(`${API_BASE}/api`, {
 *     fast: "Analysing…",
 *     slow: `Analysing… ${AI_SLOW_MODEL_NOTICE}`,
 *   });
 *
 * `fast` may be `""` if the panel has no copy to show in the hosted-model
 * case (e.g. it only renders an extra warning line when `loadingMessage` is
 * truthy).
 */
export function useAiLoadingMessage(
  apiBase: string,
  messages: { fast: string; slow: string },
): { isLocalAiMode: boolean; loadingMessage: string } {
  const isLocalAiMode = useIsLocalAiMode(apiBase);
  return {
    isLocalAiMode,
    loadingMessage: isLocalAiMode ? messages.slow : messages.fast,
  };
}

/**
 * Like `useAiLoadingMessage`, but for panels that also escalate their copy
 * with elapsed time (so a slow-but-working hosted-API request never looks
 * frozen either). Manages its own elapsed-seconds timer, active only while
 * `active` is true (e.g. `state === "loading"`).
 *
 * See AIAssistButton for the reference implementation of this pattern.
 */
/**
 * Ollama pre-flight health hook — offline / local-model edition only.
 *
 * On mount (and every `POLL_INTERVAL_MS` thereafter) it asks the server
 * whether Ollama is reachable. The server-side proxy is necessary because
 * browsers cannot call http://localhost:11434 directly (CORS / mixed
 * content). When the backend is not in local mode the hook immediately
 * returns `reachable: true` so callers always have a sensible default.
 *
 * The hook also tracks a per-session `dismissed` flag so the banner can
 * be closed by the user without stopping the underlying poll — if Ollama
 * goes down again after dismissal the flag is reset so the banner
 * reappears.
 */
const POLL_INTERVAL_MS = 15_000;

interface OllamaHealthState {
  isLocalMode: boolean;
  reachable: boolean;
  dismissed: boolean;
  dismiss: () => void;
}

export function useOllamaHealth(
  apiBase: string = DEFAULT_API_BASE,
): OllamaHealthState {
  const [isLocalMode, setIsLocalMode] = useState(cache.get(apiBase) ?? false);
  const [reachable, setReachable] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const prevReachable = useRef(true);

  // Track local-mode state (reuse the same cache / in-flight dedup).
  useEffect(() => {
    let cancelled = false;
    fetchIsLocalAiMode(apiBase).then((val) => {
      if (!cancelled) setIsLocalMode(val);
    });
    return () => { cancelled = true; };
  }, [apiBase]);

  // Poll the Ollama health proxy only when in local mode.
  useEffect(() => {
    if (!isLocalMode) return;

    let cancelled = false;

    async function probe() {
      try {
        const res = await fetch(`${apiBase}/ollama-health`);
        if (!res.ok) {
          if (!cancelled) setReachable(false);
          return;
        }
        const data = (await res.json()) as { reachable?: boolean };
        const ok = data?.reachable !== false;
        if (!cancelled) {
          setReachable(ok);
          // If Ollama came back up after being unreachable, reset the
          // dismissed flag so the banner reappears on the next outage.
          if (ok && !prevReachable.current) {
            setDismissed(false);
          }
          prevReachable.current = ok;
        }
      } catch {
        if (!cancelled) setReachable(false);
      }
    }

    probe();
    const id = setInterval(probe, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [isLocalMode, apiBase]);

  const dismiss = useCallback(() => setDismissed(true), []);

  return { isLocalMode, reachable, dismissed, dismiss };
}

export function useEscalatingAiLoadingMessage(
  apiBase: string,
  active: boolean,
  messages: {
    fast: (elapsedSec: number) => string;
    slow: (elapsedSec: number) => string;
  },
): { isLocalAiMode: boolean; loadingMessage: string; elapsedSec: number } {
  const isLocalAiMode = useIsLocalAiMode(apiBase);
  const [elapsedSec, setElapsedSec] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (active) {
      setElapsedSec(0);
      timerRef.current = setInterval(() => setElapsedSec((s) => s + 1), 1_000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [active]);

  const loadingMessage = isLocalAiMode
    ? messages.slow(elapsedSec)
    : messages.fast(elapsedSec);

  return { isLocalAiMode, loadingMessage, elapsedSec };
}
