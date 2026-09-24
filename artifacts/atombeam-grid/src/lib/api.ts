// API base resolution mirrors the sibling artifacts: in production the
// api-server router answers under /api/; in development the workspace proxy
// forwards /api-server/api/ to the backend artifact.
export function resolveApiBase(
  localHubApiPort: string | undefined,
  production: boolean,
  baseUrl: string,
  hostname: string,
): string {
  if (localHubApiPort) return `http://${hostname}:${localHubApiPort}/api/`;
  return production
    ? "/api/"
    : baseUrl.replace("/guardianposse-grid/", "/api-server/api/");
}

export const LOCAL_HUB_API_PORT = import.meta.env.VITE_LOCAL_HUB_API_PORT;
export const LOCAL_HUB_MODE = !!LOCAL_HUB_API_PORT;
export const API_BASE = resolveApiBase(
  LOCAL_HUB_API_PORT,
  import.meta.env.PROD,
  import.meta.env.BASE_URL,
  window.location.hostname,
);
