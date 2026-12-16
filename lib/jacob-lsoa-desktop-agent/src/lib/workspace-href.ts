/** Host-workspace links, not the module's Vite BASE_URL.
 * Unified Jacob rewrites BASE_URL to the module path. Preserve any outer
 * deployment prefix while leaving the standalone/root-host case at "/".
 * This changes navigation only; it never supplies identity or authorization.
 */
export function workspaceHref(
  destination: `/${string}`,
  pathname = typeof window === "undefined" ? "/" : window.location.pathname,
): string {
  const moduleStart = pathname.search(/\/lsoa-desktop-agent(?:\/|$)/);
  const hostBase = moduleStart >= 0 ? pathname.slice(0, moduleStart) : "";
  return `${hostBase}${destination}`;
}
