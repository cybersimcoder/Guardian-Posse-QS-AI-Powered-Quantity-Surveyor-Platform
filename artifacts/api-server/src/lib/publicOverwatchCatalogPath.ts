const PUBLIC_OVERWATCH_CATALOG_PATHS = new Set([
  "/api/spiderclaw/overwatch/catalog",
  "/api/spiderclaw/native/overwatch/catalog",
  "/api-server/api/spiderclaw/overwatch/catalog",
  "/api-server/api/spiderclaw/native/overwatch/catalog",
]);

/**
 * Exact anonymous catalog metadata paths that must bypass both Clerk
 * decoration passes. No SpiderClaw observation, write, or nested path is
 * public through this exception.
 */
export function isPublicOverwatchCatalogPath(method: string, originalUrl: string): boolean {
  if (method !== "GET") return false;
  return PUBLIC_OVERWATCH_CATALOG_PATHS.has(originalUrl.split("?")[0]);
}