/**
 * Exact public, metadata-only probes used by the offline Hub startup gate.
 * Never use this exception for writes or for parent route prefixes.
 */
export function isOfflineReadinessProbe(method: string, originalUrl: string): boolean {
  if (method !== "GET") return false;
  const path = originalUrl.split("?")[0];
  return /^\/(?:api|api-server\/api)\/(?:spiderclaw\/field\/status|log-agg\/install-readiness)\/?$/.test(path);
}