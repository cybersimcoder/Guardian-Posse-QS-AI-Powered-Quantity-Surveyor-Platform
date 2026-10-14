import { afterEach, describe, expect, it, vi } from "vitest";

let stop: (() => void) | undefined;
afterEach(() => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function bootstrap(id: string, credential: string, offline = false) {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubEnv("CROSS_PLATFORM_SSO_SECRET", "");
  vi.stubEnv("GP_RELAY_ID", id);
  vi.stubEnv("GP_RELAY_JWT_SECRET", credential);
  vi.stubEnv("NODE_ROLE", "hub");
  vi.stubEnv("GP_HUB_PROFILE", "all-in-one");
  vi.stubEnv("GP_HUB_INTELLIGENCE_MODE", offline ? "offline" : "opportunistic");
  const fetch = vi.fn().mockRejectedValue(new Error("Unexpected fixture network call"));
  vi.stubGlobal("fetch", fetch);
  const relay = await import("./guardianPosseRelay.js");
  stop = relay.stopRelay;
  await relay.startRelay();
  return { relay, fetch };
}

describe("pre-provisioned relay bootstrap", () => {
  it("uses complete static credentials without separate fleet authority, but does not claim online or acceptance", async () => {
    const { relay, fetch } = await bootstrap("fixture-relay", "fixture-credential-not-a-real-authority");
    expect(relay.relayState.registered).toBe(true);
    expect(relay.relayState.online).toBe(false);
    expect(relay.isRelayTransportConnected()).toBe(false);
    expect(relay.relayState.lastCheckin).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("does not replace an existing identity when its credential and fleet authority are missing", async () => {
    const { relay, fetch } = await bootstrap("fixture-relay", "");
    expect(relay.relayState.relayId).toBe("fixture-relay");
    expect(relay.relayState.registered).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("remains local-only without either provisioning authority or complete static credentials", async () => {
    const { relay, fetch } = await bootstrap("", "");
    expect(relay.relayState.registered).toBe(false);
    expect(relay.relayState.online).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("preserves explicit offline policy even with complete static credentials", async () => {
    const { relay, fetch } = await bootstrap("fixture-relay", "fixture-credential-not-a-real-authority", true);
    expect(relay.relayState.registered).toBe(false);
    expect(relay.relayState.online).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
