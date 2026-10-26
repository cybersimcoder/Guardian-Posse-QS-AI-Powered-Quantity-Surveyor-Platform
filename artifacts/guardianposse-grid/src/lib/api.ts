// API base resolution mirrors the sibling artifacts: in production the
// api-server router answers under /api/; the managed backend artifact's preview
// path is also /api. Do not invent the unavailable /api-server/api alias.
export function resolveApiBase(
  localHubApiPort: string | undefined,
  _production: boolean,
  _baseUrl: string,
  hostname: string,
): string {
  if (localHubApiPort) return `http://${hostname}:${localHubApiPort}/api/`;
  return "/api/";
}

export const LOCAL_HUB_API_PORT = import.meta.env.VITE_LOCAL_HUB_API_PORT;
export const LOCAL_HUB_MODE = !!LOCAL_HUB_API_PORT;
export const API_BASE = resolveApiBase(
  LOCAL_HUB_API_PORT,
  import.meta.env.PROD,
  import.meta.env.BASE_URL,
  window.location.hostname,
);
