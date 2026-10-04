export function hubIntelligenceMode(env: NodeJS.ProcessEnv = process.env) {
  if (env.NODE_ROLE !== "hub" || env.GP_HUB_PROFILE !== "all-in-one") return "existing-policy";
  const mode = env.GP_HUB_INTELLIGENCE_MODE ?? "opportunistic";
  return mode === "offline" || mode === "opportunistic" ? mode : "blocked";
}

/** Only the existing intelligence pipelines; never a global application wall. */
export function assertHubIntelligenceEgress(url: string) {
  const host = new URL(url).hostname;
  const intelligenceHost = ["gpcybersecurity.com", "otcomply.com"].some(base =>
    host === base || host.endsWith(`.${base}`));
  if (!intelligenceHost) return;
  const mode = hubIntelligenceMode();
  if (mode === "offline" || mode === "blocked") {
    throw new Error(mode === "offline" ? "hub_intelligence_offline" : "hub_intelligence_policy_unavailable");
  }
}