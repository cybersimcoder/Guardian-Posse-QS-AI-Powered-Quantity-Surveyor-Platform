import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { meetingIcePolicy } from "./meetingIcePolicy.js";

const env = () => ({
  MEETING_ICE_PROFILE: "self-hosted-turn",
  MEETING_TURN_APPROVAL_ID: "synthetic-change-approval",
  MEETING_TURN_SHARED_SECRET: "synthetic-only-not-an-actual-key-123456789",
  MEETING_TURN_URLS: JSON.stringify([
    "turn:relay.example.test:3478?transport=udp",
    "turn:relay.example.test:3478?transport=tcp",
    "turns:relay.example.test:5349?transport=tcp",
  ]),
});
describe("operator-controlled meeting ICE", () => {
  it("defaults to no external provider, including on-prem with leftover TURN settings", () => {
    expect(meetingIcePolicy("peer", {})).toEqual({ profile: "local-only", iceServers: [], iceTransportPolicy: "all" });
    expect(meetingIcePolicy("peer", { ...env(), MEETING_ICE_PROFILE: "on-prem" }).iceServers).toEqual([]);
    expect(meetingIcePolicy("peer", { ...env(), MEETING_ICE_PROFILE: "local-only" }).iceServers).toEqual([]);
  });
  it("mints participant-specific 15-minute coturn credentials, never the shared secret", () => {
    const source = env(), now = 1_800_000_000_000;
    const p = meetingIcePolicy("peer-a", source, now);
    expect(p.iceTransportPolicy).toBe("relay");
    expect(p.expiresAt).toBe(now / 1000 + 900);
    expect(p.iceServers[0].username).toBe(`${p.expiresAt}:peer-a`);
    expect(p.iceServers[0].credential).toBe(
      createHmac("sha1", source.MEETING_TURN_SHARED_SECRET).update(`${p.expiresAt}:peer-a`).digest("base64"));
    expect(JSON.stringify(p)).not.toContain(source.MEETING_TURN_SHARED_SECRET);
    expect(meetingIcePolicy("peer-b", source, now).iceServers[0].credential).not.toBe(p.iceServers[0].credential);
  });
  it.each([
    { MEETING_ICE_PROFILE: "typo" },
    { ENCLAVE_OFFLINE: "1" },
    { MEETING_TURN_APPROVAL_ID: "" },
    { MEETING_TURN_SHARED_SECRET: "" },
    { MEETING_TURN_SHARED_SECRET: "too-short" },
    { MEETING_TURN_URLS: "invalid json" },
    { MEETING_TURN_URLS: "[]" },
    { MEETING_TURN_URLS: '["stun:stun.l.google.com:19302"]' },
    { MEETING_TURN_URLS: '["turn:relay.example.test:3478?transport=udp"]' },
    { MEETING_TURN_URLS: '["turns:user:password@relay.example.test:5349?transport=tcp"]' },
    { MEETING_TURN_URLS: '["turns:relay.example.test:99999?transport=tcp"]' },
    { MEETING_TURN_URLS: '["turns:relay.example.test:0?transport=tcp"]' },
    { MEETING_TURN_URLS: '["turns:relay.example.test:5349?transport=udp"]' },
  ])("rejects an invalid or unapproved relay without leaking inputs: %j", override => {
    expect(() => meetingIcePolicy("peer", { ...env(), ...override })).toThrow("Meeting ICE policy is unavailable");
  });
});
