import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("node:fs", async (original) => ({
  ...await original<typeof import("node:fs")>(),
  existsSync: vi.fn(() => false),
  writeFileSync: vi.fn(),
}));

import { writeFileSync } from "node:fs";
import { checkin, relayState, selectFleetSyncRelay, stopRelay } from "./guardianPosseRelay.js";

const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json" },
});

beforeEach(() => {
  vi.stubEnv("CROSS_PLATFORM_SSO_SECRET", "fixture-fleet-authority");
  vi.stubEnv("NODE_ROLE", "hub");
  vi.stubEnv("GP_HUB_PROFILE", "all-in-one");
  vi.stubEnv("GP_HUB_INTELLIGENCE_MODE", "opportunistic");
  Object.assign(relayState, { relayId: "pinned-fixture", jwtSecret: "expired-fixture",
    relayApiKey: null, registered: true, online: false, lastCheckin: null });
  vi.mocked(writeFileSync).mockClear();
});
afterEach(() => { stopRelay(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("exact pinned relay credential recovery", () => {
  it("recovers a differently labeled provisioning record and proves a fresh check-in", async () => {
    const send = vi.fn()
      .mockResolvedValueOnce(response({ error: "invalid token" }, 401))
      .mockResolvedValueOnce(response({ success: true, relays: [
        { relay_id: "other-fixture", jwt_secret: "never-adopt-this" },
        { relay_id: "pinned-fixture", jwt_secret: "current-fixture", status: "active" },
      ] }))
      .mockResolvedValueOnce(response({ success: true, commands: [] }));
    vi.stubGlobal("fetch", send);
    await checkin();
    expect(send).toHaveBeenCalledTimes(3);
    expect(String(send.mock.calls[1][0])).toContain("/relay/fleet-sync");
    const request = send.mock.calls[1][1] as RequestInit;
    expect(JSON.parse(request.body as string)).not.toHaveProperty("instance_id");
    expect(new Headers(request.headers).get("X-Fleet-API-Key")).toBe("fixture-fleet-authority");
    expect(relayState.relayId).toBe("pinned-fixture");
    expect(relayState.jwtSecret).toBe("current-fixture");
    expect(relayState.online).toBe(true);
    expect(relayState.lastCheckin).toBeInstanceOf(Date);
    expect(send.mock.calls.every(([url]) => !String(url).includes("fleet-provision"))).toBe(true);
  });
  it.each([
    [{ relay_id: "other-fixture", jwt_secret: "unrelated-fixture" }],
    [{ relay_id: "pinned-fixture", jwt_secret: "revoked-fixture", status: "revoked" }],
    [{ relay_id: "pinned-fixture", jwt_secret: "a" }, { relay_id: "pinned-fixture", jwt_secret: "b" }],
  ])("refuses missing, revoked or ambiguous pinned records without provisioning", async (relays) => {
    const send = vi.fn().mockResolvedValueOnce(response({ error: "invalid token" }, 401))
      .mockResolvedValueOnce(response({ relays }));
    vi.stubGlobal("fetch", send);
    await checkin();
    expect(send).toHaveBeenCalledTimes(2);
    expect(relayState.relayId).toBe("pinned-fixture");
    expect(relayState.jwtSecret).toBe("expired-fixture");
    expect(relayState.online).toBe(false);
    expect(writeFileSync).not.toHaveBeenCalled();
  });
  it("cannot adopt a response after the selected identity changes while awaiting the receiver", async () => {
    const send = vi.fn().mockResolvedValueOnce(response({ error: "invalid token" }, 401))
      .mockImplementationOnce(async () => {
        relayState.relayId = "operator-changed-fixture";
        return response({ relays: [{ relay_id: "pinned-fixture", jwt_secret: "current-fixture" }] });
      });
    vi.stubGlobal("fetch", send);
    await checkin();
    expect(relayState.relayId).toBe("operator-changed-fixture");
    expect(writeFileSync).not.toHaveBeenCalled();
  });
  it("rejects duplicate usable records for a pinned identity", () => {
    expect(selectFleetSyncRelay([
      { relay_id: "pin", jwt_secret: "first" }, { relay_id: "pin", jwt_secret: "second" },
    ], "pin")).toBeNull();
  });
});
