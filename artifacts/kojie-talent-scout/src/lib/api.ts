export const API_BASE = import.meta.env.BASE_URL.replace("/talent-scout/", "/api-server/api/");

export async function fetchIntegrationsStatus() {
  const res = await fetch(`${API_BASE}recruiting/integrations/status`);
  if (!res.ok) {
    throw new Error("Failed to fetch integrations status");
  }
  return res.json();
}
