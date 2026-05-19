const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");
const API_BASE = import.meta.env.PROD ? "" : BASE.replace("/kojie-tools", "/api-server");

export interface CalcPayload {
  isotope?: string;
  pass?: boolean;
  ratio?: string;
  result?: string;
  category?: string;
}

export function trackCalcUse(tool: string, payload?: CalcPayload) {
  const key = `kojie_calc_tracked_${tool}`;
  if (sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, "1");

  if (typeof (window as any).fbq === "function") {
    (window as any).fbq("track", "ViewContent", {
      content_name: tool,
      content_category: "Nuclear Calculator",
    });
  }

  fetch(`${API_BASE}/api/calc-events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tool, ...payload }),
  }).catch(() => {});
}
