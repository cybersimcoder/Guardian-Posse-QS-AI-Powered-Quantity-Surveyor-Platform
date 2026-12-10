/**
 * Hub URL resolver
 *
 * In Replit / production, all sibling apps are served through a path-based
 * proxy on the same origin, so relative paths like /forward-plan-engine/ work
 * as-is.
 *
 * On the offline hub (start.sh running on localhost, or the Hub Mac Mini
 * accessed over a LAN / crossover-cable link), each sibling app runs on its
 * own port via `vite preview`. Links must be absolute http://HOST:PORT/...
 * URLs or they 404 on the Guardian QS dev server.
 *
 * Port map mirrors scripts/offline/start.sh — keep in sync.
 *
 * Regulatory: NIST SP 800-53 CM-7 (Least Functionality) — the resolver
 * only exposes the minimum set of sibling-app ports needed for offline ops.
 */

const HUB_APP_PORTS: [string, number][] = [
  ["/forward-plan-engine",    5174],
  ["/guardianposse-grid",     5176],
  ["/guardian-crm",           5177],
  ["/verified-legal-ai",      5178],
  ["/ai-governance-evidence", 5179],
  ["/kojie-tools",            5180],
  ["/talent-scout",           5181],
  ["/sovereign-wl-composer",  5182],
  ["/lsoa-desktop-agent",     5183],
  ["/autospec",               5184],
];

/**
 * Return the effective local hostname if the browser is accessing the Hub
 * directly (localhost, 127.0.0.1, or any private-LAN IP range including
 * crossover-cable subnets like 10.0.0.x / 192.168.x.x).
 *
 * Returns null if running in Replit / cloud (public domain or unknown host).
 */
function effectiveLocalHost(): string | null {
  if (typeof window === "undefined") return null;
  const h = window.location.hostname;
  if (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "[::1]" ||
    // Bonjour names are normal native Mac Hub entry points, not cloud hosts.
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.local$/i.test(h) ||
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h) ||
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(h)
  ) {
    return h;
  }
  return null;
}

/**
 * Returns true when the app is being served from the offline Hub — either
 * localhost or a private-LAN IP (including crossover-cable direct links).
 * Use to show offline-mode UI indicators or adjust API base URLs.
 */
export function isOfflineHub(): boolean {
  return effectiveLocalHost() !== null;
}

/**
 * Resolve a sibling-app relative path to the correct URL for the environment.
 *
 * - Replit / cloud: returns the path unchanged (proxy handles routing)
 * - Hub (localhost or LAN IP): returns http://HOST:PORT/path
 *
 * @example
 *   resolveHubUrl("/kojie-tools/alara-dose-budget")
 *   // → "/kojie-tools/alara-dose-budget"                          (Replit)
 *   // → "http://localhost:5180/kojie-tools/alara-dose-budget"      (hub localhost)
 *   // → "http://10.0.0.1:5180/kojie-tools/alara-dose-budget"      (hub crossover LAN)
 *   // → "http://192.168.1.50:5180/kojie-tools/alara-dose-budget"  (hub LAN)
 */
export function resolveHubUrl(path: string): string {
  // The maintained Jacob build contains the modules on this origin. Legacy
  // port routing is retained only for explicitly built historical wrappers.
  if (import.meta.env.VITE_JACOB_SINGLE_FRONTEND === "1") return path;
  const host = effectiveLocalHost();
  if (!host) return path;
  for (const [prefix, port] of HUB_APP_PORTS) {
    if (
      path === prefix ||
      path.startsWith(prefix + "/") ||
      path.startsWith(prefix + "?") ||
      path.startsWith(prefix + "#")
    ) {
      return `http://${host}:${port}${path}`;
    }
  }
  return path;
}

/**
 * Return the origin for a sibling app's path prefix.
 *
 * - Replit / cloud: returns "" so that `${hubAppOrigin("/kojie-tools")}/kojie-tools`
 *   stays as a relative URL the proxy can handle.
 * - Hub (localhost or LAN): returns "http://HOST:PORT" so absolute URL is correct.
 *
 * @example
 *   `${hubAppOrigin("/kojie-tools")}/kojie-tools/calc/foo`
 *   // → "/kojie-tools/calc/foo"                         (Replit)
 *   // → "http://localhost:5180/kojie-tools/calc/foo"    (hub localhost)
 *   // → "http://10.0.0.1:5180/kojie-tools/calc/foo"    (hub crossover)
 */
export function hubAppOrigin(pathPrefix: string): string {
  if (import.meta.env.VITE_JACOB_SINGLE_FRONTEND === "1") return "";
  const host = effectiveLocalHost();
  if (!host) return "";
  for (const [prefix, port] of HUB_APP_PORTS) {
    if (pathPrefix === prefix || pathPrefix.startsWith(prefix + "/") ||
      pathPrefix.startsWith(prefix + "?") || pathPrefix.startsWith(prefix + "#")) {
      return `http://${host}:${port}`;
    }
  }
  return "";
}
