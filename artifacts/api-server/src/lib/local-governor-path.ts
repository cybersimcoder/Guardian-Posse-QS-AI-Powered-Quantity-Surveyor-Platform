/** Only these exact local-account handlers bypass browser Clerk middleware. */
export function isLocalGovernorAuthPath(url: string): boolean {
  const path = url.split("?")[0];
  return /^\/(?:api|api-server\/api)\/platform\/hub-governor\/(?:projects|evidence)\/?$/.test(path)
    || /^\/(?:api|api-server\/api)\/platform\/hub-network\/(?:status|observe|draft)\/?$/.test(path);
}