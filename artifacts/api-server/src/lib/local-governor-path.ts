/** Only these exact local-account handlers bypass browser Clerk middleware. */
export function isLocalGovernorAuthPath(url: string): boolean {
  const path = url.split("?")[0];
  return /^\/(?:api|api-server\/api)\/platform\/hub-governor\/(?:projects|evidence|agent-evidence)\/?$/.test(path)
    || /^\/(?:api|api-server\/api)\/platform\/hub-governor\/learning\/(?:candidates|posture-packs|compression-trials|targets|bundle-census)\/?$/.test(path)
    || /^\/(?:api|api-server\/api)\/platform\/hub-governor\/learning\/candidates\/glc_[a-zA-Z0-9_-]{1,128}\/review\/?$/.test(path)
    || /^\/(?:api|api-server\/api)\/platform\/hub-governor\/learning\/posture-packs\/glp_[a-zA-Z0-9_-]{1,128}\/compression-trials\/?$/.test(path)
    || /^\/(?:api|api-server\/api)\/platform\/hub-network\/(?:status|observe|draft)\/?$/.test(path);
}