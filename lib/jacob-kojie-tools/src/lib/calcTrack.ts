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

  // Public browser interactions are intentionally not sent to the API or
  // governed-training ledger. Only an authenticated server-side persistence
  // action (saveCalcSession) is eligible for governed event emission.
}
