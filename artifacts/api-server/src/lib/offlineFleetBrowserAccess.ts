/** Exact protected read paths only. Never turn absent Clerk configuration into public fleet access. */
export function isOfflineFleetBrowserReadPath(method: string, originalUrl: string): boolean {
  return method === "GET" &&
    /^\/(?:api|api-server\/api)\/(?:telemetry\/(?:lan-discovery|nodes|packets|status|stream(?:\/global)?|signed-fleet(?:\/(?:mine|global))?|hub-local\/signed-fleet\/mine|alerts\/mine)|hcc\/(?:fleet\/stream|alerts))\/?$/.test(originalUrl.split("?")[0]);
}