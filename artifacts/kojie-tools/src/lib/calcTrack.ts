const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");
const API_BASE = BASE.replace("/autospec", "/api-server");

export interface CalcPayload {
  result?: string;
  category?: string;
  [key: string]: unknown;
}

export function trackCalcUse(tool: string, payload?: CalcPayload) {
  const key = `autospec_calc_tracked_${tool}`;
  if (sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, "1");

  if (typeof (window as any).fbq === "function") {
    (window as any).fbq("track", "ViewContent", {
      content_name: tool,
      content_category: "Automation Calculator",
    });
  }

  fetch(`${API_BASE}/api/calc-events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tool, source: "autospec", ...payload }),
  }).catch(() => {});
}
