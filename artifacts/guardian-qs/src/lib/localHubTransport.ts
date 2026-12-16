/**
 * Private sandbox ingress needs its own transport cookie. That cookie is not
 * Hub identity: local sessions still require a server-verified bearer token.
 * Keep all normal production, LAN, loopback and cross-origin requests cookieless.
 */
export function localHubRequestCredentials(
  requestUrl: string,
  pageUrl: string,
  sandboxTransport: string | undefined,
): RequestCredentials {
  if (sandboxTransport !== "true") return "omit";
  try {
    const page = new URL(pageUrl);
    const target = new URL(requestUrl, page);
    if (
      page.protocol === "https:" &&
      page.hostname.endsWith(".picard.replit.dev") &&
      target.origin === page.origin &&
      !target.username && !target.password
    ) return "same-origin";
  } catch {
    // Invalid or non-browser locations must not broaden credential delivery.
  }
  return "omit";
}
