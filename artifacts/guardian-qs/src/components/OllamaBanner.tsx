/**
 * OllamaBanner — pre-flight warning for the offline / local-model edition.
 *
 * Rendered only when:
 *   1. The backend is configured to use a local model (`isLocalMode: true`)
 *   2. Ollama is not reachable at the moment
 *
 * Auto-clears as soon as Ollama responds again (poll interval: 15 s).
 * Dismissible by the user for the current session (does NOT suppress the
 * auto-recovery — if the banner was dismissed and Ollama later fails again,
 * it reappears, because the user's intent was "I know, stop reminding me
 * right now", not "never warn me").
 *
 * Not rendered at all in the hosted SaaS build (isLocalMode stays false).
 */
import { X, AlertTriangle } from "lucide-react";
import { useOllamaHealth } from "@/lib/aiConfig";

function isWindows(): boolean {
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } })
      .userAgentData?.platform ?? navigator.platform;
  return /^Win/i.test(platform);
}

/**
 * Returns the OS-appropriate Ollama restart command for the current
 * platform. Exported for unit testing — do NOT call from server-side
 * (no navigator there).
 */
export function getOllamaRestartCommand(): string {
  return isWindows()
    ? "powershell -ExecutionPolicy Bypass -File scripts\\offline\\start-windows.ps1"
    : "bash scripts/offline/start.sh";
}

export function OllamaBanner() {
  const { isLocalMode, reachable, dismissed, dismiss } = useOllamaHealth();

  if (!isLocalMode || reachable || dismissed) return null;

  const restartCommand = getOllamaRestartCommand();

  return (
    <div
      role="alert"
      data-testid="ollama-unreachable-banner"
      className="w-full bg-amber-950/90 border-b border-amber-700/60 text-amber-200 text-sm flex items-start gap-3 px-4 py-3 z-50"
    >
      <AlertTriangle
        className="w-4 h-4 mt-0.5 flex-shrink-0 text-amber-400"
        aria-hidden
      />
      <p className="flex-1 leading-snug">
        <span className="font-semibold text-amber-100">
          Local AI model not running.
        </span>{" "}
        Verification requests will fail until Ollama is started. Run:{" "}
        <code className="font-mono bg-amber-900/60 rounded px-1 py-0.5 text-amber-100">
          {restartCommand}
        </code>
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss Ollama warning"
        data-testid="ollama-banner-dismiss"
        className="flex-shrink-0 p-1 rounded hover:bg-amber-800/50 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
