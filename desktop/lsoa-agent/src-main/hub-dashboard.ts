/** Dashboard navigation is independent of the Hub API/session configuration. */
export function normalizeHubDashboardUrl(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 2048 || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new Error("Enter the confirmed Hub web address, not its API address.");
  }
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Enter a complete Hub web address starting with https:// or local http://.");
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) {
    throw new Error("A remote Hub dashboard requires HTTPS; HTTP is allowed only on this computer's loopback address.");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("Use the Hub web address without credentials, query parameters or fragments.");
  }
  const path = url.pathname.replace(/\/+$/, "");
  if (path !== "" && path !== "/lsoa-dashboard") {
    throw new Error("Use the Hub web root or /lsoa-dashboard, not /api or another workspace page.");
  }
  url.pathname = "/lsoa-dashboard";
  return url.toString();
}

export async function openHubDashboard(
  value: unknown,
  actions: { save: (url: string) => Promise<void>; open: (url: string) => Promise<void> },
) {
  const url = normalizeHubDashboardUrl(value);
  await actions.save(url);
  await actions.open(url);
  return { url };
}
