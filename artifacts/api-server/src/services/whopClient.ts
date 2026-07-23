/**
 * Whop API client — authenticated via Replit's Whop connector proxy.
 * All calls go through the Replit connector so the api_key stays server-side.
 */

const WHOP_API_BASE = "https://api.whop.com";
const CONNECTOR_TTL_MS = 5 * 60 * 1000;

let cachedApiKey: string | null = null;
let cacheExpiresAt = 0;

async function getWhopApiKey(): Promise<string> {
  if (cachedApiKey && Date.now() < cacheExpiresAt) return cachedApiKey;

  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const token = process.env.REPL_IDENTITY
    ? `repl ${process.env.REPL_IDENTITY}`
    : process.env.WEB_REPL_RENEWAL
      ? `depl ${process.env.WEB_REPL_RENEWAL}`
      : null;

  if (!hostname || !token) {
    throw new Error("[whop] Missing REPLIT_CONNECTORS_HOSTNAME or identity token");
  }

  const resp = await fetch(
    `https://${hostname}/api/v2/connection?include_secrets=true&connector_names=whop`,
    {
      headers: { Accept: "application/json", "X-Replit-Token": token },
      signal: AbortSignal.timeout(10_000),
    }
  );

  if (!resp.ok) {
    throw new Error(`[whop] Connector fetch failed: ${resp.status}`);
  }

  const data = await resp.json() as { items?: Array<{ settings?: { api_key?: string } }> };
  const apiKey = data.items?.[0]?.settings?.api_key;
  if (!apiKey) throw new Error("[whop] Integration not connected or missing api_key");

  cachedApiKey = apiKey;
  cacheExpiresAt = Date.now() + CONNECTOR_TTL_MS;
  return apiKey;
}

export async function whopFetch<T = unknown>(
  path: string,
  method: "GET" | "POST" | "PUT" | "DELETE" = "GET",
  body?: object
): Promise<T> {
  const apiKey = await getWhopApiKey();

  const resp = await fetch(`${WHOP_API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15_000),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "(no body)");
    if (resp.status === 401) {
      cachedApiKey = null;
      cacheExpiresAt = 0;
    }
    throw new Error(`[whop] ${method} ${path} → ${resp.status}: ${text}`);
  }

  return resp.json() as Promise<T>;
}
