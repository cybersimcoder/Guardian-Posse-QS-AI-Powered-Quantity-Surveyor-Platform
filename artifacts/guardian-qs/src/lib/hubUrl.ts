/**
 * Hub URL resolver
 *
 * In Replit / production, all sibling apps are served through a path-based
 * proxy on the same origin, so relative paths like /forward-plan-engine/ work
 * as-is.
 *
 * On the offline hub (start.sh running on localhost), each sibling app runs
 * on its own port via `vite preview`. Links must be absolute
 * http://localhost:PORT/... URLs or they 404 on the Guardian QS dev server.
 *
 * Port map mirrors scripts/offline/start.sh — keep these in sync.
 */

const HUB_APP_PORTS: [string, number][] = [
  ["/forward-plan-engine",    5174],
  ["/gp-mastery",             5175],
  ["/guardianposse-grid",     5176],
  ["/guardian-crm",           5177],
  ["/verified-legal-ai",      5178],
  ["/ai-governance-evidence", 5179],
  ["/kojie-tools",            5180],
  ["/talent-scout",           5181],
];

function isHub(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1")
  );
}

/**
 * Resolve a sibling-app relative path to the correct URL for the environment.
 *
 * - Replit / cloud: returns the path unchanged (proxy handles routing)
 * - Hub (localhost): returns http://localhost:PORT/path
 *
 * @example
 *   resolveHubUrl("/kojie-tools/alara-dose-budget")
 *   // → "/kojie-tools/alara-dose-budget"          (Replit)
 *   // → "http://localhost:5180/kojie-tools/alara-dose-budget" (hub)
 */
export function resolveHubUrl(path: string): string {
  if (!isHub()) return path;
  for (const [prefix, port] of HUB_APP_PORTS) {
    if (
      path === prefix ||
      path.startsWith(prefix + "/") ||
      path.startsWith(prefix + "?")
    ) {
      return `http://localhost:${port}${path}`;
    }
  }
  return path;
}

/**
 * Return the origin for a sibling app's path prefix.
 *
 * - Replit / cloud: returns "" so that `${hubAppOrigin("/kojie-tools")}/kojie-tools`
 *   stays as a relative URL the proxy can handle.
 * - Hub: returns "http://localhost:PORT" so the absolute URL is correct.
 *
 * @example
 *   `${hubAppOrigin("/kojie-tools")}/kojie-tools/calc/foo`
 *   // → "/kojie-tools/calc/foo"                     (Replit)
 *   // → "http://localhost:5180/kojie-tools/calc/foo" (hub)
 */
export function hubAppOrigin(pathPrefix: string): string {
  if (!isHub()) return "";
  for (const [prefix, port] of HUB_APP_PORTS) {
    if (pathPrefix === prefix || pathPrefix.startsWith(prefix)) {
      return `http://localhost:${port}`;
    }
  }
  return "";
}
