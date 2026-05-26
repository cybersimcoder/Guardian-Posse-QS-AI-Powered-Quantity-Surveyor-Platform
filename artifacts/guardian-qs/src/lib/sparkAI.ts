/**
 * Spark / local-LLM client used inside the Kojie Field Toolkit desktop bundle.
 *
 * Gated on the build-time `VITE_DESKTOP_OFFLINE` flag — in the SaaS
 * build this module no-ops and `useSparkStatus()` always returns
 * `available: false`. That keeps the web app's bundle free of any UI
 * that pretends an AI endpoint exists when none does.
 *
 * In the desktop bundle, the toolkit's Electron main process exposes
 * `/__ai/status` and `/__ai/chat` on the same localhost server that
 * serves the static assets. We just call them as same-origin URLs.
 */
import { useEffect, useState } from "react";

const IS_DESKTOP = import.meta.env.VITE_DESKTOP_OFFLINE === "true";

export interface SparkStatus {
  available: boolean;
  endpoint: string | null;
  models: string[];
  error?: string;
}

const OFFLINE_STATUS: SparkStatus = {
  available: false,
  endpoint: null,
  models: [],
  error: "SaaS build — Spark integration is desktop-only",
};

/**
 * Read once on mount. We don't poll: Spark presence rarely changes
 * during a session, and polling would add noise to procurement audits.
 * Components can call `refresh()` if a user explicitly retries.
 */
export function useSparkStatus(): { status: SparkStatus; loading: boolean; refresh: () => void } {
  const [status, setStatus] = useState<SparkStatus>(OFFLINE_STATUS);
  const [loading, setLoading] = useState<boolean>(IS_DESKTOP);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!IS_DESKTOP) return;
    let cancelled = false;
    setLoading(true);
    fetch("/__ai/status")
      .then((r) => r.json() as Promise<SparkStatus>)
      .then((s) => { if (!cancelled) setStatus(s); })
      .catch((e) => {
        if (!cancelled) {
          setStatus({
            available: false,
            endpoint: null,
            models: [],
            error: String(e?.message ?? e),
          });
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [nonce]);

  return { status, loading, refresh: () => setNonce((n) => n + 1) };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/**
 * Stream a chat completion from Spark via the toolkit's local proxy.
 * Yields content tokens as they arrive (Ollama NDJSON format).
 * Throws if the toolkit is not the desktop build, or if the proxy
 * fails.
 */
export async function* sparkChat(
  model: string,
  messages: ChatMessage[],
  opts: { signal?: AbortSignal } = {},
): AsyncGenerator<string, void, void> {
  if (!IS_DESKTOP) {
    throw new Error("sparkChat is only available in the desktop toolkit build");
  }
  const res = await fetch("/__ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, stream: true }),
    signal: opts.signal,
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    throw new Error(`Spark proxy returned ${res.status}: ${text}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    // Ollama emits one JSON object per line.
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      try {
        const obj = JSON.parse(line) as { message?: { content?: string }; done?: boolean };
        const chunk = obj.message?.content;
        if (chunk) yield chunk;
        if (obj.done) return;
      } catch {
        // ignore malformed lines; Ollama occasionally emits keep-alives
      }
    }
  }
}

export const isDesktopBuild = IS_DESKTOP;

// ── Global model selection ─────────────────────────────────────────────
// Persisted in localStorage so the user's pick survives app restarts.
// Default = first model Spark reports, set on first detection.
const LS_MODEL_KEY = "kojie.spark.model";

/**
 * Browser-only event used to broadcast model changes across all
 * mounted components in a single page (storage events only fire across
 * tabs, not within the same document).
 */
const MODEL_CHANGE_EVENT = "kojie:spark-model-change";

function readStoredModel(): string | null {
  if (typeof window === "undefined") return null;
  try { return window.localStorage.getItem(LS_MODEL_KEY); } catch { return null; }
}

function writeStoredModel(model: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (model) window.localStorage.setItem(LS_MODEL_KEY, model);
    else window.localStorage.removeItem(LS_MODEL_KEY);
    window.dispatchEvent(new CustomEvent(MODEL_CHANGE_EVENT, { detail: model }));
  } catch { /* private mode / disabled storage — silent no-op */ }
}

/**
 * Globally selected model. Falls back to the first model Spark reports
 * when no explicit choice has been made (or the stored choice no longer
 * exists on the server).
 */
export function useSparkModel(): {
  model: string | null;
  setModel: (m: string | null) => void;
  available: string[];
} {
  const { status } = useSparkStatus();
  const [stored, setStored] = useState<string | null>(() => readStoredModel());

  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<string | null>).detail;
      setStored(detail ?? null);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === LS_MODEL_KEY) setStored(e.newValue);
    };
    window.addEventListener(MODEL_CHANGE_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(MODEL_CHANGE_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  // Effective model = stored if Spark still has it, else first available.
  const effective =
    stored && status.models.includes(stored)
      ? stored
      : (status.models[0] ?? null);

  return {
    model: effective,
    setModel: writeStoredModel,
    available: status.models,
  };
}
