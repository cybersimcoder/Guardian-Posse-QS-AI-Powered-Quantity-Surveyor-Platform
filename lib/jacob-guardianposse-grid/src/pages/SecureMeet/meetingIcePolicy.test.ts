import { describe, expect, it } from "vitest";
import { icePolicyDescription, parseMeetingIcePolicy } from "./meetingIcePolicy";

const relay = () => ({ profile: "self-hosted-turn", iceTransportPolicy: "relay", expiresAt: Date.now() / 1000 + 900,
  iceServers: [{ urls: ["turns:relay.example.test:5349?transport=tcp"], username: "synthetic-user", credential: "synthetic-password" }] });
describe("client ICE policy boundary", () => {
  it("uses empty provider lists in local/on-prem profiles", () => {
    for (const profile of ["local-only", "on-prem"]) {
      expect(parseMeetingIcePolicy({ profile, iceServers: [], iceTransportPolicy: "all" }).iceServers).toEqual([]);
    }
    expect(icePolicyDescription()).toContain("No public ICE provider");
  });
  it("accepts relay-only TURN without propagating extra fields", () => {
    const policy = relay();
    expect(parseMeetingIcePolicy({ ...policy, privateField: "discard" })).toEqual(policy);
  });
  it.each([
    undefined, null, {}, { ...relay(), expiresAt: 0 }, { ...relay(), iceTransportPolicy: "all" },
    { profile: "local-only", iceTransportPolicy: "all", iceServers: relay().iceServers },
    { ...relay(), iceServers: [{ ...relay().iceServers[0], urls: ["stun:public.example.test:3478"] }] },
    { ...relay(), iceServers: [{ ...relay().iceServers[0], credential: "" }] },
  ])("rejects missing/expired/unsafe configuration", value => {
    expect(() => parseMeetingIcePolicy(value)).toThrow("Call network policy is unavailable");
  });
});
