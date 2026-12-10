const PRODUCTION_DOMAINS = [
  "kojie.works",
  "kojieai.com",
  "kojak.works",
  "guardianposse.com",
  "gpcybersecurity.com",
  "aigoverner.com",
  "authentiaad.com",
];

// Verified Jacob publishing origin. Do not infer sibling hosts, subdomains,
// alternate schemes or ports from a single configured HTTPS origin.
const JACOB_PRODUCTION_ORIGIN = "https://gpjacob.com";

function parseCanonicalHttpOrigin(origin: string): URL | null {
  if (!origin || origin.trim() !== origin) return null;

  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.pathname !== "/" || parsed.search || parsed.hash) return null;
    // Origin headers use the canonical serialized origin, with no trailing
    // slash, path, default port, or normalized hostname spelling.
    if (parsed.origin !== origin) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isCanonicalDnsHostname(hostname: string): boolean {
  if (hostname.length > 253 || hostname !== hostname.toLowerCase()) return false;
  return hostname.split(".").every(
    (label) =>
      label.length > 0 &&
      label.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label),
  );
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]";
}

function isDevelopmentPreviewHost(hostname: string): boolean {
  return hostname.endsWith(".replit.dev") || hostname.endsWith(".replit.app");
}

function isConfiguredProductionHost(hostname: string): boolean {
  if (PRODUCTION_DOMAINS.some((domain) =>
    hostname === domain || hostname === `www.${domain}`,
  )) {
    return true;
  }

  return /^authentiaad-[a-z0-9-]+\.replit\.(?:app|dev)$/.test(hostname);
}

/**
 * Checks whether a canonical HTTP(S) Origin is permitted by the API CORS
 * policy. This is deliberately independent of authentication and server-side
 * requests without an Origin header.
 */
export function isAllowedCorsOrigin(origin: string): boolean {
  const parsed = parseCanonicalHttpOrigin(origin);
  if (!parsed) return false;

  const hostname = parsed.hostname;
  if (isLoopbackHost(hostname)) return true;
  if (!isCanonicalDnsHostname(hostname)) return false;

  return parsed.origin === JACOB_PRODUCTION_ORIGIN ||
    isDevelopmentPreviewHost(hostname) ||
    isConfiguredProductionHost(hostname);
}