/// <reference types="vite/client" />
import { useEffect, useState, type AnchorHTMLAttributes } from "react";

// Shared with the existing Grid Pi operations bridge. This is a navigation
// preference only, never enrollment, identity, credentials or command authority.
export const QS_ORIGIN_KEY = "gp.grid.qs-hub-origin";
export const QS_ORIGIN_EVENT = "gp:qs-hub-origin";

export function normalizeHubOrigin(value: string): string | null {
  try {
    const url = new URL(value.trim());
    return ["http:", "https:"].includes(url.protocol) && !url.username &&
      !url.password && !url.search && !url.hash && url.pathname === "/"
      ? url.origin : null;
  } catch { return null; }
}

export function guardianDestination(path: string, options: {
  native?: boolean; origin?: string; hostname?: string; port?: string; base?: string;
} = {}): string | undefined {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return undefined;
  if (!options.native) return path;
  const selected = normalizeHubOrigin(options.origin ?? "");
  if (selected) return `${selected}${path}`;
  // The native launcher supplies the actual QS listener (including overrides).
  // Never substitute the current sibling-app port or the API listener.
  if (!/^\d{1,5}$/.test(options.port ?? "") ||
      Number(options.port) < 1 || Number(options.port) > 65535 || !options.hostname) return undefined;
  const base = options.base ?? "/";
  if (!/^\/[a-zA-Z0-9/_-]*$/.test(base)) return undefined;
  return `http://${options.hostname}:${options.port}${base.replace(/\/$/, "")}${path}`;
}

export function guardianBrowserDestination(path: string, origin?: string): string | undefined {
  return guardianDestination(path, {
    native: (import.meta.env.VITE_GP_AUTH_MODE === "local" && import.meta.env.BASE_URL !== "/") || !!import.meta.env.VITE_LOCAL_HUB_API_PORT,
    origin, hostname: window.location.hostname, port: import.meta.env.VITE_GP_GUARDIAN_PORT,
    base: import.meta.env.VITE_GP_GUARDIAN_BASE_PATH,
  });
}

/** Plain document navigation across artifacts, with explicit native recovery. */
export function HubToolLink({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const [origin, setOrigin] = useState(() => {
    try { return localStorage.getItem(QS_ORIGIN_KEY) ?? ""; } catch { return ""; }
  });
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const refresh = () => {
      try { setOrigin(localStorage.getItem(QS_ORIGIN_KEY) ?? ""); } catch { /* Keep page-local preference. */ }
    };
    window.addEventListener("storage", refresh);
    window.addEventListener(QS_ORIGIN_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(QS_ORIGIN_EVENT, refresh);
    };
  }, []);
  const target = guardianBrowserDestination(href, origin);
  if (target) return <a {...props} href={target}>{children}</a>;
  return <span className="inline-flex flex-col gap-2">
    <span className={props.className} aria-disabled="true">{children}</span>
    <details className="text-xs text-cyan-200">
      <summary className="cursor-pointer">Set QS Hub address to enable this link</summary>
      <form className="mt-2 flex flex-wrap gap-2" onSubmit={event => {
        event.preventDefault();
        const normalized = normalizeHubOrigin(draft);
        if (!normalized) { setError("Use an HTTP(S) origin with its port, without a path or credentials."); return; }
        setOrigin(normalized); setError("");
        try {
          localStorage.setItem(QS_ORIGIN_KEY, normalized);
          window.dispatchEvent(new Event(QS_ORIGIN_EVENT));
        } catch { /* The selected address still works for this link. */ }
      }}>
        <label>QS Hub address <input className="rounded border bg-[#06182b] p-2 text-white"
          value={draft} onChange={event => setDraft(event.target.value)}
          placeholder="http://your-hub:your-qs-port" /></label>
        <button type="submit" className="rounded border p-2">Use address</button>
        <p>Navigation only; this does not verify the Hub or grant authority.</p>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  </span>;
}
