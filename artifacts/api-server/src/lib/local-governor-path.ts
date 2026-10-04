/** Only these exact local-account handlers bypass browser Clerk middleware. */
export function isLocalGovernorAuthPath(url: string): boolean {
  return /^\/(?:api|api-server\/api)\/platform\/hub-governor\/(?:projects|evidence)\/?$/.test(url.split("?")[0]);
}