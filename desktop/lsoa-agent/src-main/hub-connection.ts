const uiPorts = new Set(["5173", "5176"]);

export function normalizeHubApiUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const parsed = new URL(trimmed);
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Use the Hub API URL without embedded credentials, query parameters or fragments.");
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (!(parsed.protocol === "https:" || (parsed.protocol === "http:" && loopback))) {
    throw new Error("A remote Hub requires HTTPS; HTTP is allowed only on this computer's loopback address.");
  }
  if (loopback && uiPorts.has(parsed.port)) {
    throw new Error("This is a Hub UI port, not the API. Use the API listener recorded in the Hub configuration, followed by /api.");
  }
  const pathname = parsed.pathname.replace(/\/+$/, "");
  if (!pathname) parsed.pathname = "/api";
  else if (!pathname.endsWith("/api") || /\/api\/api(?:\/|$)/.test(pathname)) {
    throw new Error("Use the Hub API base ending in /api, not a workspace page or a duplicated /api prefix.");
  } else parsed.pathname = pathname;
  return parsed.toString().replace(/\/+$/, "");
}

export function hubRegistrationError(status: number, data: unknown, api: string): string {
  const target = normalizeHubApiUrl(api);
  if (status >= 500) {
    return `Configured endpoint reached at ${target}, but registration failed at the server or gateway (HTTP ${status}). Verify the saved API/upstream port and check Hub logs and LSOA database/schema. Do not move a working listener or add Clerk keys to guess around the error.`;
  }
  if (status === 404) return `Hub reached at ${target}, but its LSOA session route is missing. Verify the API base and installed Hub version.`;
  if (status === 401 || status === 403) return `Hub reached at ${target}; this Hub asked for extra authorization (HTTP ${status}). You do not need admin rights on your Mac. Ask your Hub administrator to approve this device, and never copy shared server keys.`;
  const error = typeof data === "object" && data !== null && "error" in data ? data.error : undefined;
  return `Guardian Hub registration failed (HTTP ${status})${typeof error === "string" ? `: ${error.slice(0, 240)}` : "."}`;
}
