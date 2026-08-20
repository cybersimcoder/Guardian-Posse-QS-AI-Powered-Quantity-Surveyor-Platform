import { describe, it, expect } from "vitest";
import { DEFAULT_GP_BASE, isApprovedRelayHost } from "./guardianPosseRelay.js";

describe("isApprovedRelayHost — relay outbound trust boundary", () => {
  it("uses the JSON-serving Fleet API host as its default", () => {
    expect(DEFAULT_GP_BASE).toBe("https://gpcybersecurity.com");
  });

  it("accepts the Guardian Posse production domain", () => {
    expect(isApprovedRelayHost("gpcybersecurity.com")).toBe(true);
    expect(isApprovedRelayHost("www.gpcybersecurity.com")).toBe(true);
  });

  it("accepts Replit-hosted deployments by suffix", () => {
    expect(isApprovedRelayHost("guardian-posse.replit.app")).toBe(true);
    expect(isApprovedRelayHost("abc-123.janeway.replit.dev")).toBe(true);
    expect(isApprovedRelayHost("legacy.repl.co")).toBe(true);
  });

  it("is case-insensitive", () => {
    expect(isApprovedRelayHost("GPCyberSecurity.com")).toBe(true);
    expect(isApprovedRelayHost("GUARDIAN.REPLIT.APP")).toBe(true);
  });

  it("rejects arbitrary external hosts (no secret exfiltration)", () => {
    expect(isApprovedRelayHost("evil.tld")).toBe(false);
    expect(isApprovedRelayHost("example.com")).toBe(false);
    expect(isApprovedRelayHost("")).toBe(false);
  });

  it("rejects look-alike / typo-squat domains that merely contain an approved string", () => {
    expect(isApprovedRelayHost("gpcybersecurity.com.evil.tld")).toBe(false);
    expect(isApprovedRelayHost("notgpcybersecurity.com")).toBe(false);
    expect(isApprovedRelayHost("replit.app.evil.tld")).toBe(false);
  });

  it("resolves the userinfo deception form to the real (untrusted) host", () => {
    // new URL("https://gpcybersecurity.com@evil.tld").hostname === "evil.tld"
    const u = new URL("https://gpcybersecurity.com@evil.tld/local-agent/api/relay/register");
    expect(u.hostname).toBe("evil.tld");
    expect(isApprovedRelayHost(u.hostname)).toBe(false);
  });
});
